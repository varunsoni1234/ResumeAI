import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  FileCheck,
  FileText,
  History,
  Info,
  Loader2,
  RefreshCw,
  Sliders,
  Target,
  Upload,
} from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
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
  const [showHistory, setShowHistory] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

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
        if (onUpdateField && saveHistory && res.overall_score !== data.atsScore) {
          onUpdateField("atsScore", res.overall_score);
        }
        try {
          const hist = await api.atsHistory(resumeId || null);
          setHistory(hist);
        } catch {
          // Non-fatal if history list fails
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Failed to run ML ATS evaluation.";
        setErrorMsg(msg);
      } finally {
        setLoading(false);
      }
    },
    [user, resumeId, data, useCustomWeights, weights, onUpdateField]
  );

  // Run initial evaluation when opening ATS tab cleanly
  useEffect(() => {
    if (user && !result && !loading) {
      void runAnalysis(false);
    }
    // Intentionally run on initial mount/auth hydration only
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

  const getBandStyle = (band: AtsEvaluateResponse["readiness_band"]) => {
    if (band === "Excellent") return "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30";
    if (band === "Strong") return "bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/30";
    if (band === "Moderate") return "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30";
    return "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/30";
  };

  return (
    <div className="glass-panel rounded-2xl border border-border/80 p-5 space-y-4">
      {/* Header & Score Dial */}
      <div className="flex items-start justify-between gap-3 border-b border-border/60 pb-3.5">
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
            <FileCheck className="h-4.5 w-4.5" />
          </div>
          <div>
            <h4 className="font-display font-semibold text-sm text-foreground flex items-center gap-2">
              NLP & TF-IDF ATS Engine
            </h4>
            <p className="text-[11px] text-muted-foreground">
              {result
                ? `${result.mode === "jd_matched" ? "JD-Matched Mode" : "Role Baseline Mode"} • ${result.target_role_used}`
                : "Evaluates TF-IDF similarity, keywords, skills, impact, and structure"}
            </p>
          </div>
        </div>

        <div className="text-right shrink-0">
          <div className="text-2xl font-bold font-display text-foreground leading-none">
            {result ? result.overall_score : "--"}
            <span className="text-xs text-muted-foreground font-normal">/100</span>
          </div>
          {result && (
            <Badge variant="outline" className={`text-[10px] mt-1 font-medium ${getBandStyle(result.readiness_band)}`}>
              {result.readiness_band} Readiness
            </Badge>
          )}
        </div>
      </div>

      {/* Controls: Target JD & Weights */}
      <div className="space-y-2.5">
        {onUpdateField && (
          <div className="space-y-1">
            <Label className="text-[11px] text-muted-foreground">
              Target Job Description (paste JD or HTML snippet for TF-IDF alignment)
            </Label>
            <Textarea
              placeholder="Paste full Job Description here to measure semantic similarity and missing keywords..."
              value={data.targetJobDescription || ""}
              onChange={(e) => onUpdateField("targetJobDescription", e.target.value)}
              rows={3}
              className="text-xs bg-background/60"
            />
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            onClick={() => void runAnalysis(true)}
            disabled={loading || !user}
            className="flex-1 h-8 text-xs gap-1.5 rounded-xl hero-gradient text-primary-foreground"
          >
            {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            {loading ? "Scoring Resume..." : "Run ML ATS Analysis"}
          </Button>

          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => fileInputRef.current?.click()}
            disabled={parsingFile || !user}
            className="h-8 text-[11px] gap-1 rounded-xl bg-background/60"
          >
            {parsingFile ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5 text-primary" />}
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
            variant="outline"
            onClick={() => setShowWeights((v) => !v)}
            className="h-8 text-[11px] gap-1 rounded-xl bg-background/60"
          >
            <Sliders className="h-3.5 w-3.5 text-primary" />
            Weights
          </Button>
        </div>

        {showWeights && (
          <div className="rounded-xl border border-border/70 bg-background/60 p-3 space-y-2.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <label className="flex items-center gap-2 text-[11px] font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={useCustomWeights}
                  onChange={(e) => setUseCustomWeights(e.target.checked)}
                  className="rounded border-border"
                />
                Use custom weighted scoring (auto-normalized to 100)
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
            <div className="grid grid-cols-3 gap-2">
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
                    className="h-7 text-xs px-2"
                  />
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
          {errorMsg}
        </div>
      )}

      {parsedSummary && (
        <div className="rounded-xl border border-primary/25 bg-primary/5 p-3 space-y-2 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-foreground flex items-center gap-1.5">
              <FileText className="h-3.5 w-3.5 text-primary" />
              Parsed File: {parsedSummary.filename} ({parsedSummary.file_type.toUpperCase()})
            </span>
            <Badge variant="outline" className="text-[10px]">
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

      {result && (
        <>
          <div className="space-y-2.5">
            <Progress value={result.overall_score} className="h-2" />

            {/* Separated Evaluation Dimensions */}
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-xl border border-border/70 bg-background/60 p-2 text-center">
                <div className="text-[10px] text-muted-foreground">General Quality</div>
                <div className="text-sm font-bold text-foreground">
                  {result.general_quality_score ?? result.overall_score}/100
                </div>
              </div>
              <div className="rounded-xl border border-border/70 bg-background/60 p-2 text-center">
                <div className="text-[10px] text-muted-foreground">Parsing Compat.</div>
                <div className="text-sm font-bold text-foreground">
                  {result.parsing_compatibility_score ?? 100}/100
                </div>
              </div>
              <div className="rounded-xl border border-border/70 bg-background/60 p-2 text-center">
                <div className="text-[10px] text-muted-foreground">Job Match</div>
                <div className="text-sm font-bold text-foreground">
                  {result.job_match_score != null ? `${result.job_match_score}/100` : "No JD — N/A"}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
              <span>
                TF-IDF: <strong className="text-foreground">{result.tfidf_cosine_similarity.toFixed(2)}</strong>
                {typeof result.semantic_embedding_similarity === "number" && (
                  <>
                    {" "}• LSA Semantic:{" "}
                    <strong className="text-foreground">{result.semantic_embedding_similarity.toFixed(2)}</strong>
                  </>
                )}
              </span>
              <span>
                Words: <strong className="text-foreground">{result.stats.word_count ?? 0}</strong> • Action Verbs:{" "}
                <strong className="text-foreground">{result.stats.action_verb_count ?? 0}</strong> • Metrics:{" "}
                <strong className="text-foreground">{result.stats.quantified_metrics_count ?? 0}</strong>
              </span>
            </div>
          </div>

          {/* Formatting Diagnostics */}
          {result.formatting_issues && result.formatting_issues.length > 0 && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 space-y-1 text-xs">
              <div className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">Formatting & ATS Parsing Notes</div>
              {result.formatting_issues.map((issue, i) => (
                <div key={i} className="flex items-start gap-2 text-amber-700 dark:text-amber-300 text-[11px]">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                  <span>{issue}</span>
                </div>
              ))}
            </div>
          )}

          {/* Anti-Stuffing / Readability Warnings */}
          {result.warnings.length > 0 && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 space-y-1 text-xs">
              {result.warnings.map((w, i) => (
                <div key={i} className="flex items-start gap-2 text-amber-700 dark:text-amber-300 text-[11px]">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                  <span>{w}</span>
                </div>
              ))}
            </div>
          )}

          {/* Category Breakdown */}
          <div className="space-y-2">
            <h5 className="text-xs font-semibold text-foreground flex items-center gap-1.5">
              <Target className="h-3.5 w-3.5 text-primary" /> Category Breakdown
            </h5>
            <div className="space-y-2">
              {result.categories.map((cat) => (
                <div
                  key={cat.key}
                  className="p-2.5 rounded-xl border border-border/70 bg-background/60 space-y-1.5"
                >
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-medium text-foreground">{cat.label}</span>
                    <span className="font-semibold text-foreground">
                      {cat.score}/{cat.max_score} <span className="text-muted-foreground font-normal">({cat.percentage}%)</span>
                    </span>
                  </div>
                  <Progress value={cat.percentage} className="h-1.5" />
                  <p className="text-[11px] text-muted-foreground leading-relaxed">{cat.explanation}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Matched & Missing Keywords */}
          <div className="space-y-2.5">
            {result.matched_keywords.length > 0 && (
              <div className="space-y-1">
                <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                  Matched Keywords ({result.matched_keywords.length})
                </span>
                <div className="flex flex-wrap gap-1">
                  {result.matched_keywords.map((kw) => (
                    <span
                      key={kw}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20"
                    >
                      <Check className="h-2.5 w-2.5" />
                      {kw}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Required vs Preferred JD Skills */}
            {((result.required_skills_matched?.length ?? 0) > 0 ||
              (result.required_skills_missing?.length ?? 0) > 0 ||
              (result.preferred_skills_matched?.length ?? 0) > 0 ||
              (result.preferred_skills_missing?.length ?? 0) > 0) && (
              <div className="rounded-xl border border-border/70 bg-background/60 p-2.5 space-y-2 text-[11px]">
                <div className="font-semibold text-foreground">Job Requirements Skill Breakdown</div>
                {(result.required_skills_matched?.length || result.required_skills_missing?.length) ? (
                  <div className="space-y-1">
                    <span className="text-muted-foreground">
                      Required Skills ({result.required_skills_matched?.length ?? 0} matched /{" "}
                      {(result.required_skills_matched?.length ?? 0) + (result.required_skills_missing?.length ?? 0)})
                    </span>
                    <div className="flex flex-wrap gap-1">
                      {(result.required_skills_matched || []).map((s) => (
                        <span key={`req-m-${s}`} className="px-2 py-0.5 rounded-full text-[10px] bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                          ✓ {s}
                        </span>
                      ))}
                      {(result.required_skills_missing || []).map((s) => (
                        <span key={`req-x-${s}`} className="px-2 py-0.5 rounded-full text-[10px] bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
                          Missing: {s}
                        </span>
                      ))}
                    </div>
                  </div>
                ) : null}
                {(result.preferred_skills_matched?.length || result.preferred_skills_missing?.length) ? (
                  <div className="space-y-1">
                    <span className="text-muted-foreground">
                      Preferred Skills ({result.preferred_skills_matched?.length ?? 0} matched /{" "}
                      {(result.preferred_skills_matched?.length ?? 0) + (result.preferred_skills_missing?.length ?? 0)})
                    </span>
                    <div className="flex flex-wrap gap-1">
                      {(result.preferred_skills_matched || []).map((s) => (
                        <span key={`pref-m-${s}`} className="px-2 py-0.5 rounded-full text-[10px] bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">
                          ✓ {s}
                        </span>
                      ))}
                      {(result.preferred_skills_missing || []).map((s) => (
                        <span key={`pref-x-${s}`} className="px-2 py-0.5 rounded-full text-[10px] bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                          Gap: {s}
                        </span>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
            )}

            {result.missing_keywords.length > 0 && (
              <div className="space-y-1">
                <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                  Missing Keywords ({result.missing_keywords.length}) — Gap Check Only
                </span>
                <p className="text-[10px] text-muted-foreground">
                  Informational gap report — only include keywords on your resume if you genuinely possess that experience.
                </p>
                <div className="flex flex-wrap gap-1">
                  {result.missing_keywords.map((kw) => (
                    <span
                      key={kw}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/30"
                    >
                      {kw}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* NER Entities & ML Model Benchmark */}
          {result.extracted_entities &&
            Object.values(result.extracted_entities).some((arr) => Array.isArray(arr) && arr.length > 0) && (
              <div className="rounded-xl border border-border/70 bg-background/60 p-2.5 space-y-1 text-[10px]">
                <div className="font-semibold text-foreground text-[11px]">NLP Named Entities Detected</div>
                {Object.entries(result.extracted_entities).map(([group, vals]) =>
                  vals && vals.length > 0 ? (
                    <div key={group} className="text-muted-foreground">
                      <span className="capitalize font-medium text-foreground/80">{group}:</span>{" "}
                      {vals.slice(0, 8).join(", ")}
                    </div>
                  ) : null
                )}
              </div>
            )}

          {result.ml_assessment && result.ml_assessment.predicted_score != null && (
            <div className="rounded-xl border border-border/70 bg-background/60 p-2.5 space-y-1 text-[10px]">
              <div className="flex items-center justify-between gap-2 text-[11px]">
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
                <p className="text-muted-foreground/90 leading-snug">{result.ml_assessment.dataset_disclosure}</p>
              )}
            </div>
          )}

          {/* Actionable Recommendations */}
          {result.recommendations.length > 0 && (
            <div className="space-y-2">
              <h5 className="text-xs font-semibold text-foreground">Actionable Recommendations</h5>
              <div className="space-y-1.5">
                {result.recommendations.map((rec, idx) => (
                  <div
                    key={idx}
                    className="p-2.5 rounded-xl border border-border/70 bg-card/70 space-y-1 text-[11px]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-foreground">{rec.title}</span>
                      <Badge
                        variant={rec.priority === "high" ? "destructive" : "secondary"}
                        className="text-[9px] uppercase"
                      >
                        {rec.priority}
                      </Badge>
                    </div>
                    <p className="text-muted-foreground leading-relaxed">{rec.detail}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Evaluation History */}
          {history.length > 0 && (
            <div className="border-t border-border/60 pt-2">
              <button
                type="button"
                onClick={() => setShowHistory((v) => !v)}
                className="w-full flex items-center justify-between text-[11px] font-medium text-muted-foreground hover:text-foreground py-1"
              >
                <span className="flex items-center gap-1.5">
                  <History className="h-3.5 w-3.5" /> Recent Evaluation History ({history.length})
                </span>
                {showHistory ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              </button>
              {showHistory && (
                <div className="mt-2 space-y-1.5 max-h-40 overflow-y-auto">
                  {history.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between text-[11px] px-2.5 py-1.5 rounded-lg bg-background/60 border border-border/50"
                    >
                      <span className="truncate text-foreground/90">
                        {item.target_role || "General"} ({item.mode === "jd_matched" ? "JD" : "Role"})
                      </span>
                      <span className="font-semibold text-primary shrink-0">{item.overall_score}/100</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Methodology Transparency Note */}
          <div className="flex items-start gap-1.5 text-[10px] text-muted-foreground pt-1 border-t border-border/50 leading-relaxed">
            <Info className="h-3 w-3 shrink-0 mt-0.5" />
            <span>{result.methodology_note}</span>
          </div>
        </>
      )}
    </div>
  );
};
