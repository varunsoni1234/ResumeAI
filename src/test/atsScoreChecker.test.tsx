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
    parseResumeFile: vi.fn(),
  },
}));

describe("AtsScoreChecker ML UI", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders explainable category scores, keywords, warnings, and recommendations", async () => {
    vi.mocked(api.atsEvaluate).mockResolvedValueOnce({
      overall_score: 84,
      general_quality_score: 86,
      parsing_compatibility_score: 96,
      job_match_score: 80,
      readiness_band: "Strong",
      mode: "jd_matched",
      target_role_used: "Senior Software Engineer",
      tfidf_cosine_similarity: 0.42,
      semantic_embedding_similarity: 0.58,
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
      required_skills_matched: ["Python"],
      required_skills_missing: ["Kubernetes"],
      formatting_issues: ["Consider concise bullet points under 3 lines."],
      extracted_entities: { technologies: ["Python", "FastAPI"], institutions: ["MIT"] },
      ml_assessment: {
        predicted_score: 82,
        predicted_tier: "strong",
        cv_accuracy_mean: 0.75,
        holdout_accuracy: 0.83,
        holdout_mae: 10.4,
        dataset_disclosure: "Evaluated against a 60-pair benchmark dataset.",
      },
      stuffed_keywords: [],
      warnings: ["Excessive repetition check clean note."],
      recommendations: [
        {
          category: "keyword_matching",
          priority: "medium",
          title: "Add missing cloud skills",
          detail: "Only include Kubernetes if you genuinely hold production experience.",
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
    expect(screen.getByText("86/100")).toBeInTheDocument();
    expect(screen.getByText("96/100")).toBeInTheDocument();
    expect(screen.getByText("80/100")).toBeInTheDocument();
    expect(screen.getByText("Keyword Matching")).toBeInTheDocument();
    expect(screen.getByText("Python")).toBeInTheDocument();
    expect(screen.getByText("Kubernetes")).toBeInTheDocument();
    expect(screen.getByText(/Gap Check Only/i)).toBeInTheDocument();
    expect(screen.getByText(/only include keywords on your resume if you genuinely possess/i)).toBeInTheDocument();
    expect(screen.getByText(/Evaluated against a 60-pair benchmark dataset/i)).toBeInTheDocument();
    expect(screen.getByText("0.42")).toBeInTheDocument();
  });

  it("displays N/A for job match when no job description is provided", async () => {
    vi.mocked(api.atsEvaluate).mockResolvedValueOnce({
      overall_score: 76,
      general_quality_score: 76,
      parsing_compatibility_score: 94,
      job_match_score: null,
      readiness_band: "Strong",
      mode: "role_baseline",
      target_role_used: "General",
      tfidf_cosine_similarity: 0.0,
      categories: [],
      matched_keywords: [],
      missing_keywords: [],
      stuffed_keywords: [],
      warnings: [],
      recommendations: [],
      stats: { word_count: 200, action_verb_count: 4, quantified_metrics_count: 2 },
      weights_used: {},
      methodology_note: "Role baseline evaluation without JD.",
    });
    vi.mocked(api.atsHistory).mockResolvedValueOnce([]);

    render(<AtsScoreChecker data={{ ...defaultResumeData, targetJobDescription: "" }} />);

    await waitFor(() => {
      expect(screen.getByText("No JD — N/A")).toBeInTheDocument();
    });
  });
});
