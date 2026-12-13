import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  Check,
  ChevronDown,
  ChevronUp,
  Cpu,
  FileCheck,
  FileText,
  History,
  Info,
  Lightbulb,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sliders,
  Sparkles,
  Tag,
  Upload,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/context/AuthContext";
import {
  api,
  type AtsEvaluateResponse,
  type AtsHistoryItem,
  type AtsParseResumeResponse,
  type AtsWeightsConfig,
} from "@/lib/api";
import type { ResumeData } from "./types";

interface AtsScoreCheckerProps {
  data: ResumeData;
  resumeId?: string | null;
  onUpdateField?: <K extends keyof ResumeData>(field: K, value: ResumeData[K]) => void;
  onApplyParsedResume?: (parsed: Record<string, unknown>) => void;
}

const DEFAULT_CUSTOM_WEIGHTS: AtsWeightsConfig = {
  keyword_matching: 20,
  jd_relevance: 20,
  skills: 15,
  experience: 20,
  education: 10,
  structure_readability: 15,
};

const WEIGHT_LABELS: { key: keyof AtsWeightsConfig; label: string }[] = [
  { key: "keyword_matching", label: "Keywords" },
  { key: "jd_relevance", label: "TF-IDF JD" },
  { key: "skills", label: "Skills" },
  { key: "experience", label: "Experience" },
  { key: "education", label: "Education" },
  { key: "structure_readability", label: "Structure" },
];

const GENERIC_ROLE_PLACEHOLDERS = new Set([
  "experience",
  "work experience",
  "professional experience",
  "projects",
  "personal projects",
  "education",
  "skills",
  "summary",
  "profile",
]);

const KEYWORD_PREVIEW_LIMIT = 12;

const cleanNonPlaceholderRole = (raw?: string | null): string | undefined => {
  const trimmed = (raw || "").trim();
  if (!trimmed || GENERIC_ROLE_PLACEHOLDERS.has(trimmed.toLowerCase())) {
    return undefined;
  }
  return trimmed;
};

const resolveTargetRoleHint = (resumeData: ResumeData): string | undefined =>
  cleanNonPlaceholderRole(resumeData.headline) ||
  cleanNonPlaceholderRole(resumeData.targetJobTitle) ||
  cleanNonPlaceholderRole(resumeData.experience?.[0]?.role);

const getBandBadgeClasses = (band: AtsEvaluateResponse["readiness_band"]) => {
  if (band === "Excellent") return "bg-emerald-500/15 text-emerald-400 border-emerald-500/35";
  if (band === "Strong") return "bg-teal-500/15 text-teal-300 border-teal-500/35";
  if (band === "Moderate") return "bg-amber-500/15 text-amber-300 border-amber-500/35";
  return "bg-rose-500/15 text-rose-300 border-rose-500/35";
};

const getScoreRingStroke = (score: number): string => {
  if (score >= 85) return "#10b981";
  if (score >= 70) return "#14b8a6";
  if (score >= 50) return "#f59e0b";
  return "#f43f5e";
};

const getMetricStatus = (score: number, thresholds: [number, string, string, string]): string => {
  const [high, highLabel, midLabel, lowLabel] = thresholds;
  if (score >= high) return highLabel;
  if (score >= 50) return midLabel;
  return lowLabel;
};

const getSuggestedImprovement = (category: string): string => {
  const map: Record<string, string> = {
    keyword_matching:
      "Highlight matching domain tools or frameworks in your summary and bullets only where you have real experience.",
    jd_relevance:
      "Align your authentic project outcomes and role descriptions with the exact terminology used in the target posting.",
    skills:
      "Group verified core languages, frameworks, and tools cleanly into your Skills section (avoid duplicate keywords).",
    experience:
      "Start experience bullets with strong action verbs and include verifiable metrics (scale, speed, accuracy, or impact).",
    education:
      "Verify institution names, degrees, graduation dates, and relevant certifications are clearly listed.",
    structure_readability:
      "Complete Name, Email, Phone, and Summary header fields and maintain concise single-column or structured sections.",
  };
  return (
    map[category] ||
    "Review the corresponding resume section in Content view and refine phrasing using real candidate details."
  );
};

const ScoreRing = ({ score }: { score: number }) => {
  const clamped = Math.max(0, Math.min(100, score));
  const radius = 31;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;
  const strokeColor = getScoreRingStroke(clamped);

  return (
    <div className="relative h-20 w-20 shrink-0 flex items-center justify-center">
      <svg viewBox="0 0 76 76" className="h-20 w-20 -rotate-90" aria-hidden="true">
        <circle
          cx="38"
          cy="38"
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth="6"
          className="text-border/40"
        />
        <circle
          cx="38"
          cy="38"
          r={radius}
          fill="none"
          stroke={strokeColor}
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{ transition: "stroke-dashoffset 0.5s ease" }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center leading-none">
        <span className="text-xl font-bold font-display text-foreground">{clamped}</span>
        <span className="text-[10px] text-muted-foreground mt-0.5">/100</span>
      </div>
    </div>
  );
};

export const AtsScoreChecker = ({ data, resumeId, onUpdateField, onApplyParsedResume }: AtsScoreCheckerProps) => {
  const { user } = useAuth();
  const [result, setResult] = useState<AtsEvaluateResponse | null>(null);
  const [parsedSummary, setParsedSummary] = useState<AtsParseResumeResponse | null>(null);
  const [history, setHistory] = useState<AtsHistoryItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [parsingFile, setParsingFile] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [showWeights, setShowWeights] = useState(false);
  const [useCustomWeights, setUseCustomWeights] = useState(false);
  const [weights, setWeights] = useState<AtsWeightsConfig>(DEFAULT_CUSTOM_WEIGHTS);

  const [activeTab, setActiveTab] = useState<"recommendations" | "keywords" | "breakdown">("recommendations");
  const [showAllMatched, setShowAllMatched] = useState(false);
  const [showAllMissing, setShowAllMissing] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const jdText = data.targetJobDescription || "";
  const jdWordCount = useMemo(() => jdText.trim().split(/\s+/).filter(Boolean).length, [jdText]);

  const runAnalysis = useCallback(
    async (saveHistory = true) => {
      if (!user) return;
      setLoading(true);
      setErrorMsg(null);
      try {
        const res = await api.atsEvaluate({
          resume_id: resumeId || null,
          resume_data: data as unknown as Record<string, unknown>,
          target_role: resolveTargetRoleHint(data) || null,
          job_description: data.targetJobDescription || null,
          weights: useCustomWeights ? weights : undefined,
          save_history: saveHistory,
        });
        setResult(res);
        setShowAllMatched(false);
        setShowAllMissing(false);
        if (onUpdateField && saveHistory && res.overall_score !== data.atsScore) {
          onUpdateField("atsScore", res.overall_score);
        }
        try {
          const hist = await api.atsHistory(resumeId || null);
          setHistory(hist);
        } catch {
          // Non-fatal if history fetch fails
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Failed to run ML ATS evaluation.";
        setErrorMsg(msg);
      } finally {
        setLoading(false);
      }
    },
    [user, resumeId, data, useCustomWeights, weights, onUpdateField],
  );

  useEffect(() => {
    if (user && !result && !loading) {
      void runAnalysis(false);
    }
    // Intentionally run once on mount/auth hydration
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !user) return;
    setParsingFile(true);
    setErrorMsg(null);
    try {
      const parsed = await api.parseResumeFile(file, {
        target_role: resolveTargetRoleHint(data),
        job_description: data.targetJobDescription || undefined,
        run_ats_check: true,
      });
      setParsedSummary(parsed);
      if (parsed.ats_evaluation) {
        setResult(parsed.ats_evaluation);
      }
      toast.success(`Parsed ${parsed.filename} (${parsed.word_count} words)`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to parse uploaded resume.";
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setParsingFile(false);
    }
  };

  const orderedRecommendations = useMemo(() => {
    if (!result?.recommendations) return [];
    const order = { high: 0, medium: 1, low: 2 };
    return [...result.recommendations].sort(
      (a, b) => (order[a.priority] ?? 3) - (order[b.priority] ?? 3),
    );
  }, [result]);

  const requiredMatched = result?.required_skills_matched || [];
  const requiredMissing = result?.required_skills_missing || [];
  const preferredMatched = result?.preferred_skills_matched || [];
  const preferredMissing = result?.preferred_skills_missing || [];
  const hasJdSkillRequirements =
    requiredMatched.length > 0 ||
    requiredMissing.length > 0 ||
    preferredMatched.length > 0 ||
    preferredMissing.length > 0;

  const diagnosticCount = (result?.formatting_issues?.length || 0) + (result?.warnings?.length || 0);

  return (
    <div className="glass-panel rounded-2xl border border-border/80 p-4 sm:p-5 space-y-4">
      {/* Top SaaS Score Banner */}
      <div className="rounded-2xl border border-emerald-500/20 bg-gradient-to-br from-emerald-500/[0.07] via-card/60 to-teal-500/[0.04] p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            {result ? (
              <ScoreRing score={result.overall_score} />
            ) : (
              <div className="h-20 w-20 shrink-0 rounded-full border-4 border-border/40 flex items-center justify-center text-muted-foreground">
                {loading ? <Loader2 className="h-5 w-5 animate-spin text-emerald-400" /> : <FileCheck className="h-6 w-6" />}
              </div>
            )}

            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h4 className="font-display font-semibold text-sm text-foreground">
                  ATS Readiness Dashboard
                </h4>
                {result && (
                  <Badge variant="outline" className={`text-[10px] font-medium ${getBandBadgeClasses(result.readiness_band)}`}>
                    {result.readiness_band} Readiness
                  </Badge>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-background/60 border border-border/60 text-[10px] font-medium text-foreground/90">
                  {result
                    ? result.mode === "jd_matched"
                      ? `JD Match • ${result.target_role_used}`
                      : `Role Baseline • ${result.target_role_used}`
                    : "Python NLP & TF-IDF Engine"}
                </span>
              </div>

              <p className="text-[11px] text-muted-foreground leading-relaxed">
                Independent compatibility estimate combining structure, keyword alignment, and semantic NLP — not a guaranteed employer ATS verdict.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Job Description & Action Controls */}
      <div className="rounded-2xl border border-border/70 bg-background/40 p-3.5 space-y-3">
        {onUpdateField && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="ats-jd-input" className="text-xs font-medium text-foreground">
                Target Job Description
              </Label>
              <div className="flex items-center gap-1.5">
                <Badge
                  variant="outline"
                  className={`text-[10px] ${
                    jdWordCount > 0
                      ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-400"
                      : "border-border/70 text-muted-foreground"
                  }`}
                >
                  {jdWordCount > 0 ? `JD Attached (${jdWordCount} words)` : "Optional • No JD"}
                </Badge>
                {jdWordCount > 0 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => onUpdateField("targetJobDescription", "")}
                    className="h-5 px-1.5 text-[10px] text-muted-foreground hover:text-foreground"
                    title="Clear job description"
                  >
                    <X className="h-3 w-3" />
                  </Button>
                )}
              </div>
            </div>
            <Textarea
              id="ats-jd-input"
              placeholder="Paste the job posting here to unlock Job Description Match %, required skill coverage, and semantic alignment..."
              value={jdText}
              onChange={(e) => onUpdateField("targetJobDescription", e.target.value)}
              rows={3}
              className="text-xs bg-background/70 border-border/70 focus-visible:ring-emerald-500/40 resize-y min-h-[76px]"
            />
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            onClick={() => void runAnalysis(true)}
            disabled={loading || !user}
            className="flex-1 min-w-[160px] h-9 text-xs gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm shadow-emerald-950/30"
          >
            {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            {loading ? "Analyzing Resume..." : "Run ATS Analysis"}
          </Button>

          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => fileInputRef.current?.click()}
            disabled={parsingFile || !user}
            className="h-9 text-xs gap-1.5 rounded-xl bg-background/70"
          >
            {parsingFile ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5 text-emerald-400" />}
            Upload PDF/DOCX
          </Button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            onChange={(e) => void handleFileUpload(e)}
            className="hidden"
          />

          <Button
            type="button"
            size="sm"
            variant={showWeights ? "secondary" : "outline"}
            onClick={() => setShowWeights((v) => !v)}
            className="h-9 text-xs gap-1.5 rounded-xl bg-background/70"
          >
            <Sliders className="h-3.5 w-3.5 text-teal-400" />
            Weights
          </Button>
        </div>

        {showWeights && (
          <div className="rounded-xl border border-border/70 bg-card/70 p-3 space-y-2.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <label className="flex items-center gap-2 text-[11px] font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={useCustomWeights}
                  onChange={(e) => setUseCustomWeights(e.target.checked)}
                  className="rounded border-border accent-emerald-500"
                />
                Use custom rubric weights (normalized to 100%)
              </label>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setWeights(DEFAULT_CUSTOM_WEIGHTS)}
                className="h-6 text-[10px] px-2"
              >
                Reset
              </Button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {WEIGHT_LABELS.map(({ key, label }) => (
                <div key={key} className="space-y-1">
                  <Label className="text-[10px] text-muted-foreground">{label}</Label>
                  <Input
                    type="number"
                    min={1}
                    max={60}
                    disabled={!useCustomWeights}
                    value={weights[key]}
                    onChange={(e) => {
                      const val = Math.max(1, Math.min(60, Number(e.target.value) || 1));
                      setWeights((prev) => ({ ...prev, [key]: val }));
                    }}
                    className="h-7 text-xs px-2 bg-background/70"
                  />
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Error State */}
      {errorMsg && (
        <div className="rounded-xl border border-destructive/35 bg-destructive/10 p-3 flex items-center justify-between gap-3 text-xs text-destructive">
          <div className="flex items-start gap-2 min-w-0">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span className="leading-snug">{errorMsg}</span>
          </div>
          <Button type="button" size="sm" variant="outline" onClick={() => void runAnalysis(false)} className="h-7 text-[11px] shrink-0">
            Retry
          </Button>
        </div>
      )}

      {/* Parsed Resume Confirmation */}
      {parsedSummary && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3 space-y-2 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-foreground flex items-center gap-1.5 min-w-0 truncate">
              <FileText className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
              <span className="truncate">
                {parsedSummary.filename} ({parsedSummary.file_type.toUpperCase()})
              </span>
            </span>
            <Badge variant="outline" className="text-[10px] shrink-0">
              Parse Score: {parsedSummary.parsing_compatibility_score}/100
            </Badge>
          </div>
          <p className="text-[11px] text-muted-foreground">
            {parsedSummary.page_count} page(s) • {parsedSummary.word_count} words • Sections:{" "}
            {parsedSummary.detected_sections.length > 0 ? parsedSummary.detected_sections.join(", ") : "None detected"}
          </p>
          {onApplyParsedResume && (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => {
                onApplyParsedResume(parsedSummary.parsed_resume);
                toast.success("Loaded parsed resume sections into builder!");
              }}
              className="h-7 text-[11px] rounded-lg"
            >
              Load Parsed Fields into Builder
            </Button>
          )}
        </div>
      )}

      {/* Loading / Unauthenticated States */}
      {!result && loading && (
        <div className="rounded-2xl border border-border/70 bg-background/40 p-6 flex flex-col items-center justify-center gap-2 text-center">
          <Loader2 className="h-6 w-6 animate-spin text-emerald-400" />
          <p className="text-xs font-medium text-foreground">Running NLP & TF-IDF ATS evaluation...</p>
          <p className="text-[11px] text-muted-foreground">Measuring parsing structure, skills coverage, and semantic similarity.</p>
        </div>
      )}

      {!result && !loading && !errorMsg && (
        <div className="rounded-2xl border border-dashed border-border/70 bg-background/30 p-5 text-center space-y-1.5">
          <Sparkles className="h-5 w-5 text-emerald-400 mx-auto" />
          <p className="text-xs font-medium text-foreground">
            {user ? "Ready to score your resume" : "Sign in to run live ATS evaluation"}
          </p>
          <p className="text-[11px] text-muted-foreground">
            Run an analysis or upload a PDF/DOCX file to inspect overview metrics, keyword gaps, and prioritized suggestions.
          </p>
        </div>
      )}

      {/* Main SaaS Dashboard Content */}
      {result && (
        <div className="space-y-4">
          {/* A. ATS Overview (4 Clear Metric Cards) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h5 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                ATS Overview
              </h5>
              {diagnosticCount > 0 && (
                <button
                  type="button"
                  onClick={() => setAdvancedOpen(true)}
                  className="text-[11px] text-amber-400 hover:underline inline-flex items-center gap-1"
                >
                  <AlertTriangle className="h-3 w-3" />
                  {diagnosticCount} parsing note{diagnosticCount === 1 ? "" : "s"}
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {/* Card 1: Overall ATS Score */}
              <div className="rounded-xl border border-emerald-500/25 bg-card/70 p-3 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-muted-foreground">Overall ATS Score</span>
                  <Badge variant="outline" className={`text-[9px] px-1.5 py-0 ${getBandBadgeClasses(result.readiness_band)}`}>
                    {result.readiness_band}
                  </Badge>
                </div>
                <div className="text-lg font-bold font-display text-foreground">
                  {result.overall_score}/100
                </div>
                <p className="text-[11px] text-muted-foreground leading-snug">
                  Weighted composite across structure, relevance, skills, and impact.
                </p>
              </div>

              {/* Card 2: Parsing Compatibility */}
              <div className="rounded-xl border border-border/70 bg-card/70 p-3 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-muted-foreground">Parsing Compatibility</span>
                  <Badge variant="outline" className="text-[9px] px-1.5 py-0 border-teal-500/30 text-teal-300 bg-teal-500/10">
                    {getMetricStatus(result.parsing_compatibility_score ?? 100, [85, "Clean Format", "Check Notes", "Fix Header"])}
                  </Badge>
                </div>
                <div className="text-lg font-bold font-display text-foreground">
                  {result.parsing_compatibility_score ?? 100}/100
                </div>
                <p className="text-[11px] text-muted-foreground leading-snug">
                  Header completeness, readable structure, and anti-stuffing checks.
                </p>
              </div>

              {/* Card 3: Job Description Match */}
              <div
                className={`rounded-xl border p-3 space-y-1.5 ${
                  result.job_match_score != null
                    ? "border-border/70 bg-card/70"
                    : "border-dashed border-border/60 bg-background/40"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-muted-foreground">Job Description Match</span>
                  <Badge
                    variant="outline"
                    className={`text-[9px] px-1.5 py-0 ${
                      result.job_match_score != null
                        ? "border-emerald-500/30 text-emerald-300 bg-emerald-500/10"
                        : "border-border/70 text-muted-foreground"
                    }`}
                  >
                    {result.job_match_score != null
                      ? getMetricStatus(result.job_match_score, [70, "Strong Fit", "Partial Match", "Low Overlap"])
                      : "Unavailable"}
                  </Badge>
                </div>
                <div className={`text-lg font-bold font-display ${result.job_match_score != null ? "text-foreground" : "text-muted-foreground"}`}>
                  {result.job_match_score != null ? `${result.job_match_score}/100` : "No JD — N/A"}
                </div>
                <p className="text-[11px] text-muted-foreground leading-snug">
                  {result.job_match_score != null
                    ? "TF-IDF cosine, LSA semantics, and required JD skill alignment."
                    : "Paste a job description above to measure job-specific alignment."}
                </p>
              </div>

              {/* Card 4: General Resume Quality */}
              <div className="rounded-xl border border-border/70 bg-card/70 p-3 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-muted-foreground">General Resume Quality</span>
                  <Badge variant="outline" className="text-[9px] px-1.5 py-0 border-emerald-500/30 text-emerald-300 bg-emerald-500/10">
                    {getMetricStatus(result.general_quality_score ?? result.overall_score, [75, "Strong Draft", "Solid Base", "Needs Depth"])}
                  </Badge>
                </div>
                <div className="text-lg font-bold font-display text-foreground">
                  {result.general_quality_score ?? result.overall_score}/100
                </div>
                <p className="text-[11px] text-muted-foreground leading-snug">
                  Evaluates summary, action verbs, quantified metrics, and experience depth.
                </p>
              </div>
            </div>
          </div>

          {/* C & D. Progressive Disclosure Tabs: Recommendations | Keyword Analysis | Breakdown */}
          <Tabs
            value={activeTab}
            onValueChange={(val) => setActiveTab(val as "recommendations" | "keywords" | "breakdown")}
            className="w-full"
          >
            <TabsList className="grid w-full grid-cols-3 h-9 rounded-xl bg-background/70 border border-border/70 p-1">
              <TabsTrigger
                value="recommendations"
                className="text-[11px] rounded-lg gap-1 data-[state=active]:bg-emerald-600 data-[state=active]:text-white"
              >
                <Lightbulb className="h-3 w-3 shrink-0" />
                <span className="truncate">Actions ({orderedRecommendations.length})</span>
              </TabsTrigger>
              <TabsTrigger
                value="keywords"
                className="text-[11px] rounded-lg gap-1 data-[state=active]:bg-emerald-600 data-[state=active]:text-white"
              >
                <Tag className="h-3 w-3 shrink-0" />
                <span className="truncate">Keywords</span>
              </TabsTrigger>
              <TabsTrigger
                value="breakdown"
                className="text-[11px] rounded-lg gap-1 data-[state=active]:bg-emerald-600 data-[state=active]:text-white"
              >
                <BarChart3 className="h-3 w-3 shrink-0" />
                <span className="truncate">Breakdown</span>
              </TabsTrigger>
            </TabsList>

            {/* Tab 1: Prioritized Recommendations */}
            <TabsContent value="recommendations" className="space-y-2.5 pt-1">
              {orderedRecommendations.length > 0 ? (
                orderedRecommendations.map((rec, idx) => {
                  const priorityStyles =
                    rec.priority === "high"
                      ? "bg-rose-500/15 text-rose-300 border-rose-500/35"
                      : rec.priority === "medium"
                      ? "bg-amber-500/15 text-amber-300 border-amber-500/35"
                      : "bg-teal-500/15 text-teal-300 border-teal-500/35";
                  return (
                    <div
                      key={`${rec.category}-${idx}`}
                      className="rounded-xl border border-border/70 bg-card/75 p-3 space-y-2 text-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-semibold text-foreground leading-snug">{rec.title}</span>
                        <Badge variant="outline" className={`text-[9px] uppercase shrink-0 ${priorityStyles}`}>
                          {rec.priority}
                        </Badge>
                      </div>
                      <p className="text-[11px] text-muted-foreground leading-relaxed">{rec.detail}</p>
                      <div className="rounded-lg bg-emerald-500/[0.06] border border-emerald-500/20 px-2.5 py-1.5 text-[11px] text-foreground/90">
                        <span className="font-semibold text-emerald-400">Suggested improvement: </span>
                        {getSuggestedImprovement(rec.category)}
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-4 flex items-center gap-2.5 text-xs text-emerald-300">
                  <ShieldCheck className="h-4 w-4 shrink-0" />
                  <span>Strong alignment — no priority improvement warnings detected.</span>
                </div>
              )}
            </TabsContent>

            {/* Tab 2: Keyword Analysis */}
            <TabsContent value="keywords" className="space-y-3 pt-1">
              <div className="rounded-xl border border-teal-500/25 bg-teal-500/[0.06] px-3 py-2 text-[11px] text-muted-foreground">
                <span className="font-semibold text-teal-300">Gap Check Only: </span>
                Only include keywords and skills on your resume if you genuinely possess verifiable experience with them.
              </div>

              {/* Matched Keywords */}
              {result.matched_keywords.length > 0 && (
                <Collapsible defaultOpen className="rounded-xl border border-border/70 bg-card/70 p-3 space-y-2">
                  <CollapsibleTrigger className="w-full flex items-center justify-between text-xs font-semibold text-emerald-400">
                    <span>Matched Keywords ({result.matched_keywords.length})</span>
                    <ChevronDown className="h-3.5 w-3.5" />
                  </CollapsibleTrigger>
                  <CollapsibleContent className="space-y-2 pt-1">
                    <div className="flex flex-wrap gap-1.5">
                      {(showAllMatched
                        ? result.matched_keywords
                        : result.matched_keywords.slice(0, KEYWORD_PREVIEW_LIMIT)
                      ).map((kw) => (
                        <span
                          key={kw}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] bg-emerald-500/10 text-emerald-300 border border-emerald-500/25"
                        >
                          <Check className="h-2.5 w-2.5" />
                          {kw}
                        </span>
                      ))}
                    </div>
                    {result.matched_keywords.length > KEYWORD_PREVIEW_LIMIT && (
                      <button
                        type="button"
                        onClick={() => setShowAllMatched((v) => !v)}
                        className="text-[11px] text-teal-300 hover:underline"
                      >
                        {showAllMatched
                          ? "Show fewer keywords"
                          : `Show all ${result.matched_keywords.length} matched keywords`}
                      </button>
                    )}
                  </CollapsibleContent>
                </Collapsible>
              )}

              {/* Missing Keywords */}
              {result.missing_keywords.length > 0 && (
                <Collapsible defaultOpen className="rounded-xl border border-border/70 bg-card/70 p-3 space-y-2">
                  <CollapsibleTrigger className="w-full flex items-center justify-between text-xs font-semibold text-amber-300">
                    <span>Missing Keywords ({result.missing_keywords.length}) — Gap Check Only</span>
                    <ChevronDown className="h-3.5 w-3.5" />
                  </CollapsibleTrigger>
                  <CollapsibleContent className="space-y-2 pt-1">
                    <div className="flex flex-wrap gap-1.5">
                      {(showAllMissing
                        ? result.missing_keywords
                        : result.missing_keywords.slice(0, KEYWORD_PREVIEW_LIMIT)
                      ).map((kw) => (
                        <span
                          key={kw}
                          className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] bg-amber-500/10 text-amber-300 border border-amber-500/25"
                        >
                          {kw}
                        </span>
                      ))}
                    </div>
                    {result.missing_keywords.length > KEYWORD_PREVIEW_LIMIT && (
                      <button
                        type="button"
                        onClick={() => setShowAllMissing((v) => !v)}
                        className="text-[11px] text-amber-300 hover:underline"
                      >
                        {showAllMissing
                          ? "Show fewer missing keywords"
                          : `Show all ${result.missing_keywords.length} missing keywords`}
                      </button>
                    )}
                  </CollapsibleContent>
                </Collapsible>
              )}

              {/* Job Requirements Skill Breakdown */}
              {hasJdSkillRequirements && (
                <Collapsible defaultOpen className="rounded-xl border border-border/70 bg-card/70 p-3 space-y-2.5 text-xs">
                  <CollapsibleTrigger className="w-full flex items-center justify-between font-semibold text-foreground">
                    <span>Job Requirements Skill Breakdown</span>
                    <ChevronDown className="h-3.5 w-3.5" />
                  </CollapsibleTrigger>
                  <CollapsibleContent className="space-y-2.5 pt-1">
                    {(requiredMatched.length > 0 || requiredMissing.length > 0) && (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                          <span>Required Skills Coverage</span>
                          <span className="font-semibold text-foreground">
                            {requiredMatched.length} / {requiredMatched.length + requiredMissing.length}
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {requiredMatched.slice(0, 10).map((s) => (
                            <span
                              key={`req-m-${s}`}
                              className="px-2 py-0.5 rounded-md text-[10px] bg-emerald-500/10 text-emerald-300 border border-emerald-500/20"
                            >
                              ✓ {s}
                            </span>
                          ))}
                          {requiredMissing.slice(0, 10).map((s) => (
                            <span
                              key={`req-x-${s}`}
                              className="px-2 py-0.5 rounded-md text-[10px] bg-rose-500/10 text-rose-300 border border-rose-500/20"
                            >
                              Gap: {s}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {(preferredMatched.length > 0 || preferredMissing.length > 0) && (
                      <div className="space-y-1.5 border-t border-border/50 pt-2">
                        <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                          <span>Preferred Skills Coverage</span>
                          <span className="font-semibold text-foreground">
                            {preferredMatched.length} / {preferredMatched.length + preferredMissing.length}
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {preferredMatched.slice(0, 8).map((s) => (
                            <span
                              key={`pref-m-${s}`}
                              className="px-2 py-0.5 rounded-md text-[10px] bg-teal-500/10 text-teal-300 border border-teal-500/20"
                            >
                              ✓ {s}
                            </span>
                          ))}
                          {preferredMissing.slice(0, 8).map((s) => (
                            <span
                              key={`pref-x-${s}`}
                              className="px-2 py-0.5 rounded-md text-[10px] bg-amber-500/10 text-amber-300 border border-amber-500/20"
                            >
                              Gap: {s}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </CollapsibleContent>
                </Collapsible>
              )}

              {result.matched_keywords.length === 0 &&
                result.missing_keywords.length === 0 &&
                !hasJdSkillRequirements && (
                  <div className="rounded-xl border border-dashed border-border/70 p-4 text-center text-xs text-muted-foreground">
                    Add skills or paste a target Job Description to compare keyword overlap.
                  </div>
                )}
            </TabsContent>

            {/* Tab 3: Category Breakdown */}
            <TabsContent value="breakdown" className="space-y-2 pt-1">
              {result.categories.map((cat) => (
                <div
                  key={cat.key}
                  className="p-3 rounded-xl border border-border/70 bg-card/70 space-y-1.5"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-foreground">{cat.label}</span>
                    <span className="font-semibold text-emerald-400">
                      {cat.score}/{cat.max_score}{" "}
                      <span className="text-muted-foreground font-normal">({cat.percentage}%)</span>
                    </span>
                  </div>
                  <Progress value={cat.percentage} className="h-1.5" />
                  <p className="text-[11px] text-muted-foreground leading-relaxed">{cat.explanation}</p>
                </div>
              ))}
            </TabsContent>
          </Tabs>

          {/* E. Advanced Technical & NLP Analysis (Collapsible Progressive Disclosure) */}
          <Collapsible
            open={advancedOpen}
            onOpenChange={setAdvancedOpen}
            className="rounded-xl border border-border/70 bg-background/40"
          >
            <CollapsibleTrigger className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs font-medium text-foreground hover:bg-muted/25 rounded-xl transition-colors">
              <span className="flex items-center gap-2 min-w-0">
                <Cpu className="h-3.5 w-3.5 text-teal-400 shrink-0" />
                <span className="truncate">Advanced Technical & NLP Analysis</span>
              </span>
              <span className="flex items-center gap-2 shrink-0">
                <Badge variant="outline" className="text-[10px] font-normal hidden sm:inline-flex">
                  TF-IDF {result.tfidf_cosine_similarity.toFixed(2)} • {result.stats.word_count ?? 0}w
                </Badge>
                {advancedOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              </span>
            </CollapsibleTrigger>

            <CollapsibleContent className="px-3.5 pb-3.5 pt-1 space-y-3 border-t border-border/50">
              {/* Similarity & Text Statistics */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-2 text-[11px]">
                <div className="rounded-lg bg-card/70 border border-border/60 p-2">
                  <div className="text-muted-foreground">TF-IDF Cosine</div>
                  <div className="text-sm font-bold text-foreground">{result.tfidf_cosine_similarity.toFixed(2)}</div>
                </div>
                <div className="rounded-lg bg-card/70 border border-border/60 p-2">
                  <div className="text-muted-foreground">LSA Semantic</div>
                  <div className="text-sm font-bold text-foreground">
                    {typeof result.semantic_embedding_similarity === "number"
                      ? result.semantic_embedding_similarity.toFixed(2)
                      : "N/A"}
                  </div>
                </div>
                <div className="rounded-lg bg-card/70 border border-border/60 p-2">
                  <div className="text-muted-foreground">Word Count</div>
                  <div className="text-sm font-bold text-foreground">{result.stats.word_count ?? 0}</div>
                </div>
                <div className="rounded-lg bg-card/70 border border-border/60 p-2">
                  <div className="text-muted-foreground">Action Verbs</div>
                  <div className="text-sm font-bold text-foreground">{result.stats.action_verb_count ?? 0}</div>
                </div>
                <div className="rounded-lg bg-card/70 border border-border/60 p-2 col-span-2 sm:col-span-2">
                  <div className="text-muted-foreground">Quantifiable Achievements</div>
                  <div className="text-sm font-bold text-foreground">
                    {result.stats.quantified_metrics_count ?? 0} quantified metric(s)
                  </div>
                </div>
              </div>

              {/* Parsing & Formatting Diagnostics */}
              {((result.formatting_issues?.length ?? 0) > 0 || result.warnings.length > 0) && (
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-2.5 space-y-1.5 text-[11px]">
                  <div className="font-semibold text-amber-300">Parsing & Formatting Diagnostics</div>
                  {[...(result.formatting_issues || []), ...result.warnings].map((msg, i) => (
                    <div key={i} className="flex items-start gap-1.5 text-amber-200/90">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                      <span>{msg}</span>
                    </div>
                  ))}
                </div>
              )}

              {/* NLP Named Entities */}
              {result.extracted_entities &&
                Object.values(result.extracted_entities).some((arr) => Array.isArray(arr) && arr.length > 0) && (
                  <div className="rounded-xl border border-border/60 bg-card/60 p-2.5 space-y-1 text-[11px]">
                    <div className="font-semibold text-foreground">NLP Named Entities Detected</div>
                    {Object.entries(result.extracted_entities).map(([group, vals]) =>
                      vals && vals.length > 0 ? (
                        <div key={group} className="text-muted-foreground">
                          <span className="capitalize font-medium text-foreground/85">{group}:</span>{" "}
                          {vals.slice(0, 8).join(", ")}
                        </div>
                      ) : null,
                    )}
                  </div>
                )}

              {/* ML Alignment Benchmark */}
              {result.ml_assessment && result.ml_assessment.predicted_score != null && (
                <div className="rounded-xl border border-border/60 bg-card/60 p-2.5 space-y-1 text-[11px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-foreground">ML Alignment Benchmark</span>
                    <Badge variant="outline" className="text-[10px]">
                      {result.ml_assessment.predicted_tier || "Evaluated"} ({result.ml_assessment.predicted_score}/100)
                    </Badge>
                  </div>
                  <p className="text-muted-foreground">
                    CV Accuracy: {Math.round((result.ml_assessment.cv_accuracy_mean ?? 0) * 100)}% • Holdout Acc:{" "}
                    {Math.round((result.ml_assessment.holdout_accuracy ?? 0) * 100)}% • Holdout MAE:{" "}
                    {result.ml_assessment.holdout_mae ?? "N/A"}
                  </p>
                  {result.ml_assessment.dataset_disclosure && (
                    <p className="text-[10px] text-muted-foreground/90 leading-snug">
                      {result.ml_assessment.dataset_disclosure}
                    </p>
                  )}
                </div>
              )}

              {/* Methodology Note */}
              <div className="flex items-start gap-1.5 text-[10px] text-muted-foreground leading-relaxed pt-1 border-t border-border/40">
                <Info className="h-3 w-3 shrink-0 mt-0.5" />
                <span>{result.methodology_note}</span>
              </div>
            </CollapsibleContent>
          </Collapsible>

          {/* F. Compact Expandable Evaluation History */}
          {history.length > 0 && (
            <Collapsible
              open={historyOpen}
              onOpenChange={setHistoryOpen}
              className="rounded-xl border border-border/70 bg-background/40"
            >
              <CollapsibleTrigger className="w-full px-3.5 py-2.5 flex items-center justify-between text-xs font-medium text-muted-foreground hover:text-foreground transition-colors">
                <span className="flex items-center gap-2">
                  <History className="h-3.5 w-3.5 text-emerald-400" />
                  <span>Evaluation History ({history.length})</span>
                </span>
                {historyOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              </CollapsibleTrigger>
              <CollapsibleContent className="px-3.5 pb-3 pt-1 space-y-1.5 max-h-44 overflow-y-auto border-t border-border/50">
                {history.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 text-[11px] px-2.5 py-1.5 rounded-lg bg-card/70 border border-border/60"
                  >
                    <span className="truncate text-foreground/90">
                      {item.target_role || "General"}{" "}
                      <span className="text-muted-foreground">
                        ({item.mode === "jd_matched" ? "JD Match" : "Baseline"})
                      </span>
                    </span>
                    <Badge variant="outline" className="text-[10px] text-emerald-400 border-emerald-500/30 shrink-0">
                      {item.overall_score}/100
                    </Badge>
                  </div>
                ))}
              </CollapsibleContent>
            </Collapsible>
          )}
        </div>
      )}
    </div>
  );
};
