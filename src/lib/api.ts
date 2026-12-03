import { auth } from "@/lib/firebase";
import type { ResumeData, ResumeTheme } from "@/features/resume-builder/types";

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || "http://localhost:8000/api/v1").replace(/\/+$/, "");

export type AppThemeId =
  | "light"
  | "dark"
  | "midnight-sapphire"
  | "emerald-noir"
  | "royal-amethyst"
  | "warm-ivory";

export interface BackendUser {
  id: string;
  firebase_uid: string | null;
  email: string;
  full_name: string | null;
  avatar_url: string | null;
  auth_provider: string | null;
  role: string;
  app_theme?: AppThemeId;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  resume_count?: number | null;
}

export interface ResumeStyling {
  customAccent?: string;
  customTextColor?: string;
  customBorderColor?: string;
  customFontSize?: number;
  customFontFamily?: string;
}

export interface ResumeRecord {
  id: string;
  user_id: string;
  title: string;
  theme: ResumeTheme;
  data: ResumeData;
  styling: ResumeStyling;
  target_role?: string | null;
  last_ats_score?: number | null;
  is_public: boolean;
  created_at: string;
  updated_at: string;
}

export interface CreateResumePayload {
  title?: string;
  theme?: ResumeTheme;
  data: ResumeData;
  styling?: ResumeStyling;
  target_role?: string | null;
  last_ats_score?: number | null;
  is_public?: boolean;
}

export interface UpdateResumePayload {
  title?: string;
  theme?: ResumeTheme;
  data?: ResumeData;
  styling?: ResumeStyling;
  target_role?: string | null;
  last_ats_score?: number | null;
  is_public?: boolean;
}

export interface ContactPayload {
  name: string;
  email: string;
  subject: string;
  message: string;
}

export interface AiMetaResponse {
  source: "gemini" | "fallback";
  model_used?: string | null;
  fallback_reason?: string | null;
  warnings: string[];
}

export interface AiStatusResponse {
  gemini_configured: boolean;
  primary_model: string;
  fallback_models: string[];
}

export interface EnhanceBulletPayload {
  text: string;
  role?: string;
  target_role?: string;
  job_description?: string;
  context_type?: "experience" | "project";
}

export interface EnhanceBulletResponse extends AiMetaResponse {
  enhanced_text: string;
  improvements_made: string[];
}

export interface GenerateSummaryPayload {
  target_role: string;
  skills?: string;
  experience_highlights?: string[];
  years_experience?: number;
  job_description?: string;
}

export interface GenerateSummaryResponse extends AiMetaResponse {
  options: string[];
}

export interface AnalyzeJdPayload {
  job_description: string;
  target_role?: string;
}

export interface AnalyzeJdResponse extends AiMetaResponse {
  target_role: string;
  seniority_level: string;
  required_skills: string[];
  preferred_skills: string[];
  core_responsibilities: string[];
  key_themes: string[];
  tailoring_tips: string[];
}

export interface ImprovementSuggestion {
  section: string;
  priority: "high" | "medium" | "low";
  issue: string;
  suggestion: string;
  example_rewrite?: string | null;
}

export interface ImproveResumePayload {
  resume_data: Record<string, unknown>;
  target_role?: string;
  job_description?: string;
}

export interface ImproveResumeResponse extends AiMetaResponse {
  overall_assessment: string;
  suggestions: ImprovementSuggestion[];
  priority_keywords: string[];
}

export interface RewriteResumePayload {
  resume_data: Record<string, unknown>;
  target_role?: string;
  job_description?: string;
}

export interface ExperienceRewrite {
  index: number;
  role: string;
  company: string;
  rewritten_desc: string;
}

export interface ProjectRewrite {
  index: number;
  name: string;
  rewritten_desc: string;
}

export interface RewriteResumeResponse extends AiMetaResponse {
  summary: string;
  skills: string;
  experience_rewrites: ExperienceRewrite[];
  project_rewrites: ProjectRewrite[];
  notes: string[];
}

export interface AtsWeightsConfig {
  keyword_matching: number;
  jd_relevance: number;
  skills: number;
  experience: number;
  education: number;
  structure_readability: number;
}

export interface AtsCategoryScore {
  key: string;
  label: string;
  score: number;
  max_score: number;
  percentage: number;
  explanation: string;
  tips: string[];
}

export interface AtsRecommendation {
  category: string;
  priority: "high" | "medium" | "low";
  title: string;
  detail: string;
}

export interface AtsEvaluatePayload {
  resume_id?: string | null;
  resume_data: Record<string, unknown>;
  target_role?: string | null;
  job_description?: string | null;
  weights?: AtsWeightsConfig;
  save_history?: boolean;
}

export interface AtsEvaluateResponse {
  evaluation_id?: string | null;
  overall_score: number;
  general_quality_score?: number;
  parsing_compatibility_score?: number;
  job_match_score?: number | null;
  readiness_band: "Excellent" | "Strong" | "Moderate" | "Needs Work";
  mode: "jd_matched" | "role_baseline";
  target_role_used: string;
  tfidf_cosine_similarity: number;
  semantic_embedding_similarity?: number;
  categories: AtsCategoryScore[];
  matched_keywords: string[];
  missing_keywords: string[];
  required_skills_matched?: string[];
  required_skills_missing?: string[];
  preferred_skills_matched?: string[];
  preferred_skills_missing?: string[];
  stuffed_keywords: string[];
  formatting_issues?: string[];
  extracted_entities?: Record<string, string[]>;
  jd_analysis?: {
    required_skills?: string[];
    preferred_skills?: string[];
    experience_requirements?: string[];
    education_requirements?: string[];
    responsibilities?: string[];
  };
  ml_assessment?: {
    mode?: string;
    predicted_score?: number | null;
    predicted_tier?: string | null;
    tier_probabilities?: Record<string, number>;
    cv_accuracy_mean?: number;
    holdout_accuracy?: number;
    holdout_f1_macro?: number;
    holdout_mae?: number;
    dataset_name?: string;
    dataset_disclosure?: string;
  };
  warnings: string[];
  recommendations: AtsRecommendation[];
  stats: Record<string, number>;
  weights_used: Record<string, number>;
  methodology_note: string;
  created_at?: string | null;
}

export interface AtsParseResumeResponse {
  filename: string;
  file_type: "pdf" | "docx";
  page_count: number;
  word_count: number;
  parsing_compatibility_score: number;
  detected_sections: string[];
  formatting_issues: string[];
  parsed_resume: Record<string, unknown>;
  raw_text_preview: string;
  ats_evaluation?: AtsEvaluateResponse | null;
}

export interface AtsHistoryItem {
  id: string;
  resume_id?: string | null;
  target_role?: string | null;
  overall_score: number;
  mode: string;
  tfidf_cosine_similarity?: number | null;
  matched_count: number;
  missing_count: number;
  created_at: string;
}

export interface PortfolioExtractPayload {
  github?: string;
  linkedin?: string;
  portfolio?: string;
  website?: string;
  pasted_text?: string;
  use_ai_refinement?: boolean;
}

export interface ExtractedSourceStatus {
  url: string;
  platform: "github" | "linkedin" | "portfolio" | "website" | "pasted_text";
  status: "extracted" | "partial" | "inaccessible" | "permitted_only";
  message: string;
  items_found: number;
}

export interface GitHubContributionSummary {
  username: string;
  public_repos: number;
  followers: number;
  recent_public_events: number;
  push_events: number;
  pr_events: number;
  top_languages: Record<string, number>;
  rate_limit_remaining?: number | null;
}

export interface PortfolioExtractResponse {
  sources: ExtractedSourceStatus[];
  extracted: {
    name?: string | null;
    username?: string | null;
    headline?: string | null;
    email?: string | null;
    location?: string | null;
    summary?: string | null;
    skills: string[];
    experience: { company: string; role: string; period: string; desc: string }[];
    projects: {
      name: string;
      tech: string;
      desc: string;
      url?: string;
      stars?: number;
      languages?: string[];
      readme_summary?: string;
    }[];
    education: { school: string; degree: string; year: string }[];
    achievements?: { title: string; issuer: string; year: string; desc: string }[];
    discovered_links: Record<string, string>;
    github_stats?: GitHubContributionSummary | null;
    missing_fields?: string[];
  };
  ai_refined: boolean;
  warnings: string[];
  errors?: string[];
  duplicates_removed?: number;
}

export interface MissingFieldPrompt {
  field: string;
  label: string;
  reason: string;
  required_for_ats: boolean;
}

export interface CandidateProfileRecord {
  id: string;
  user_id: string;
  full_name?: string | null;
  headline?: string | null;
  email?: string | null;
  phone?: string | null;
  location?: string | null;
  summary?: string | null;
  skills: string[];
  experience: { company: string; role: string; period: string; desc: string; source?: string }[];
  education: { school: string; degree: string; year: string; source?: string }[];
  projects: { name: string; tech: string; desc: string; url?: string; source?: string }[];
  certifications: { name: string; issuer: string; year: string; source?: string }[];
  achievements: { title: string; issuer: string; year: string; desc: string; source?: string }[];
  languages: { language: string; proficiency: string; source?: string }[];
  links: { linkedin: string; github: string; portfolio: string; website: string };
  field_sources: Record<string, string>;
  extraction_sources: ExtractedSourceStatus[];
  missing_fields: MissingFieldPrompt[];
  warnings: string[];
  created_at: string;
  updated_at: string;
}

export interface CandidateProfileUpdatePayload {
  full_name?: string | null;
  headline?: string | null;
  email?: string | null;
  phone?: string | null;
  location?: string | null;
  summary?: string | null;
  skills?: string[];
  experience?: CandidateProfileRecord["experience"];
  education?: CandidateProfileRecord["education"];
  projects?: CandidateProfileRecord["projects"];
  certifications?: CandidateProfileRecord["certifications"];
  achievements?: CandidateProfileRecord["achievements"];
  languages?: CandidateProfileRecord["languages"];
  links?: CandidateProfileRecord["links"];
}

export interface CandidateProfileExtractPayload extends PortfolioExtractPayload {
  overwrite_existing?: boolean;
}

export interface ResumeGeneratePayload {
  target_role: string;
  job_description?: string;
  resume_data: Record<string, unknown>;
  github?: string;
  linkedin?: string;
  portfolio?: string;
  website?: string;
  pasted_text?: string;
  resume_type?: "job_specific" | "fresher" | "experienced" | "internship" | "general";
  tone?: "technical" | "executive" | "fresher" | "academic";
  include_portfolio_extraction?: boolean;
  run_ats_check?: boolean;
}

export interface ResumeGenerateResponse {
  generated_resume: ResumeData;
  headline?: string;
  recommended_theme: ResumeTheme;
  tailoring_highlights: string[];
  extraction_sources: ExtractedSourceStatus[];
  ats_evaluation?: AtsEvaluateResponse | null;
  field_provenance?: Record<string, string>;
  missing_info_prompts?: string[];
  source: "gemini" | "fallback";
  model_used?: string | null;
  warnings: string[];
}

export interface ResumeExportPayload {
  title: string;
  theme: ResumeTheme;
  data: ResumeData;
  styling?: ResumeStyling;
}

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

const REQUEST_TIMEOUT_MS = 20000;
const AI_REQUEST_TIMEOUT_MS = 32000;

type RequestOptions = RequestInit & { timeoutMs?: number };

async function executeFetchWithTimeout(
  url: string,
  fetchOptions: RequestInit,
  headers: Headers,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetch(url, {
      ...fetchOptions,
      headers,
      signal: fetchOptions.signal ?? controller.signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw new ApiError("Backend server timed out. Ensure FastAPI is running on port 8000.", 504);
    }
    throw err;
  } finally {
    window.clearTimeout(timer);
  }
}

function notifyIfAccountInactive(status: number, detail: string) {
  if (
    status === 403 &&
    detail.toLowerCase().includes("inactive") &&
    typeof window !== "undefined"
  ) {
    window.dispatchEvent(new CustomEvent("resumeai:account-inactive"));
  }
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { timeoutMs = REQUEST_TIMEOUT_MS, ...fetchOptions } = options;
  const currentUser = auth?.currentUser;
  const token = currentUser ? await currentUser.getIdToken() : null;

  const headers = new Headers(fetchOptions.headers);
  if (!headers.has("Content-Type") && fetchOptions.body) {
    headers.set("Content-Type", "application/json");
  }
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const url = `${API_BASE_URL}${path}`;
  const method = (fetchOptions.method || "GET").toUpperCase();

  let response: Response;
  try {
    response = await executeFetchWithTimeout(url, fetchOptions, headers, timeoutMs);
  } catch (firstErr) {
    // Automatically retry once on transient GET timeout/network wakeup
    const isTransient =
      (firstErr instanceof ApiError && firstErr.status === 504) ||
      firstErr instanceof TypeError;
    if (method === "GET" && isTransient && !fetchOptions.signal?.aborted) {
      await new Promise((resolve) => window.setTimeout(resolve, 400));
      response = await executeFetchWithTimeout(url, fetchOptions, headers, timeoutMs);
    } else {
      throw firstErr;
    }
  }

  if (response.status === 204) {
    return undefined as T;
  }

  let payload: unknown = null;
  const contentType = response.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    payload = await response.json();
  } else {
    payload = await response.text();
  }

  if (!response.ok) {
    const detail =
      typeof payload === "object" && payload !== null && "detail" in payload
        ? String((payload as { detail: unknown }).detail)
        : `Request failed with status ${response.status}`;
    notifyIfAccountInactive(response.status, detail);
    throw new ApiError(detail, response.status);
  }

  return payload as T;
}

async function requestBlob(path: string, payload: unknown, timeoutMs = 25000): Promise<Blob> {
  const currentUser = auth?.currentUser;
  const token = currentUser ? await currentUser.getIdToken() : null;
  const headers = new Headers({ "Content-Type": "application/json" });
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  const response = await executeFetchWithTimeout(
    `${API_BASE_URL}${path}`,
    { method: "POST", body: JSON.stringify(payload) },
    headers,
    timeoutMs
  );
  if (!response.ok) {
    let detail = `Export failed with status ${response.status}`;
    try {
      const json = await response.json();
      if (json && typeof json === "object" && "detail" in json) {
        detail = String(json.detail);
      }
    } catch {
      // ignore non-json body
    }
    notifyIfAccountInactive(response.status, detail);
    throw new ApiError(detail, response.status);
  }
  return response.blob();
}

async function requestMultipart<T>(path: string, formData: FormData, timeoutMs = 25000): Promise<T> {
  const currentUser = auth?.currentUser;
  const token = currentUser ? await currentUser.getIdToken() : null;
  const headers = new Headers();
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  const response = await executeFetchWithTimeout(
    `${API_BASE_URL}${path}`,
    { method: "POST", body: formData },
    headers,
    timeoutMs
  );
  const payload = (await response.json().catch(() => null)) as unknown;
  if (!response.ok) {
    const detail =
      typeof payload === "object" && payload !== null && "detail" in payload
        ? String((payload as { detail: unknown }).detail)
        : `Upload failed with status ${response.status}`;
    notifyIfAccountInactive(response.status, detail);
    throw new ApiError(detail, response.status);
  }
  return payload as T;
}

export const api = {
  health: () => request<{ status: string; service: string; database: string }>("/health"),
  fetchMe: () => request<BackendUser>("/auth/me"),
  updateProfile: (payload: { full_name?: string; avatar_url?: string; app_theme?: AppThemeId }) =>
    request<BackendUser>("/auth/profile", {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  listResumes: () => request<ResumeRecord[]>("/resumes"),
  getResume: (id: string) => request<ResumeRecord>(`/resumes/${encodeURIComponent(id)}`),
  createResume: (payload: CreateResumePayload) =>
    request<ResumeRecord>("/resumes", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateResume: (id: string, payload: UpdateResumePayload) =>
    request<ResumeRecord>(`/resumes/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  duplicateResume: (id: string) =>
    request<ResumeRecord>(`/resumes/${encodeURIComponent(id)}/duplicate`, {
      method: "POST",
    }),
  deleteResume: (id: string) =>
    request<void>(`/resumes/${encodeURIComponent(id)}`, {
      method: "DELETE",
    }),
  submitContact: (payload: ContactPayload) =>
    request<{ id: string; created_at: string }>("/contact", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  aiStatus: () => request<AiStatusResponse>("/ai/status"),
  enhanceBullet: (payload: EnhanceBulletPayload) =>
    request<EnhanceBulletResponse>("/ai/enhance-bullet", {
      method: "POST",
      body: JSON.stringify(payload),
      timeoutMs: AI_REQUEST_TIMEOUT_MS,
    }),
  generateSummary: (payload: GenerateSummaryPayload) =>
    request<GenerateSummaryResponse>("/ai/generate-summary", {
      method: "POST",
      body: JSON.stringify(payload),
      timeoutMs: AI_REQUEST_TIMEOUT_MS,
    }),
  analyzeJd: (payload: AnalyzeJdPayload) =>
    request<AnalyzeJdResponse>("/ai/analyze-jd", {
      method: "POST",
      body: JSON.stringify(payload),
      timeoutMs: AI_REQUEST_TIMEOUT_MS,
    }),
  improveResume: (payload: ImproveResumePayload) =>
    request<ImproveResumeResponse>("/ai/improve-resume", {
      method: "POST",
      body: JSON.stringify(payload),
      timeoutMs: AI_REQUEST_TIMEOUT_MS,
    }),
  rewriteResume: (payload: RewriteResumePayload) =>
    request<RewriteResumeResponse>("/ai/rewrite-resume", {
      method: "POST",
      body: JSON.stringify(payload),
      timeoutMs: AI_REQUEST_TIMEOUT_MS,
    }),
  atsWeights: () =>
    request<{ jd_matched: AtsWeightsConfig; role_baseline: AtsWeightsConfig }>("/ats/weights"),
  atsMlInfo: () => request<Record<string, unknown>>("/ats/ml-info"),
  atsEvaluate: (payload: AtsEvaluatePayload) =>
    request<AtsEvaluateResponse>("/ats/evaluate", {
      method: "POST",
      body: JSON.stringify(payload),
      timeoutMs: 15000,
    }),
  atsHistory: (resumeId?: string | null) =>
    request<AtsHistoryItem[]>(
      resumeId ? `/ats/history?resume_id=${encodeURIComponent(resumeId)}` : "/ats/history"
    ),
  parseResumeFile: (
    file: File,
    opts?: { target_role?: string; job_description?: string; run_ats_check?: boolean }
  ) => {
    const fd = new FormData();
    fd.append("file", file);
    if (opts?.target_role) fd.append("target_role", opts.target_role);
    if (opts?.job_description) fd.append("job_description", opts.job_description);
    fd.append("run_ats_check", String(opts?.run_ats_check ?? true));
    return requestMultipart<AtsParseResumeResponse>("/ats/parse-resume", fd);
  },
  getCandidateProfile: () => request<CandidateProfileRecord>("/profile/candidate"),
  updateCandidateProfile: (payload: CandidateProfileUpdatePayload) =>
    request<CandidateProfileRecord>("/profile/candidate", {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  extractCandidateProfile: (payload: CandidateProfileExtractPayload) =>
    request<CandidateProfileRecord>("/profile/candidate/extract", {
      method: "POST",
      body: JSON.stringify(payload),
      timeoutMs: 25000,
    }),
  extractPortfolio: (payload: PortfolioExtractPayload) =>
    request<PortfolioExtractResponse>("/portfolio/extract", {
      method: "POST",
      body: JSON.stringify(payload),
      timeoutMs: 25000,
    }),
  generateResume: (payload: ResumeGeneratePayload) =>
    request<ResumeGenerateResponse>("/resumes/generate", {
      method: "POST",
      body: JSON.stringify(payload),
      timeoutMs: 38000,
    }),
  exportPdfBlob: (payload: ResumeExportPayload) => requestBlob("/export/pdf", payload),
  exportDocxBlob: (payload: ResumeExportPayload) => requestBlob("/export/docx", payload),
};
