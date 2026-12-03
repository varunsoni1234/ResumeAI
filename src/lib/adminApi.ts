const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000/api/v1").replace(/\/+$/, "");
const ADMIN_TOKEN_KEY = "resumeai_admin_token";
const ADMIN_TIMEOUT_MS = 20000;

export interface AdminProfile {
  id: string;
  login_id: string;
  display_name: string;
  role: string;
  is_active: boolean;
  must_change_password: boolean;
  last_login_at: string | null;
  created_at: string;
}

export interface AdminLoginResponse {
  access_token: string;
  token_type: "bearer";
  expires_in: number;
  admin: AdminProfile;
}

export interface AdminUserItem {
  id: string;
  email: string;
  full_name: string | null;
  auth_provider: string | null;
  role: string;
  app_theme: string;
  is_active: boolean;
  resume_count: number;
  ats_count: number;
  created_at: string;
}

export interface AdminUsersPage {
  items: AdminUserItem[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export interface AdminResumeItem {
  id: string;
  title: string;
  theme: string;
  target_role: string | null;
  last_ats_score: number | null;
  owner_id: string;
  owner_email: string;
  owner_name: string | null;
  created_at: string;
  updated_at: string;
}

export interface AdminResumesPage {
  items: AdminResumeItem[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export interface AdminAtsActivityItem {
  id: string;
  target_role: string | null;
  overall_score: number;
  mode: string;
  tfidf_cosine_similarity: number | null;
  user_email: string;
  resume_title: string | null;
  created_at: string;
}

export interface AdminAtsActivityPage {
  items: AdminAtsActivityItem[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
  score_bands: Record<string, number>;
}

export interface AdminContactItem {
  id: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  created_at: string;
}

export interface AdminContactsPage {
  items: AdminContactItem[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export interface AdminOverviewResponse {
  total_users: number;
  active_users: number;
  suspended_users: number;
  total_resumes: number;
  total_ats_evaluations: number;
  average_ats_score: number | null;
  total_contacts: number;
  template_distribution: { theme: string; count: number }[];
  ats_mode_distribution: { mode: string; count: number }[];
  recent_signups: AdminUserItem[];
  recent_ats: AdminAtsActivityItem[];
}

export class AdminApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "AdminApiError";
    this.status = status;
  }
}

export function getStoredAdminToken(): string | null {
  try {
    return window.sessionStorage.getItem(ADMIN_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredAdminToken(token: string | null): void {
  try {
    if (token) {
      window.sessionStorage.setItem(ADMIN_TOKEN_KEY, token);
    } else {
      window.sessionStorage.removeItem(ADMIN_TOKEN_KEY);
    }
  } catch {
    // Ignore storage unavailability
  }
}

async function adminRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredAdminToken();
  const headers = new Headers(options.headers);
  if (!headers.has("Content-Type") && options.body) {
    headers.set("Content-Type", "application/json");
  }
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), ADMIN_TIMEOUT_MS);

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers,
      signal: options.signal ?? controller.signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw new AdminApiError("Admin API request timed out. Ensure FastAPI is running on port 8000.", 504);
    }
    throw err;
  } finally {
    window.clearTimeout(timer);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const contentType = response.headers.get("content-type") || "";
  const payload = contentType.includes("application/json") ? await response.json() : await response.text();

  if (!response.ok) {
    const detail =
      typeof payload === "object" && payload !== null && "detail" in payload
        ? String((payload as { detail: unknown }).detail)
        : `Admin request failed with status ${response.status}`;
    if (response.status === 401 && path !== "/admin/auth/login") {
      setStoredAdminToken(null);
    }
    throw new AdminApiError(detail, response.status);
  }

  return payload as T;
}

export const adminApi = {
  login: (login_id: string, password: string) =>
    adminRequest<AdminLoginResponse>("/admin/auth/login", {
      method: "POST",
      body: JSON.stringify({ login_id, password }),
    }),
  me: () => adminRequest<AdminProfile>("/admin/auth/me"),
  changePassword: (current_password: string, new_password: string) =>
    adminRequest<AdminProfile>("/admin/auth/change-password", {
      method: "POST",
      body: JSON.stringify({ current_password, new_password }),
    }),
  overview: () => adminRequest<AdminOverviewResponse>("/admin/overview"),
  listUsers: (params: { q?: string; status?: string; page?: number; page_size?: number }) => {
    const qs = new URLSearchParams();
    if (params.q) qs.set("q", params.q);
    if (params.status) qs.set("status", params.status);
    qs.set("page", String(params.page || 1));
    qs.set("page_size", String(params.page_size || 10));
    return adminRequest<AdminUsersPage>(`/admin/users?${qs.toString()}`);
  },
  updateUserStatus: (userId: string, is_active: boolean) =>
    adminRequest<AdminUserItem>(`/admin/users/${encodeURIComponent(userId)}/status`, {
      method: "PATCH",
      body: JSON.stringify({ is_active }),
    }),
  listResumes: (params: { q?: string; theme?: string; page?: number; page_size?: number }) => {
    const qs = new URLSearchParams();
    if (params.q) qs.set("q", params.q);
    if (params.theme) qs.set("theme", params.theme);
    qs.set("page", String(params.page || 1));
    qs.set("page_size", String(params.page_size || 10));
    return adminRequest<AdminResumesPage>(`/admin/resumes?${qs.toString()}`);
  },
  deleteResume: (resumeId: string) =>
    adminRequest<void>(`/admin/resumes/${encodeURIComponent(resumeId)}`, {
      method: "DELETE",
    }),
  listAtsActivity: (params: { q?: string; mode?: string; page?: number; page_size?: number }) => {
    const qs = new URLSearchParams();
    if (params.q) qs.set("q", params.q);
    if (params.mode) qs.set("mode", params.mode);
    qs.set("page", String(params.page || 1));
    qs.set("page_size", String(params.page_size || 10));
    return adminRequest<AdminAtsActivityPage>(`/admin/ats-activity?${qs.toString()}`);
  },
  listContacts: (params: { q?: string; page?: number; page_size?: number }) => {
    const qs = new URLSearchParams();
    if (params.q) qs.set("q", params.q);
    qs.set("page", String(params.page || 1));
    qs.set("page_size", String(params.page_size || 10));
    return adminRequest<AdminContactsPage>(`/admin/contacts?${qs.toString()}`);
  },
};
