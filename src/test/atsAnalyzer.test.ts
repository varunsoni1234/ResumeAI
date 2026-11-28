import { describe, it, expect } from "vitest";
import { analyzeAtsCompatibility } from "@/features/resume-builder/atsAnalyzer";
import { defaultResumeData } from "@/features/resume-builder/data";
import type { ResumeData } from "@/features/resume-builder/types";

describe("analyzeAtsCompatibility", () => {
  it("scores a complete, metric-rich resume highly", () => {
    const result = analyzeAtsCompatibility(defaultResumeData);

    expect(result.overallScore).toBeGreaterThanOrEqual(75);
    expect(result.overallScore).toBeLessThanOrEqual(100);
    expect(result.formattingCheck.hasContactInfo).toBe(true);
    expect(result.formattingCheck.hasProfileLinks).toBe(true);
    expect(result.formattingCheck.hasExperience).toBe(true);
    expect(result.formattingCheck.hasEducation).toBe(true);
    expect(result.formattingCheck.hasSkills).toBe(true);
    expect(result.formattingCheck.hasActionVerbs).toBe(true);
    expect(result.formattingCheck.hasMetrics).toBe(true);
  });

  it("matches job description keywords and reports missing ones", () => {
    const jd = "Looking for an engineer skilled in React, TypeScript, AWS, Docker, Azure, and MongoDB.";
    const result = analyzeAtsCompatibility(defaultResumeData, jd, "Senior Software Engineer");

    expect(result.matchedKeywords).toContain("react");
    expect(result.matchedKeywords).toContain("typescript");
    expect(result.matchedKeywords).toContain("aws");
    expect(result.matchedKeywords).toContain("docker");
    expect(result.missingKeywords).toContain("azure");
    expect(result.missingKeywords).toContain("mongodb");
  });

  it("flags incomplete resumes and provides prioritized recommendations", () => {
    const sparse: ResumeData = {
      name: "",
      email: "invalid-email",
      phone: "",
      location: "",
      linkedin: "",
      github: "",
      portfolio: "",
      website: "",
      summary: "Too short",
      skills: "JavaScript",
      education: [],
      experience: [{ company: "", role: "", period: "", desc: "" }],
      projects: [],
    };

    const result = analyzeAtsCompatibility(sparse);

    expect(result.overallScore).toBeLessThan(40);
    expect(result.formattingCheck.hasContactInfo).toBe(false);
    expect(result.weaknesses.length).toBeGreaterThan(0);
    expect(result.prioritizedRecommendations.length).toBeGreaterThan(0);
    expect(result.prioritizedRecommendations[0].priority).toBe("high");
  });
});
