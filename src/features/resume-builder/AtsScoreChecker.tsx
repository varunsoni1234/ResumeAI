import { useMemo } from "react";
import type { ResumeData } from "./types";
import { CheckCircle2, AlertCircle, Sparkles, TrendingUp, Award, FileCheck } from "lucide-react";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";

interface AtsScoreCheckerProps {
  data: ResumeData;
}

const ACTION_VERBS = [
  "architected", "spearheaded", "engineered", "developed", "built", "optimized",
  "deployed", "designed", "implemented", "reduced", "increased", "boosted",
  "accelerated", "automated", "mentored", "orchestrated", "launched", "generated",
  "integrated", "scaled", "collaborated", "managed", "led", "streamlined", "executed"
];

export const AtsScoreChecker = ({ data }: AtsScoreCheckerProps) => {
  const analysis = useMemo(() => {
    let score = 0;
    const checks: { label: string; passed: boolean; tip: string; points: number }[] = [];

    // 1. Contact Information
    const hasName = Boolean(data.name?.trim());
    const hasEmail = Boolean(data.email?.trim() && data.email.includes("@"));
    const hasPhone = Boolean(data.phone?.trim());
    const hasLocation = Boolean(data.location?.trim());
    const hasLinks = Boolean(data.linkedin?.trim() || data.github?.trim() || data.portfolio?.trim());

    const contactPassed = hasName && hasEmail && hasPhone && hasLocation;
    checks.push({
      label: "Complete Contact Information",
      passed: contactPassed,
      tip: contactPassed
        ? "Name, verified email, phone, and location are present."
        : "Ensure full name, email, phone number, and location are filled out.",
      points: 20,
    });
    if (contactPassed) score += 20;

    // 2. Online Profile Presence
    checks.push({
      label: "Professional Online Profiles (LinkedIn / GitHub)",
      passed: hasLinks,
      tip: hasLinks
        ? "Professional profile links included."
        : "Add your LinkedIn, GitHub, or Portfolio URL for higher ATS credibility.",
      points: 10,
    });
    if (hasLinks) score += 10;

    // 3. Professional Summary Depth
    const summaryWords = data.summary?.trim() ? data.summary.trim().split(/\s+/).length : 0;
    const summaryPassed = summaryWords >= 20 && summaryWords <= 120;
    checks.push({
      label: "Targeted Professional Summary",
      passed: summaryPassed,
      tip: summaryPassed
        ? `Great summary length (${summaryWords} words).`
        : summaryWords < 20
        ? "Summary is too short. Aim for 30-80 words highlighting your core value."
        : "Summary is too long. Keep it concise under 100 words.",
      points: 15,
    });
    if (summaryPassed) score += 15;

    // 4. Skills Section
    const skillsList = data.skills?.split(",").map((s) => s.trim()).filter(Boolean) || [];
    const skillsPassed = skillsList.length >= 6;
    checks.push({
      label: "Keyword-Rich Skills List (6+ skills)",
      passed: skillsPassed,
      tip: skillsPassed
        ? `${skillsList.length} relevant technical/core skills listed.`
        : "List at least 6-12 specific industry skills and technologies.",
      points: 15,
    });
    if (skillsPassed) score += 15;

    // 5. Action Verbs in Experience
    const allExpText = data.experience.map((e) => `${e.role} ${e.desc}`).join(" ").toLowerCase();
    const matchedVerbs = ACTION_VERBS.filter((v) => allExpText.includes(v));
    const verbsPassed = matchedVerbs.length >= 3;
    checks.push({
      label: "Strong Action Verbs in Experience",
      passed: verbsPassed,
      tip: verbsPassed
        ? `Found ${matchedVerbs.length} high-impact action verbs (${matchedVerbs.slice(0, 3).join(", ")}...).`
        : "Use strong action verbs like 'Architected', 'Spearheaded', 'Optimized', 'Automated'.",
      points: 15,
    });
    if (verbsPassed) score += 15;

    // 6. Measurable Metrics & Quantifiable Achievements
    const metricsRegex = /(\d+[%kKmMbB]?|\$\d+|\d+\+|\b\d+\s*(users|clients|requests|ms|teams|engineers|sales|revenue))/g;
    const matchedMetrics = allExpText.match(metricsRegex) || [];
    const metricsPassed = matchedMetrics.length >= 2;
    checks.push({
      label: "Quantifiable Impact & Metrics (%, $, numbers)",
      passed: metricsPassed,
      tip: metricsPassed
        ? `Found ${matchedMetrics.length} quantified impact statements.`
        : "Add numbers or metrics to your achievements (e.g. 'Reduced latency by 40%', 'Managed 8 engineers').",
      points: 15,
    });
    if (metricsPassed) score += 15;

    // 7. Education & Experience Structure
    const structurePassed = data.experience.length >= 1 && data.education.length >= 1;
    checks.push({
      label: "Structured Experience & Education",
      passed: structurePassed,
      tip: structurePassed
        ? "Work experience and education sections are populated."
        : "Include at least one work experience and one education entry.",
      points: 10,
    });
    if (structurePassed) score += 10;

    return {
      score: Math.min(score, 100),
      checks,
    };
  }, [data]);

  const getScoreBadge = (score: number) => {
    if (score >= 85) return { label: "Excellent ATS Match", color: "bg-emerald-500/10 text-emerald-600 border-emerald-500/20" };
    if (score >= 70) return { label: "Good ATS Match", color: "bg-blue-500/10 text-blue-600 border-blue-500/20" };
    if (score >= 50) return { label: "Moderate Compatibility", color: "bg-amber-500/10 text-amber-600 border-amber-500/20" };
    return { label: "Needs Optimization", color: "bg-rose-500/10 text-rose-600 border-rose-500/20" };
  };

  const badge = getScoreBadge(analysis.score);

  return (
    <div className="bg-card border border-border rounded-2xl p-5 space-y-4 shadow-sm">
      <div className="flex items-center justify-between gap-3 border-b border-border pb-3">
        <div className="flex items-center gap-2">
          <div className="h-8 w-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
            <FileCheck className="h-4 w-4" />
          </div>
          <div>
            <h4 className="font-display font-semibold text-sm text-foreground flex items-center gap-1.5">
              ATS Compatibility Analyzer
            </h4>
            <p className="text-[11px] text-muted-foreground">Scans keyword density, structure, and action verbs</p>
          </div>
        </div>
        <div className="text-right">
          <div className="text-2xl font-bold font-display text-foreground leading-none">
            {analysis.score}<span className="text-xs text-muted-foreground font-normal">/100</span>
          </div>
          <Badge variant="outline" className={`text-[10px] mt-1 font-medium ${badge.color}`}>
            {badge.label}
          </Badge>
        </div>
      </div>

      <Progress value={analysis.score} className="h-2" />

      <div className="space-y-2.5 pt-1">
        {analysis.checks.map((check, idx) => (
          <div
            key={idx}
            className={`p-2.5 rounded-xl border text-xs transition-colors flex items-start gap-2.5 ${
              check.passed
                ? "bg-emerald-500/5 border-emerald-500/20 text-foreground"
                : "bg-muted/40 border-border text-muted-foreground"
            }`}
          >
            {check.passed ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
            )}
            <div className="flex-1 space-y-0.5">
              <div className="flex items-center justify-between font-medium text-foreground text-[11px]">
                <span>{check.label}</span>
                <span className="text-[10px] text-muted-foreground">{check.passed ? `+${check.points} pts` : `0/${check.points}`}</span>
              </div>
              <p className="text-[11px] text-muted-foreground leading-relaxed">{check.tip}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
