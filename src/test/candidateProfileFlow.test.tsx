import { beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import Profile from "@/pages/Profile";
import ResumeBuilder from "@/pages/ResumeBuilder";
import { api, type CandidateProfileRecord } from "@/lib/api";

const mockAuthState = {
  user: { uid: "u-priya", email: "priya@example.com", displayName: "Priya Sharma" },
  profile: {
    id: "db-priya",
    firebase_uid: "u-priya",
    email: "priya@example.com",
    full_name: "Priya Sharma",
    role: "user",
    is_active: true,
    resume_count: 1,
    created_at: "2026-12-03T00:00:00Z",
    updated_at: "2026-12-03T00:00:00Z",
  },
  loading: false,
  updateProfile: vi.fn().mockResolvedValue({}),
  updatePassword: vi.fn().mockResolvedValue({}),
  signOut: vi.fn(),
};

vi.mock("@/context/AuthContext", () => ({
  useAuth: () => mockAuthState,
}));

vi.mock("@/lib/api", () => ({
  api: {
    listResumes: vi.fn().mockResolvedValue([]),
    getCandidateProfile: vi.fn(),
    updateCandidateProfile: vi.fn(),
    extractCandidateProfile: vi.fn(),
    extractPortfolio: vi.fn(),
    atsEvaluate: vi.fn().mockResolvedValue(null),
    atsHistory: vi.fn().mockResolvedValue([]),
  },
}));

const baseProfile: CandidateProfileRecord = {
  id: "cp-1",
  user_id: "db-priya",
  full_name: "Priya Sharma",
  headline: "Backend Engineer",
  email: "priya@example.com",
  phone: "",
  location: "Bengaluru, India",
  summary: "",
  skills: ["Python", "FastAPI"],
  experience: [],
  education: [],
  projects: [{ name: "ledger-api", tech: "Python, FastAPI", desc: "Distributed ledger API" }],
  certifications: [],
  achievements: [],
  languages: [],
  links: {
    linkedin: "",
    github: "https://github.com/priya-dev",
    portfolio: "",
    website: "",
  },
  field_sources: { full_name: "user", skills: "extracted", projects: "extracted" },
  extraction_sources: [],
  missing_fields: [
    { field: "phone", label: "Phone Number", reason: "Needed for recruiter outreach", required_for_ats: false },
  ],
  warnings: [],
  created_at: "2026-12-03T00:00:00Z",
  updated_at: "2026-12-03T00:00:00Z",
};

describe("Centralized Candidate Profile & Sample-Free Builder Flow", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    vi.mocked(api.listResumes).mockResolvedValue([]);
    vi.mocked(api.atsEvaluate).mockResolvedValue(null as never);
    vi.mocked(api.atsHistory).mockResolvedValue([]);
  });

  it("loads Candidate Profile in Profile page, shows provenance & missing prompts, and extracts non-destructively", async () => {
    vi.mocked(api.getCandidateProfile).mockResolvedValue(baseProfile);
    vi.mocked(api.extractCandidateProfile).mockResolvedValueOnce({
      ...baseProfile,
      skills: ["Python", "FastAPI", "PostgreSQL"],
    });

    render(
      <MemoryRouter initialEntries={["/profile"]}>
        <Profile />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByDisplayValue("Backend Engineer")).toBeInTheDocument();
    });

    expect(screen.getByText(/Missing Profile Details/i)).toBeInTheDocument();
    expect(screen.getAllByText("Phone Number").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText("skills: extracted")).toBeInTheDocument();

    const extractBtn = screen.getByRole("button", { name: /Extract & Merge from Links/i });
    fireEvent.click(extractBtn);

    await waitFor(() => {
      expect(api.extractCandidateProfile).toHaveBeenCalledWith(
        expect.objectContaining({
          github: "https://github.com/priya-dev",
          overwrite_existing: false,
        }),
      );
    });
    expect(screen.getByDisplayValue(/PostgreSQL/i)).toBeInTheDocument();
  });

  it("initializes ResumeBuilder without John Doe and safely merges real GitHub extraction", async () => {
    vi.mocked(api.getCandidateProfile).mockResolvedValue({
      ...baseProfile,
      skills: [],
      projects: [],
      links: { linkedin: "", github: "", portfolio: "", website: "" },
    });

    vi.mocked(api.extractPortfolio).mockResolvedValueOnce({
      success: true,
      sources: [
        {
          url: "https://github.com/torvalds",
          platform: "github",
          status: "extracted",
          message: "Extracted GitHub profile @torvalds (8 repos, 4 languages).",
          items_found: 8,
        },
      ],
      extracted: {
        name: "Linus Torvalds",
        headline: "Kernel Architect",
        location: "Portland, OR",
        skills: ["C", "Linux", "Git"],
        experience: [],
        projects: [{ name: "linux", tech: "C", desc: "Linux kernel source tree" }],
        education: [],
        discovered_links: { github: "https://github.com/torvalds" },
        github_stats: {
          username: "torvalds",
          public_repos: 8,
          followers: 220000,
          recent_public_events: 15,
          push_events: 10,
          pr_events: 2,
          languages: { C: 50000 },
        },
        missing_fields: ["Phone number missing"],
      },
      ai_refined: false,
      warnings: [],
      errors: [],
      duplicates_removed: 0,
    });

    render(
      <MemoryRouter initialEntries={["/builder"]}>
        <ResumeBuilder />
      </MemoryRouter>,
    );

    // Must never seed hardcoded John Doe data
    await waitFor(() => {
      expect(screen.getByDisplayValue("Priya Sharma")).toBeInTheDocument();
    });
    expect(screen.queryByDisplayValue("John Doe")).not.toBeInTheDocument();
    expect(screen.queryByText(/Sample Profile Active/i)).not.toBeInTheDocument();

    const githubInput = screen.getByPlaceholderText("GitHub URL");
    fireEvent.change(githubInput, { target: { value: "https://github.com/torvalds" } });

    const extractBtn = screen.getByRole("button", { name: /Extract from Portfolio & Links/i });
    fireEvent.click(extractBtn);

    await waitFor(() => {
      expect(screen.getByText(/@torvalds: 8 public repos/i)).toBeInTheDocument();
    });

    // Preserves manual user name ("Priya Sharma") while adding extracted skills/projects
    expect(screen.getByDisplayValue("Priya Sharma")).toBeInTheDocument();
    expect(screen.getByDisplayValue("C, Linux, Git")).toBeInTheDocument();
    expect(screen.getByDisplayValue("Backend Engineer")).toBeInTheDocument();
    expect(screen.getByText(/Still needed from you:/i)).toBeInTheDocument();
  });
});
