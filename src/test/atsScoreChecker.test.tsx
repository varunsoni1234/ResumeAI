import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { AtsScoreChecker } from "@/features/resume-builder/AtsScoreChecker";
import { defaultResumeData } from "@/features/resume-builder/data";
import { api } from "@/lib/api";

vi.mock("@/context/AuthContext", () => ({
  useAuth: () => ({
    user: { uid: "test-user", email: "user@example.com" },
    loading: false,
  }),
}));

vi.mock("@/lib/api", () => ({
  api: {
    atsEvaluate: vi.fn(),
    atsHistory: vi.fn(),
  },
}));

describe("AtsScoreChecker ML UI", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders explainable category scores, keywords, warnings, and recommendations", async () => {
    vi.mocked(api.atsEvaluate).mockResolvedValueOnce({
      overall_score: 84,
      readiness_band: "Strong",
      mode: "jd_matched",
      target_role_used: "Senior Software Engineer",
      tfidf_cosine_similarity: 0.42,
      categories: [
        {
          key: "keyword_matching",
          label: "Keyword Matching",
          score: 17,
          max_score: 20,
          percentage: 85,
          explanation: "Matched 8 of 9 unique target keywords.",
          tips: [],
        },
      ],
      matched_keywords: ["Python", "FastAPI"],
      missing_keywords: ["Kubernetes"],
      stuffed_keywords: [],
      warnings: ["Excessive repetition check clean note."],
      recommendations: [
        {
          category: "keyword_matching",
          priority: "medium",
          title: "Add missing cloud skills",
          detail: "Include Kubernetes if applicable.",
        },
      ],
      stats: {
        word_count: 340,
        action_verb_count: 6,
        quantified_metrics_count: 4,
      },
      weights_used: { keyword_matching: 20 },
      methodology_note: "ATS Readiness Indicator based on TF-IDF cosine similarity.",
    });
    vi.mocked(api.atsHistory).mockResolvedValueOnce([]);

    render(<AtsScoreChecker data={defaultResumeData} onUpdateField={vi.fn()} />);

    await waitFor(() => {
      expect(screen.getByText("84")).toBeInTheDocument();
    });

    expect(screen.getByText("Strong Readiness")).toBeInTheDocument();
    expect(screen.getByText("Keyword Matching")).toBeInTheDocument();
    expect(screen.getByText("Python")).toBeInTheDocument();
    expect(screen.getByText("Kubernetes")).toBeInTheDocument();
    expect(screen.getByText("Add missing cloud skills")).toBeInTheDocument();
    expect(screen.getByText(/ATS Readiness Indicator based on TF-IDF cosine similarity/i)).toBeInTheDocument();
    expect(screen.getByText("0.42")).toBeInTheDocument();
  });
});
