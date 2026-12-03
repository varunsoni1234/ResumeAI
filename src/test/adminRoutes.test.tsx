import { describe, expect, it, vi, beforeEach } from "vitest";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AdminProtectedRoute } from "@/components/RouteGuards";
import AdminLogin from "@/pages/AdminLogin";
import AdminDashboard from "@/pages/AdminDashboard";
import { adminApi } from "@/lib/adminApi";

const mockSignInAdmin = vi.fn();
const mockSignOutAdmin = vi.fn();
const mockRefreshAdmin = vi.fn();

const mockAdminState: {
  admin: null | {
    id: string;
    login_id: string;
    display_name: string;
    role: string;
    is_active: boolean;
    must_change_password: boolean;
    last_login_at: string | null;
    created_at: string;
  };
  loading: boolean;
} = {
  admin: null,
  loading: false,
};

vi.mock("@/context/AuthContext", () => ({
  useAuth: () => ({
    user: { uid: "regular-firebase-user", email: "user@example.com" },
    loading: false,
  }),
}));

vi.mock("@/context/AdminAuthContext", () => ({
  useAdminAuth: () => ({
    admin: mockAdminState.admin,
    loading: mockAdminState.loading,
    signInAdmin: mockSignInAdmin,
    signOutAdmin: mockSignOutAdmin,
    refreshAdmin: mockRefreshAdmin,
  }),
}));

vi.mock("@/components/ThemeToggle", () => ({
  default: () => <div data-testid="theme-toggle" />,
}));

vi.mock("@/lib/adminApi", () => ({
  adminApi: {
    overview: vi.fn(),
    listUsers: vi.fn(),
    listResumes: vi.fn(),
    listAtsActivity: vi.fn(),
    listContacts: vi.fn(),
    changePassword: vi.fn(),
    updateUserStatus: vi.fn(),
    deleteResume: vi.fn(),
  },
}));

if (typeof globalThis.ResizeObserver === "undefined") {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
}

describe("Admin Dashboard separation and security", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAdminState.admin = null;
    mockAdminState.loading = false;
  });

  it("blocks logged-in regular Firebase users from accessing /admin and redirects to /admin/login", () => {
    render(
      <MemoryRouter initialEntries={["/admin"]}>
        <Routes>
          <Route element={<AdminProtectedRoute />}>
            <Route path="/admin" element={<div>SECRET ADMIN CONTENT</div>} />
          </Route>
          <Route path="/admin/login" element={<AdminLogin />} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.queryByText("SECRET ADMIN CONTENT")).not.toBeInTheDocument();
    expect(screen.getByText("Admin Console")).toBeInTheDocument();
  });

  it("submits credentials on AdminLogin without any prefilled credentials", async () => {
    mockSignInAdmin.mockResolvedValueOnce({
      id: "a1",
      login_id: "admin",
      display_name: "Platform Administrator",
      role: "admin",
      is_active: true,
      must_change_password: true,
      last_login_at: null,
      created_at: "2026-12-03T00:00:00Z",
    });

    render(
      <MemoryRouter>
        <AdminLogin />
      </MemoryRouter>
    );

    const idInput = screen.getByLabelText(/Admin Login ID/i) as HTMLInputElement;
    const pwInput = screen.getByLabelText("Password") as HTMLInputElement;
    expect(idInput.value).toBe("");
    expect(pwInput.value).toBe("");

    fireEvent.change(idInput, { target: { value: "admin" } });
    fireEvent.change(pwInput, { target: { value: "TestPass#1" } });
    fireEvent.click(screen.getByRole("button", { name: /Sign In to Admin Dashboard/i }));

    await waitFor(() => {
      expect(mockSignInAdmin).toHaveBeenCalledWith("admin", "TestPass#1");
    });
  });

  it("renders AdminDashboard overview stats and default-password warning cleanly", async () => {
    mockAdminState.admin = {
      id: "a1",
      login_id: "admin",
      display_name: "Platform Administrator",
      role: "admin",
      is_active: true,
      must_change_password: true,
      last_login_at: null,
      created_at: "2026-12-03T00:00:00Z",
    };

    vi.mocked(adminApi.overview).mockResolvedValueOnce({
      total_users: 42,
      active_users: 40,
      suspended_users: 2,
      total_resumes: 85,
      total_ats_evaluations: 120,
      average_ats_score: 79.5,
      total_contacts: 6,
      template_distribution: [{ theme: "classic", count: 30 }],
      ats_mode_distribution: [{ mode: "jd_matched", count: 90 }],
      recent_signups: [],
      recent_ats: [],
    });

    render(
      <MemoryRouter>
        <AdminDashboard />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("42")).toBeInTheDocument();
    });
    expect(screen.getByText("85")).toBeInTheDocument();
    expect(screen.getByText("120")).toBeInTheDocument();
    expect(screen.getByText(/Default Initial Password Active/i)).toBeInTheDocument();
  });
});
