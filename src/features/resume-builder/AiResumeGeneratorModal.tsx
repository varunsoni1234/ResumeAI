import { useEffect, useState } from "react";
import { AlertTriangle, Check, Loader2, Sparkles, Target, Wand2 } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { api, type ResumeGenerateResponse } from "@/lib/api";
import type { ResumeData, ResumeTheme } from "@/features/resume-builder/types";
import { themeMeta } from "@/features/resume-builder/data";

interface AiResumeGeneratorModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currentData: ResumeData;
  onApplyGenerated: (generated: ResumeData, recommendedTheme?: ResumeTheme) => void;
}

export function AiResumeGeneratorModal({
  open,
  onOpenChange,
  currentData,
  onApplyGenerated,
}: AiResumeGeneratorModalProps) {
  const [targetRole, setTargetRole] = useState(
    currentData.targetJobTitle || currentData.experience?.[0]?.role || ""
  );
  const [tone, setTone] = useState<"technical" | "executive" | "fresher" | "academic">("technical");
  const [jobDescription, setJobDescription] = useState(currentData.targetJobDescription || "");
  const [github, setGithub] = useState(currentData.github || "");
  const [linkedin, setLinkedin] = useState(currentData.linkedin || "");
  const [portfolio, setPortfolio] = useState(currentData.portfolio || "");
  const [pastedText, setPastedText] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ResumeGenerateResponse | null>(null);

  useEffect(() => {
    if (open) {
      setTargetRole((prev) => prev || currentData.targetJobTitle || currentData.experience?.[0]?.role || "");
      setJobDescription((prev) => prev || currentData.targetJobDescription || "");
      setGithub((prev) => prev || currentData.github || "");
      setLinkedin((prev) => prev || currentData.linkedin || "");
      setPortfolio((prev) => prev || currentData.portfolio || "");
    }
  }, [open, currentData]);

  const handleGenerate = async () => {
    if (targetRole.trim().length < 2) {
      toast.error("Please enter a target job title (e.g., Backend Software Engineer).");
      return;
    }

    setLoading(true);
    try {
      const resp = await api.generateResume({
        target_role: targetRole.trim(),
        job_description: jobDescription.trim() || undefined,
        resume_data: currentData as unknown as Record<string, unknown>,
        github: github.trim() || undefined,
        linkedin: linkedin.trim() || undefined,
        portfolio: portfolio.trim() || undefined,
        pasted_text: pastedText.trim() || undefined,
        tone,
        include_portfolio_extraction: true,
        run_ats_check: true,
      });
      setResult(resp);
      toast.success("Job-specific resume synthesized! Review before applying.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to generate tailored resume.");
    } finally {
      setLoading(false);
    }
  };

  const recommendedLabel =
    result?.recommended_theme && result.recommended_theme in themeMeta
      ? themeMeta[result.recommended_theme].label
      : result?.recommended_theme;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[88vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Wand2 className="h-5 w-5 text-primary" /> End-to-End AI Resume Generator
          </DialogTitle>
          <DialogDescription>
            Combines your profile input, public portfolio links, NLP keyword analysis, and Gemini AI to tailor an ATS-aligned resume without fabricating experience.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="grid sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2 space-y-1">
              <Label className="text-xs">Target Job Title *</Label>
              <Input
                placeholder="e.g. Senior Backend Python Engineer"
                value={targetRole}
                onChange={(e) => setTargetRole(e.target.value)}
                className="text-xs h-9"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Tone & Focus</Label>
              <Select
                value={tone}
                onValueChange={(v) => setTone(v as "technical" | "executive" | "fresher" | "academic")}
              >
                <SelectTrigger className="text-xs h-9">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="technical">Technical / Engineering</SelectItem>
                  <SelectItem value="executive">Management / Executive</SelectItem>
                  <SelectItem value="fresher">Fresher / Student</SelectItem>
                  <SelectItem value="academic">Academic / Research</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-2.5">
            <div className="space-y-1">
              <Label className="text-[11px] text-muted-foreground">GitHub URL (Optional)</Label>
              <Input
                placeholder="https://github.com/username"
                value={github}
                onChange={(e) => setGithub(e.target.value)}
                className="text-xs h-8"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-[11px] text-muted-foreground">Portfolio URL (Optional)</Label>
              <Input
                placeholder="https://yourdomain.com"
                value={portfolio}
                onChange={(e) => setPortfolio(e.target.value)}
                className="text-xs h-8"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-[11px] text-muted-foreground">LinkedIn URL (Permitted Only)</Label>
              <Input
                placeholder="https://linkedin.com/in/..."
                value={linkedin}
                onChange={(e) => setLinkedin(e.target.value)}
                className="text-xs h-8"
              />
            </div>
          </div>

          <div className="space-y-1">
            <Label className="text-xs">Target Job Description (Optional)</Label>
            <Textarea
              placeholder="Paste the job posting requirements so Gemini & NLP align your skills, summary, and bullets..."
              value={jobDescription}
              onChange={(e) => setJobDescription(e.target.value)}
              rows={3}
              className="text-xs"
            />
          </div>

          <div className="space-y-1">
            <Label className="text-xs">Extra Profile / LinkedIn Text (Optional)</Label>
            <Textarea
              placeholder="Paste About/Experience text if any external URL restricts automated access..."
              value={pastedText}
              onChange={(e) => setPastedText(e.target.value)}
              rows={2}
              className="text-xs"
            />
          </div>

          <Button
            type="button"
            onClick={() => void handleGenerate()}
            disabled={loading}
            className="w-full h-9 text-xs gap-2 hero-gradient text-primary-foreground rounded-xl"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" /> Synthesizing & scoring tailored resume...
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" /> Generate Tailored Resume
              </>
            )}
          </Button>

          {result && (
            <div className="rounded-2xl border border-primary/30 bg-primary/5 p-4 space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Badge variant={result.source === "gemini" ? "default" : "secondary"} className="text-[10px]">
                    {result.source === "gemini" ? `Gemini (${result.model_used || "AI"})` : "NLP Fallback"}
                  </Badge>
                  <Badge variant="outline" className="text-[10px]">
                    Recommended Template: {recommendedLabel}
                  </Badge>
                </div>
                {result.ats_evaluation && (
                  <div className="flex items-center gap-1.5 font-semibold text-foreground">
                    <Target className="h-3.5 w-3.5 text-primary" />
                    Projected ATS Score: {result.ats_evaluation.overall_score}/100
                  </div>
                )}
              </div>

              {result.extraction_sources.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {result.extraction_sources.map((src, idx) => (
                    <Badge key={idx} variant="outline" className="text-[10px] capitalize">
                      {src.platform}: {src.status} ({src.items_found} items)
                    </Badge>
                  ))}
                </div>
              )}

              <div className="p-2.5 rounded-xl bg-background/80 border border-border/70 space-y-1">
                <span className="text-[11px] font-semibold text-foreground">Generated Summary Preview</span>
                <p className="text-[11px] text-muted-foreground leading-relaxed">
                  {result.generated_resume.summary}
                </p>
              </div>

              {result.tailoring_highlights.length > 0 && (
                <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-muted-foreground">
                  {result.tailoring_highlights.map((h, i) => (
                    <li key={i}>{h}</li>
                  ))}
                </ul>
              )}

              {result.warnings.length > 0 && (
                <div className="rounded-lg bg-amber-500/10 border border-amber-500/30 p-2 space-y-1 text-[11px] text-amber-800 dark:text-amber-200">
                  {result.warnings.map((w, i) => (
                    <div key={i} className="flex items-start gap-1.5">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                      <span>{w}</span>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap gap-2 pt-1">
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    onApplyGenerated(result.generated_resume, result.recommended_theme);
                    onOpenChange(false);
                  }}
                  className="h-8 text-xs hero-gradient text-primary-foreground rounded-lg"
                >
                  <Check className="h-3.5 w-3.5 mr-1" /> Apply Resume & Recommended Template
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    onApplyGenerated(result.generated_resume, undefined);
                    onOpenChange(false);
                  }}
                  className="h-8 text-xs rounded-lg"
                >
                  Apply Content Only
                </Button>
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
