import { api } from "@/lib/api";

// High-impact action verb replacements for offline client fallback
const ACTION_VERB_MAP: Record<string, string[]> = {
  "worked on": ["Engineered", "Architected", "Developed"],
  "worked with": ["Collaborated using", "Built with"],
  "helped with": ["Supported and delivered", "Contributed to"],
  "responsible for": ["Led", "Directed"],
  worked: ["Executed", "Engineered", "Spearheaded"],
  helped: ["Collaborated with cross-functional teams to deliver", "Partnered with stakeholders to accelerate"],
  made: ["Designed and launched", "Developed from scratch", "Constructed"],
  did: ["Executed", "Orchestrated", "Spearheaded", "Conducted"],
  changed: ["Refactored", "Optimized", "Transformed", "Modernized"],
  fixed: ["Diagnosed and resolved", "Debugged critical", "Streamlined", "Remediated"],
  managed: ["Directed", "Orchestrated", "Steered", "Administered"],
  created: ["Pioneered", "Architected", "Engineered", "Formulated"],
};

export interface AiEnhanceResult {
  enhancedText: string;
  source: "gemini" | "fallback";
  modelUsed?: string | null;
  warnings: string[];
}

export interface AiSummaryResult {
  options: string[];
  source: "gemini" | "fallback";
  modelUsed?: string | null;
  warnings: string[];
}

function localBulletFallback(rawText: string): string {
  const lines = rawText.split("\n").filter((l) => l.trim().length > 0);
  const enhancedLines = lines.map((line) => {
    let clean = line.replace(/^[•*-]\s*/, "").trim();
    for (const [passive, replacements] of Object.entries(ACTION_VERB_MAP)) {
      const regex = new RegExp(`^${passive}\\b`, "i");
      if (regex.test(clean)) {
        clean = clean.replace(regex, replacements[0]);
        break;
      }
    }
    clean = clean.charAt(0).toUpperCase() + clean.slice(1);
    if (!clean.startsWith("• ")) {
      clean = `• ${clean}`;
    }
    if (!clean.endsWith(".")) {
      clean += ".";
    }
    return clean;
  });
  return enhancedLines.join("\n");
}

function localSummaryFallback(role: string, skills: string, experienceYears = 3): string[] {
  const cleanRole = role.trim() || "Professional";
  const skillsArray = skills
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const topSkills =
    skillsArray.slice(0, 4).join(", ") || "problem solving, domain execution, and cross-functional collaboration";

  return [
    `Results-driven ${cleanRole} with ${experienceYears}+ years of experience delivering scalable, high-impact solutions. Proven proficiency in ${topSkills}. Committed to operational excellence and measurable business outcomes.`,
    `${cleanRole} offering hands-on expertise in ${topSkills}. Adept at turning complex requirements into maintainable deliverables while streamlining team workflows.`,
    `Focused ${cleanRole} specializing in ${topSkills}. Recognized for reliable execution, analytical rigor, and clear communication across product and engineering teams.`,
  ];
}

/**
 * Enhances a resume bullet via FastAPI Gemini integration with graceful local fallback.
 */
export const enhanceBulletWithAI = async (
  rawText: string,
  roleContext?: string,
  options?: {
    targetRole?: string;
    jobDescription?: string;
    contextType?: "experience" | "project";
  }
): Promise<AiEnhanceResult> => {
  if (!rawText.trim()) {
    return { enhancedText: rawText, source: "fallback", warnings: [] };
  }

  try {
    const res = await api.enhanceBullet({
      text: rawText,
      role: roleContext || undefined,
      target_role: options?.targetRole || undefined,
      job_description: options?.jobDescription || undefined,
      context_type: options?.contextType || "experience",
    });

    return {
      enhancedText: res.enhanced_text || rawText,
      source: res.source,
      modelUsed: res.model_used,
      warnings: res.warnings || [],
    };
  } catch {
    return {
      enhancedText: localBulletFallback(rawText),
      source: "fallback",
      modelUsed: null,
      warnings: ["Backend AI service unreachable; applied offline bullet formatting."],
    };
  }
};

/**
 * Generates tailored executive summary options via FastAPI Gemini integration with fallback.
 */
export const generateSummaryOptions = async (
  role: string,
  skills: string,
  experienceYears = 3,
  options?: {
    experienceHighlights?: string[];
    jobDescription?: string;
  }
): Promise<AiSummaryResult> => {
  try {
    const res = await api.generateSummary({
      target_role: role.trim() || "Professional",
      skills,
      years_experience: experienceYears,
      experience_highlights: options?.experienceHighlights || [],
      job_description: options?.jobDescription || undefined,
    });

    if (res.options && res.options.length > 0) {
      return {
        options: res.options,
        source: res.source,
        modelUsed: res.model_used,
        warnings: res.warnings || [],
      };
    }
  } catch {
    // Fall back gracefully if backend is unavailable
  }

  return {
    options: localSummaryFallback(role, skills, experienceYears),
    source: "fallback",
    modelUsed: null,
    warnings: ["Backend AI service unreachable; generated offline template summaries."],
  };
};
