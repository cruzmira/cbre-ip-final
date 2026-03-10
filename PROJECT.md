# CBRE Self-Learning Lease Data Extractor

## Vision
An AI pipeline that reads commercial lease documents (PDF) and produces a structured Excel table matching the quality of a human real estate analyst. The system benchmarks itself against human output, learns from errors, and improves over time.

**Target**: Match or exceed human-quality extraction (90%+ benchmark score) across all Czech commercial lease types.

---

## Architecture

```
  PDF Documents (CZ/EN, leases + amendments + rent rolls)
       │
       ▼
  ┌──────────┐     ┌────────────────┐     ┌────────────────┐
  │  AUDITOR  │ ──► │  LEGAL ANALYST │ ──► │ UNIT EXTRACTOR │
  │ Timeline  │     │ Summary terms  │     │ Per-unit detail│
  └──────────┘     └────────────────┘     └────────────────┘
                          │                       │
                          ▼                       ▼
                   ┌──────────────┐     ┌────────────────────┐
                   │   ANOMALY    │     │ PORTFOLIO ANALYST   │
                   │  DETECTOR    │     │ Security, Incentives│
                   └──────────────┘     └────────────────────┘
                                              │
                                              ▼
                                    ┌──────────────────┐
                                    │ FINANCIAL CALC    │
                                    │ (Deterministic TS)│
                                    └──────────────────┘
                                              │
                                              ▼
                                    ┌──────────────────┐
                                    │    VALIDATOR      │
                                    │ (Adversarial QA)  │
                                    └──────────────────┘
                                              │
                                              ▼
                                    ┌──────────────────┐
                                    │   AGGREGATOR      │
                                    │ 51-column Excel   │
                                    └──────────────────┘
                                              │
                                              ▼
                                    ┌──────────────────┐
                                    │   BENCHMARK       │
                                    │ vs Human GT       │
                                    └──────────────────┘
```

### Agent Roles

| Agent | Model | Purpose | Input | Output |
|-------|-------|---------|-------|--------|
| **Auditor** | Gemini 3 Pro Preview | Build document timeline, identify lease relationships | All PDFs | Chronological map, relationship clusters |
| **Legal Analyst** | Gemini 3 Pro Preview | Extract governing legal terms (dates, indexation, clauses) | Filtered docs per relationship | Summary with ValueWithSource fields |
| **Unit Extractor** | Gemini 3 Pro Preview | Extract per-unit inventory (areas, rents, floors) | Filtered docs per relationship | Array of leased_units |
| **Anomaly Detector** | Gemini 3 Pro Preview | Flag risks and inconsistencies | All docs | Array of anomalies |
| **Portfolio Analyst** | Gemini 3 Pro Preview | Extract investment metrics (deposits, incentives, term) | All docs | Security, rent-free, WALT/WAULT |
| **Financial Calculator** | TypeScript (deterministic) | 2-stage indexation math | Extracted data | Monthly/annual rents |
| **Validator** | Gemini 3 Pro Preview | Adversarial QA, cross-reference source docs | Extraction + Calculator output | Pass/Warn/Fail + corrected values |
| **Benchmark** | Gemini 3 Pro Preview | Compare AI vs human ground truth | AI output + GT images/Excel | Score, field comparisons, lessons |

### Financial Calculation Model (2-Stage Indexation)

```
STAGE 1: Historical HICP/CPI → Current Indexed Rent
  base_monthly = base_rent_rate × area
  cumulative_factor = Π(1 + inflation[year]) for lease_start → current_year
  monthly_passing_rent = base_monthly × cumulative_factor

STAGE 2: Forecast → Target Year Rent
  target_annual = annual_passing_rent × (1 + forecast_rate)
  forecast_rate: 2.2% EUR (HICP_EU), 4.1% CZK (CPI_CZ)
```

---

## Output Schema (51 columns)

The final Excel table has 51 columns organized into sections:

1. **Identification** (1-5): Row #, Validator status, Tenant, Status, Sector
2. **Space** (6-12): Floor, Area Type, Net/Gross Area, Add-On %, Parking, Units
3. **Lease Terms** (13-23): Signing Date, Start, End, Term months, Break/Extension options
4. **Financials — Signed** (24-25): Original rate, Base monthly rent
5. **Financials — Indexed** (26-29): Indexed rate, Monthly/Annual passing rent
6. **Financials — Target Year** (30-31): Projected rent, Forecast rate
7. **Other Financials** (32-33): Currency, VAT
8. **Service Charges** (34-36): Type, Monthly, Annual
9. **Indexation** (37-41): Type, Next date, Rule, Min/Max uplift
10. **Security** (42-44): Guarantee type/calculation/value
11. **Incentives** (45-47): Discount %, Rent-free months, Outstanding
12. **Investment Metrics** (48-49): WALT, WAULT
13. **Notes** (50-51): Comment, Relationship ID

Full schema: see `AGGREGATOR_SCHEMA.md`

---

## Document Types Handled

### By Language
- **Czech** (Nájemní smlouva, Dodatek č. 1/2/3...)
- **English** (Lease Agreement, Amendment No. 1/2/3...)
- **Bilingual** (Czech-English parallel text)

### By Document Type
- Original Lease Agreements
- Amendments (Dodatky) — modify terms, add/remove premises
- Rent Rolls / Tenancy Schedules — tabular summary of current rents
- Handover Protocols — confirm premises delivery dates
- Remeasurement Certificates — update areas post-construction
- Letters of Intent (LOI) / Heads of Terms (HOT)
- Floor Plans, Exhibits, Appendices

### By Lease Complexity
- **Simple**: 1 document, 1 unit, fixed rent
- **Medium**: Original + 1-2 amendments, multiple units, HICP indexation
- **Complex**: Original + 3+ amendments, stepped rent, rent-free periods, multiple premises groups with different commencement dates
- **Portfolio**: Multiple tenants in one building, cross-referenced rent rolls

---

## Self-Learning System

### How It Works
1. **Benchmark** compares AI output vs human ground truth
2. For each error, generates a **lesson** (prompt improvement suggestion)
3. Lessons are stored in IndexedDB with status tracking
4. Next pipeline run receives relevant lessons as prompt context
5. Next benchmark evaluates lesson **effectiveness**:
   - EFFECTIVE → promote (candidate → active after 2 successes)
   - INEFFECTIVE → auto-reformulate with better wording
   - DUPLICATE → remove (keep better-worded original)
   - WRONG → remove (contradicts source documents)
   - IRRELEVANT → skip (lease-type-specific, not applicable)

### Prompt Versioning
When prompts are significantly changed, `CURRENT_PROMPT_VERSION` in `benchmarkMemory.ts` is bumped. Old lessons are auto-cleared on version mismatch.

---

## Known Limitations & Improvement Areas

### Current Issues (as of v2.0.0)
1. **Single global indexation date** — `financialUtils.ts` uses one `next_indexation_date` for all units. Legal Analyst now extracts per-premises dates but Calculator doesn't use them yet.
2. **Incentive reporting** — Validator now reports full run-rate rent (not amortized), but Calculator still reduces rent for active incentives.
3. **Czech-specific terminology** — Prompts lack explicit Czech term mappings (e.g., "Kauce" = Security Deposit, "Předmět nájmu" = Leased premises).
4. **Benchmark field coverage** — needs to compare ALL 51 output columns, not just the fields Gemini chooses to compare.

### Roadmap
- [ ] Per-premises indexation in Financial Calculator
- [ ] Czech terminology glossary in prompts
- [ ] Full 51-column benchmark comparison
- [ ] Plugin packaging for distribution
- [ ] Multi-building portfolio support
- [ ] Automated batch processing

---

## Tech Stack
- **Frontend**: React + TypeScript + Vite + Tailwind CSS
- **AI Model**: Google Gemini 3 Pro Preview (`gemini-3-pro-preview`)
- **API**: `@google/genai` SDK (direct browser calls, no backend required)
- **Storage**: IndexedDB (lessons, sessions), localStorage (cache)
- **Optional Backend**: Express.js on port 8080 (for server-side lesson persistence)
- **i18n**: Czech + English UI

---

## File Structure
```
├── App.tsx                    # Main app component, pipeline orchestration
├── components/
│   ├── AggregatorStep.tsx     # 51-column table display
│   ├── BenchmarkStep.tsx      # Benchmark UI + lesson effectiveness
│   ├── FileUpload.tsx         # Document upload
│   └── icons/                 # UI icons
├── services/
│   ├── geminiService.ts       # All Gemini API calls (audit, legal, units, benchmark)
│   └── claudeBenchmarkService.ts  # Legacy (unused)
├── utils/
│   ├── prompts.ts             # All agent prompts (Auditor, Legal, Units, Validator, Benchmark)
│   ├── financialUtils.ts      # Deterministic financial calculator
│   ├── benchmarkMemory.ts     # Self-learning: lessons, sessions, effectiveness
│   ├── benchmarkCompare.ts    # Deterministic field comparison
│   ├── gtExcelParser.ts       # Ground truth Excel parser
│   └── fileUtils.ts           # File handling utilities
├── types.ts                   # TypeScript interfaces
├── hooks/
│   └── useAutopilot.ts        # Autopilot mode orchestration
├── AGGREGATOR_SCHEMA.md       # 51-column output specification
└── PROJECT.md                 # This file
```
