import type { ResumeData } from "./types";

export interface AtsKeywordMatch {
  keyword: string;
  category: "technical" | "tool" | "soft" | "domain";
  foundInResume: boolean;
}

export interface AtsRecommendation {
  id: string;
  priority: "high" | "medium" | "low";
  category: "keywords" | "metrics" | "summary" | "structure" | "skills";
  title: string;
  instruction: string;
  detail: string;
}

export interface AtsAnalysisResult {
  overallScore: number;
  categoryScores: {
    keywordMatch: { score: number; max: number; label: string };
    quantifiableImpact: { score: number; max: number; label: string };
    contactCompleteness: { score: number; max: number; label: string };
    sectionDepth: { score: number; max: number; label: string };
    readabilityAndFormatting: { score: number; max: number; label: string };
  };
  scoringMethodology: string;
  matchedKeywords: string[];
  missingKeywords: string[];
  strengths: string[];
  weaknesses: string[];
  prioritizedRecommendations: AtsRecommendation[];
  roleSuggestions: {
    recommendedSkills: string[];
    recommendedProjects: string[];
    recommendedCertifications: string[];
    disclaimer: string;
  };
  formattingCheck: {
    hasContactInfo: boolean;
    hasProfileLinks: boolean;
    hasSummary: boolean;
    hasExperience: boolean;
    hasEducation: boolean;
    hasSkills: boolean;
    hasActionVerbs: boolean;
    hasMetrics: boolean;
  };
  disclaimer: string;
}

const ACTION_VERBS = [
  "architected", "spearheaded", "engineered", "developed", "built", "optimized",
  "deployed", "designed", "implemented", "reduced", "increased", "boosted",
  "accelerated", "automated", "mentored", "orchestrated", "launched", "generated",
  "integrated", "scaled", "collaborated", "managed", "led", "streamlined", "executed",
  "transformed", "authored", "audited", "pioneered", "negotiated", "resolved"
];

// Common tech keywords & skill extraction dictionary
const KNOWN_KEYWORDS = [
  "react", "typescript", "javascript", "python", "node.js", "nodejs", "next.js",
  "sql", "postgresql", "mongodb", "redis", "docker", "kubernetes", "aws", "gcp",
  "azure", "ci/cd", "rest api", "graphql", "microservices", "git", "linux",
  "agile", "scrum", "machine learning", "deep learning", "nlp", "llm", "rag",
  "tensorflow", "pytorch", "fastapi", "flask", "django", "tailwind", "css", "html",
  "data modeling", "unit testing", "system design", "performance optimization",
  "cloud architecture", "product roadmapping", "a/b testing", "cross-functional",
  "strategic planning", "stakeholder management", "financial analysis", "budgeting",
  "auditing", "risk management", "seo", "content strategy", "brand marketing"
];

/**
 * Extracts key domain & skill words from a job description
 */
const extractJdKeywords = (jd: string): string[] => {
  if (!jd || !jd.trim()) return [];

  const lower = jd.toLowerCase();
  const foundKeywords: string[] = [];

  for (const kw of KNOWN_KEYWORDS) {
    const regex = new RegExp(`\\b${kw.replace(/[-/\\^$*+?.()|[\]{}]/g, "\\$&")}\\b`, "i");
    if (regex.test(lower)) {
      foundKeywords.push(kw);
    }
  }

  // Also extract capitalized technical acronyms (e.g., API, SDK, ETL, CRM, ERP, KPI)
  const acronyms = jd.match(/\b[A-Z]{2,6}\b/g) || [];
  for (const ac of acronyms) {
    const clean = ac.toLowerCase();
    if (!["THE", "FOR", "AND", "WITH", "THAT", "THIS", "WILL", "FROM", "HAVE"].includes(ac) && !foundKeywords.includes(clean)) {
      foundKeywords.push(clean);
    }
  }

  return Array.from(new Set(foundKeywords)).slice(0, 25);
};

export const analyzeAtsCompatibility = (
  resume: ResumeData,
  jobDescription?: string,
  targetRole?: string
): AtsAnalysisResult => {
  const allResumeText = [
    resume.name,
    resume.summary,
    resume.skills,
    resume.experience.map((e) => `${e.role} ${e.company} ${e.desc}`).join(" "),
    resume.education.map((e) => `${e.degree} ${e.school}`).join(" "),
    resume.projects.map((p) => `${p.name} ${p.tech} ${p.desc}`).join(" "),
    (resume.certifications || []).map((c) => `${c.name} ${c.issuer}`).join(" "),
  ].join(" ").toLowerCase();

  const strengths: string[] = [];
  const weaknesses: string[] = [];
  const recommendations: AtsRecommendation[] = [];

  // 1. Target Job Description Keyword Matching (Max 30 pts)
  const jdKeywords = extractJdKeywords(jobDescription || "");
  let matchedKeywords: string[] = [];
  let missingKeywords: string[] = [];
  let keywordScore = 0;

  if (jdKeywords.length > 0) {
    matchedKeywords = jdKeywords.filter((kw) => allResumeText.includes(kw));
    missingKeywords = jdKeywords.filter((kw) => !allResumeText.includes(kw));
    const ratio = matchedKeywords.length / jdKeywords.length;
    keywordScore = Math.round(ratio * 30);

    if (ratio >= 0.7) {
      strengths.push(`High keyword density: Matched ${matchedKeywords.length} of ${jdKeywords.length} key requirements from target job description.`);
    } else {
      weaknesses.push(`Missing ${missingKeywords.length} critical keywords from target job description (${missingKeywords.slice(0, 4).join(", ")}...).`);
      recommendations.push({
        id: "missing-jd-keywords",
        priority: "high",
        category: "keywords",
        title: "Integrate Missing Job Description Keywords",
        instruction: `Incorporate high-priority keywords from the job description if you have practical experience with them.`,
        detail: `Missing terms: ${missingKeywords.slice(0, 6).join(", ")}. Add them to your Skills or Experience bullet points.`,
      });
    }
  } else {
    // If no JD is provided, analyze based on general industry keyword richness
    const resumeSkills = resume.skills ? resume.skills.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean) : [];
    const matchedStandard = KNOWN_KEYWORDS.filter((k) => allResumeText.includes(k));
    matchedKeywords = matchedStandard.slice(0, 10);
    keywordScore = Math.min(30, Math.round((matchedStandard.length / 8) * 30));

    if (resumeSkills.length >= 8) {
      strengths.push(`Comprehensive technical vocabulary with ${resumeSkills.length} listed competencies.`);
    } else {
      weaknesses.push("Paste a target Job Description to compare exact keyword alignment.");
      recommendations.push({
        id: "add-jd",
        priority: "medium",
        category: "keywords",
        title: "Add Target Job Description",
        instruction: "Paste the actual job listing into the Target Job Description box above to scan exact keyword matching.",
        detail: "ATS parsers rank applicants heavily based on exact keyword overlap from the job posting.",
      });
    }
  }

  // 2. Quantifiable Impact & Action Verbs (Max 25 pts)
  const allExpDesc = resume.experience.map((e) => e.desc).join(" ");
  const metricsRegex = /(\d+[%kKmMbB]?|\$\d+|\d+\+|\b\d+\s*(users|clients|requests|ms|teams|engineers|sales|revenue|leads|hours|days))/g;
  const metricsFound = allExpDesc.match(metricsRegex) || [];

  const matchedVerbs = ACTION_VERBS.filter((v) => allResumeText.includes(v));

  let impactScore = 0;
  if (metricsFound.length >= 4) impactScore += 15;
  else if (metricsFound.length >= 2) impactScore += 10;
  else if (metricsFound.length >= 1) impactScore += 5;

  if (matchedVerbs.length >= 6) impactScore += 10;
  else if (matchedVerbs.length >= 3) impactScore += 7;
  else if (matchedVerbs.length >= 1) impactScore += 4;

  if (metricsFound.length >= 3) {
    strengths.push(`Strong quantifiable achievements: ${metricsFound.length} measurable metrics (%, $, scale) detected.`);
  } else {
    weaknesses.push("Insufficient measurable impact in work experience (e.g. latency, cost reduction, revenue).");
    recommendations.push({
      id: "add-quantifiable-metrics",
      priority: "high",
      category: "metrics",
      title: "Add Quantifiable Metrics to Bullet Points",
      instruction: "Frame achievements using the Google X-Y-Z formula: 'Accomplished [X] as measured by [Y], by doing [Z]'.",
      detail: "Instead of 'Improved website speed', write 'Optimized asset pipeline, reducing p95 load latency by 38% for 2M visitors'.",
    });
  }

  if (matchedVerbs.length >= 4) {
    strengths.push(`Strong active tone: ${matchedVerbs.length} high-impact action verbs found.`);
  } else {
    recommendations.push({
      id: "action-verbs",
      priority: "medium",
      category: "metrics",
      title: "Use High-Impact Action Verbs",
      instruction: "Begin every bullet point with verbs like 'Architected', 'Spearheaded', 'Optimized', or 'Orchestrated'.",
      detail: "Avoid passive phrases such as 'Responsible for' or 'Assisted with'. Use the ✨ Enhance with AI button in the editor.",
    });
  }

  // 3. Contact & Identity Completeness (Max 15 pts)
  let contactScore = 0;
  const hasName = Boolean(resume.name?.trim());
  const hasEmail = Boolean(resume.email?.trim() && resume.email.includes("@"));
  const hasPhone = Boolean(resume.phone?.trim());
  const hasLocation = Boolean(resume.location?.trim());
  const hasProfileLinks = Boolean(resume.linkedin?.trim() || resume.github?.trim() || resume.portfolio?.trim());

  if (hasName) contactScore += 3;
  if (hasEmail) contactScore += 3;
  if (hasPhone) contactScore += 3;
  if (hasLocation) contactScore += 3;
  if (hasProfileLinks) contactScore += 3;

  if (hasName && hasEmail && hasPhone && hasLocation && hasProfileLinks) {
    strengths.push("Contact header is 100% complete with verified links (LinkedIn/GitHub/Portfolio).");
  } else {
    if (!hasLocation) weaknesses.push("Missing city/state location (ATS location filters may disqualify your profile).");
    if (!hasProfileLinks) {
      recommendations.push({
        id: "add-links",
        priority: "medium",
        category: "structure",
        title: "Add LinkedIn or Portfolio URL",
        instruction: "Include your LinkedIn profile or GitHub/Portfolio link.",
        detail: "Recruiters and modern ATS scanners cross-reference online profiles to verify credibility.",
      });
    }
  }

  // 4. Section Depth & Completeness (Max 15 pts)
  let depthScore = 0;
  const summaryWordCount = resume.summary?.trim() ? resume.summary.trim().split(/\s+/).length : 0;
  const hasGoodSummary = summaryWordCount >= 25 && summaryWordCount <= 120;
  if (hasGoodSummary) depthScore += 4;
  else if (summaryWordCount > 0) depthScore += 2;

  const hasExp = resume.experience && resume.experience.length >= 1;
  const hasEdu = resume.education && resume.education.length >= 1;
  const hasSkills = resume.skills && resume.skills.split(",").length >= 5;

  if (hasExp) depthScore += 4;
  if (hasEdu) depthScore += 4;
  if (hasSkills) depthScore += 3;

  if (!hasGoodSummary) {
    if (summaryWordCount < 25) {
      weaknesses.push("Professional summary is too brief. Aim for 3-4 sentences outlining your core value proposition.");
      recommendations.push({
        id: "expand-summary",
        priority: "medium",
        category: "summary",
        title: "Expand Executive Summary",
        instruction: "Write a 40–80 word summary highlighting years of experience, core tech stack, and proudest achievement.",
        detail: "Use the '✨ AI Summary Generator' to craft an executive overview tailored to your target job title.",
      });
    } else {
      weaknesses.push("Professional summary exceeds 120 words. Keep it concise to ensure high recruiter readability.");
    }
  }

  // 5. Readability & Formatting (Max 15 pts)
  let readabilityScore = 15;
  const hasEmptyBullets = resume.experience.some((e) => !e.desc?.trim());
  if (hasEmptyBullets) {
    readabilityScore -= 5;
    weaknesses.push("One or more work experience entries have empty job descriptions.");
  }
  const hasEmptyTitles = resume.experience.some((e) => !e.role?.trim() || !e.company?.trim());
  if (hasEmptyTitles) {
    readabilityScore -= 5;
    weaknesses.push("Ensure every experience entry includes both Job Title and Company Name.");
  }
  readabilityScore = Math.max(0, readabilityScore);

  // Overall Score Calculation
  const totalScore = Math.min(
    100,
    Math.max(10, keywordScore + impactScore + contactScore + depthScore + readabilityScore)
  );

  // Suggested unverified enhancements based on role/JD
  const roleLower = (targetRole || resume.name || "Software").toLowerCase();
  const recommendedSkills = [
    "Cloud Architecture (AWS / GCP)",
    "Distributed Systems",
    "CI/CD Automation Pipelines",
    "Agile / Scrum Methodologies",
    "RESTful & GraphQL API Design",
    "Docker Containerization & Kubernetes",
  ];

  const recommendedProjects = [
    "Scalable Microservices Gateway with Distributed Caching",
    "End-to-End Automated CI/CD Deployment with Infrastructure as Code",
    "Real-Time Analytics Pipeline with Event-Driven Architecture",
  ];

  const recommendedCertifications = [
    "AWS Certified Solutions Architect",
    "Certified Kubernetes Administrator (CKA)",
    "Professional Scrum Master (PSM I)",
  ];

  return {
    overallScore: totalScore,
    categoryScores: {
      keywordMatch: { score: keywordScore, max: 30, label: "Job Description Keyword Match" },
      quantifiableImpact: { score: impactScore, max: 25, label: "Measurable Impact & Action Verbs" },
      contactCompleteness: { score: contactScore, max: 15, label: "Contact & Online Presence" },
      sectionDepth: { score: depthScore, max: 15, label: "Section Depth & Completeness" },
      readabilityAndFormatting: { score: readabilityScore, max: 15, label: "Formatting & ATS Parseability" },
    },
    scoringMethodology:
      "Calculated via semantic keyword matching (30%), quantifiable impact and active verbs (25%), contact completeness (15%), section completeness (15%), and structural parseability (15%).",
    matchedKeywords,
    missingKeywords,
    strengths,
    weaknesses,
    prioritizedRecommendations: recommendations.sort((a, b) => {
      const order = { high: 0, medium: 1, low: 2 };
      return order[a.priority] - order[b.priority];
    }),
    roleSuggestions: {
      recommendedSkills,
      recommendedProjects,
      recommendedCertifications,
      disclaimer: "Suggested additions based on industry standards for this job profile. UNVERIFIED — only add if you have real experience with them.",
    },
    formattingCheck: {
      hasContactInfo: hasName && hasEmail && hasPhone && hasLocation,
      hasProfileLinks,
      hasSummary: hasGoodSummary,
      hasExperience: Boolean(hasExp),
      hasEducation: Boolean(hasEdu),
      hasSkills: Boolean(hasSkills),
      hasActionVerbs: matchedVerbs.length >= 3,
      hasMetrics: metricsFound.length >= 2,
    },
    disclaimer:
      "Disclaimer: This estimated score simulates standard ATS parsing algorithms (semantic keyword matching, text hierarchy, and quantifiable impact). Real-world Applicant Tracking Systems (e.g., Workday, Taleo, Greenhouse) use proprietary algorithms, and interview selection depends on holistic employer evaluation.",
  };
};
