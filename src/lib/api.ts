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

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

const REQUEST_TIMEOUT_MS = 6000;

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const currentUser = auth?.currentUser;
  const token = currentUser ? await currentUser.getIdToken() : null;

  const headers = new Headers(options.headers);
  if (!headers.has("Content-Type") && options.body) {
    headers.set("Content-Type", "application/json");
  }
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers,
      signal: options.signal ?? controller.signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw new ApiError("Backend server timed out. Ensure FastAPI is running on port 8000.", 504);
    }
    throw err;
  } finally {
    window.clearTimeout(timer);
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
};
