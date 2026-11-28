import { supabase } from "@/integrations/supabase/client";

// High-impact action verb replacements
const ACTION_VERB_MAP: Record<string, string[]> = {
  worked: ["Architected", "Engineered", "Spearheaded", "Implemented", "Executed"],
  helped: ["Collaborated with cross-functional teams to deliver", "Partnered with stakeholders to accelerate", "Co-engineered"],
  made: ["Designed and launched", "Fabricated", "Developed from scratch", "Constructed"],
  did: ["Executed", "Orchestrated", "Spearheaded", "Conducted"],
  changed: ["Refactored", "Optimized", "Transformed", "Modernized"],
  fixed: ["Diagnosed and resolved", "Debugged critical", "Streamlined", "Remediated"],
  managed: ["Directed", "Orchestrated", "Steered", "Administered", "Mentored"],
  created: ["Pioneered", "Architected", "Engineered", "Formulated", "Authored"],
};

/**
 * Enhances a bullet point description with action verbs and quantifiable placeholders
 */
export const enhanceBulletWithAI = async (
  rawText: string,
  roleContext?: string
): Promise<string> => {
  if (!rawText.trim()) return rawText;

  // 1. Check if Supabase Edge function is available
  try {
    const { data, error } = await supabase.functions.invoke("auto-fill-resume", {
      body: {
        action: "enhance-bullet",
        text: rawText,
        role: roleContext || "",
      },
    });

    if (!error && data?.enhancedText) {
      return data.enhancedText;
    }
  } catch (err) {
    // Fallback to intelligent local rewrite
  }

  // 2. Intelligent client-side ATS enhancement
  const lines = rawText.split("\n").filter((l) => l.trim().length > 0);

  const enhancedLines = lines.map((line) => {
    let clean = line.replace(/^[•*-]\s*/, "").trim();

    // Capitalize first letter
    clean = clean.charAt(0).toUpperCase() + clean.slice(1);

    // Replace passive words with action verbs
    for (const [passive, replacements] of Object.entries(ACTION_VERB_MAP)) {
      const regex = new RegExp(`\\b${passive}\\b`, "i");
      if (regex.test(clean)) {
        const replacement = replacements[Math.floor(Math.random() * replacements.length)];
        clean = clean.replace(regex, replacement);
      }
    }

    // Ensure bullet point starts with a strong action verb if missing
    if (!clean.startsWith("• ")) {
      clean = `• ${clean}`;
    }

    // Ensure period at the end
    if (!clean.endsWith(".")) {
      clean += ".";
    }

    return clean;
  });

  return enhancedLines.join("\n");
};

/**
 * Generates tailored executive summaries based on role and skills
 */
export const generateSummaryOptions = (
  role: string,
  skills: string,
  experienceYears = 5
): string[] => {
  const cleanRole = role.trim() || "Professional";
  const skillsArray = skills.split(",").map((s) => s.trim()).filter(Boolean);
  const topSkills = skillsArray.slice(0, 4).join(", ") || "strategic leadership, problem solving, and technical execution";

  return [
    `Results-driven ${cleanRole} with ${experienceYears}+ years of experience building scalable, high-impact solutions. Proven track record in ${topSkills}. Dedicated to engineering excellence, operational efficiency, and cross-functional collaboration to deliver business value.`,
    `Innovative ${cleanRole} offering proven expertise in ${topSkills}. Adept at translating complex technical requirements into high-performance deliverables while optimizing workflows and mentoring cross-functional teams.`,
    `High-performing ${cleanRole} specializing in ${topSkills}. Recognized for driving measurable revenue growth, reducing infrastructure latency, and executing end-to-end product lifecycles in fast-paced environments.`,
  ];
};
