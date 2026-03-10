# Aggregator Table Schema – CBRE Investment Properties (v2)

## Purpose

This document describes the **final output table** (51 columns) that the human user sees after the entire AI pipeline finishes.
It is the **single source of truth** presented to a real estate professional for decision-making.

Calibrated against real CBRE human outputs (Port7, Na Příkopě, Amazon Court formats).

---

## Pipeline Context

```
PDF Documents
     │
     ▼
┌──────────┐     ┌──────────────┐     ┌────────────┐     ┌───────────┐
│  AUDITOR  │ ──► │   ANALYST    │ ──► │ AGGREGATOR │ ──► │ VALIDATOR │ ──► Final Table
│ (Step 1)  │     │  (Step 2)    │     │  (Step 3)  │     │  (Step 3b)│
└──────────┘     └──────────────┘     └────────────┘     └───────────┘
```

## Financial Calculation Model (2-Stage Indexation)

The system matches the human methodology:

```
STAGE 1: Current Indexed Rent (Historical HICP/CPI)
  base_monthly = base_rent_rate × area / period_divisor
  cumulative_factor = PRODUCT(1 + inflation[year]) for start_year to current_year
  monthly_passing_rent = base_monthly × cumulative_factor
  annual_passing_rent = monthly_passing_rent × 12

STAGE 2: Target Year Projection (Forecast)
  target_year_annual_rent = annual_passing_rent × (1 + forecast_rate)
  Where forecast_rate is a MANUAL entry: 2.2% for EUR (HICP_EU), 4.1% for CZK (CPI_CZ)
```

---

## Table Columns (51 columns, left to right)

### IDENTIFICATION (1-5)
| # | Column | Type | Description |
|---|--------|------|-------------|
| 1 | **NO** | `number \| string` | Row number (1, 2, 3 for parents; 1.1, 1.2 for children) |
| 2 | **Senior Validator** | `PASS \| WARNING \| CRITICAL_FAIL` | QA validation result |
| 3 | **Tenant Name** | `string` | Legal entity name |
| 4 | **Status** | `Leased \| Terminated` | Lease status vs audit date |
| 5 | **Business Sector** | `string` | Tenant's industry |

### SPACE (6-12)
| # | Column | Type | Description |
|---|--------|------|-------------|
| 6 | **Floor No** | `string` | GF, B1, B2, or number |
| 7 | **Area Type** | `string` | Office, Retail, Storage, Parking, etc. |
| 8 | **Net Area (sqm)** | `number \| null` | Net (carpet) area |
| 9 | **Gross Leasable Area (sqm)** | `number \| null` | Rentable area (for financial calcs) |
| 10 | **Add-On %** | `number \| null` | Net → Gross conversion factor |
| 11 | **Parking Spaces** | `number \| null` | Count of spaces |
| 12 | **Units** | `number` | Sub-unit count |

### LEASE TERMS (13-23)
| # | Column | Type | Description |
|---|--------|------|-------------|
| 13 | **Signing Date** | `YYYY-MM-DD \| null` | Date agreement was signed |
| 14 | **Lease Start** | `YYYY-MM-DD` | Rent commencement date |
| 15 | **Lease End** | `YYYY-MM-DD \| null` | Expiration date |
| 16 | **Term (months)** | `number \| null` | Total term in months |
| 17 | **Indefinite Term** | `Yes \| No` | No fixed end date |
| 18 | **Break Option** | `Yes \| No` | Break clause exists |
| 19 | **Earliest Lease End** | `YYYY-MM-DD \| null` | Including break options |
| 20 | **Break Option Penalty** | `string \| null` | Penalty description |
| 21 | **Break Option Notice** | `string \| null` | Notice period |
| 22 | **Extension Option** | `string` | Format: "NxYY" |
| 23 | **Right of Refusal** | `string \| null` | Expansion/Reduction rights |

### FINANCIALS — SIGNED (24-25)
| # | Column | Type | Description |
|---|--------|------|-------------|
| 24 | **Rent Signed (per sqm)** | `number \| null` | Original contract rate (pre-indexation) |
| 25 | **Base Monthly Rent** | `number` | Raw extracted monthly amount |

### FINANCIALS — AFTER INDEXATION (26-29)
| # | Column | Type | Description |
|---|--------|------|-------------|
| 26 | **Rent After Indexation (per sqm)** | `number \| null` | **CALCULATED.** Rate after Stage 1 indexation |
| 27 | **Monthly Passing Rent** | `number` | **CALCULATED.** Current indexed monthly rent |
| 28 | **{year} Indexation** | `string` | Cumulative indexation % applied |
| 29 | **Annual Passing Rent** | `number` | **CALCULATED.** Monthly × 12 |

### FINANCIALS — TARGET YEAR (30-31)
| # | Column | Type | Description |
|---|--------|------|-------------|
| 30 | **{year} Annual Rent** | `number \| null` | **CALCULATED.** Stage 2: Annual × (1 + forecast_rate) |
| 31 | **{year} Forecast Rate** | `string \| null` | The forecast rate used (e.g. "2.2%") |

### OTHER FINANCIALS (32-33)
| # | Column | Type | Description |
|---|--------|------|-------------|
| 32 | **Rent Denominated** | `string` | Currency (EUR, CZK) |
| 33 | **VAT Payor** | `Yes \| No \| N/A` | Tenant pays VAT |

### SERVICE CHARGES (34-36)
| # | Column | Type | Description |
|---|--------|------|-------------|
| 34 | **SC Type** | `string \| null` | "Operating costs", "CAM", etc. |
| 35 | **SC Monthly** | `number \| null` | Monthly service charge |
| 36 | **SC Annual** | `number \| null` | Annual service charge |

### INDEXATION (37-41)
| # | Column | Type | Description |
|---|--------|------|-------------|
| 37 | **Index Type** | `string` | e.g. "Variable Indexation (HICP EU)" |
| 38 | **Next Indexation** | `YYYY-MM-DD \| null` | Next scheduled event |
| 39 | **Indexation Rule** | `string` | Full calculation audit trail |
| 40 | **Min Uplift** | `number \| null` | Contractual floor |
| 41 | **Max Uplift** | `number \| null` | Contractual cap |

### SECURITY (42-44)
| # | Column | Type | Description |
|---|--------|------|-------------|
| 42 | **Guarantee Type** | `string \| null` | Bank Guarantee, Cash Deposit, etc. |
| 43 | **Guarantee Calc** | `string \| null` | e.g. "3 months rent" |
| 44 | **Guarantee Value** | `number \| null` | EUR/CZK amount |

### INCENTIVES (45-47)
| # | Column | Type | Description |
|---|--------|------|-------------|
| 45 | **Discount %** | `number \| null` | Effective discount as % |
| 46 | **Rent Free (months)** | `number \| null` | Rent-free period count |
| 47 | **RF Outstanding** | `string \| null` | Remaining rent-free info |

### INVESTMENT METRICS (48-49)
| # | Column | Type | Description |
|---|--------|------|-------------|
| 48 | **WALT** | `number \| null` | Weighted Average Lease Term (years) |
| 49 | **WAULT** | `number \| null` | Weighted Average Unexpired Lease Term (years) |

### NOTES (50-51)
| # | Column | Type | Description |
|---|--------|------|-------------|
| 50 | **Comment** | `string \| null` | AI-generated notes |
| 51 | **Relationship ID** | `string` | Back-reference to Auditor (A, B, C) |

---

## Data Provenance

Every cell value carries a `source` annotation (visible on click in the UI) tracing to:
- The specific document name and clause, OR
- A calculation formula, OR
- "Aggregated from children" for parent row totals.
