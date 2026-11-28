import { useEffect, useMemo, useState, useCallback, useRef, type ReactNode } from "react";
import { useSearchParams, useNavigate, Link } from "react-router-dom";
import {
  ArrowDown,
  ArrowUp,
  Bot,
  Check,
  ChevronDown,
  ChevronUp,
  CloudCheck,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileCode,
  FileDown,
  FilePlus,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Globe,
  Languages,
  Layers,
  Loader2,
  Maximize2,
  Minimize2,
  Palette,
  Play,
  Plus,
  Printer,
  RefreshCw,
  Save,
  Sliders,
  Sparkles,
  Trash2,
  Type,
  Upload,
  UserCheck,
  Wand2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

import { useAuth } from "@/context/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { defaultResumeData, demoProfiles, themeMeta, colorPresets } from "@/features/resume-builder/data";
import { ResumeThemePreview } from "@/features/resume-builder/ResumeThemePreview";
import { useResumeExport } from "@/features/resume-builder/useResumeExport";
import { AtsScoreChecker } from "@/features/resume-builder/AtsScoreChecker";
import { enhanceBulletWithAI, generateSummaryOptions } from "@/features/resume-builder/aiHelpers";
import type { ResumeData, ResumeListField, ResumeTheme, CertificationItem, LanguageItem } from "@/features/resume-builder/types";

const Section = ({
  title,
  subtitle,
  children,
  action,
  sectionKey,
  onMoveUp,
  onMoveDown,
  onToggleVisibility,
  isHidden,
  isFirst,
  isLast,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  action?: ReactNode;
  sectionKey?: string;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
  onToggleVisibility?: () => void;
  isHidden?: boolean;
  isFirst?: boolean;
  isLast?: boolean;
}) => (
  <div className={`space-y-3 bg-card/60 border rounded-2xl p-4 sm:p-5 transition-all ${
    isHidden ? "border-dashed border-border/80 opacity-80" : "border-border"
  }`}>
    <div className="flex items-center justify-between border-b border-border/80 pb-2.5">
      <div className="flex items-center gap-2">
        <div>
          <div className="flex items-center gap-2">
            <h3 className={`font-display font-semibold text-sm tracking-tight ${isHidden ? "text-muted-foreground line-through" : "text-foreground"}`}>
              {title}
            </h3>
            {isHidden && (
              <Badge variant="outline" className="text-[10px] px-1.5 py-0 text-amber-600 bg-amber-500/10 border-amber-500/20">
                Hidden
              </Badge>
            )}
          </div>
          {subtitle && <p className="text-[11px] text-muted-foreground">{subtitle}</p>}
        </div>
      </div>
      <div className="flex items-center gap-1">
        {action}
        {sectionKey && (
          <div className="flex items-center gap-0.5 ml-1 border-l border-border pl-1.5">
            {onMoveUp && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={isFirst}
                onClick={onMoveUp}
                className="h-7 w-7 p-0 text-muted-foreground hover:text-foreground disabled:opacity-30"
                title="Move Section Up"
              >
                <ChevronUp className="h-4 w-4" />
              </Button>
            )}
            {onMoveDown && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={isLast}
                onClick={onMoveDown}
                className="h-7 w-7 p-0 text-muted-foreground hover:text-foreground disabled:opacity-30"
                title="Move Section Down"
              >
                <ChevronDown className="h-4 w-4" />
              </Button>
            )}
            {onToggleVisibility && (
              <Button
                type="button"
                size="sm"
                variant={isHidden ? "secondary" : "ghost"}
                onClick={onToggleVisibility}
                className={`h-7 w-7 p-0 ${isHidden ? "text-amber-600" : "text-muted-foreground hover:text-foreground"}`}
                title={isHidden ? "Show in Resume" : "Hide from Resume"}
              >
                {isHidden ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
    {isHidden ? (
      <div className="p-3 bg-muted/40 rounded-xl border border-dashed border-border/80 text-center space-y-2">
        <p className="text-xs text-muted-foreground">This section is currently hidden from your resume preview and exports.</p>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={onToggleVisibility}
          className="h-6 text-[11px] gap-1"
        >
          <Eye className="h-3 w-3" /> Unhide {title}
        </Button>
      </div>
    ) : (
      children
    )}
  </div>
);

const isValidHttpUrl = (value: string) => {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
};

const STORAGE_KEY = "resume-builder-state";

interface SavedState {
  title?: string;
  data: ResumeData;
  customAccent: string;
  customTextColor: string;
  customBorderColor: string;
  customFontSize: number;
  customFontFamily: string;
}

const loadSavedState = (): Partial<SavedState> => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
};

const ResumeBuilder = () => {
  const [params, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const resumeId = params.get("id");

  const saved = useMemo(loadSavedState, []);
  const [title, setTitle] = useState(saved.title || "My ATS Resume");
  const [data, setData] = useState<ResumeData>(saved.data || defaultResumeData);
  const [isImporting, setIsImporting] = useState(false);
  const [customAccent, setCustomAccent] = useState(saved.customAccent || "");
  const [customTextColor, setCustomTextColor] = useState(saved.customTextColor || "");
  const [customBorderColor, setCustomBorderColor] = useState(saved.customBorderColor || "");
  const [customFontSize, setCustomFontSize] = useState<number>(saved.customFontSize ?? 10);
  const [customFontFamily, setCustomFontFamily] = useState(saved.customFontFamily || "");

  const [isSaving, setIsSaving] = useState(false);
  const [saveStatus, setSaveStatus] = useState<string>("Draft Saved");
  const [zoomLevel, setZoomLevel] = useState<number>(100);
  const [fullscreenOpen, setFullscreenOpen] = useState(false);
  const [mobileTab, setMobileTab] = useState<"edit" | "preview" | "ats">("edit");
  const [showPageGuides, setShowPageGuides] = useState(true);

  // Section Ordering and Visibility State
  const sectionOrder = useMemo(() => {
    const defaultOrder = ["summary", "skills", "experience", "projects", "education", "certifications", "languages"];
    if (data.sectionOrder && data.sectionOrder.length > 0) {
      const full = [...data.sectionOrder];
      for (const k of defaultOrder) {
        if (!full.includes(k)) full.push(k);
      }
      return full;
    }
    return defaultOrder;
  }, [data.sectionOrder]);

  const hiddenSections = useMemo(() => new Set(data.hiddenSections || []), [data.hiddenSections]);

  const SECTION_TITLES: Record<string, string> = {
    summary: "Professional Summary",
    skills: "Technical & Core Skills",
    experience: "Work Experience",
    projects: "Projects",
    education: "Education",
    certifications: "Certifications",
    languages: "Languages",
  };

  const moveSection = (sectionKey: string, direction: "up" | "down") => {
    const index = sectionOrder.indexOf(sectionKey);
    if (index === -1) return;
    const targetIndex = direction === "up" ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= sectionOrder.length) return;
    const newOrder = [...sectionOrder];
    const temp = newOrder[index];
    newOrder[index] = newOrder[targetIndex];
    newOrder[targetIndex] = temp;
    setData((prev) => ({ ...prev, sectionOrder: newOrder }));
  };

  const toggleSectionVisibility = (sectionKey: string) => {
    setData((prev) => {
      const current = new Set(prev.hiddenSections || []);
      if (current.has(sectionKey)) {
        current.delete(sectionKey);
        toast.success(`Shown "${SECTION_TITLES[sectionKey] || sectionKey}" in resume`);
      } else {
        current.add(sectionKey);
        toast.info(`Hidden "${SECTION_TITLES[sectionKey] || sectionKey}" from resume preview`);
      }
      return { ...prev, hiddenSections: Array.from(current) };
    });
  };

  // AI Summary Modal
  const [aiSummaryModalOpen, setAiSummaryModalOpen] = useState(false);
  const [targetRole, setTargetRole] = useState("Software Engineer");
  const [summaryOptions, setSummaryOptions] = useState<string[]>([]);
  const [enhancingIndex, setEnhancingIndex] = useState<{ type: "exp" | "proj"; index: number } | null>(null);

  const { downloadPDF, downloadPNG, downloadJPEG, printResume, exportJSON, copyPlainText } = useResumeExport();

  const theme = useMemo<ResumeTheme>(() => {
    const current = params.get("theme");
    if (current && current in themeMeta) return current as ResumeTheme;
    return "classic";
  }, [params]);

  // Load from Supabase if id is provided
  useEffect(() => {
    if (!resumeId || !user) return;

    const fetchCloudResume = async () => {
      try {
        const { data: record, error } = await supabase
          .from("resumes")
          .select("*")
          .eq("id", resumeId)
          .single();

        if (error || !record) return;

        setTitle(record.title || "My ATS Resume");
        if (record.data) setData(record.data as ResumeData);
        if (record.styling) {
          if (record.styling.customAccent) setCustomAccent(record.styling.customAccent);
          if (record.styling.customTextColor) setCustomTextColor(record.styling.customTextColor);
          if (record.styling.customBorderColor) setCustomBorderColor(record.styling.customBorderColor);
          if (record.styling.customFontSize) setCustomFontSize(record.styling.customFontSize);
          if (record.styling.customFontFamily) setCustomFontFamily(record.styling.customFontFamily);
        }
        if (record.theme && record.theme in themeMeta && record.theme !== theme) {
          setSearchParams({ id: resumeId, theme: record.theme });
        }
        setSaveStatus("Loaded from Cloud");
      } catch (err) {
        console.error("Failed to load resume by ID:", err);
      }
    };

    fetchCloudResume();
  }, [resumeId, user]);

  // Save to cloud or local storage
  const handleSave = useCallback(async () => {
    setIsSaving(true);
    const state: SavedState = {
      title,
      data,
      customAccent,
      customTextColor,
      customBorderColor,
      customFontSize,
      customFontFamily,
    };

    // Always save local backup
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));

    if (user) {
      try {
        if (resumeId) {
          // Update existing
          const { error } = await supabase
            .from("resumes")
            .update({
              title,
              theme,
              data,
              styling: {
                customAccent,
                customTextColor,
                customBorderColor,
                customFontSize,
                customFontFamily,
              },
              updated_at: new Date().toISOString(),
            })
            .eq("id", resumeId);

          if (error) throw error;
          setSaveStatus("Saved to Cloud");
          toast.success("Resume saved to your cloud account!");
        } else {
          // Create new record
          const { data: newRecord, error } = await supabase
            .from("resumes")
            .insert({
              user_id: user.id,
              title,
              theme,
              data,
              styling: {
                customAccent,
                customTextColor,
                customBorderColor,
                customFontSize,
                customFontFamily,
              },
              updated_at: new Date().toISOString(),
            })
            .select()
            .single();

          if (error) throw error;
          if (newRecord) {
            setSearchParams({ id: newRecord.id, theme });
            setSaveStatus("Saved to Cloud");
            toast.success("New resume saved to cloud!");
          }
        }
      } catch (err) {
        setSaveStatus("Saved Locally");
        toast.info("Saved locally to your browser.");
      }
    } else {
      setSaveStatus("Saved Locally");
      toast.success("Resume saved locally in browser.");
    }

    setIsSaving(false);
  }, [title, data, customAccent, customTextColor, customBorderColor, customFontSize, customFontFamily, user, resumeId, theme, setSearchParams]);

  const accent = customAccent || themeMeta[theme].accent;

  const update = <K extends keyof ResumeData>(field: K, value: ResumeData[K]) => {
    setData((prev) => ({ ...prev, [field]: value }));
    setSaveStatus("Unsaved Changes");
  };

  const addEducation = () => update("education", [...data.education, { school: "", degree: "", year: "" }]);
  const addExperience = () => update("experience", [...data.experience, { company: "", role: "", period: "", desc: "" }]);
  const addProject = () => update("projects", [...data.projects, { name: "", desc: "", tech: "" }]);

  const addCertification = () => {
    const certs = data.certifications || [];
    update("certifications", [...certs, { name: "", issuer: "", year: "" }]);
  };

  const addLanguage = () => {
    const langs = data.languages || [];
    update("languages", [...langs, { language: "", proficiency: "Fluent" }]);
  };

  const updateList = <T extends ResumeListField>(
    field: T,
    index: number,
    key: keyof NonNullable<ResumeData[T]>[number],
    value: string
  ) => {
    const list = (data[field] ?? []) as Array<Record<string, string>>;
    const next = list.map((item, currentIndex) =>
      currentIndex === index ? { ...item, [key as string]: value } : item
    );
    update(field, next as unknown as ResumeData[T]);
  };

  const removeList = <T extends ResumeListField>(field: T, index: number) => {
    const list = (data[field] ?? []) as Array<Record<string, string>>;
    const next = list.filter((_, i) => i !== index);
    update(field, next as unknown as ResumeData[T]);
  };

  // 1-Click Demo Profiles
  const loadDemoProfile = (profileKey: string) => {
    const demo = demoProfiles[profileKey];
    if (!demo) return;
    setData(demo.data);
    setTitle(`${demo.data.name}'s Resume`);
    setSearchParams({ theme: demo.recommendedTheme, ...(resumeId ? { id: resumeId } : {}) });
    toast.success(`Loaded "${demo.label}" demo profile.`);
  };

  // AI Bullet Enhancement for Experience
  const handleEnhanceExperience = async (index: number) => {
    const exp = data.experience[index];
    if (!exp?.desc) {
      toast.error("Please write some bullet points first.");
      return;
    }

    setEnhancingIndex({ type: "exp", index });
    try {
      const enhanced = await enhanceBulletWithAI(exp.desc, exp.role);
      updateList("experience", index, "desc", enhanced);
      toast.success("Bullet points enhanced with strong action verbs!");
    } catch {
      toast.error("Could not enhance bullet points.");
    } finally {
      setEnhancingIndex(null);
    }
  };

  // AI Bullet Enhancement for Project
  const handleEnhanceProject = async (index: number) => {
    const proj = data.projects[index];
    if (!proj?.desc) {
      toast.error("Please write a project description first.");
      return;
    }

    setEnhancingIndex({ type: "proj", index });
    try {
      const enhanced = await enhanceBulletWithAI(proj.desc, proj.name);
      updateList("projects", index, "desc", enhanced);
      toast.success("Project description enhanced with action verbs!");
    } catch {
      toast.error("Could not enhance project description.");
    } finally {
      setEnhancingIndex(null);
    }
  };

  // AI Summary Generator Trigger
  const handleOpenAiSummary = () => {
    const roleGuess = data.experience[0]?.role || "Software Engineer";
    setTargetRole(roleGuess);
    const options = generateSummaryOptions(roleGuess, data.skills, 5);
    setSummaryOptions(options);
    setAiSummaryModalOpen(true);
  };

  // Auto-fill from links
  const handleAutoFill = async () => {
    const links = { linkedin: data.linkedin.trim(), github: data.github.trim(), portfolio: data.portfolio.trim(), website: data.website.trim() };
    const providedLinks = Object.values(links).filter(Boolean);
    if (providedLinks.length === 0) { toast.error("Paste at least one link first."); return; }
    const invalidLink = providedLinks.find((link) => !isValidHttpUrl(link));
    if (invalidLink) { toast.error("Please enter valid http/https links."); return; }

    setIsImporting(true);
    const { data: response, error } = await supabase.functions.invoke("auto-fill-resume", { body: links });
    setIsImporting(false);

    if (error || !response?.resumeData) { toast.error("Could not fetch profile data. Try adding public links."); return; }
    const imported = response.resumeData as Partial<ResumeData>;
    setData((prev) => ({
      ...prev, ...imported,
      linkedin: links.linkedin || prev.linkedin, github: links.github || prev.github,
      portfolio: links.portfolio || prev.portfolio, website: links.website || prev.website,
      education: Array.isArray(imported.education) && imported.education.length > 0 ? imported.education : prev.education,
      experience: Array.isArray(imported.experience) && imported.experience.length > 0 ? imported.experience : prev.experience,
      projects: Array.isArray(imported.projects) && imported.projects.length > 0 ? imported.projects : prev.projects,
    }));
    toast.success("Resume auto-filled from your profile links.");
  };

  // JSON Import
  const handleJSONImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const parsed = JSON.parse(event.target?.result as string);
        if (parsed.data) {
          setData(parsed.data);
          if (parsed.title) setTitle(parsed.title);
          if (parsed.customAccent) setCustomAccent(parsed.customAccent);
          if (parsed.customTextColor) setCustomTextColor(parsed.customTextColor);
          if (parsed.customBorderColor) setCustomBorderColor(parsed.customBorderColor);
          if (parsed.customFontSize) setCustomFontSize(parsed.customFontSize);
          if (parsed.customFontFamily) setCustomFontFamily(parsed.customFontFamily);
          if (parsed.theme && parsed.theme in themeMeta) {
            setSearchParams({ theme: parsed.theme, ...(resumeId ? { id: resumeId } : {}) });
          }
          toast.success("Resume JSON state restored!");
        } else {
          toast.error("Invalid resume backup JSON structure.");
        }
      } catch {
        toast.error("Failed to parse JSON file.");
      }
    };
    reader.readAsText(file);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  return (
    <div className="min-h-screen bg-background">
      {/* Top Action & Navigation Bar */}
      <div className="sticky top-16 z-40 bg-card/90 backdrop-blur-md border-b border-border py-3 px-4 shadow-sm">
        <div className="container mx-auto flex flex-wrap items-center justify-between gap-3">
          {/* Resume Title & Status */}
          <div className="flex items-center gap-3 min-w-0">
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="h-8 max-w-[220px] sm:max-w-xs text-sm font-semibold border-transparent hover:border-border focus:border-primary px-2"
              placeholder="Resume Title"
            />
            <Badge variant="outline" className="text-[11px] gap-1 px-2 py-0.5 shrink-0 hidden sm:inline-flex">
              <span className={`h-1.5 w-1.5 rounded-full ${saveStatus.includes("Cloud") ? "bg-emerald-500" : "bg-primary"}`} />
              {saveStatus}
            </Badge>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2 flex-wrap">
            {/* Template Selector */}
            <Select
              value={theme}
              onValueChange={(val) => setSearchParams({ theme: val, ...(resumeId ? { id: resumeId } : {}) })}
            >
              <SelectTrigger className="h-8 text-xs w-[140px]">
                <SelectValue placeholder="Select Theme" />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(themeMeta).map(([key, meta]) => (
                  <SelectItem key={key} value={key} className="text-xs">
                    {meta.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {/* Demo Presets Dropdown */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="sm" variant="outline" className="h-8 text-xs gap-1">
                  <Sparkles className="h-3.5 w-3.5 text-primary" />
                  <span className="hidden sm:inline">Load Sample</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel className="text-xs">Sample Profiles</DropdownMenuLabel>
                <DropdownMenuSeparator />
                {Object.entries(demoProfiles).map(([key, profile]) => (
                  <DropdownMenuItem key={key} onClick={() => loadDemoProfile(key)} className="text-xs cursor-pointer">
                    <div className="flex flex-col">
                      <span className="font-medium">{profile.label}</span>
                      <span className="text-[10px] text-muted-foreground">{profile.role}</span>
                    </div>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>

            {/* Save Button */}
            <Button size="sm" onClick={handleSave} disabled={isSaving} className="h-8 text-xs gap-1.5 shadow-sm">
              {isSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
              Save
            </Button>

            {/* Export Dropdown */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="sm" variant="default" className="h-8 text-xs gap-1.5 bg-primary text-primary-foreground shadow-sm">
                  <Download className="h-3.5 w-3.5" />
                  Export <ChevronDown className="h-3 w-3 opacity-70" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52">
                <DropdownMenuLabel className="text-xs">Document Exports</DropdownMenuLabel>
                <DropdownMenuItem onClick={() => downloadPDF(`${title.toLowerCase().replace(/\s+/g, "-")}.pdf`)} className="gap-2 text-xs cursor-pointer">
                  <FileDown className="h-4 w-4 text-rose-500" /> Download PDF (Standard)
                </DropdownMenuItem>
                <DropdownMenuItem onClick={printResume} className="gap-2 text-xs cursor-pointer">
                  <Printer className="h-4 w-4 text-blue-500" /> Print / High-Quality PDF
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuLabel className="text-xs">Image Exports</DropdownMenuLabel>
                <DropdownMenuItem onClick={() => downloadPNG(`${title.toLowerCase().replace(/\s+/g, "-")}.png`)} className="gap-2 text-xs cursor-pointer">
                  <FileText className="h-4 w-4 text-emerald-500" /> Download PNG
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => downloadJPEG(`${title.toLowerCase().replace(/\s+/g, "-")}.jpg`)} className="gap-2 text-xs cursor-pointer">
                  <FileText className="h-4 w-4 text-amber-500" /> Download JPEG
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuLabel className="text-xs">Backup & Plain Text</DropdownMenuLabel>
                <DropdownMenuItem onClick={() => copyPlainText(data)} className="gap-2 text-xs cursor-pointer">
                  <Copy className="h-4 w-4 text-primary" /> Copy Plain Text (for forms)
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() =>
                    exportJSON(
                      { data, theme, customAccent, customTextColor, customBorderColor, customFontSize, customFontFamily, title },
                      `${title.toLowerCase().replace(/\s+/g, "-")}-backup.json`
                    )
                  }
                  className="gap-2 text-xs cursor-pointer"
                >
                  <FileCode className="h-4 w-4 text-purple-500" /> Export JSON Backup
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => fileInputRef.current?.click()} className="gap-2 text-xs cursor-pointer">
                  <Upload className="h-4 w-4 text-indigo-500" /> Restore from JSON File
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            <input type="file" ref={fileInputRef} onChange={handleJSONImport} accept=".json" className="hidden" />
          </div>
        </div>
      </div>

      {/* Mobile Tab Bar */}
      <div className="lg:hidden border-b border-border bg-card px-4 py-2 sticky top-[113px] z-30 flex items-center justify-between">
        <div className="flex gap-1 bg-muted p-1 rounded-xl w-full">
          <Button
            variant={mobileTab === "edit" ? "secondary" : "ghost"}
            size="sm"
            onClick={() => setMobileTab("edit")}
            className="flex-1 text-xs h-8"
          >
            ✏️ Edit Content
          </Button>
          <Button
            variant={mobileTab === "preview" ? "secondary" : "ghost"}
            size="sm"
            onClick={() => setMobileTab("preview")}
            className="flex-1 text-xs h-8"
          >
            👁️ Live Preview
          </Button>
          <Button
            variant={mobileTab === "ats" ? "secondary" : "ghost"}
            size="sm"
            onClick={() => setMobileTab("ats")}
            className="flex-1 text-xs h-8"
          >
            🎯 ATS Score
          </Button>
        </div>
      </div>

      {/* Main Builder Grid */}
      <div className="container mx-auto px-4 py-6">
        <div className="grid lg:grid-cols-12 gap-8 items-start">
          {/* Left Column: Form Editor & Controls */}
          <div className={`lg:col-span-6 space-y-6 max-h-[calc(100vh-10rem)] overflow-y-auto pr-1 ${mobileTab !== "edit" ? "hidden lg:block" : ""}`}>
            {/* Import from links card */}
            <Section
              title="Auto-Fill from Online Profiles"
              subtitle="Scrapes public portfolio, GitHub repos, and LinkedIn details"
            >
              <div className="grid sm:grid-cols-2 gap-3">
                <Input placeholder="LinkedIn URL" value={data.linkedin} onChange={(e) => update("linkedin", e.target.value)} />
                <Input placeholder="GitHub URL" value={data.github} onChange={(e) => update("github", e.target.value)} />
                <Input placeholder="Portfolio URL" value={data.portfolio} onChange={(e) => update("portfolio", e.target.value)} />
                <Input placeholder="Personal Website URL" value={data.website} onChange={(e) => update("website", e.target.value)} />
              </div>
              <Button onClick={handleAutoFill} disabled={isImporting} className="w-full gap-2 mt-2" type="button">
                {isImporting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" /> Fetching and parsing profile links...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" /> Auto-Fill Resume from Links
                  </>
                )}
              </Button>
            </Section>

            {/* Styling & Color Customization */}
            <Section title="Design & Color Styling" subtitle="Customize accent colors, text contrast, and font families">
              <div className="space-y-3">
                {/* One-Click Presets */}
                <div>
                  <Label className="text-xs text-muted-foreground mb-1.5 block">Palette Presets</Label>
                  <div className="flex flex-wrap gap-1.5">
                    {colorPresets.map((preset) => (
                      <button
                        key={preset.name}
                        onClick={() => {
                          setCustomAccent(preset.accent);
                          setCustomTextColor(preset.text);
                          setCustomBorderColor(preset.border);
                        }}
                        className="px-2.5 py-1 rounded-lg border border-border text-[11px] font-medium flex items-center gap-1.5 hover:bg-muted transition-all"
                        type="button"
                      >
                        <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: preset.accent }} />
                        {preset.name}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3 pt-2">
                  <div className="space-y-1">
                    <Label className="text-[11px]">Accent Color</Label>
                    <div className="flex gap-1.5 items-center">
                      <input
                        type="color"
                        value={accent.startsWith("#") ? accent : "#3b82f6"}
                        onChange={(e) => setCustomAccent(e.target.value)}
                        className="h-8 w-9 rounded border border-border cursor-pointer"
                      />
                      <Input
                        value={customAccent}
                        onChange={(e) => setCustomAccent(e.target.value)}
                        placeholder="#2563eb"
                        className="text-xs h-8"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <Label className="text-[11px]">Text Color</Label>
                    <div className="flex gap-1.5 items-center">
                      <input
                        type="color"
                        value={customTextColor || "#1a1a1a"}
                        onChange={(e) => setCustomTextColor(e.target.value)}
                        className="h-8 w-9 rounded border border-border cursor-pointer"
                      />
                      <Input
                        value={customTextColor}
                        onChange={(e) => setCustomTextColor(e.target.value)}
                        placeholder="#1a1a1a"
                        className="text-xs h-8"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <Label className="text-[11px]">Border Color</Label>
                    <div className="flex gap-1.5 items-center">
                      <input
                        type="color"
                        value={customBorderColor || "#cccccc"}
                        onChange={(e) => setCustomBorderColor(e.target.value)}
                        className="h-8 w-9 rounded border border-border cursor-pointer"
                      />
                      <Input
                        value={customBorderColor}
                        onChange={(e) => setCustomBorderColor(e.target.value)}
                        placeholder="#cccccc"
                        className="text-xs h-8"
                      />
                    </div>
                  </div>
                </div>

                {/* Typography controls */}
                <div className="grid grid-cols-2 gap-3 pt-2 border-t border-border/80">
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <Label className="text-[11px]">Font Size</Label>
                      <span className="text-muted-foreground">{customFontSize}px</span>
                    </div>
                    <input
                      type="range"
                      min={8}
                      max={14}
                      step={0.5}
                      value={customFontSize}
                      onChange={(e) => setCustomFontSize(Number(e.target.value))}
                      className="w-full accent-primary h-1.5 cursor-pointer"
                    />
                  </div>

                  <div className="space-y-1">
                    <Label className="text-[11px]">Font Family</Label>
                    <Select value={customFontFamily} onValueChange={setCustomFontFamily}>
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue placeholder="Theme Default" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="default">Theme Default</SelectItem>
                        <SelectItem value="'Inter', 'Segoe UI', sans-serif">Inter (Modern Clean)</SelectItem>
                        <SelectItem value="'Georgia', 'Times New Roman', serif">Georgia (Executive Serif)</SelectItem>
                        <SelectItem value="'Arial', 'Helvetica', sans-serif">Arial (Standard Sans)</SelectItem>
                        <SelectItem value="'Fira Code', monospace">Fira Code (Tech Mono)</SelectItem>
                        <SelectItem value="'Garamond', serif">Garamond (Classic)</SelectItem>
                        <SelectItem value="'Trebuchet MS', sans-serif">Trebuchet MS</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {(customAccent || customTextColor || customBorderColor || customFontFamily) && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setCustomAccent("");
                      setCustomTextColor("");
                      setCustomBorderColor("");
                      setCustomFontFamily("");
                    }}
                    className="text-xs h-7 text-muted-foreground"
                    type="button"
                  >
                    Reset to Theme Defaults
                  </Button>
                )}
              </div>
            </Section>

            {/* Personal Information */}
            <Section title="Personal Information">
              <Input placeholder="Full Name" value={data.name} onChange={(e) => update("name", e.target.value)} />
              <div className="grid sm:grid-cols-2 gap-3">
                <Input placeholder="Email Address" type="email" value={data.email} onChange={(e) => update("email", e.target.value)} />
                <Input placeholder="Phone Number" value={data.phone} onChange={(e) => update("phone", e.target.value)} />
              </div>
              <Input placeholder="Location (City, State / Country)" value={data.location} onChange={(e) => update("location", e.target.value)} />
            </Section>

            {/* Section Order & Visibility Manager */}
            <Section
              title="Section Order & Visibility"
              subtitle="Reorder sections with Up/Down arrows or toggle eye to show/hide sections"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {sectionOrder.map((key, index) => {
                  const isHidden = hiddenSections.has(key);
                  const label = SECTION_TITLES[key] || key;
                  return (
                    <div
                      key={key}
                      className={`flex items-center justify-between p-2 rounded-xl border text-xs transition-all ${
                        isHidden ? "bg-muted/30 border-dashed border-border/80 text-muted-foreground" : "bg-card border-border shadow-xs"
                      }`}
                    >
                      <div className="flex items-center gap-1.5 truncate">
                        <span className="font-mono text-[10px] text-muted-foreground w-4">{index + 1}.</span>
                        <span className={`truncate font-medium ${isHidden ? "line-through opacity-70" : "text-foreground"}`}>
                          {label}
                        </span>
                      </div>
                      <div className="flex items-center gap-0.5 shrink-0">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={index === 0}
                          onClick={() => moveSection(key, "up")}
                          className="h-6 w-6 p-0 text-muted-foreground hover:text-foreground disabled:opacity-30"
                          title="Move Up"
                        >
                          <ChevronUp className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={index === sectionOrder.length - 1}
                          onClick={() => moveSection(key, "down")}
                          className="h-6 w-6 p-0 text-muted-foreground hover:text-foreground disabled:opacity-30"
                          title="Move Down"
                        >
                          <ChevronDown className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => toggleSectionVisibility(key)}
                          className={`h-6 w-6 p-0 ${isHidden ? "text-amber-500 hover:text-amber-600" : "text-muted-foreground hover:text-foreground"}`}
                          title={isHidden ? "Show Section" : "Hide Section"}
                        >
                          {isHidden ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </Section>

            {/* Dynamic Ordered Sections */}
            {sectionOrder.map((key, index) => {
              const isFirst = index === 0;
              const isLast = index === sectionOrder.length - 1;
              const isHidden = hiddenSections.has(key);

              if (key === "summary") {
                return (
                  <Section
                    key="summary"
                    title="Professional Summary"
                    sectionKey="summary"
                    isHidden={isHidden}
                    isFirst={isFirst}
                    isLast={isLast}
                    onMoveUp={() => moveSection("summary", "up")}
                    onMoveDown={() => moveSection("summary", "down")}
                    onToggleVisibility={() => toggleSectionVisibility("summary")}
                    action={
                      <Button size="sm" variant="ghost" onClick={handleOpenAiSummary} className="h-7 text-xs text-primary gap-1">
                        <Sparkles className="h-3.5 w-3.5" /> AI Summary Generator
                      </Button>
                    }
                  >
                    <Textarea
                      placeholder="Write a compelling executive summary highlighting your core skills, years of experience, and quantifiable impacts..."
                      value={data.summary}
                      onChange={(e) => update("summary", e.target.value)}
                      rows={3}
                      className="text-sm leading-relaxed"
                    />
                  </Section>
                );
              }

              if (key === "skills") {
                return (
                  <Section
                    key="skills"
                    title="Technical & Core Skills"
                    subtitle="List comma-separated skills (e.g. React, Python, AWS, Docker)"
                    sectionKey="skills"
                    isHidden={isHidden}
                    isFirst={isFirst}
                    isLast={isLast}
                    onMoveUp={() => moveSection("skills", "up")}
                    onMoveDown={() => moveSection("skills", "down")}
                    onToggleVisibility={() => toggleSectionVisibility("skills")}
                  >
                    <Textarea
                      placeholder="React, TypeScript, Node.js, Python, PostgreSQL, AWS, Docker, Git, CI/CD..."
                      value={data.skills}
                      onChange={(e) => update("skills", e.target.value)}
                      rows={2}
                      className="text-sm"
                    />
                  </Section>
                );
              }

              if (key === "experience") {
                return (
                  <Section
                    key="experience"
                    title="Work Experience"
                    sectionKey="experience"
                    isHidden={isHidden}
                    isFirst={isFirst}
                    isLast={isLast}
                    onMoveUp={() => moveSection("experience", "up")}
                    onMoveDown={() => moveSection("experience", "down")}
                    onToggleVisibility={() => toggleSectionVisibility("experience")}
                  >
                    <div className="space-y-4">
                      {data.experience.map((exp, i) => (
                        <div key={i} className="p-4 bg-muted/40 border border-border rounded-xl space-y-3 relative group">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-muted-foreground">Position #{i + 1}</span>
                            <div className="flex items-center gap-1">
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => handleEnhanceExperience(i)}
                                disabled={enhancingIndex?.type === "exp" && enhancingIndex?.index === i}
                                className="h-7 text-[11px] gap-1 text-primary hover:text-primary"
                                type="button"
                              >
                                {enhancingIndex?.type === "exp" && enhancingIndex?.index === i ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Wand2 className="h-3.5 w-3.5" />
                                )}
                                Enhance with AI
                              </Button>
                              <button
                                onClick={() => removeList("experience", i)}
                                className="p-1 text-muted-foreground hover:text-destructive transition-colors"
                                type="button"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </div>

                          <div className="grid sm:grid-cols-2 gap-3">
                            <Input placeholder="Company / Organization" value={exp.company} onChange={(e) => updateList("experience", i, "company", e.target.value)} />
                            <Input placeholder="Role / Job Title" value={exp.role} onChange={(e) => updateList("experience", i, "role", e.target.value)} />
                          </div>
                          <Input placeholder="Period (e.g. 2021 - Present or Jan 2020 - Dec 2022)" value={exp.period} onChange={(e) => updateList("experience", i, "period", e.target.value)} />
                          <Textarea
                            placeholder="• Bullet points describing responsibilities and achievements..."
                            value={exp.desc}
                            onChange={(e) => updateList("experience", i, "desc", e.target.value)}
                            rows={3}
                            className="text-xs font-mono"
                          />
                        </div>
                      ))}
                      <Button variant="outline" size="sm" onClick={addExperience} className="w-full gap-1.5" type="button">
                        <Plus className="h-4 w-4" /> Add Experience Position
                      </Button>
                    </div>
                  </Section>
                );
              }

              if (key === "education") {
                return (
                  <Section
                    key="education"
                    title="Education"
                    sectionKey="education"
                    isHidden={isHidden}
                    isFirst={isFirst}
                    isLast={isLast}
                    onMoveUp={() => moveSection("education", "up")}
                    onMoveDown={() => moveSection("education", "down")}
                    onToggleVisibility={() => toggleSectionVisibility("education")}
                  >
                    <div className="space-y-4">
                      {data.education.map((edu, i) => (
                        <div key={i} className="p-4 bg-muted/40 border border-border rounded-xl space-y-3 relative group">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-semibold text-muted-foreground">Education #{i + 1}</span>
                            <button
                              onClick={() => removeList("education", i)}
                              className="text-muted-foreground hover:text-destructive transition-colors"
                              type="button"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                          <Input placeholder="School / University Name" value={edu.school} onChange={(e) => updateList("education", i, "school", e.target.value)} />
                          <div className="grid sm:grid-cols-2 gap-3">
                            <Input placeholder="Degree & Major (e.g. B.S. Computer Science)" value={edu.degree} onChange={(e) => updateList("education", i, "degree", e.target.value)} />
                            <Input placeholder="Graduation Year (e.g. 2022)" value={edu.year} onChange={(e) => updateList("education", i, "year", e.target.value)} />
                          </div>
                        </div>
                      ))}
                      <Button variant="outline" size="sm" onClick={addEducation} className="w-full gap-1.5" type="button">
                        <Plus className="h-4 w-4" /> Add Education
                      </Button>
                    </div>
                  </Section>
                );
              }

              if (key === "projects") {
                return (
                  <Section
                    key="projects"
                    title="Projects"
                    sectionKey="projects"
                    isHidden={isHidden}
                    isFirst={isFirst}
                    isLast={isLast}
                    onMoveUp={() => moveSection("projects", "up")}
                    onMoveDown={() => moveSection("projects", "down")}
                    onToggleVisibility={() => toggleSectionVisibility("projects")}
                  >
                    <div className="space-y-4">
                      {data.projects.map((proj, i) => (
                        <div key={i} className="p-4 bg-muted/40 border border-border rounded-xl space-y-3 relative group">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-muted-foreground">Project #{i + 1}</span>
                            <div className="flex items-center gap-1">
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => handleEnhanceProject(i)}
                                disabled={enhancingIndex?.type === "proj" && enhancingIndex?.index === i}
                                className="h-7 text-[11px] gap-1 text-primary hover:text-primary"
                                type="button"
                              >
                                {enhancingIndex?.type === "proj" && enhancingIndex?.index === i ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Wand2 className="h-3.5 w-3.5" />
                                )}
                                Enhance with AI
                              </Button>
                              <button
                                onClick={() => removeList("projects", i)}
                                className="p-1 text-muted-foreground hover:text-destructive transition-colors"
                                type="button"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </div>
                          <Input placeholder="Project Name" value={proj.name} onChange={(e) => updateList("projects", i, "name", e.target.value)} />
                          <Input placeholder="Tech Stack (e.g. Next.js, Python, PostgreSQL)" value={proj.tech} onChange={(e) => updateList("projects", i, "tech", e.target.value)} />
                          <Textarea
                            placeholder="Description of the project and impact..."
                            value={proj.desc}
                            onChange={(e) => updateList("projects", i, "desc", e.target.value)}
                            rows={2}
                            className="text-xs font-mono"
                          />
                        </div>
                      ))}
                      <Button variant="outline" size="sm" onClick={addProject} className="w-full gap-1.5" type="button">
                        <Plus className="h-4 w-4" /> Add Project
                      </Button>
                    </div>
                  </Section>
                );
              }

              if (key === "certifications") {
                return (
                  <Section
                    key="certifications"
                    title="Certifications"
                    sectionKey="certifications"
                    isHidden={isHidden}
                    isFirst={isFirst}
                    isLast={isLast}
                    onMoveUp={() => moveSection("certifications", "up")}
                    onMoveDown={() => moveSection("certifications", "down")}
                    onToggleVisibility={() => toggleSectionVisibility("certifications")}
                  >
                    <div className="space-y-3">
                      {(data.certifications || []).map((cert, i) => (
                        <div key={i} className="p-3 bg-muted/40 border border-border rounded-xl space-y-2 relative">
                          <button
                            onClick={() => removeList("certifications", i)}
                            className="absolute top-2 right-2 text-muted-foreground hover:text-destructive"
                            type="button"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                          <Input placeholder="Certification Title (e.g. AWS Certified Solutions Architect)" value={cert.name} onChange={(e) => updateList("certifications", i, "name", e.target.value)} />
                          <div className="grid sm:grid-cols-2 gap-2">
                            <Input placeholder="Issuer (e.g. Amazon Web Services)" value={cert.issuer} onChange={(e) => updateList("certifications", i, "issuer", e.target.value)} />
                            <Input placeholder="Year (e.g. 2023)" value={cert.year} onChange={(e) => updateList("certifications", i, "year", e.target.value)} />
                          </div>
                        </div>
                      ))}
                      <Button variant="outline" size="sm" onClick={addCertification} className="w-full gap-1.5" type="button">
                        <Plus className="h-4 w-4" /> Add Certification
                      </Button>
                    </div>
                  </Section>
                );
              }

              if (key === "languages") {
                return (
                  <Section
                    key="languages"
                    title="Languages"
                    sectionKey="languages"
                    isHidden={isHidden}
                    isFirst={isFirst}
                    isLast={isLast}
                    onMoveUp={() => moveSection("languages", "up")}
                    onMoveDown={() => moveSection("languages", "down")}
                    onToggleVisibility={() => toggleSectionVisibility("languages")}
                  >
                    <div className="space-y-3">
                      {(data.languages || []).map((lang, i) => (
                        <div key={i} className="flex gap-2 items-center">
                          <Input placeholder="Language (e.g. English)" value={lang.language} onChange={(e) => updateList("languages", i, "language", e.target.value)} />
                          <Input placeholder="Proficiency (e.g. Fluent, Native)" value={lang.proficiency} onChange={(e) => updateList("languages", i, "proficiency", e.target.value)} />
                          <button
                            onClick={() => removeList("languages", i)}
                            className="p-2 text-muted-foreground hover:text-destructive"
                            type="button"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      ))}
                      <Button variant="outline" size="sm" onClick={addLanguage} className="w-full gap-1.5" type="button">
                        <Plus className="h-4 w-4" /> Add Language
                      </Button>
                    </div>
                  </Section>
                );
              }

              return null;
            })}
          </div>

          {/* Right Column: Live Resume Preview + ATS Score Widget */}
          <div className={`lg:col-span-6 space-y-6 ${mobileTab === "edit" ? "hidden lg:block" : ""}`}>
            {/* ATS Score Tab (Mobile or Desktop Accordion) */}
            <div className={`${mobileTab === "preview" ? "hidden lg:block" : ""}`}>
              <AtsScoreChecker data={data} />
            </div>

            {/* Resume Preview Canvas Container */}
            <div className={`space-y-3 ${mobileTab === "ats" ? "hidden lg:block" : ""}`}>
              {/* Preview Controls Bar */}
              <div className="flex items-center justify-between px-2 text-xs text-muted-foreground">
                <div className="flex items-center gap-2">
                  <span className="font-medium text-foreground">{themeMeta[theme].label} Template</span>
                  <span>•</span>
                  <span>A4 Format</span>
                  <Button
                    size="sm"
                    variant={showPageGuides ? "secondary" : "ghost"}
                    onClick={() => setShowPageGuides((v) => !v)}
                    className={`h-7 px-2 text-[11px] gap-1.5 ml-1 ${showPageGuides ? "text-primary font-medium border border-primary/20" : "text-muted-foreground"}`}
                    title="Toggle A4 Page Break Guides"
                    type="button"
                  >
                    <Layers className="h-3.5 w-3.5" />
                    Page Guides {showPageGuides ? "ON" : "OFF"}
                  </Button>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setZoomLevel((z) => Math.max(50, z - 15))}
                    className="h-7 w-7 p-0"
                    type="button"
                  >
                    <ZoomOut className="h-3.5 w-3.5" />
                  </Button>
                  <span className="text-[11px] font-mono w-10 text-center">{zoomLevel}%</span>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setZoomLevel((z) => Math.min(150, z + 15))}
                    className="h-7 w-7 p-0"
                    type="button"
                  >
                    <ZoomIn className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setFullscreenOpen(true)}
                    className="h-7 w-7 p-0 text-primary"
                    type="button"
                  >
                    <Maximize2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>

              {/* Scrollable Container with Zoom */}
              <div className="bg-card rounded-2xl card-shadow border border-border p-4 sm:p-6 max-h-[calc(100vh-14rem)] overflow-y-auto flex justify-center">
                <div
                  id="resume-preview"
                  className="w-full max-w-[595px] bg-white text-black shadow-md rounded transition-transform origin-top relative"
                  style={{ transform: `scale(${zoomLevel / 100})`, transformOrigin: "top center" }}
                >
                  {showPageGuides && (
                    <div className="page-break-overlay pointer-events-none absolute inset-0 select-none print:hidden no-export z-20">
                      <div
                        className="absolute left-0 right-0 border-b-2 border-dashed border-red-500/70 flex items-center justify-end pr-2"
                        style={{ top: "842px" }}
                      >
                        <span className="bg-red-600/90 text-white text-[9px] font-bold px-2 py-0.5 rounded-full shadow-sm transform -translate-y-1/2">
                          Page 1 End (A4)
                        </span>
                      </div>
                      <div
                        className="absolute left-0 right-0 border-b-2 border-dashed border-red-500/70 flex items-center justify-end pr-2"
                        style={{ top: "1684px" }}
                      >
                        <span className="bg-red-600/90 text-white text-[9px] font-bold px-2 py-0.5 rounded-full shadow-sm transform -translate-y-1/2">
                          Page 2 End (A4)
                        </span>
                      </div>
                    </div>
                  )}
                  <ResumeThemePreview
                    data={data}
                    theme={theme}
                    accent={accent}
                    textColor={customTextColor || undefined}
                    borderColor={customBorderColor || undefined}
                    fontSize={customFontSize}
                    fontFamily={customFontFamily && customFontFamily !== "default" ? customFontFamily : undefined}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Fullscreen Preview Dialog */}
      <Dialog open={fullscreenOpen} onOpenChange={setFullscreenOpen}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto p-6">
          <DialogHeader>
            <DialogTitle className="flex items-center justify-between">
              <span>Resume Fullscreen Preview</span>
              <div className="flex gap-2 mr-6">
                <Button size="sm" variant="outline" onClick={printResume} className="gap-1 text-xs">
                  <Printer className="h-3.5 w-3.5" /> Print / Save PDF
                </Button>
                <Button size="sm" onClick={() => downloadPDF()} className="gap-1 text-xs">
                  <Download className="h-3.5 w-3.5" /> Download PDF
                </Button>
              </div>
            </DialogTitle>
          </DialogHeader>
          <div className="flex justify-center p-4 bg-muted/30 rounded-xl">
            <div className="w-full max-w-[650px] bg-white text-black shadow-lg rounded relative overflow-hidden">
              {showPageGuides && (
                <div className="page-break-overlay pointer-events-none absolute inset-0 select-none print:hidden no-export z-20">
                  <div
                    className="absolute left-0 right-0 border-b-2 border-dashed border-red-500/70 flex items-center justify-end pr-2"
                    style={{ top: "842px" }}
                  >
                    <span className="bg-red-600/90 text-white text-[9px] font-bold px-2 py-0.5 rounded-full shadow-sm transform -translate-y-1/2">
                      Page 1 End (A4)
                    </span>
                  </div>
                  <div
                    className="absolute left-0 right-0 border-b-2 border-dashed border-red-500/70 flex items-center justify-end pr-2"
                    style={{ top: "1684px" }}
                  >
                    <span className="bg-red-600/90 text-white text-[9px] font-bold px-2 py-0.5 rounded-full shadow-sm transform -translate-y-1/2">
                      Page 2 End (A4)
                    </span>
                  </div>
                </div>
              )}
              <ResumeThemePreview
                data={data}
                theme={theme}
                accent={accent}
                textColor={customTextColor || undefined}
                borderColor={customBorderColor || undefined}
                fontSize={customFontSize}
                fontFamily={customFontFamily && customFontFamily !== "default" ? customFontFamily : undefined}
              />
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* AI Summary Generator Modal */}
      <Dialog open={aiSummaryModalOpen} onOpenChange={setAiSummaryModalOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-primary" /> AI Professional Summary Generator
            </DialogTitle>
            <DialogDescription>
              Select an AI-crafted executive summary or regenerate options tailored for your target role.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label className="text-xs">Target Job Title</Label>
              <div className="flex gap-2">
                <Input
                  value={targetRole}
                  onChange={(e) => setTargetRole(e.target.value)}
                  placeholder="e.g. Senior Frontend Engineer"
                  className="text-sm"
                />
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    const next = generateSummaryOptions(targetRole, data.skills, 5);
                    setSummaryOptions(next);
                  }}
                  className="shrink-0 gap-1 text-xs"
                >
                  <RefreshCw className="h-3.5 w-3.5" /> Regenerate
                </Button>
              </div>
            </div>

            <div className="space-y-2.5">
              <Label className="text-xs text-muted-foreground">Select a Summary Option:</Label>
              {summaryOptions.map((opt, idx) => (
                <div
                  key={idx}
                  onClick={() => {
                    update("summary", opt);
                    setAiSummaryModalOpen(false);
                    toast.success("Applied AI summary to your resume!");
                  }}
                  className="p-3.5 rounded-xl border border-border hover:border-primary bg-card/80 hover:bg-accent/40 cursor-pointer transition-all space-y-2 group"
                >
                  <div className="flex items-center justify-between text-xs font-semibold text-primary">
                    <span>Option {idx + 1}</span>
                    <span className="text-[11px] opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1">
                      Use this <Check className="h-3.5 w-3.5" />
                    </span>
                  </div>
                  <p className="text-xs text-foreground/90 leading-relaxed">{opt}</p>
                </div>
              ))}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default ResumeBuilder;
