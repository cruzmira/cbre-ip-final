
export interface FileWithId {
  id: string;
  file: File;
}

export interface UploadedFile {
  name: string;
  type: string;
  gcsUri: string;
}

export interface ChronologyItem {
  filename: string;
  document_type: string;
  effective_date: string;
  significance: string;
}

export interface LeaseRelationship {
  relationship_id: string;
  status: "Active" | "Terminated";
  status_reasoning?: string;
  chronology_map?: ChronologyItem[];
  key_documents: string[];
  // Legacy/Optional fields
  subject?: string;
  relationship_type?: 'master_agreement' | 'independent_agreement' | 'terminated_agreement';
  lease_start_date?: string;
  lease_end_date?: string | null;
}

export interface AuditResponse {
  tenant_name: string;
  identified_relationships: LeaseRelationship[];
}

export interface ValueWithSource<T> {
  value: T;
  source: string;
}

export interface Summary {
  tenant_name: ValueWithSource<string>;
  status: ValueWithSource<"Leased" | "Terminated">;
  business_sector: ValueWithSource<string>;
  lease_start_date: ValueWithSource<string>;
  lease_end_date: ValueWithSource<string | null>;
  indefinite_term: ValueWithSource<boolean>;
  earliest_lease_end: ValueWithSource<string | null>;
  rent_currency: ValueWithSource<string>;
  vat_payor: ValueWithSource<'Tenant' | 'Landlord' | null>;
  rent_payment_period?: ValueWithSource<string | null>;  // "Monthly" | "Quarterly" | "Semi-annual" | "Annual"

  // New nested structure
  indexation: {
    type: ValueWithSource<string>; // e.g., HICP, Fixed, None
    basis: ValueWithSource<string>; // e.g. HICP 2015=100
    next_date: ValueWithSource<string | null>;
    percentage_applied: ValueWithSource<number | null>;
    cap_collar: {
      has_cap: boolean;
      cap_value: number | null;
      min_uplift: number | null;
      source: string;
    };
    verbatim_clause: string; // The exact indexation clause text
  };
}

export interface LeasedUnit {
  unit_id: string; // e.g., "Unit 5.01"
  unit_type: ValueWithSource<string>;
  floor: ValueWithSource<string | null>;
  area_sqm: ValueWithSource<number | null>; // Kept for legacy compatibility, but prefer area_details
  parking_spaces_count: ValueWithSource<number | null>;

  // New Area Definitions (Net vs Gross)
  area_details?: {
    net_area_sqm: ValueWithSource<number | null>; // The physical space (Carpet Area)
    rentable_area_sqm: ValueWithSource<number | null>; // The area used for Financial calc (Net + Add-on)
    add_on_factor_percent: ValueWithSource<number | null>; // e.g., 5.72% load factor
  };

  // New Flattened Financial Structure
  financials: {
    base_rent_amount: ValueWithSource<number>; // Legacy field (raw extracted number)
    base_rent_rate?: ValueWithSource<number>; // New: Contract face value (e.g. 13.70)
    current_passing_rent_rate?: ValueWithSource<number | null>; // New: Indexed value if available
    currency: ValueWithSource<string>;
    period: ValueWithSource<"Monthly" | "Quarterly" | "Yearly">;
    calculation_basis: ValueWithSource<"Per_SQM" | "Per_Unit" | "Lumpsum_Total">;

    // Proof that AI picked the right step
    is_stepped_rent: boolean;
    effective_rent_date_range: string; // e.g., "2024-2025 period"
    verbatim_quote: string;
    custom_math_formula?: string | null; // AI-provided mathjs formula using R (Rate), A (Area), Q (Quantity)
  };

  incentives: {
    has_active_rent_free: ValueWithSource<boolean>;
    description: ValueWithSource<string>;
  };

  unit_comment: ValueWithSource<string>;
  unit_status?: string; // Optional: specific status for this unit if different from lease

  // Legacy fields (kept for compatibility or removed if no longer needed)
  area_type?: ValueWithSource<string>; // Mapped from unit_type
  break_option?: ValueWithSource<string | null>;
  break_option_penalty?: ValueWithSource<string | null>;
  break_option_notice?: ValueWithSource<string | null>;
  extension_option?: ValueWithSource<string | null>;
  right_of_refusal?: ValueWithSource<string | null>;

  // Service charge (extracted by Unit Extractor)
  service_charge?: {
    amount: ValueWithSource<number | null>;
    currency: string;
    frequency: string; // "Monthly" | "Quarterly" | "Yearly"
    description: string;
  };
}

// Portfolio / Investment Metrics (extracted by Portfolio Analyst agent)
export interface PortfolioMetrics {
  lease_term_months: ValueWithSource<number | null>;
  lease_signing_date: ValueWithSource<string | null>;
  security_guarantee: {
    type: ValueWithSource<string | null>;             // "Bank Guarantee", "Cash Deposit", etc.
    value: ValueWithSource<number | null>;             // EUR amount
    months_covered: ValueWithSource<number | null>;
  };
  handback_option: ValueWithSource<string | null>;
  handback_penalty: ValueWithSource<string | null>;
  discount_percent: ValueWithSource<number | null>;    // % of rent-free discount
  rent_free_months: ValueWithSource<number | null>;    // numeric count of rent-free months
  rent_free_comment: ValueWithSource<string | null>;
  // Calculated deterministically (not by AI)
  walt: number | null;         // Weighted Average Lease Term (years)
  wault: number | null;        // Weighted Average Unexpired Lease Term (years)
  walt_k: number | null;       // WALT kapitalový (weighted by rent)
  wault_k: number | null;      // WAULT kapitalový (weighted by rent)
}

export interface AnalyticResponse {
  summary: Summary;
  leased_units: LeasedUnit[];
}

// Anomaly Detection Types
export interface Anomaly {
  type: 'Missing Document' | 'Signature Issue' | 'Math Mismatch' | 'Unusual Clause' | 'Other' | 'inconsistency' | 'missing_data' | 'unusual_terms' | 'complex_structure' | 'calculation_risk';
  severity: 'HIGH' | 'MEDIUM' | 'LOW';
  description: string;
  source: string;
  recommendation: string;
}

export interface AnomalyResponse {
  anomalies: Anomaly[];
}

// Validator Types
export interface ValidationIssue {
  type: string; // "Revenue" | "Status" | "Math" | "Area" | "Currency" | "Adversarial Check";
  severity: "LOW" | "MEDIUM" | "HIGH";
  description: string;
  field?: string;
  suggested_fix?: string;
}

export interface FieldVerdict {
  field: string;                     // e.g., "monthly_rent", "lease_start_date", "area_sqm"
  status: "CORRECT" | "MISMATCH" | "UNVERIFIABLE";
  extracted_value: any;              // What the pipeline extracted
  verified_value: any | null;        // What the validator found in the source (null if unverifiable)
  source_reference: string;          // e.g., "Amendment 3, page 2, section 4.1"
  note: string | null;               // Additional context
}

export interface ValidationResult {
  validation_status: "PASS" | "WARNING" | "CRITICAL_FAIL";
  validation_result?: "PASS" | "WARNING" | "CRITICAL_FAIL"; // Alias for legacy/LLM mismatch
  confidence_score: number;
  corrected_monthly_rent: number; // Validator's independently calculated total monthly rent (-1 = indeterminable)
  corrected_unit_rents?: { unit_id: string; monthly_rent: number; calculation: string }[]; // Per-unit breakdown
  ui_message: string; // Mapped from audit_trail + primary finding
  audit_trail?: string;
  issues_detected: ValidationIssue[];
  field_verdicts?: FieldVerdict[];   // Per-field verification results for targeted retry
  lesson_learned?: string;           // Procedural lesson for self-learning system
  financial_audit?: {
    raw_sum_detected: number;
    final_sum_presented: number;
    is_match: boolean;
  };
}

export interface AnalysisResult {
  status: 'pending' | 'loading' | 'validating' | 'completed' | 'error';
  data: AnalyticResponse | null;
  validation?: ValidationResult | null;
  anomalies?: Anomaly[] | null;
  portfolio?: PortfolioMetrics | null; // Phase 2: Investment metrics from Portfolio Analyst
  retryCount?: number;
  error?: string;
}

export enum Step {
  Auditor = 1,
  Analytic = 2,
  Aggregator = 3,
  Benchmark = 4
}

export type CellData<T> = ValueWithSource<T> | T | null | undefined;

export interface FlatDataRow {
  id: string;
  no: number | string; // Changed to string to allow "1.1", "1.2" etc

  // === IDENTIFICATION ===
  tenantName?: CellData<string>;
  brandName?: CellData<string | null>;          // NEW: Trading name / brand (e.g. "Starbucks" vs legal entity)
  status?: CellData<string>;
  businessSector?: CellData<string>;
  building?: CellData<string | null>;           // NEW: Building name (for multi-building properties)
  buildingUnitNumber?: CellData<string | null>;  // NEW: YARDI-style unit number
  leasingStatus?: CellData<string>;        // NEW: "Signed agreement" | "Signed LOI / HOT" | "Under negotiation"

  // === SPACE ===
  floor?: CellData<string>;
  areaType?: CellData<string>;
  netArea?: CellData<number | null>;             // NEW: Net (carpet) area in sqm
  grossLeasableArea?: CellData<number | null>;   // Rentable / Gross leasable area
  addOnFactorPercent?: CellData<number | null>;  // NEW: Add-on factor % (net → gross conversion)
  parkingSpaces?: CellData<number | null>;
  units: CellData<number>;

  // === LEASE TERMS ===
  leaseSigningDate?: CellData<string | null>;    // NEW: Date agreement was signed
  leaseStart?: CellData<string>;                 // Rent commencement date
  leaseEnd?: CellData<string | null>;
  leaseTermMonths?: CellData<number | null>;     // NEW: Total term in months
  indefiniteTerm?: CellData<boolean | string>;
  breakOption?: CellData<boolean | string | null>;
  earliestLeaseEnd?: CellData<string | null>;
  breakOptionPenalty?: CellData<string | null>;
  breakOptionNotice?: CellData<string | null>;
  leaseExtensionOption?: CellData<string | null>;
  rightOfRefusal?: CellData<string | null>;
  handbackOption?: CellData<string | null>;      // Surrender / handback clause
  handbackPenalty?: CellData<string | null>;     // NEW: Penalty for handback
  competitionClause?: CellData<string | null>;   // NEW: Non-compete clause
  reinstatement?: CellData<string | null>;       // NEW: Reinstatement / make-good obligation
  greenContract?: CellData<string | null>;       // NEW: Green lease / sustainability clause
  rentPaymentPeriod?: CellData<string>;    // NEW: "Monthly" | "Quarterly" | "Annual" | "Semi-annual"

  // === FINANCIALS — Signed / Base ===
  baseRentRate?: CellData<number | null>;         // NEW: Original signed rent rate (per sqm/unit/month)
  baseRentMonthly?: CellData<number>;             // Base monthly rent (before indexation)

  // === FINANCIALS — After Indexation (Stage 1: Current Year) ===
  rentAfterIndexation?: CellData<number | null>;  // NEW: Per-sqm/unit rate AFTER current indexation
  rentPerSqm?: CellData<number | null>;           // Rent per sqm/unit (= rentAfterIndexation for Per_SQM)
  monthlyPassingRent?: CellData<number>;          // Current indexed monthly rent
  annualPassingRent?: CellData<number>;           // Current indexed annual rent (Monthly × 12)

  // === FINANCIALS — Target Year Projection (Stage 2: Forecast) ===
  targetYearMonthlyRent?: CellData<number | null>;  // NEW: Monthly rent projected to target year
  targetYearAnnualRent?: CellData<number | null>;   // NEW: Annual rent projected to target year
  targetYearForecastRate?: CellData<string | null>;  // NEW: Forecast rate used (e.g. "2.2%")

  // === FINANCIALS — Other ===
  rentDenominated?: CellData<string>;
  vatPayor?: CellData<string | null>;

  // === SERVICE CHARGES ===
  serviceChargeType?: CellData<string | null>;     // NEW: e.g. "Operating costs", "CAM"
  serviceChargeMonthly?: CellData<number | null>;  // NEW: Monthly service charge amount
  serviceChargeAnnual?: CellData<number | null>;   // NEW: Annual service charge amount
  serviceChargeCurrency?: CellData<string | null>; // NEW: Currency of service charge

  // === INDEXATION ===
  indexType?: CellData<string>;
  indexationBasis?: CellData<string | null>;
  nextIndexation?: CellData<string | null>;
  indexationRule?: CellData<string>;
  indexationPercentage?: CellData<string>;
  minUplift?: CellData<number | null>;
  maxUplift?: CellData<number | null>;

  // === SECURITY & GUARANTEES ===
  securityGuaranteeType?: CellData<string | null>;
  securityGuaranteeCalculation?: CellData<string | null>;  // NEW: e.g. "3 months rent"
  securityGuaranteeValue?: CellData<number | null>;        // EUR/CZK amount

  // === INCENTIVES ===
  discountPercent?: CellData<number | null>;
  rentFreeMonths?: CellData<number | null>;
  rentFreeOutstanding?: CellData<string | null>;    // NEW: Outstanding rent-free period
  rentFreeDiscountPercent?: CellData<number | null>; // NEW: RF discount as % of annual rent
  rentFreeComment?: CellData<string | null>; // NEW: Rent free description (step rent details, etc.)

  // === INVESTMENT METRICS ===
  walt?: CellData<number | null>;       // Weighted Average Lease Term (years)
  wault?: CellData<number | null>;      // Weighted Average Unexpired Lease Term (years)
  waultBreak?: CellData<number | null>; // NEW: WAULT to first break (years)
  waultEur?: CellData<number | null>;   // NEW: WAULT × Annual Passing Rent (investment metric)

  // === NOTES ===
  comment?: CellData<string | null>;
  relationshipId: CellData<string>;

  // === VALIDATION (internal, not exported to Excel) ===
  validationStatus?: "PASS" | "WARNING" | "CRITICAL_FAIL";
  validationMessage?: string;
  validationData?: ValidationResult;

  // === Hierarchical View ===
  isParent?: boolean;
  children?: FlatDataRow[];
  [key: string]: any;
}

// Ground Truth Extraction Types (2-Phase Benchmark)
export interface GroundTruthField {
  field: string;       // e.g. "Total Monthly Rent", "Office 1 - Monthly Rent"
  value: string;       // e.g. "28,456.78" — always string for display/edit
  numericValue?: number; // parsed numeric value for comparison
  category: 'financial' | 'date' | 'area' | 'text' | 'percentage';
}

export interface GroundTruthExtraction {
  fields: GroundTruthField[];
  extraction_date: string;
  source_images: string[]; // filenames of GT images used
}

// Benchmark Types
export interface BenchmarkComparison {
  field: string;
  ai_value: string;
  ground_truth_value: string;
  verdict: 'MATCH' | 'MISMATCH' | 'PARTIAL' | 'HUMAN_ERROR' | 'AI_ERROR' | 'SKIPPED' | 'NOT_EXTRACTED' | 'NOT_IN_GT' | 'NOT_IN_AI' | 'NOT_APPLICABLE' | 'NOT_IN_SOURCE';
  reasoning: string;
  source_document_verification?: string;
  // Dispute resolution fields
  disputed?: boolean;              // Was this field manually disputed by user
  dispute_comment?: string;        // User's comment during dispute
  original_verdict?: string;       // Verdict before dispute (audit trail)
  dispute_confidence?: number;     // AI confidence in re-evaluation (0-100)
}

export interface DisputeResult {
  newVerdict: BenchmarkComparison['verdict'];
  newReasoning: string;
  sourceRef: string;
  confidence: number;              // 0-100
  suggestedLesson?: {
    target_agent: 'Auditor' | 'Legal' | 'Units' | 'Validator' | 'Calculator Agent';
    suggested_instruction: string;
    reason: string;
  };
}

// Per-field category accuracy tracking (Phase 4)
export interface CategoryAccuracy {
  category: string;        // 'financial' | 'date' | 'area' | 'options' | 'text' | 'portfolio'
  total: number;           // total fields in this category
  matches: number;         // fields that matched
  score: number;           // 0-100 accuracy
}

export interface BenchmarkAnalysis {
  overall_score: number; // 0-100+, can exceed 100% when AI catches human errors
  human_quality_index: 'BELOW_HUMAN' | 'HUMAN' | 'SUPERHUMAN'; // NEW: anchored to human baseline
  accuracy_analysis: string;
  root_cause_analysis: string[];
  structural_analysis?: {
    human_units: string[];           // Unit labels from GT (e.g., ["Office A1", "Storage B2"])
    ai_units: string[];              // Unit labels from AI (e.g., ["Restaurant", "Storage"])
    matched_units: [string, string][]; // [GT unit, AI unit] pairs
    human_only_units: string[];      // Units in GT but not AI
    ai_only_units: string[];         // Units in AI but not GT
    summary: string;                 // Human-readable structural summary
  };
  category_accuracy?: CategoryAccuracy[];  // Phase 4: Per-field accuracy breakdown
  suggested_prompt_improvements: {
    target_agent: 'Auditor' | 'Legal' | 'Units' | 'Validator' | 'Calculator Agent';
    current_instruction_snippet: string;
    suggested_instruction: string;
    reason: string;
  }[];
  comparisons: BenchmarkComparison[];
  lesson_evaluations?: LessonEvaluation[];
}

export interface LessonEvaluation {
  lesson_index: number;
  lesson_text: string;
  target_agent: string;
  verdict: 'EFFECTIVE' | 'INEFFECTIVE' | 'DUPLICATE' | 'WRONG' | 'IRRELEVANT';
  related_field: string | null;
  reasoning: string;
  duplicate_of_index?: number | null;
  reformulation?: string | null;
}

export interface BenchmarkResult {
  ground_truth_files: FileWithId[];
  analysis: BenchmarkAnalysis | null;
  status: 'idle' | 'running' | 'completed' | 'error';
  error?: string;
}

// Benchmark Session History
export interface BenchmarkSession {
  id: string;
  date: string;
  tenant: string;
  score: number;
  human_quality_index: 'BELOW_HUMAN' | 'HUMAN' | 'SUPERHUMAN';
  total_fields: number;
  matches: number;
  ai_errors: number;
  human_errors: number;
  lessons_added: number;
  lessons_conflicting: number;
}