import { describe, it, expect, vi, beforeEach } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { render, screen, waitFor } from "@testing-library/react";
import Navbar from "@/components/Navbar";
import Dashboard from "@/pages/Dashboard";
import { api } from "@/lib/api";

const mockUseAuth = vi.fn();

vi.mock("@/context/AuthContext", () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock("@/components/ThemeToggle", () => ({
  default: () => <div data-testid="theme-toggle" />,
}));

vi.mock("@/lib/api", () => ({
  api: {
    listResumes: vi.fn(),
    createResume: vi.fn(),
    duplicateResume: vi.fn(),
    updateResume: vi.fn(),
    deleteResume: vi.fn(),
  },
}));

describe("Inactive user Dashboard & Navbar restrictions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseAuth.mockReturnValue({
      user: { uid: "u-1", email: "user@example.com", displayName: "Demo User" },
      profile: {
        id: "db-u1",
        firebase_uid: "u-1",
        email: "user@example.com",
        full_name: "Demo User",
        role: "user",
        is_active: false,
        created_at: "2026-12-03T00:00:00Z",
        updated_at: "2026-12-03T00:00:00Z",
      },
      loading: false,
      profileLoading: false,
      backendSynced: true,
      refreshProfile: vi.fn(),
      signOut: vi.fn(),
    });
  });

  it("hides non-dashboard links and creation CTAs in Navbar for inactive users", () => {
    render(
      <MemoryRouter initialEntries={["/dashboard"]}>
        <Navbar />
      </MemoryRouter>,
    );

    expect(screen.getByRole("link", { name: /Dashboard/i })).toBeInTheDocument();
    expect(screen.getByText(/Account Inactive/i)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Themes/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Builder/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Contact/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /New Resume/i })).not.toBeInTheDocument();
  });

  it("renders Dashboard in read-only mode and disables resume creation/editing for inactive users", async () => {
    vi.mocked(api.listResumes).mockResolvedValueOnce([
      {
        id: "res-1",
        user_id: "db-u1",
        title: "Existing Resume",
        theme: "classic",
        data: {} as never,
        styling: {},
        is_public: false,
        created_at: "2026-12-03T00:00:00Z",
        updated_at: "2026-12-03T00:00:00Z",
      },
    ]);

    render(
      <MemoryRouter initialEntries={["/dashboard"]}>
        <Dashboard />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText("Existing Resume")).toBeInTheDocument();
    });

    expect(screen.getByText(/Account Inactive — Read-Only Dashboard Access/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Create New Resume/i })).toBeDisabled();
    expect(screen.getByRole("button", { name: /Browse Themes/i })).toBeDisabled();
    expect(screen.getByRole("button", { name: /Read Only/i })).toBeDisabled();
  });
});
