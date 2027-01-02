export interface Workspace {
  id: string;
  name: string;
  description: string;
  document_count: number;
  chunk_count: number;
  created_at: string | null;
}

export interface EvidenceChunk {
  id?: string;
  document_id?: string;
  filename?: string;
  source?: string;
  source_label?: string;
  chunk_index?: number;
  text: string;
  content_type?: string;
  page?: number | null;
  sheet?: string | null;
  row?: number | null;
  row_start?: number | null;
  row_end?: number | null;
  section?: string | null;
  relevance?: number;
  lexical_overlap?: number;
  extraction_confidence?: number | null;
}

export interface DocumentItem {
  id: string;
  document_id: string;
  workspace_id: string;
  filename: string;
  file_ext: string;
  mime_type: string;
  file_size: number;
  doc_type: string;
  status: string;
  page_count: number | null;
  characters: number;
  chunk_count: number;
  evidence_count: number;
  ocr_used: boolean;
  metadata: Record<string, unknown>;
  error_message: string | null;
  created_at: string | null;
  evidence?: EvidenceChunk[];
}

export interface SystemStatus {
  api: { status: string; version: string };
  database: { status: string; dialect?: string; error?: string };
  vector_store: { status: string; provider?: string; [k: string]: unknown };
  pinecone_adapter: { configured: boolean; sdk_installed: boolean; active: boolean };
  embeddings: { model: string; package_installed: boolean };
  llm_providers: {
    active_default: string;
    priority_order: Array<{
      name: string;
      priority: number;
      configured: boolean;
      model: string;
    }>;
  };
  document_pipeline: Record<string, boolean>;
  nlp_packages: Record<string, boolean>;
  security: { secret_key_configured: boolean; max_upload_mb: number };
  counts: {
    workspaces: number;
    documents: number;
    chunks: number;
    queries: number;
  };
}

export interface ActivityEvent {
  id: string;
  workspace_id: string | null;
  event_type: string;
  entity_type: string;
  entity_id: string | null;
  message: string;
  level: string;
  created_at: string | null;
}

export interface AskResponse {
  answer: string;
  found: boolean;
  evidence: EvidenceChunk[];
  method: string;
  provider: string;
  fallback_used: boolean;
  provider_errors: string[];
  latency_ms: number;
}

export interface VerifyConflict {
  type: string;
  claim_values?: string[];
  source_values?: string[];
  values?: string[][];
  sources?: string[];
  source?: string;
  excerpt?: string;
  claim_negated?: boolean;
  source_negated?: boolean;
}

export interface VerifyResponse {
  claim: string;
  status: string;
  found: boolean;
  evidence: EvidenceChunk[];
  facts: Array<{ text: string; source: string; overlap: number }>;
  conflicts: VerifyConflict[];
  uncertainty: { level: string; reason: string };
  confidence_components: {
    lexical_match: number;
    supporting_sources: number;
    retrieved_count?: number;
    conflict_count: number;
    note: string;
  };
  method: string;
  latency_ms: number;
}

export interface ColumnMeta {
  name: string;
  dtype: string;
  is_numeric: boolean;
  missing: number;
  missing_pct: number;
  unique: number;
  mean?: number | null;
  median?: number | null;
  std?: number | null;
  min?: number | null;
  max?: number | null;
  top_value?: string;
  top_count?: number;
}

export interface DatasetPreview {
  version_num: number;
  rows: number;
  columns: number;
  duplicates: number;
  total_missing: number;
  quality_score: number;
  memory_kb: number;
  numeric_columns: string[];
  columns_meta: ColumnMeta[];
  missing_by_column: Array<{ column: string; missing: number }>;
  correlation: Array<Record<string, string | number | null>>;
  preview_rows: Array<Record<string, string | number | boolean | null>>;
  offset: number;
  limit: number;
}

export interface DatasetHistory {
  versions: Array<{
    id: string;
    version_num: number;
    rows: number;
    columns: number;
    quality_score: number | null;
    created_at: string | null;
  }>;
  steps: Array<{
    id: string;
    version_id: string;
    operation: string;
    summary: string;
    affected_rows: number;
    affected_cols: string[];
    applied_at: string | null;
  }>;
}

export interface MLRun {
  id: string;
  workspace_id: string;
  document_id: string;
  task_type: "classification" | "regression" | "clustering";
  algorithm: string;
  target_col: string | null;
  feature_cols: string[];
  params: Record<string, unknown>;
  metrics: Record<string, unknown>;
  artifacts: {
    feature_importances?: Array<{ feature: string; importance: number }>;
    feature_cols?: string[];
  };
  created_at: string | null;
}

export interface ResearchPaper {
  id: string;
  title: string;
  authors: string[];
  year: number;
  venue: string;
  doi: string;
  category: string;
  abstract: string;
  url: string;
  pdf_available: boolean;
  verimind_modules: string[];
}

export interface ResearchCatalogResponse {
  paper_count: number;
  downloaded_count: number;
  filtered_count?: number;
  categories: Array<{ name: string; count: number }>;
  papers: ResearchPaper[];
}

export interface NotebookEntry {
  filename: string;
  title: string;
  cell_count: number;
  code_cells: number;
  markdown_cells: number;
  executed_outputs: number;
  output_preview: string[];
  status: string;
  note: string;
}

export interface QueryLogItem {
  id: string;
  mode: string;
  query_text: string;
  method?: string;
  provider: string;
  hit_count: number;
  status: string;
  latency_ms: number;
  created_at: string | null;
}

export interface ReportSummary {
  workspace: Workspace;
  totals: {
    documents: number;
    chunks: number;
    characters: number;
    queries: number;
    cleaning_steps: number;
    ml_runs: number;
    avg_latency_ms: number;
  };
  documents_by_type: Array<{ type: string; count: number }>;
  queries_by_mode: Array<{ mode: string; count: number }>;
  verification_statuses: Array<{ status: string; count: number }>;
  recent_queries: QueryLogItem[];
  recent_ml_runs: MLRun[];
}
