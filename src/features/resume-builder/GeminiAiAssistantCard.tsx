import { useState } from "react";
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Loader2,
  Plus,
  Sparkles,
  Wand2,
} from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  api,
  type AnalyzeJdResponse,
  type ImproveResumeResponse,
  type RewriteResumeResponse,
} from "@/lib/api";
import type { ResumeData } from "@/features/resume-builder/types";

interface GeminiAiAssistantCardProps {
  data: ResumeData;
  onUpdateField: <K extends keyof ResumeData>(field: K, value: ResumeData[K]) => void;
  onApplyRewrite: (rewrite: RewriteResumeResponse, mode: "all" | "summary") => void;
}

export function GeminiAiAssistantCard({
  data,
  onUpdateField,
  onApplyRewrite,
}: GeminiAiAssistantCardProps) {
  const [expanded, setExpanded] = useState(true);
  const [activeAction, setActiveAction] = useState<"jd" | "improve" | "rewrite" | null>(null);
  const [jdAnalysis, setJdAnalysis] = useState<AnalyzeJdResponse | null>(null);
  const [improvements, setImprovements] = useState<ImproveResumeResponse | null>(null);
  const [rewritePreview, setRewritePreview] = useState<RewriteResumeResponse | null>(null);
  const [confirmPossessSkill, setConfirmPossessSkill] = useState(false);

  const jdText = (data.targetJobDescription || "").trim();
  const targetRole = (data.headline || data.targetJobTitle || data.experience?.[0]?.role || "").trim();

  const existingSkillsLower = new Set(
    (data.skills || "")
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
  );

  const appendSkill = (skill: string) => {
    if (existingSkillsLower.has(skill.toLowerCase())) return;
    if (!confirmPossessSkill) {
      toast.info("Confirm that you genuinely hold a skill before adding it.");
      return;
    }
    const current = (data.skills || "").trim();
    const updated = current ? `${current}, ${skill}` : skill;
    onUpdateField("skills", updated);
    toast.success(`Added verified skill "${skill}"`);
  };

  const handleAnalyzeJd = async () => {
    if (jdText.length < 20) {
      toast.error("Paste a Job Description (at least 20 characters) to analyze.");
      return;
    }
    setActiveAction("jd");
    try {
      const result = await api.analyzeJd({
        job_description: jdText,
        target_role: targetRole || undefined,
      });
      setJdAnalysis(result);
      if (result.source === "fallback" && result.warnings.length > 0) {
        toast.info(result.warnings[0]);
      } else {
        toast.success("Job description analyzed with Gemini AI");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to analyze job description.");
    } finally {
      setActiveAction(null);
    }
  };

  const handleImproveResume = async () => {
    setActiveAction("improve");
    try {
      const result = await api.improveResume({
        resume_data: data as unknown as Record<string, unknown>,
        target_role: targetRole || undefined,
        job_description: jdText || undefined,
      });
      setImprovements(result);
      if (result.source === "fallback" && result.warnings.length > 0) {
        toast.info(result.warnings[0]);
      } else {
        toast.success("AI improvement suggestions ready");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to generate improvement suggestions.");
    } finally {
      setActiveAction(null);
    }
  };

  const handleRewriteResume = async () => {
    setActiveAction("rewrite");
    try {
      const result = await api.rewriteResume({
        resume_data: data as unknown as Record<string, unknown>,
        target_role: targetRole || undefined,
        job_description: jdText || undefined,
      });
      setRewritePreview(result);
      if (result.source === "fallback" && result.warnings.length > 0) {
        toast.info(result.warnings[0]);
      } else {
        toast.success("Tailored rewrite preview generated — review before applying");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to rewrite resume draft.");
    } finally {
      setActiveAction(null);
    }
  };

  return (
    <div className="glass-panel rounded-2xl border border-border/80 overflow-hidden transition-all">
      <div className="px-4 py-3 border-b border-border/60 flex items-center justify-between gap-2 bg-card/40">
        <div className="flex items-center gap-2 min-w-0">
          <div className="h-7 w-7 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
            <Sparkles className="h-3.5 w-3.5" />
          </div>
          <div className="min-w-0">
            <h3 className="text-xs font-semibold text-foreground truncate">
              Gemini AI Job & Resume Coach
            </h3>
            <p className="text-[11px] text-muted-foreground truncate">
              JD analysis, resume audit, and role-specific rewriting
            </p>
          </div>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => setExpanded((v) => !v)}
          className="h-7 w-7 p-0 shrink-0"
          aria-label={expanded ? "Collapse AI Coach" : "Expand AI Coach"}
        >
          {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </Button>
      </div>

      {expanded && (
        <div className="p-4 space-y-3">
          <div className="space-y-1.5">
            <Label className="text-[11px] text-muted-foreground">
              Target Job Description (Optional — powers JD Analysis, Tailoring & Rewrite)
            </Label>
            <Textarea
              placeholder="Paste the job posting description here to extract required skills, tailor your resume, and get specific improvement tips..."
              value={data.targetJobDescription || ""}
              onChange={(e) => onUpdateField("targetJobDescription", e.target.value)}
              rows={3}
              className="text-xs bg-background/60 leading-relaxed"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={handleAnalyzeJd}
              disabled={activeAction !== null}
              className="h-8 text-[11px] gap-1.5 rounded-xl bg-background/60"
            >
              {activeAction === "jd" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <ClipboardList className="h-3.5 w-3.5 text-primary" />
              )}
              Analyze JD
            </Button>

            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={handleImproveResume}
              disabled={activeAction !== null}
              className="h-8 text-[11px] gap-1.5 rounded-xl bg-background/60"
            >
              {activeAction === "improve" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <AlertCircle className="h-3.5 w-3.5 text-primary" />
              )}
              AI Suggestions
            </Button>

            <Button
              type="button"
              size="sm"
              onClick={handleRewriteResume}
              disabled={activeAction !== null}
              className="h-8 text-[11px] gap-1.5 rounded-xl hero-gradient text-primary-foreground"
            >
              {activeAction === "rewrite" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Wand2 className="h-3.5 w-3.5" />
              )}
              Tailor Resume
            </Button>
          </div>

          {/* JD Analysis Output */}
          {jdAnalysis && (
            <div className="rounded-xl border border-border/70 bg-background/70 p-3 space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-foreground">
                  JD Breakdown: {jdAnalysis.target_role} ({jdAnalysis.seniority_level})
                </span>
                <Badge variant={jdAnalysis.source === "gemini" ? "default" : "secondary"} className="text-[10px]">
                  {jdAnalysis.source === "gemini" ? `Gemini (${jdAnalysis.model_used || "AI"})` : "Fallback"}
                </Badge>
              </div>

              {jdAnalysis.required_skills.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-medium text-muted-foreground">
                    Required Skills (gap check — only add skills you genuinely hold):
                  </p>
                  <label className="flex items-center gap-1.5 text-[10px] text-amber-600 dark:text-amber-400 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={confirmPossessSkill}
                      onChange={(e) => setConfirmPossessSkill(e.target.checked)}
                      className="rounded border-border"
                    />
                    I confirm I genuinely hold the skill I click below (never add unpossessed skills).
                  </label>
                  <div className="flex flex-wrap gap-1">
                    {jdAnalysis.required_skills.map((skill) => {
                      const has = existingSkillsLower.has(skill.toLowerCase());
                      return (
                        <button
                          key={skill}
                          type="button"
                          onClick={() => appendSkill(skill)}
                          disabled={has || !confirmPossessSkill}
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] border transition-colors ${
                            has
                              ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30 cursor-default"
                              : confirmPossessSkill
                              ? "bg-card hover:bg-primary/10 border-border text-foreground cursor-pointer"
                              : "bg-muted/40 border-border/60 text-muted-foreground cursor-not-allowed opacity-75"
                          }`}
                        >
                          {has ? <Check className="h-2.5 w-2.5" /> : <Plus className="h-2.5 w-2.5 text-primary" />}
                          {skill}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {jdAnalysis.tailoring_tips.length > 0 && (
                <ul className="space-y-1 text-[11px] text-muted-foreground list-disc pl-4">
                  {jdAnalysis.tailoring_tips.slice(0, 4).map((tip, idx) => (
                    <li key={idx}>{tip}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {/* Resume Improvement Suggestions Output */}
          {improvements && (
            <div className="rounded-xl border border-border/70 bg-background/70 p-3 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-foreground">AI Resume Review</span>
                <Badge variant={improvements.source === "gemini" ? "default" : "secondary"} className="text-[10px]">
                  {improvements.source === "gemini" ? `Gemini (${improvements.model_used || "AI"})` : "Fallback"}
                </Badge>
              </div>
              <p className="text-[11px] text-muted-foreground">{improvements.overall_assessment}</p>
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {improvements.suggestions.map((item, idx) => (
                  <div key={idx} className="p-2 rounded-lg border border-border/60 bg-card/60 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium capitalize text-[11px] text-foreground">
                        {item.section.replace("_", " ")}
                      </span>
                      <Badge
                        variant={item.priority === "high" ? "destructive" : "secondary"}
                        className="text-[10px] uppercase"
                      >
                        {item.priority}
                      </Badge>
                    </div>
                    <p className="text-[11px] text-foreground/90">{item.issue}</p>
                    <p className="text-[11px] text-muted-foreground">{item.suggestion}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Tailor / Rewrite Preview Output */}
          {rewritePreview && (
            <div className="rounded-xl border border-primary/30 bg-primary/5 p-3 space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-foreground">Tailored Rewrite Ready</span>
                <Badge variant={rewritePreview.source === "gemini" ? "default" : "secondary"} className="text-[10px]">
                  {rewritePreview.source === "gemini" ? `Gemini (${rewritePreview.model_used || "AI"})` : "Fallback"}
                </Badge>
              </div>
              <p className="text-[11px] text-muted-foreground line-clamp-3">
                <strong>Summary:</strong> {rewritePreview.summary}
              </p>
              {rewritePreview.notes.length > 0 && (
                <p className="text-[11px] text-muted-foreground">
                  {rewritePreview.notes[0]}
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    onApplyRewrite(rewritePreview, "all");
                    setRewritePreview(null);
                  }}
                  className="h-7 text-[11px] hero-gradient text-primary-foreground rounded-lg"
                >
                  <Check className="h-3 w-3 mr-1" /> Apply Summary & Rewritten Bullets
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    onApplyRewrite(rewritePreview, "summary");
                    setRewritePreview(null);
                  }}
                  className="h-7 text-[11px] rounded-lg"
                >
                  Apply Summary Only
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setRewritePreview(null)}
                  className="h-7 text-[11px] rounded-lg"
                >
                  Dismiss
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
