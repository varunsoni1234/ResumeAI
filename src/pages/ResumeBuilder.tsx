import { useEffect, useMemo, useState, useCallback, useRef, type ReactNode } from "react";
import { useSearchParams, useNavigate, Link } from "react-router-dom";
import {
  ArrowLeft,
  Award,
  BookOpen,
  Briefcase,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileCode,
  FileDown,
  FileText,
  FolderGit2,
  Globe,
  GraduationCap,
  Languages,
  Layers,
  LayoutTemplate,
  Loader2,
  Maximize2,
  Palette,
  Plus,
  Printer,
  RefreshCw,
  Save,
  Sliders,
  Sparkles,
  Target,
  Trash2,
  Upload,
  User,
  Wand2,
  Wrench,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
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
import { api, type CandidateProfileRecord, type ExtractedSourceStatus, type RewriteResumeResponse } from "@/lib/api";
import {
  createCleanUserResumeData,
  isSampleResumeData,
  demoProfiles,
  themeMeta,
  primaryTemplates,
  colorPresets,
} from "@/features/resume-builder/data";
import { ResumeThemePreview } from "@/features/resume-builder/ResumeThemePreview";
import { useResumeExport } from "@/features/resume-builder/useResumeExport";
import { AtsScoreChecker } from "@/features/resume-builder/AtsScoreChecker";
import { GeminiAiAssistantCard } from "@/features/resume-builder/GeminiAiAssistantCard";
import { AiResumeGeneratorModal } from "@/features/resume-builder/AiResumeGeneratorModal";
import { enhanceBulletWithAI, generateSummaryOptions } from "@/features/resume-builder/aiHelpers";
import type { ResumeData, ResumeListField, ResumeTheme } from "@/features/resume-builder/types";

const StudioCard = ({
  title,
  subtitle,
  icon: Icon,
  children,
  action,
  isHidden,
  isFirst,
  isLast,
  onMoveUp,
  onMoveDown,
  onToggleVisibility,
}: {
  title: string;
  subtitle?: string;
  icon?: React.ComponentType<{ className?: string }>;
  children: ReactNode;
  action?: ReactNode;
  isHidden?: boolean;
  isFirst?: boolean;
  isLast?: boolean;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
  onToggleVisibility?: () => void;
}) => (
  <div
    className={`rounded-2xl border p-4 sm:p-5 space-y-4 transition-all duration-200 ${
      isHidden
        ? "bg-muted/25 border-dashed border-border/70 opacity-75"
        : "glass-card"
    }`}
  >
    <div className="flex items-center justify-between gap-2 border-b border-border/70 pb-3">
      <div className="flex items-center gap-2.5 min-w-0">
        {Icon && (
          <div className="h-8 w-8 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
            <Icon className="h-4 w-4" />
          </div>
        )}
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h3
              className={`font-display font-semibold text-sm tracking-tight truncate ${
                isHidden ? "text-muted-foreground line-through" : "text-foreground"
              }`}
            >
              {title}
            </h3>
            {isHidden && (
              <Badge variant="outline" className="text-[10px] px-1.5 py-0 text-amber-600 bg-amber-500/10 border-amber-500/20">
                Hidden
              </Badge>
            )}
          </div>
          {subtitle && <p className="text-[11px] text-muted-foreground truncate">{subtitle}</p>}
        </div>
      </div>

      <div className="flex items-center gap-1 shrink-0">
        {action}
        {(onMoveUp || onMoveDown || onToggleVisibility) && (
          <div className="flex items-center bg-muted/60 rounded-lg p-0.5 ml-1">
            {onMoveUp && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={isFirst}
                onClick={onMoveUp}
                className="h-6 w-6 p-0 text-muted-foreground hover:text-foreground disabled:opacity-30"
                title="Move section up"
              >
                <ChevronUp className="h-3.5 w-3.5" />
              </Button>
            )}
            {onMoveDown && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={isLast}
                onClick={onMoveDown}
                className="h-6 w-6 p-0 text-muted-foreground hover:text-foreground disabled:opacity-30"
                title="Move section down"
              >
                <ChevronDown className="h-3.5 w-3.5" />
              </Button>
            )}
            {onToggleVisibility && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={onToggleVisibility}
                className={`h-6 w-6 p-0 ${
                  isHidden ? "text-amber-500 hover:text-amber-600" : "text-muted-foreground hover:text-foreground"
                }`}
                title={isHidden ? "Show in resume" : "Hide from resume"}
              >
                {isHidden ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
    {children}
  </div>
);

const STORAGE_KEY = "resume-builder-state";

interface SavedState {
  title?: string;
  data: ResumeData;
  customAccent?: string;
  customTextColor?: string;
  customBorderColor?: string;
  customFontSize?: number;
  customFontFamily?: string;
}

const loadSavedState = (): SavedState => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { data: createCleanUserResumeData() };
    const parsed = JSON.parse(raw);
    const candidate = parsed.data ? parsed.data : parsed;
    if (isSampleResumeData(candidate)) {
      return {
        ...parsed,
        title: parsed.title && !parsed.title.toLowerCase().includes("john doe") ? parsed.title : "My ATS Resume",
        data: createCleanUserResumeData(),
      };
    }
    if (!parsed.data) return { data: parsed };
    return parsed;
  } catch {
    return { data: createCleanUserResumeData() };
  }
};

const SAMPLE_LINK_MARKERS = ["johndoe", "alex-rivera-ds", "alexrivera", "emilyzhang", "marcus-vance-pm", "marcusvance"];
const sanitizeUserLink = (url?: string): string => {
  const val = (url || "").trim();
  if (!val) return "";
  const lower = val.toLowerCase();
  return SAMPLE_LINK_MARKERS.some((marker) => lower.includes(marker)) ? "" : val;
};

const isValidHttpUrl = (value: string) => {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
};

const MISSING_FIELD_LABELS: Record<string, string> = {
  full_name: "Full Name",
  name: "Full Name",
  email: "Email",
  phone: "Phone Number",
  location: "Location",
  summary: "Summary",
  skills: "Skills",
  education: "Education",
  experience: "Work Experience",
  projects: "Projects",
};

const isExtractedFieldPresent = (fieldKey: string, resume: ResumeData): boolean => {
  switch (fieldKey) {
    case "full_name":
    case "name":
      return Boolean(resume.name.trim());
    case "email":
      return Boolean(resume.email.trim());
    case "phone":
      return Boolean(resume.phone.trim());
    case "location":
      return Boolean(resume.location.trim());
    case "summary":
      return Boolean(resume.summary.trim());
    case "skills":
      return Boolean(resume.skills.trim());
    case "education":
      return resume.education.some((item) => Boolean(item.school.trim() || item.degree.trim()));
    case "experience":
      return resume.experience.some((item) => Boolean(item.company.trim() || item.role.trim() || item.desc.trim()));
    case "projects":
      return resume.projects.some((item) => Boolean(item.name.trim() || item.desc.trim()));
    default:
      return false;
  }
};

const formatMissingFieldLabel = (fieldKey: string): string =>
  MISSING_FIELD_LABELS[fieldKey] ||
  fieldKey
    .replace(/_/g, " ")
    .replace(/\b\w/g, (ch) => ch.toUpperCase());

export const getRemainingMissingFieldLabels = (prompts: string[], resume: ResumeData): string[] => {
  const seen = new Set<string>();
  const labels: string[] = [];
  for (const key of prompts) {
    if (isExtractedFieldPresent(key, resume)) continue;
    const label = formatMissingFieldLabel(key);
    if (!seen.has(label)) {
      seen.add(label);
      labels.push(label);
    }
  }
  return labels;
};

const ResumeBuilder = () => {
  const [params, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user, profile } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const resumeId = params.get("id");

  const saved = useMemo(loadSavedState, []);
  const [title, setTitle] = useState(saved.title || "My ATS Resume");
  const [data, setData] = useState<ResumeData>(saved.data || createCleanUserResumeData());
  const [isImporting, setIsImporting] = useState(false);
  const [customAccent, setCustomAccent] = useState(saved.customAccent || "");
  const [customTextColor, setCustomTextColor] = useState(saved.customTextColor || "");
  const [customBorderColor, setCustomBorderColor] = useState(saved.customBorderColor || "");
  const [customFontSize, setCustomFontSize] = useState<number>(saved.customFontSize ?? 10);
  const [customFontFamily, setCustomFontFamily] = useState(saved.customFontFamily || "");

  const [isSaving, setIsSaving] = useState(false);
  const [saveStatus, setSaveStatus] = useState<string>("Draft Saved");
  const [zoomLevel, setZoomLevel] = useState<number>(95);
  const [fullscreenOpen, setFullscreenOpen] = useState(false);
  const [templatePickerOpen, setTemplatePickerOpen] = useState(false);
  const [studioTab, setStudioTab] = useState<"content" | "design" | "ats">("content");
  const [mobileView, setMobileView] = useState<"editor" | "preview">("editor");
  const [showPageGuides, setShowPageGuides] = useState(true);
  const [showAcademicFields, setShowAcademicFields] = useState(false);

  // Section Ordering and Visibility State
  const sectionOrder = useMemo(() => {
    const defaultOrder = [
      "summary",
      "skills",
      "experience",
      "projects",
      "education",
      "certifications",
      "achievements",
      "publications",
      "relevantCoursework",
      "leadership",
      "languages",
      ...(data.customSections || []).map((c) => `custom:${c.id}`),
    ];
    if (data.sectionOrder && data.sectionOrder.length > 0) {
      const full = [...data.sectionOrder];
      for (const k of defaultOrder) {
        if (!full.includes(k)) full.push(k);
      }
      return full;
    }
    return defaultOrder;
  }, [data.sectionOrder, data.customSections]);

  const hiddenSections = useMemo(() => new Set(data.hiddenSections || []), [data.hiddenSections]);

  const SECTION_TITLES: Record<string, string> = {
    summary: "Professional Summary",
    skills: "Technical & Core Skills",
    experience: "Work Experience",
    projects: "Projects",
    education: "Education",
    certifications: "Certifications",
    achievements: "Achievements & Awards",
    publications: "Publications",
    relevantCoursework: "Relevant Coursework",
    leadership: "Leadership & Extracurricular",
    languages: "Languages",
  };

  const getSectionTitle = (key: string): string => {
    if (SECTION_TITLES[key]) return SECTION_TITLES[key];
    if (key.startsWith("custom:")) {
      const id = key.slice("custom:".length);
      return (data.customSections || []).find((c) => c.id === id)?.title || "Custom Section";
    }
    return key;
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
    setSaveStatus("Unsaved Changes");
  };

  const toggleSectionVisibility = (sectionKey: string) => {
    setData((prev) => {
      const current = new Set(prev.hiddenSections || []);
      if (current.has(sectionKey)) {
        current.delete(sectionKey);
        toast.success(`Shown "${SECTION_TITLES[sectionKey] || sectionKey}" in resume`);
      } else {
        current.add(sectionKey);
        toast.info(`Hidden "${SECTION_TITLES[sectionKey] || sectionKey}" from preview`);
      }
      return { ...prev, hiddenSections: Array.from(current) };
    });
    setSaveStatus("Unsaved Changes");
  };

  // AI Summary Modal
  const [aiSummaryModalOpen, setAiSummaryModalOpen] = useState(false);
  const [targetRole, setTargetRole] = useState("Software Engineer");
  const [summaryOptions, setSummaryOptions] = useState<string[]>([]);
  const [summarySource, setSummarySource] = useState<"gemini" | "fallback">("fallback");
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [enhancingIndex, setEnhancingIndex] = useState<{ type: "exp" | "proj"; index: number } | null>(null);
  const [pastedProfileText, setPastedProfileText] = useState("");
  const [showPasteProfile, setShowPasteProfile] = useState(false);
  const [extractionSources, setExtractionSources] = useState<ExtractedSourceStatus[]>([]);
  const [extractionErrors, setExtractionErrors] = useState<string[]>([]);
  const [missingInfoPrompts, setMissingInfoPrompts] = useState<string[]>([]);
  const remainingMissingFieldLabels = useMemo(
    () => getRemainingMissingFieldLabels(missingInfoPrompts, data),
    [missingInfoPrompts, data],
  );
  const [githubRepoSummary, setGithubRepoSummary] = useState<string>("");
  const [syncingProfile, setSyncingProfile] = useState(false);
  const [aiGeneratorOpen, setAiGeneratorOpen] = useState(false);

  const {
    downloadPDF,
    downloadVectorPdf,
    downloadDocx,
    downloadPNG,
    downloadJPEG,
    printResume,
    exportJSON,
    copyPlainText,
  } = useResumeExport();

  const theme = useMemo<ResumeTheme>(() => {
    const current = params.get("theme");
    if (current && current in themeMeta) return current as ResumeTheme;
    return "classic";
  }, [params]);

  const selectTheme = (nextTheme: ResumeTheme) => {
    setSearchParams({ theme: nextTheme, ...(resumeId ? { id: resumeId } : {}) });
    setSaveStatus("Unsaved Changes");
  };

  // Load from FastAPI backend if id is provided
  useEffect(() => {
    if (!resumeId || !user) return;

    const fetchCloudResume = async () => {
      try {
        const record = await api.getResume(resumeId);
        if (!record) return;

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

  // Seed user identity and centralized Candidate Profile for fresh /builder sessions without overwriting manual entries
  useEffect(() => {
    if (!user || resumeId) return;
    const defaultName = profile?.full_name || user.displayName || "";
    const defaultEmail = profile?.email || user.email || "";

    setData((prev) => {
      if (isSampleResumeData(prev)) return prev;
      if ((prev.name && prev.email) || (!defaultName && !defaultEmail)) return prev;
      return {
        ...prev,
        name: prev.name || defaultName,
        email: prev.email || defaultEmail,
      };
    });

    api
      .getCandidateProfile()
      .then((cp: CandidateProfileRecord) => {
        setData((prev) => {
          const isBlank =
            !prev.summary.trim() &&
            !prev.skills.trim() &&
            prev.experience.length === 0 &&
            prev.projects.length === 0 &&
            prev.education.length === 0;
          if (!isBlank || isSampleResumeData(prev)) return prev;
          return {
            ...prev,
            name: prev.name || cp.full_name || defaultName,
            headline: prev.headline || cp.headline || "",
            email: prev.email || cp.email || defaultEmail,
            phone: prev.phone || cp.phone || "",
            location: prev.location || cp.location || "",
            summary: prev.summary || cp.summary || "",
            skills: prev.skills || (cp.skills || []).join(", "),
            linkedin: prev.linkedin || cp.links?.linkedin || "",
            github: prev.github || cp.links?.github || "",
            portfolio: prev.portfolio || cp.links?.portfolio || "",
            website: prev.website || cp.links?.website || "",
            experience: prev.experience.length > 0 ? prev.experience : cp.experience || [],
            education: prev.education.length > 0 ? prev.education : cp.education || [],
            projects: prev.projects.length > 0 ? prev.projects : cp.projects || [],
            certifications: (prev.certifications || []).length > 0 ? prev.certifications : cp.certifications || [],
            achievements: (prev.achievements || []).length > 0 ? prev.achievements : cp.achievements || [],
            languages: (prev.languages || []).length > 0 ? prev.languages : cp.languages || [],
          };
        });
      })
      .catch(() => {
        // Optional cloud hydration failure must never block editor usage
      });
  }, [user, profile, resumeId]);

  // Save to FastAPI + PostgreSQL or local storage fallback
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

    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));

    if (user) {
      try {
        const stylingPayload = {
          customAccent,
          customTextColor,
          customBorderColor,
          customFontSize,
          customFontFamily,
        };

        if (resumeId) {
          await api.updateResume(resumeId, {
            title,
            theme,
            data,
            target_role: data.targetJobTitle || null,
            styling: stylingPayload,
          });
          setSaveStatus("Saved to Cloud");
          toast.success("Resume saved to your cloud account!");
        } else {
          const newRecord = await api.createResume({
            title,
            theme,
            data,
            target_role: data.targetJobTitle || null,
            styling: stylingPayload,
          });
          setSearchParams({ id: newRecord.id, theme });
          setSaveStatus("Saved to Cloud");
          toast.success("New resume saved to cloud!");
        }
      } catch {
        setSaveStatus("Saved Locally");
        toast.info("Saved locally to your browser.");
      }
    } else {
      setSaveStatus("Saved Locally");
      toast.success("Resume saved locally in browser.");
    }

    setIsSaving(false);
  }, [
    title,
    data,
    customAccent,
    customTextColor,
    customBorderColor,
    customFontSize,
    customFontFamily,
    user,
    resumeId,
    theme,
    setSearchParams,
  ]);

  const accent = customAccent || themeMeta[theme].accent;

  const update = <K extends keyof ResumeData>(field: K, value: ResumeData[K]) => {
    setData((prev) => ({ ...prev, [field]: value }));
    setSaveStatus("Unsaved Changes");
  };

  const addEducation = () =>
    update("education", [...data.education, { school: "", degree: "", year: "", location: "" }]);
  const addExperience = () =>
    update("experience", [...data.experience, { company: "", role: "", period: "", desc: "", location: "" }]);
  const addProject = () =>
    update("projects", [...data.projects, { name: "", desc: "", tech: "", period: "", location: "" }]);

  const addCertification = () => {
    const certs = data.certifications || [];
    update("certifications", [...certs, { name: "", issuer: "", year: "" }]);
  };

  const addAchievement = () => {
    const achievements = data.achievements || [];
    update("achievements", [...achievements, { title: "", issuer: "", year: "", desc: "" }]);
  };

  const addLanguage = () => {
    const langs = data.languages || [];
    update("languages", [...langs, { language: "", proficiency: "Fluent" }]);
  };

  const addCustomSection = () => {
    const id = `sec-${Date.now()}`;
    const existing = data.customSections || [];
    setData((prev) => ({
      ...prev,
      customSections: [...(prev.customSections || []), { id, title: "Additional Details", content: "" }],
      sectionOrder: [...(prev.sectionOrder || sectionOrder), `custom:${id}`],
    }));
    setSaveStatus("Unsaved Changes");
  };

  const updateCustomSection = (id: string, key: "title" | "content", value: string) => {
    setData((prev) => ({
      ...prev,
      customSections: (prev.customSections || []).map((cs) =>
        cs.id === id ? { ...cs, [key]: value } : cs,
      ),
    }));
    setSaveStatus("Unsaved Changes");
  };

  const removeCustomSection = (id: string) => {
    const sectionKey = `custom:${id}`;
    setData((prev) => ({
      ...prev,
      customSections: (prev.customSections || []).filter((cs) => cs.id !== id),
      sectionOrder: (prev.sectionOrder || []).filter((k) => k !== sectionKey),
      hiddenSections: (prev.hiddenSections || []).filter((k) => k !== sectionKey),
    }));
    setSaveStatus("Unsaved Changes");
  };

  const handleResetToBlank = () => {
    setData(createCleanUserResumeData(profile?.full_name || user?.displayName, profile?.email || user?.email));
    setTitle("My ATS Resume");
    setExtractionSources([]);
    setExtractionErrors([]);
    setMissingInfoPrompts([]);
    setGithubRepoSummary("");
    setSaveStatus("Unsaved Changes");
    toast.info("Cleared sample data — studio reset to your clean profile.");
  };

  const updateList = <T extends ResumeListField>(
    field: T,
    index: number,
    key: string,
    value: string,
  ) => {
    setData((prev) => {
      const list = [...(prev[field] || [])] as Record<string, string>[];
      list[index] = { ...list[index], [key]: value };
      return { ...prev, [field]: list };
    });
    setSaveStatus("Unsaved Changes");
  };

  const removeList = (field: ResumeListField, index: number) => {
    setData((prev) => ({
      ...prev,
      [field]: ((prev[field] || []) as unknown[]).filter((_, i) => i !== index),
    }));
    setSaveStatus("Unsaved Changes");
  };

  const loadDemoProfile = (profileKey: string) => {
    const profile = demoProfiles[profileKey];
    if (!profile) return;
    setData(profile.data);
    setTitle(`${profile.data.name} - ${profile.label}`);
    setSearchParams({ theme: profile.recommendedTheme, ...(resumeId ? { id: resumeId } : {}) });
    setSaveStatus("Unsaved Changes");
    toast.success(`Loaded "${profile.label}" sample profile!`);
  };

  const handleEnhanceExperience = async (index: number) => {
    const exp = data.experience[index];
    if (!exp.desc.trim()) {
      toast.error("Write a few words describing your responsibilities first.");
      return;
    }
    setEnhancingIndex({ type: "exp", index });
    try {
      const result = await enhanceBulletWithAI(exp.desc, exp.role, {
        targetRole: data.targetJobTitle,
        jobDescription: data.targetJobDescription,
        contextType: "experience",
      });
      updateList("experience", index, "desc", result.enhancedText);
      if (result.source === "fallback" && result.warnings.length > 0) {
        toast.info(result.warnings[0]);
      } else {
        toast.success("Bullet points enhanced with Gemini AI!");
      }
    } finally {
      setEnhancingIndex(null);
    }
  };

  const handleEnhanceProject = async (index: number) => {
    const proj = data.projects[index];
    if (!proj.desc.trim()) {
      toast.error("Write a project description first.");
      return;
    }
    setEnhancingIndex({ type: "proj", index });
    try {
      const result = await enhanceBulletWithAI(proj.desc, proj.name, {
        targetRole: data.targetJobTitle,
        jobDescription: data.targetJobDescription,
        contextType: "project",
      });
      updateList("projects", index, "desc", result.enhancedText);
      if (result.source === "fallback" && result.warnings.length > 0) {
        toast.info(result.warnings[0]);
      } else {
        toast.success("Project description enhanced with Gemini AI!");
      }
    } finally {
      setEnhancingIndex(null);
    }
  };

  const fetchAiSummaries = async (roleForSummary: string) => {
    setSummaryLoading(true);
    try {
      const highlights = data.experience
        .slice(0, 3)
        .map((exp) => `${exp.role} at ${exp.company}`.trim())
        .filter((h) => h !== "at");
      const result = await generateSummaryOptions(roleForSummary, data.skills, 5, {
        experienceHighlights: highlights,
        jobDescription: data.targetJobDescription,
      });
      setSummaryOptions(result.options);
      setSummarySource(result.source);
      if (result.source === "fallback" && result.warnings.length > 0) {
        toast.info(result.warnings[0]);
      }
    } finally {
      setSummaryLoading(false);
    }
  };

  const handleOpenAiSummary = () => {
    const roleGuess =
      data.targetJobTitle || data.experience?.[0]?.role || "Software Engineer";
    setTargetRole(roleGuess);
    setAiSummaryModalOpen(true);
    void fetchAiSummaries(roleGuess);
  };

  const handleApplyAiRewrite = (rewrite: RewriteResumeResponse, mode: "all" | "summary") => {
    setData((prev) => {
      if (mode === "summary") {
        return { ...prev, summary: rewrite.summary || prev.summary };
      }
      const nextExp = [...prev.experience];
      for (const item of rewrite.experience_rewrites) {
        if (item.index >= 0 && item.index < nextExp.length && item.rewritten_desc.trim()) {
          nextExp[item.index] = {
            ...nextExp[item.index],
            desc: item.rewritten_desc,
          };
        }
      }
      const nextProj = [...prev.projects];
      for (const item of rewrite.project_rewrites) {
        if (item.index >= 0 && item.index < nextProj.length && item.rewritten_desc.trim()) {
          nextProj[item.index] = {
            ...nextProj[item.index],
            desc: item.rewritten_desc,
          };
        }
      }
      return {
        ...prev,
        summary: rewrite.summary || prev.summary,
        skills: rewrite.skills || prev.skills,
        experience: nextExp,
        projects: nextProj,
      };
    });
    setSaveStatus("Unsaved Changes");
    toast.success(
      mode === "summary"
        ? "Applied AI summary to your resume!"
        : "Applied AI summary, skills, and rewritten bullets!"
    );
  };

  const handleApplyGeneratedResume = (generated: ResumeData, recommendedTheme?: ResumeTheme) => {
    setData((prev) => ({
      ...createCleanUserResumeData(),
      ...generated,
      sectionOrder: prev.sectionOrder,
      hiddenSections: prev.hiddenSections,
    }));
    if (recommendedTheme && recommendedTheme in themeMeta) {
      setSearchParams({ theme: recommendedTheme, ...(resumeId ? { id: resumeId } : {}) });
    }
    setSaveStatus("Unsaved Changes");
    toast.success("Generated resume applied to studio!");
  };

  const handleApplyParsedResume = (parsed: Record<string, unknown>) => {
    setData((prev) => {
      const base = isSampleResumeData(prev)
        ? createCleanUserResumeData(profile?.full_name || user?.displayName, profile?.email || user?.email)
        : prev;
      return {
        ...base,
        name: typeof parsed.name === "string" && parsed.name.trim() ? parsed.name : base.name,
        email: typeof parsed.email === "string" && parsed.email.trim() ? parsed.email : base.email,
        phone: typeof parsed.phone === "string" && parsed.phone.trim() ? parsed.phone : base.phone,
        location: typeof parsed.location === "string" && parsed.location.trim() ? parsed.location : base.location,
        summary: typeof parsed.summary === "string" && parsed.summary.trim() ? parsed.summary : base.summary,
        skills: typeof parsed.skills === "string" && parsed.skills.trim() ? parsed.skills : base.skills,
        experience: Array.isArray(parsed.experience) && parsed.experience.length > 0 ? parsed.experience : base.experience,
        education: Array.isArray(parsed.education) && parsed.education.length > 0 ? parsed.education : base.education,
        projects: Array.isArray(parsed.projects) && parsed.projects.length > 0 ? parsed.projects : base.projects,
        certifications:
          Array.isArray(parsed.certifications) && parsed.certifications.length > 0
            ? parsed.certifications
            : base.certifications,
        achievements:
          Array.isArray(parsed.achievements) && parsed.achievements.length > 0
            ? parsed.achievements
            : base.achievements,
      };
    });
    setSaveStatus("Unsaved Changes");
  };

  const handleLoadFromCandidateProfile = async () => {
    if (!user) {
      toast.error("Sign in to load your saved Candidate Profile.");
      return;
    }
    setSyncingProfile(true);
    try {
      const cp = await api.getCandidateProfile();
      setData((prev) => {
        const base = isSampleResumeData(prev)
          ? createCleanUserResumeData(profile?.full_name || user.displayName, profile?.email || user.email)
          : prev;
        return {
          ...base,
          name: base.name || cp.full_name || "",
          headline: base.headline || cp.headline || "",
          email: base.email || cp.email || "",
          phone: base.phone || cp.phone || "",
          location: base.location || cp.location || "",
          summary: base.summary || cp.summary || "",
          skills: base.skills || (cp.skills || []).join(", "),
          linkedin: base.linkedin || cp.links?.linkedin || "",
          github: base.github || cp.links?.github || "",
          portfolio: base.portfolio || cp.links?.portfolio || "",
          website: base.website || cp.links?.website || "",
          experience: base.experience.length > 0 ? base.experience : cp.experience || [],
          education: base.education.length > 0 ? base.education : cp.education || [],
          projects: base.projects.length > 0 ? base.projects : cp.projects || [],
          certifications: (base.certifications || []).length > 0 ? base.certifications : cp.certifications || [],
          achievements: (base.achievements || []).length > 0 ? base.achievements : cp.achievements || [],
          languages: (base.languages || []).length > 0 ? base.languages : cp.languages || [],
        };
      });
      setSaveStatus("Unsaved Changes");
      toast.success("Merged your centralized Candidate Profile safely!");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not load Candidate Profile.");
    } finally {
      setSyncingProfile(false);
    }
  };

  const handleSaveToCandidateProfile = async () => {
    if (!user) {
      toast.error("Sign in to sync your Candidate Profile.");
      return;
    }
    if (isSampleResumeData(data)) {
      toast.error("Replace sample John Doe data with your own details before syncing to Candidate Profile.");
      return;
    }
    setSyncingProfile(true);
    try {
      await api.updateCandidateProfile({
        full_name: data.name.trim() || null,
        headline: (data.headline || data.targetJobTitle || "").trim() || null,
        email: data.email.trim() || null,
        phone: data.phone.trim() || null,
        location: data.location.trim() || null,
        summary: data.summary.trim() || null,
        skills: (data.skills || "")
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        experience: data.experience,
        education: data.education,
        projects: data.projects,
        certifications: data.certifications || [],
        achievements: data.achievements || [],
        languages: data.languages || [],
        links: {
          linkedin: data.linkedin.trim(),
          github: data.github.trim(),
          portfolio: data.portfolio.trim(),
          website: data.website.trim(),
        },
      });
      toast.success("Saved current profile & links to your Centralized Candidate Profile!");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not sync Candidate Profile.");
    } finally {
      setSyncingProfile(false);
    }
  };

  const handleAutoFill = async () => {
    const links = {
      linkedin: sanitizeUserLink(data.linkedin),
      github: sanitizeUserLink(data.github),
      portfolio: sanitizeUserLink(data.portfolio),
      website: sanitizeUserLink(data.website),
    };
    const providedLinks = Object.values(links).filter(Boolean);
    const pastedText = pastedProfileText.trim();
    if (providedLinks.length === 0 && !pastedText) {
      toast.error("Paste at least one real GitHub, Portfolio, or profile text snippet first.");
      return;
    }
    const invalidLink = providedLinks.find((link) => !isValidHttpUrl(link));
    if (invalidLink) {
      toast.error("Please enter valid http/https links.");
      return;
    }

    setIsImporting(true);
    setExtractionErrors([]);
    try {
      const response = await api.extractPortfolio({
        github: links.github || undefined,
        linkedin: links.linkedin || undefined,
        portfolio: links.portfolio || undefined,
        website: links.website || undefined,
        pasted_text: pastedText || undefined,
        use_ai_refinement: true,
      });

      setExtractionSources(response.sources);
      setExtractionErrors(response.errors || []);
      const ext = response.extracted;
      setMissingInfoPrompts(ext.missing_fields || []);
      if (ext.github_stats) {
        setGithubRepoSummary(
          `@${ext.github_stats.username}: ${ext.github_stats.public_repos} public repos • ${ext.github_stats.followers} followers • ${ext.github_stats.recent_public_events} recent public events`,
        );
      } else {
        setGithubRepoSummary("");
      }

      setData((prev) => {
        const base = isSampleResumeData(prev)
          ? createCleanUserResumeData(profile?.full_name || user?.displayName, profile?.email || user?.email)
          : prev;

        const currentSkills = (base.skills || "")
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);
        const existingSet = new Set(currentSkills.map((s) => s.toLowerCase()));
        const mergedSkills = [...currentSkills];
        for (const s of ext.skills || []) {
          if (!existingSet.has(s.toLowerCase())) {
            existingSet.add(s.toLowerCase());
            mergedSkills.push(s);
          }
        }

        const existingProjNames = new Set(base.projects.map((p) => p.name.trim().toLowerCase()));
        const mergedProjects = [
          ...base.projects.filter((p) => p.name.trim() || p.desc.trim()),
          ...(ext.projects || []).filter((p) => p.name.trim() && !existingProjNames.has(p.name.trim().toLowerCase())),
        ];

        const nonEmptyExp = base.experience.filter((e) => e.company.trim() || e.role.trim() || e.desc.trim());
        const existingExpKeys = new Set(
          nonEmptyExp.map((e) => `${e.company.trim().toLowerCase()}::${e.role.trim().toLowerCase()}`),
        );
        const mergedExperience = [
          ...nonEmptyExp,
          ...(ext.experience || []).filter(
            (e) =>
              (e.role.trim() || e.desc.trim()) &&
              !existingExpKeys.has(`${e.company.trim().toLowerCase()}::${e.role.trim().toLowerCase()}`),
          ),
        ];

        const nonEmptyEdu = base.education.filter((e) => e.school.trim() || e.degree.trim());
        const existingEduKeys = new Set(
          nonEmptyEdu.map((e) => `${e.school.trim().toLowerCase()}::${e.degree.trim().toLowerCase()}`),
        );
        const mergedEducation = [
          ...nonEmptyEdu,
          ...(ext.education || []).filter(
            (e) =>
              (e.school.trim() || e.degree.trim()) &&
              !existingEduKeys.has(`${e.school.trim().toLowerCase()}::${e.degree.trim().toLowerCase()}`),
          ),
        ];

        return {
          ...base,
          name: base.name.trim() ? base.name : ext.name || base.name,
          headline: (base.headline || "").trim() ? base.headline : ext.headline || base.headline,
          email: base.email.trim() ? base.email : ext.email || base.email,
          location: base.location.trim() ? base.location : ext.location || base.location,
          summary: base.summary.trim().length > 40 ? base.summary : ext.summary || base.summary,
          skills: mergedSkills.join(", "),
          linkedin: links.linkedin || ext.discovered_links?.linkedin || base.linkedin,
          github: ext.discovered_links?.github || links.github || base.github,
          portfolio: links.portfolio || ext.discovered_links?.portfolio || base.portfolio,
          website: links.website || ext.discovered_links?.website || base.website,
          experience: mergedExperience.length > 0 ? mergedExperience : base.experience,
          education: mergedEducation.length > 0 ? mergedEducation : base.education,
          projects: mergedProjects.length > 0 ? mergedProjects : base.projects,
          achievements:
            (base.achievements || []).length > 0
              ? base.achievements
              : ext.achievements || base.achievements,
        };
      });
      setSaveStatus("Unsaved Changes");

      const okSources = response.sources.filter((s) => s.status === "extracted" || s.status === "partial");
      if (okSources.length > 0) {
        toast.success(`Extracted details from ${okSources.length} source(s)!`);
      } else {
        toast.error("Extraction returned no usable profile data — check source status and URLs below.");
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not extract profile data.";
      setExtractionErrors([msg]);
      toast.error(msg);
    } finally {
      setIsImporting(false);
    }
  };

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
          toast.success("Resume state restored from JSON!");
        } else {
          toast.error("Invalid JSON backup format.");
        }
      } catch {
        toast.error("Failed to parse JSON file.");
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  const slugBase = title.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-") || "resume";

  const handlePrimaryPdfDownload = async () => {
    if (user) {
      await downloadVectorPdf(
        {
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
        },
        `${slugBase}.pdf`
      );
      return;
    }
    await downloadPDF(`${slugBase}.pdf`);
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] auth-mesh-bg flex flex-col">
      {/* Studio Top Bar */}
      <div className="glass-nav sticky top-16 z-40">
        <div className="container mx-auto px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 flex-1 min-w-[210px]">
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 rounded-lg shrink-0"
              onClick={() => navigate("/dashboard")}
              title="Back to Dashboard"
            >
              <ArrowLeft className="h-4 w-4" />
            </Button>

            <Input
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                setSaveStatus("Unsaved Changes");
              }}
              className="h-8 max-w-[260px] text-sm font-display font-semibold bg-background/50 border-border/70 focus-visible:ring-1 rounded-lg px-2.5"
              placeholder="Resume Title"
            />

            <Badge
              variant="outline"
              className="text-[11px] gap-1.5 px-2.5 py-0.5 rounded-full shrink-0 hidden sm:inline-flex bg-card/70"
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  saveStatus.includes("Cloud")
                    ? "bg-emerald-500"
                    : saveStatus === "Unsaved Changes"
                    ? "bg-amber-500"
                    : "bg-primary"
                }`}
              />
              {saveStatus}
            </Badge>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <Button
              size="sm"
              variant="outline"
              onClick={() => setAiGeneratorOpen(true)}
              className="h-8 text-xs gap-1.5 rounded-xl bg-primary/10 border-primary/30 text-primary hover:bg-primary/15"
            >
              <Wand2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">AI Generator</span>
            </Button>

            <Button
              size="sm"
              variant="outline"
              onClick={() => setTemplatePickerOpen(true)}
              className="h-8 text-xs gap-1.5 rounded-xl bg-background/60"
            >
              <LayoutTemplate className="h-3.5 w-3.5 text-primary" />
              <span className="max-w-[120px] truncate">{themeMeta[theme].label}</span>
            </Button>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="sm" variant="outline" className="h-8 text-xs gap-1.5 rounded-xl bg-background/60">
                  <Sparkles className="h-3.5 w-3.5 text-primary" />
                  <span className="hidden sm:inline">Sample Data</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56 rounded-2xl">
                <DropdownMenuLabel className="text-xs">Load Sample Profile</DropdownMenuLabel>
                <DropdownMenuSeparator />
                {Object.entries(demoProfiles).map(([key, demoProfile]) => (
                  <DropdownMenuItem
                    key={key}
                    onClick={() => loadDemoProfile(key)}
                    className="text-xs cursor-pointer rounded-xl"
                  >
                    <div className="flex flex-col">
                      <span className="font-medium">{demoProfile.label}</span>
                      <span className="text-[10px] text-muted-foreground">{demoProfile.role}</span>
                    </div>
                  </DropdownMenuItem>
                ))}
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={handleResetToBlank}
                  className="text-xs cursor-pointer rounded-xl text-rose-500"
                >
                  Clear to Blank Profile
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            <Button
              size="sm"
              variant="outline"
              onClick={handleSave}
              disabled={isSaving}
              className="h-8 text-xs gap-1.5 rounded-xl bg-background/60"
            >
              {isSaving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5 text-primary" />
              )}
              Save
            </Button>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  size="sm"
                  className="h-8 text-xs gap-1.5 rounded-xl hero-gradient text-primary-foreground shadow-sm shadow-primary/20"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export
                  <ChevronDown className="h-3 w-3 opacity-80" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-60 rounded-2xl p-1.5">
                <DropdownMenuLabel className="text-xs">PDF, DOCX & Print</DropdownMenuLabel>
                <DropdownMenuItem
                  onClick={() => void handlePrimaryPdfDownload()}
                  className="gap-2 text-xs cursor-pointer rounded-xl"
                >
                  <FileDown className="h-4 w-4 text-rose-500" /> Download PDF (ATS Vector)
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => void downloadPDF(`${slugBase}-snapshot.pdf`)}
                  className="gap-2 text-xs cursor-pointer rounded-xl"
                >
                  <FileDown className="h-4 w-4 text-indigo-500" /> Download PDF (Visual Snapshot)
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() =>
                    void downloadDocx(
                      {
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
                      },
                      `${slugBase}.docx`
                    )
                  }
                  className="gap-2 text-xs cursor-pointer rounded-xl"
                >
                  <FileText className="h-4 w-4 text-sky-500" /> Download Editable DOCX
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={printResume}
                  className="gap-2 text-xs cursor-pointer rounded-xl"
                >
                  <Printer className="h-4 w-4 text-blue-500" /> Print / Vector ATS PDF
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuLabel className="text-xs">Image Exports</DropdownMenuLabel>
                <DropdownMenuItem
                  onClick={() => void downloadPNG(`${slugBase}.png`)}
                  className="gap-2 text-xs cursor-pointer rounded-xl"
                >
                  <FileText className="h-4 w-4 text-emerald-500" /> Download PNG
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => void downloadJPEG(`${slugBase}.jpg`)}
                  className="gap-2 text-xs cursor-pointer rounded-xl"
                >
                  <FileText className="h-4 w-4 text-amber-500" /> Download JPEG
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuLabel className="text-xs">Data & Backup</DropdownMenuLabel>
                <DropdownMenuItem
                  onClick={() => copyPlainText(data)}
                  className="gap-2 text-xs cursor-pointer rounded-xl"
                >
                  <Copy className="h-4 w-4 text-primary" /> Copy Plain Text
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() =>
                    exportJSON(
                      {
                        data,
                        theme,
                        customAccent,
                        customTextColor,
                        customBorderColor,
                        customFontSize,
                        customFontFamily,
                      },
                      `${slugBase}-backup.json`,
                    )
                  }
                  className="gap-2 text-xs cursor-pointer rounded-xl"
                >
                  <FileCode className="h-4 w-4 text-purple-500" /> Export JSON Backup
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => fileInputRef.current?.click()}
                  className="gap-2 text-xs cursor-pointer rounded-xl"
                >
                  <Upload className="h-4 w-4 text-indigo-500" /> Restore from JSON
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            <input
              type="file"
              ref={fileInputRef}
              onChange={handleJSONImport}
              accept=".json"
              className="hidden"
            />
          </div>
        </div>
      </div>

      {/* Mobile View Switcher */}
      <div className="lg:hidden border-b border-border bg-card/90 backdrop-blur-md px-4 py-2 sticky top-[118px] z-30">
        <div className="grid grid-cols-2 gap-1.5 bg-muted/70 p-1 rounded-xl">
          <Button
            variant={mobileView === "editor" ? "secondary" : "ghost"}
            size="sm"
            onClick={() => setMobileView("editor")}
            className="h-8 text-xs gap-1.5 rounded-lg"
          >
            <Wrench className="h-3.5 w-3.5" /> Studio Editor
          </Button>
          <Button
            variant={mobileView === "preview" ? "secondary" : "ghost"}
            size="sm"
            onClick={() => setMobileView("preview")}
            className="h-8 text-xs gap-1.5 rounded-lg"
          >
            <Eye className="h-3.5 w-3.5" /> Live A4 Preview
          </Button>
        </div>
      </div>

      {/* Main Two-Column SaaS Studio */}
      <div className="flex-1 container mx-auto px-4 py-6 max-w-[1440px]">
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          {/* LEFT WORKSPACE: Segmented Studio Controls */}
          <div
            className={`lg:col-span-5 xl:col-span-5 flex flex-col gap-4 ${
              mobileView !== "editor" ? "hidden lg:flex" : "flex"
            }`}
          >
            {/* Studio Sub-Navigation */}
            <div className="glass-panel rounded-2xl p-1.5 grid grid-cols-3 gap-1">
              {[
                { id: "content" as const, label: "Content", icon: FileText },
                { id: "design" as const, label: "Design & Order", icon: Palette },
                { id: "ats" as const, label: "ATS Score", icon: Target },
              ].map((tab) => {
                const Icon = tab.icon;
                const active = studioTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setStudioTab(tab.id)}
                    className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-medium transition-all ${
                      active
                        ? "hero-gradient text-primary-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground hover:bg-muted/50"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Scrollable Editor Body */}
            <div className="space-y-4 lg:max-h-[calc(100vh-14.5rem)] lg:overflow-y-auto pr-1 pb-6">
              {studioTab === "content" && (
                <>
                  {isSampleResumeData(data) && (
                    <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="text-amber-800 dark:text-amber-200 font-medium">
                        Sample Profile Active — previewing demo details. Clear or extract your real links before applying.
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={handleResetToBlank}
                        className="h-7 text-[11px] rounded-lg border-amber-500/40"
                      >
                        Clear to Blank
                      </Button>
                    </div>
                  )}

                  {/* Personal Details & Target Role */}
                  <StudioCard
                    title="Personal Details"
                    subtitle="Header contact information, headline, and target job title"
                    icon={User}
                  >
                    <div className="grid sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <Label className="text-[11px] text-muted-foreground">Full Name</Label>
                        <Input
                          placeholder="Your full name"
                          value={data.name}
                          onChange={(e) => update("name", e.target.value)}
                          className="h-9 text-sm bg-background/60"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[11px] text-muted-foreground">Professional Headline</Label>
                        <Input
                          placeholder="e.g. Full-Stack Python & React Engineer"
                          value={data.headline || ""}
                          onChange={(e) => update("headline", e.target.value)}
                          className="h-9 text-sm bg-background/60"
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <Label className="text-[11px] text-muted-foreground">Target Job Title (for ATS & AI tailoring)</Label>
                      <Input
                        placeholder="e.g. Senior Backend Software Engineer"
                        value={data.targetJobTitle || ""}
                        onChange={(e) => update("targetJobTitle", e.target.value)}
                        className="h-9 text-sm bg-background/60"
                      />
                    </div>

                    <div className="grid sm:grid-cols-3 gap-3">
                      <div className="space-y-1">
                        <Label className="text-[11px] text-muted-foreground">Email</Label>
                        <Input
                          placeholder="you@example.com"
                          type="email"
                          value={data.email}
                          onChange={(e) => update("email", e.target.value)}
                          className="h-9 text-xs bg-background/60"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[11px] text-muted-foreground">Phone</Label>
                        <Input
                          placeholder="+1 (555) 123-4567"
                          value={data.phone}
                          onChange={(e) => update("phone", e.target.value)}
                          className="h-9 text-xs bg-background/60"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[11px] text-muted-foreground">Location</Label>
                        <Input
                          placeholder="San Francisco, CA"
                          value={data.location}
                          onChange={(e) => update("location", e.target.value)}
                          className="h-9 text-xs bg-background/60"
                        />
                      </div>
                    </div>
                  </StudioCard>

                  {/* Portfolio & Profile Links */}
                  <StudioCard
                    title="Online Profiles & Auto-Fill"
                    subtitle="Links shown in your resume header or used for link extraction"
                    icon={Globe}
                  >
                    <div className="grid sm:grid-cols-2 gap-2.5">
                      <Input
                        placeholder="LinkedIn URL"
                        value={data.linkedin}
                        onChange={(e) => update("linkedin", e.target.value)}
                        className="h-9 text-xs bg-background/60"
                      />
                      <Input
                        placeholder="GitHub URL"
                        value={data.github}
                        onChange={(e) => update("github", e.target.value)}
                        className="h-9 text-xs bg-background/60"
                      />
                      <Input
                        placeholder="Portfolio URL"
                        value={data.portfolio}
                        onChange={(e) => update("portfolio", e.target.value)}
                        className="h-9 text-xs bg-background/60"
                      />
                      <Input
                        placeholder="Personal Website URL"
                        value={data.website}
                        onChange={(e) => update("website", e.target.value)}
                        className="h-9 text-xs bg-background/60"
                      />
                    </div>
                    <div className="space-y-2">
                      <button
                        type="button"
                        onClick={() => setShowPasteProfile((v) => !v)}
                        className="text-[11px] font-medium text-primary hover:underline flex items-center gap-1"
                      >
                        {showPasteProfile ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                        {showPasteProfile
                          ? "Hide pasted LinkedIn / profile text"
                          : "Optional: Paste LinkedIn About/Experience text"}
                      </button>
                      {showPasteProfile && (
                        <Textarea
                          placeholder="If LinkedIn restricts public access, paste your About / Experience / Skills text here..."
                          value={pastedProfileText}
                          onChange={(e) => setPastedProfileText(e.target.value)}
                          rows={3}
                          className="text-xs bg-background/60"
                        />
                      )}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        onClick={handleAutoFill}
                        disabled={isImporting}
                        variant="outline"
                        size="sm"
                        className="flex-1 gap-2 rounded-xl h-9 text-xs"
                        type="button"
                      >
                        {isImporting ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Extracting portfolio details...
                          </>
                        ) : (
                          <>
                            <Sparkles className="h-3.5 w-3.5 text-primary" /> Extract from Portfolio & Links
                          </>
                        )}
                      </Button>
                      <Button
                        onClick={() => void handleLoadFromCandidateProfile()}
                        disabled={syncingProfile || !user}
                        variant="outline"
                        size="sm"
                        className="gap-1.5 rounded-xl h-9 text-xs"
                        type="button"
                        title="Merge fields from your saved Candidate Profile"
                      >
                        <RefreshCw className="h-3.5 w-3.5 text-primary" /> Pull Profile
                      </Button>
                      <Button
                        onClick={() => void handleSaveToCandidateProfile()}
                        disabled={syncingProfile || !user}
                        variant="outline"
                        size="sm"
                        className="gap-1.5 rounded-xl h-9 text-xs"
                        type="button"
                        title="Save current details to your Centralized Candidate Profile"
                      >
                        <Save className="h-3.5 w-3.5 text-primary" /> Sync Profile
                      </Button>
                    </div>
                    {githubRepoSummary && (
                      <div className="rounded-lg bg-primary/5 border border-primary/20 px-2.5 py-1.5 text-[11px] text-foreground">
                        {githubRepoSummary}
                      </div>
                    )}
                    {extractionErrors.length > 0 && (
                      <div className="rounded-lg bg-destructive/10 border border-destructive/30 px-2.5 py-1.5 text-[11px] text-destructive space-y-0.5">
                        {extractionErrors.map((errMsg, i) => (
                          <div key={i}>{errMsg}</div>
                        ))}
                      </div>
                    )}
                    {remainingMissingFieldLabels.length > 0 && (
                      <div className="rounded-lg bg-amber-500/10 border border-amber-500/30 px-2.5 py-1.5 text-[11px] text-amber-800 dark:text-amber-200">
                        <span className="font-semibold">Still needed from you: </span>
                        {remainingMissingFieldLabels.join(" • ")}
                      </div>
                    )}
                    {extractionSources.length > 0 && (
                      <div className="space-y-1.5 pt-1">
                        {extractionSources.map((src, idx) => (
                          <div
                            key={`${src.platform}-${idx}`}
                            className={`p-2 rounded-lg border text-[11px] flex items-start justify-between gap-2 ${
                              src.status === "extracted"
                                ? "bg-emerald-500/5 border-emerald-500/20 text-foreground"
                                : src.status === "partial"
                                ? "bg-blue-500/5 border-blue-500/20 text-foreground"
                                : "bg-amber-500/5 border-amber-500/30 text-amber-800 dark:text-amber-200"
                            }`}
                          >
                            <span className="leading-snug">{src.message}</span>
                            <Badge variant="outline" className="text-[9px] uppercase shrink-0">
                              {src.platform}
                            </Badge>
                          </div>
                        ))}
                      </div>
                    )}
                  </StudioCard>

                  {/* Stage 1 Gemini AI Coach: JD Analysis, Suggestions & Rewriting */}
                  <GeminiAiAssistantCard
                    data={data}
                    onUpdateField={update}
                    onApplyRewrite={handleApplyAiRewrite}
                  />

                  {/* Dynamic Ordered Content Sections */}
                  {sectionOrder.map((key, index) => {
                    const isFirst = index === 0;
                    const isLast = index === sectionOrder.length - 1;
                    const isHidden = hiddenSections.has(key);

                    if (key === "summary") {
                      return (
                        <StudioCard
                          key="summary"
                          title="Professional Summary"
                          icon={FileText}
                          isHidden={isHidden}
                          isFirst={isFirst}
                          isLast={isLast}
                          onMoveUp={() => moveSection("summary", "up")}
                          onMoveDown={() => moveSection("summary", "down")}
                          onToggleVisibility={() => toggleSectionVisibility("summary")}
                          action={
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={handleOpenAiSummary}
                              className="h-7 text-[11px] text-primary gap-1 px-2"
                              type="button"
                            >
                              <Sparkles className="h-3 w-3" /> AI Draft
                            </Button>
                          }
                        >
                          <Textarea
                            placeholder="Write a concise 3–4 sentence summary highlighting years of experience, domain expertise, and quantifiable achievements..."
                            value={data.summary}
                            onChange={(e) => update("summary", e.target.value)}
                            rows={3}
                            className="text-xs leading-relaxed bg-background/60"
                          />
                        </StudioCard>
                      );
                    }

                    if (key === "skills") {
                      return (
                        <StudioCard
                          key="skills"
                          title="Technical & Core Skills"
                          subtitle="Comma-separated competencies"
                          icon={Wrench}
                          isHidden={isHidden}
                          isFirst={isFirst}
                          isLast={isLast}
                          onMoveUp={() => moveSection("skills", "up")}
                          onMoveDown={() => moveSection("skills", "down")}
                          onToggleVisibility={() => toggleSectionVisibility("skills")}
                        >
                          <Textarea
                            placeholder="React, TypeScript, Python, FastAPI, PostgreSQL, AWS, Docker..."
                            value={data.skills}
                            onChange={(e) => update("skills", e.target.value)}
                            rows={2}
                            className="text-xs bg-background/60"
                          />
                        </StudioCard>
                      );
                    }

                    if (key === "experience") {
                      return (
                        <StudioCard
                          key="experience"
                          title="Work Experience"
                          icon={Briefcase}
                          isHidden={isHidden}
                          isFirst={isFirst}
                          isLast={isLast}
                          onMoveUp={() => moveSection("experience", "up")}
                          onMoveDown={() => moveSection("experience", "down")}
                          onToggleVisibility={() => toggleSectionVisibility("experience")}
                        >
                          <div className="space-y-3">
                            {data.experience.map((exp, i) => (
                              <div
                                key={i}
                                className="p-3.5 bg-background/60 border border-border/80 rounded-xl space-y-2.5"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                                    Role #{i + 1}
                                  </span>
                                  <div className="flex items-center gap-1">
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      onClick={() => handleEnhanceExperience(i)}
                                      disabled={enhancingIndex?.type === "exp" && enhancingIndex?.index === i}
                                      className="h-7 text-[11px] gap-1 text-primary hover:text-primary px-2"
                                      type="button"
                                    >
                                      {enhancingIndex?.type === "exp" && enhancingIndex?.index === i ? (
                                        <Loader2 className="h-3 w-3 animate-spin" />
                                      ) : (
                                        <Wand2 className="h-3 w-3" />
                                      )}
                                      Enhance
                                    </Button>
                                    <button
                                      onClick={() => removeList("experience", i)}
                                      className="p-1 text-muted-foreground hover:text-destructive transition-colors"
                                      type="button"
                                      aria-label="Remove experience"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  </div>
                                </div>

                                <div className="grid sm:grid-cols-2 gap-2">
                                  <Input
                                    placeholder="Job Title"
                                    value={exp.role}
                                    onChange={(e) => updateList("experience", i, "role", e.target.value)}
                                    className="h-8 text-xs"
                                  />
                                  <Input
                                    placeholder="Company"
                                    value={exp.company}
                                    onChange={(e) => updateList("experience", i, "company", e.target.value)}
                                    className="h-8 text-xs"
                                  />
                                </div>
                                <div className="grid sm:grid-cols-2 gap-2">
                                  <Input
                                    placeholder="Dates (e.g. Jan 2022 – Present)"
                                    value={exp.period}
                                    onChange={(e) => updateList("experience", i, "period", e.target.value)}
                                    className="h-8 text-xs"
                                  />
                                  <Input
                                    placeholder="Location (optional)"
                                    value={exp.location || ""}
                                    onChange={(e) => updateList("experience", i, "location", e.target.value)}
                                    className="h-8 text-xs"
                                  />
                                </div>
                                <Textarea
                                  placeholder="• Quantified achievements starting with strong action verbs..."
                                  value={exp.desc}
                                  onChange={(e) => updateList("experience", i, "desc", e.target.value)}
                                  rows={3}
                                  className="text-xs leading-relaxed"
                                />
                              </div>
                            ))}
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={addExperience}
                              className="w-full gap-1.5 rounded-xl text-xs h-8"
                              type="button"
                            >
                              <Plus className="h-3.5 w-3.5" /> Add Experience
                            </Button>
                          </div>
                        </StudioCard>
                      );
                    }

                    if (key === "projects") {
                      return (
                        <StudioCard
                          key="projects"
                          title="Projects"
                          icon={FolderGit2}
                          isHidden={isHidden}
                          isFirst={isFirst}
                          isLast={isLast}
                          onMoveUp={() => moveSection("projects", "up")}
                          onMoveDown={() => moveSection("projects", "down")}
                          onToggleVisibility={() => toggleSectionVisibility("projects")}
                        >
                          <div className="space-y-3">
                            {data.projects.map((proj, i) => (
                              <div
                                key={i}
                                className="p-3.5 bg-background/60 border border-border/80 rounded-xl space-y-2.5"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                                    Project #{i + 1}
                                  </span>
                                  <div className="flex items-center gap-1">
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      onClick={() => handleEnhanceProject(i)}
                                      disabled={enhancingIndex?.type === "proj" && enhancingIndex?.index === i}
                                      className="h-7 text-[11px] gap-1 text-primary hover:text-primary px-2"
                                      type="button"
                                    >
                                      {enhancingIndex?.type === "proj" && enhancingIndex?.index === i ? (
                                        <Loader2 className="h-3 w-3 animate-spin" />
                                      ) : (
                                        <Wand2 className="h-3 w-3" />
                                      )}
                                      Enhance
                                    </Button>
                                    <button
                                      onClick={() => removeList("projects", i)}
                                      className="p-1 text-muted-foreground hover:text-destructive transition-colors"
                                      type="button"
                                      aria-label="Remove project"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  </div>
                                </div>
                                <div className="grid sm:grid-cols-2 gap-2">
                                  <Input
                                    placeholder="Project Name"
                                    value={proj.name}
                                    onChange={(e) => updateList("projects", i, "name", e.target.value)}
                                    className="h-8 text-xs"
                                  />
                                  <Input
                                    placeholder="Tech Stack"
                                    value={proj.tech}
                                    onChange={(e) => updateList("projects", i, "tech", e.target.value)}
                                    className="h-8 text-xs"
                                  />
                                </div>
                                <div className="grid sm:grid-cols-2 gap-2">
                                  <Input
                                    placeholder="Dates (optional, e.g. Fall 2025)"
                                    value={proj.period || ""}
                                    onChange={(e) => updateList("projects", i, "period", e.target.value)}
                                    className="h-8 text-xs"
                                  />
                                  <Input
                                    placeholder="Location / Context (optional)"
                                    value={proj.location || ""}
                                    onChange={(e) => updateList("projects", i, "location", e.target.value)}
                                    className="h-8 text-xs"
                                  />
                                </div>
                                <Textarea
                                  placeholder="Key outcome and architecture..."
                                  value={proj.desc}
                                  onChange={(e) => updateList("projects", i, "desc", e.target.value)}
                                  rows={2}
                                  className="text-xs leading-relaxed"
                                />
                              </div>
                            ))}
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={addProject}
                              className="w-full gap-1.5 rounded-xl text-xs h-8"
                              type="button"
                            >
                              <Plus className="h-3.5 w-3.5" /> Add Project
                            </Button>
                          </div>
                        </StudioCard>
                      );
                    }

                    if (key === "education") {
                      return (
                        <StudioCard
                          key="education"
                          title="Education"
                          icon={GraduationCap}
                          isHidden={isHidden}
                          isFirst={isFirst}
                          isLast={isLast}
                          onMoveUp={() => moveSection("education", "up")}
                          onMoveDown={() => moveSection("education", "down")}
                          onToggleVisibility={() => toggleSectionVisibility("education")}
                        >
                          <div className="space-y-3">
                            {data.education.map((edu, i) => (
                              <div
                                key={i}
                                className="p-3.5 bg-background/60 border border-border/80 rounded-xl space-y-2 relative"
                              >
                                <div className="flex items-center justify-between">
                                  <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                                    Education #{i + 1}
                                  </span>
                                  <button
                                    onClick={() => removeList("education", i)}
                                    className="text-muted-foreground hover:text-destructive transition-colors"
                                    type="button"
                                    aria-label="Remove education"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                                <Input
                                  placeholder="School / University"
                                  value={edu.school}
                                  onChange={(e) => updateList("education", i, "school", e.target.value)}
                                  className="h-8 text-xs"
                                />
                                <div className="grid sm:grid-cols-3 gap-2">
                                  <Input
                                    placeholder="Degree & Major"
                                    value={edu.degree}
                                    onChange={(e) => updateList("education", i, "degree", e.target.value)}
                                    className="h-8 text-xs sm:col-span-2"
                                  />
                                  <Input
                                    placeholder="Dates / Year"
                                    value={edu.year}
                                    onChange={(e) => updateList("education", i, "year", e.target.value)}
                                    className="h-8 text-xs"
                                  />
                                </div>
                                <Input
                                  placeholder="Campus / Location (optional)"
                                  value={edu.location || ""}
                                  onChange={(e) => updateList("education", i, "location", e.target.value)}
                                  className="h-8 text-xs"
                                />
                              </div>
                            ))}
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={addEducation}
                              className="w-full gap-1.5 rounded-xl text-xs h-8"
                              type="button"
                            >
                              <Plus className="h-3.5 w-3.5" /> Add Education
                            </Button>
                          </div>
                        </StudioCard>
                      );
                    }

                    if (key === "certifications") {
                      return (
                        <StudioCard
                          key="certifications"
                          title="Certifications"
                          icon={Award}
                          isHidden={isHidden}
                          isFirst={isFirst}
                          isLast={isLast}
                          onMoveUp={() => moveSection("certifications", "up")}
                          onMoveDown={() => moveSection("certifications", "down")}
                          onToggleVisibility={() => toggleSectionVisibility("certifications")}
                        >
                          <div className="space-y-2.5">
                            {(data.certifications || []).map((cert, i) => (
                              <div
                                key={i}
                                className="p-3 bg-background/60 border border-border/80 rounded-xl space-y-2 relative"
                              >
                                <button
                                  onClick={() => removeList("certifications", i)}
                                  className="absolute top-2.5 right-2.5 text-muted-foreground hover:text-destructive"
                                  type="button"
                                  aria-label="Remove certification"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                                <Input
                                  placeholder="Certification Title"
                                  value={cert.name}
                                  onChange={(e) => updateList("certifications", i, "name", e.target.value)}
                                  className="h-8 text-xs pr-7"
                                />
                                <div className="grid sm:grid-cols-2 gap-2">
                                  <Input
                                    placeholder="Issuer"
                                    value={cert.issuer}
                                    onChange={(e) => updateList("certifications", i, "issuer", e.target.value)}
                                    className="h-8 text-xs"
                                  />
                                  <Input
                                    placeholder="Year"
                                    value={cert.year}
                                    onChange={(e) => updateList("certifications", i, "year", e.target.value)}
                                    className="h-8 text-xs"
                                  />
                                </div>
                              </div>
                            ))}
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={addCertification}
                              className="w-full gap-1.5 rounded-xl text-xs h-8"
                              type="button"
                            >
                              <Plus className="h-3.5 w-3.5" /> Add Certification
                            </Button>
                          </div>
                        </StudioCard>
                      );
                    }

                    if (key === "achievements") {
                      return (
                        <StudioCard
                          key="achievements"
                          title="Achievements & Awards"
                          subtitle="Honors, hackathons, scholarships, and measurable recognition"
                          icon={Award}
                          isHidden={isHidden}
                          isFirst={isFirst}
                          isLast={isLast}
                          onMoveUp={() => moveSection("achievements", "up")}
                          onMoveDown={() => moveSection("achievements", "down")}
                          onToggleVisibility={() => toggleSectionVisibility("achievements")}
                        >
                          <div className="space-y-3">
                            {(data.achievements || []).map((ach, i) => (
                              <div key={i} className="p-3 rounded-xl border border-border/70 bg-background/60 space-y-2 relative">
                                <button
                                  onClick={() => removeList("achievements", i)}
                                  className="p-1 text-muted-foreground hover:text-destructive absolute right-2 top-2"
                                  type="button"
                                  aria-label="Remove achievement"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                                <Input
                                  placeholder="Achievement / Award Title"
                                  value={ach.title}
                                  onChange={(e) => updateList("achievements", i, "title", e.target.value)}
                                  className="h-8 text-xs pr-7"
                                />
                                <div className="grid grid-cols-2 gap-2">
                                  <Input
                                    placeholder="Organization / Issuer"
                                    value={ach.issuer}
                                    onChange={(e) => updateList("achievements", i, "issuer", e.target.value)}
                                    className="h-8 text-xs"
                                  />
                                  <Input
                                    placeholder="Year"
                                    value={ach.year}
                                    onChange={(e) => updateList("achievements", i, "year", e.target.value)}
                                    className="h-8 text-xs"
                                  />
                                </div>
                                <Textarea
                                  placeholder="Brief details or measurable outcome..."
                                  value={ach.desc}
                                  onChange={(e) => updateList("achievements", i, "desc", e.target.value)}
                                  rows={2}
                                  className="text-xs"
                                />
                              </div>
                            ))}
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={addAchievement}
                              className="w-full gap-1.5 rounded-xl text-xs h-8"
                              type="button"
                            >
                              <Plus className="h-3.5 w-3.5" /> Add Achievement
                            </Button>
                          </div>
                        </StudioCard>
                      );
                    }

                    if (key.startsWith("custom:")) {
                      const csId = key.slice("custom:".length);
                      const cs = (data.customSections || []).find((c) => c.id === csId);
                      if (!cs) return null;
                      return (
                        <StudioCard
                          key={key}
                          title={cs.title || "Custom Section"}
                          icon={Layers}
                          isHidden={isHidden}
                          isFirst={isFirst}
                          isLast={isLast}
                          onMoveUp={() => moveSection(key, "up")}
                          onMoveDown={() => moveSection(key, "down")}
                          onToggleVisibility={() => toggleSectionVisibility(key)}
                          action={
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() => removeCustomSection(cs.id)}
                              className="h-7 px-2 text-[11px] text-rose-500"
                            >
                              Delete
                            </Button>
                          }
                        >
                          <div className="space-y-2">
                            <Input
                              placeholder="Section Title (e.g. Publications, Open Source)"
                              value={cs.title}
                              onChange={(e) => updateCustomSection(cs.id, "title", e.target.value)}
                              className="h-8 text-xs"
                            />
                            <Textarea
                              placeholder="Write bullet points or details (one per line)..."
                              value={cs.content}
                              onChange={(e) => updateCustomSection(cs.id, "content", e.target.value)}
                              rows={3}
                              className="text-xs"
                            />
                          </div>
                        </StudioCard>
                      );
                    }

                    if (key === "publications" || key === "relevantCoursework" || key === "leadership") {
                      const isAcademicTheme = theme === "classic-academic" || theme === "academic-research";
                      const value = (data[key] || "") as string;
                      if (!isAcademicTheme && !showAcademicFields && !value.trim()) {
                        return null;
                      }
                      const metaMap = {
                        publications: {
                          title: "Publications",
                          subtitle: "Peer-reviewed papers, preprints, posters, or technical reports",
                          placeholder: "• Author, A. (2025). Title of Paper. Conference / Journal.",
                        },
                        relevantCoursework: {
                          title: "Relevant Coursework",
                          subtitle: "Key academic subjects & graduate coursework (one per line or comma-separated)",
                          placeholder: "• Algorithms & Data Structures, Operating Systems, Machine Learning, Distributed Systems",
                        },
                        leadership: {
                          title: "Leadership & Extracurricular Activities",
                          subtitle: "Clubs, volunteering, mentoring, societies, and campus leadership",
                          placeholder: "• President, Computer Science Society — Organized 300+ attendee hackathon (2024)",
                        },
                      }[key];
                      return (
                        <StudioCard
                          key={key}
                          title={metaMap.title}
                          subtitle={metaMap.subtitle}
                          icon={BookOpen}
                          isHidden={isHidden}
                          isFirst={isFirst}
                          isLast={isLast}
                          onMoveUp={() => moveSection(key, "up")}
                          onMoveDown={() => moveSection(key, "down")}
                          onToggleVisibility={() => toggleSectionVisibility(key)}
                        >
                          <Textarea
                            placeholder={metaMap.placeholder}
                            value={value}
                            onChange={(e) => update(key, e.target.value)}
                            rows={2}
                            className="text-xs leading-relaxed"
                          />
                        </StudioCard>
                      );
                    }

                    if (key === "languages") {
                      return (
                        <StudioCard
                          key="languages"
                          title="Languages"
                          icon={Languages}
                          isHidden={isHidden}
                          isFirst={isFirst}
                          isLast={isLast}
                          onMoveUp={() => moveSection("languages", "up")}
                          onMoveDown={() => moveSection("languages", "down")}
                          onToggleVisibility={() => toggleSectionVisibility("languages")}
                        >
                          <div className="space-y-2.5">
                            {(data.languages || []).map((lang, i) => (
                              <div key={i} className="flex gap-2 items-center">
                                <Input
                                  placeholder="Language"
                                  value={lang.language}
                                  onChange={(e) => updateList("languages", i, "language", e.target.value)}
                                  className="h-8 text-xs"
                                />
                                <Input
                                  placeholder="Proficiency"
                                  value={lang.proficiency}
                                  onChange={(e) => updateList("languages", i, "proficiency", e.target.value)}
                                  className="h-8 text-xs"
                                />
                                <button
                                  onClick={() => removeList("languages", i)}
                                  className="p-1.5 text-muted-foreground hover:text-destructive"
                                  type="button"
                                  aria-label="Remove language"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            ))}
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={addLanguage}
                              className="w-full gap-1.5 rounded-xl text-xs h-8"
                              type="button"
                            >
                              <Plus className="h-3.5 w-3.5" /> Add Language
                            </Button>
                          </div>
                        </StudioCard>
                      );
                    }

                    return null;
                  })}
                  {theme !== "classic-academic" &&
                    theme !== "academic-research" &&
                    !data.publications?.trim() &&
                    !data.relevantCoursework?.trim() &&
                    !data.leadership?.trim() && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setShowAcademicFields((v) => !v)}
                        className="w-full gap-1.5 rounded-xl text-xs h-8 bg-background/40"
                      >
                        <BookOpen className="h-3.5 w-3.5 text-primary" />
                        {showAcademicFields
                          ? "Hide Academic Sections (Publications, Coursework, Leadership)"
                          : "Add Academic Sections (Publications, Coursework, Leadership)"}
                      </Button>
                    )}
                </>
              )}

              {studioTab === "design" && (
                <>
                  {/* Quick Template Selector */}
                  <StudioCard
                    title="Resume Template"
                    subtitle="Switch ATS layouts without losing any content"
                    icon={LayoutTemplate}
                    action={
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 text-xs text-primary"
                        onClick={() => setTemplatePickerOpen(true)}
                      >
                        View Gallery
                      </Button>
                    }
                  >
                    <div className="grid grid-cols-2 gap-2">
                      {primaryTemplates.map((tpl) => {
                        const active = theme === tpl.id;
                        return (
                          <button
                            key={tpl.id}
                            type="button"
                            onClick={() => selectTheme(tpl.id)}
                            className={`p-2.5 rounded-xl border text-left transition-all flex items-center gap-2 ${
                              active
                                ? "border-primary bg-primary/10 text-foreground shadow-xs"
                                : "border-border/80 bg-background/50 hover:bg-muted/60 text-muted-foreground hover:text-foreground"
                            }`}
                          >
                            <span
                              className="h-3 w-3 rounded-full shrink-0"
                              style={{ backgroundColor: tpl.accent }}
                            />
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-semibold truncate text-foreground">
                                {tpl.label}
                              </p>
                              <p className="text-[10px] text-muted-foreground capitalize">
                                {tpl.category}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </StudioCard>

                  {/* Palette & Typography */}
                  <StudioCard
                    title="Color Palette & Typography"
                    subtitle="Fine-tune accent, contrast, font size, and typeface"
                    icon={Sliders}
                  >
                    <div className="space-y-4">
                      <div>
                        <Label className="text-[11px] text-muted-foreground mb-2 block">
                          Curated Palettes
                        </Label>
                        <div className="flex flex-wrap gap-1.5">
                          {colorPresets.map((preset) => (
                            <button
                              key={preset.name}
                              onClick={() => {
                                setCustomAccent(preset.accent);
                                setCustomTextColor(preset.text);
                                setCustomBorderColor(preset.border);
                                setSaveStatus("Unsaved Changes");
                              }}
                              className="px-2.5 py-1.5 rounded-lg border border-border/80 bg-background/60 text-[11px] font-medium flex items-center gap-1.5 hover:bg-muted transition-all"
                              type="button"
                            >
                              <span
                                className="h-2.5 w-2.5 rounded-full shrink-0"
                                style={{ backgroundColor: preset.accent }}
                              />
                              {preset.name}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-2.5">
                        <div className="space-y-1">
                          <Label className="text-[11px]">Accent</Label>
                          <div className="flex gap-1.5 items-center">
                            <input
                              type="color"
                              value={accent.startsWith("#") ? accent : "#2563eb"}
                              onChange={(e) => {
                                setCustomAccent(e.target.value);
                                setSaveStatus("Unsaved Changes");
                              }}
                              className="h-8 w-8 rounded-lg border border-border cursor-pointer bg-transparent shrink-0"
                            />
                            <Input
                              value={customAccent}
                              onChange={(e) => {
                                setCustomAccent(e.target.value);
                                setSaveStatus("Unsaved Changes");
                              }}
                              placeholder="#2563eb"
                              className="text-[11px] h-8 px-2"
                            />
                          </div>
                        </div>

                        <div className="space-y-1">
                          <Label className="text-[11px]">Text</Label>
                          <div className="flex gap-1.5 items-center">
                            <input
                              type="color"
                              value={customTextColor || "#0f172a"}
                              onChange={(e) => {
                                setCustomTextColor(e.target.value);
                                setSaveStatus("Unsaved Changes");
                              }}
                              className="h-8 w-8 rounded-lg border border-border cursor-pointer bg-transparent shrink-0"
                            />
                            <Input
                              value={customTextColor}
                              onChange={(e) => {
                                setCustomTextColor(e.target.value);
                                setSaveStatus("Unsaved Changes");
                              }}
                              placeholder="#0f172a"
                              className="text-[11px] h-8 px-2"
                            />
                          </div>
                        </div>

                        <div className="space-y-1">
                          <Label className="text-[11px]">Borders</Label>
                          <div className="flex gap-1.5 items-center">
                            <input
                              type="color"
                              value={customBorderColor || "#cbd5e1"}
                              onChange={(e) => {
                                setCustomBorderColor(e.target.value);
                                setSaveStatus("Unsaved Changes");
                              }}
                              className="h-8 w-8 rounded-lg border border-border cursor-pointer bg-transparent shrink-0"
                            />
                            <Input
                              value={customBorderColor}
                              onChange={(e) => {
                                setCustomBorderColor(e.target.value);
                                setSaveStatus("Unsaved Changes");
                              }}
                              placeholder="#cbd5e1"
                              className="text-[11px] h-8 px-2"
                            />
                          </div>
                        </div>
                      </div>

                      <div className="grid sm:grid-cols-2 gap-4 pt-2 border-t border-border/70">
                        <div className="space-y-2">
                          <div className="flex justify-between text-[11px]">
                            <Label className="text-[11px]">Body Scale</Label>
                            <span className="text-muted-foreground font-mono">{customFontSize}pt</span>
                          </div>
                          <Slider
                            min={8}
                            max={13}
                            step={0.5}
                            value={[customFontSize]}
                            onValueChange={(vals) => {
                              setCustomFontSize(vals[0]);
                              setSaveStatus("Unsaved Changes");
                            }}
                          />
                        </div>

                        <div className="space-y-1.5">
                          <Label className="text-[11px]">Font Family</Label>
                          <Select
                            value={customFontFamily || "default"}
                            onValueChange={(v) => {
                              setCustomFontFamily(v);
                              setSaveStatus("Unsaved Changes");
                            }}
                          >
                            <SelectTrigger className="h-8 text-xs">
                              <SelectValue placeholder="Theme Default" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="default">Theme Default</SelectItem>
                              <SelectItem value="'Segoe UI', 'Helvetica Neue', Arial, sans-serif">Segoe UI / Clean Sans</SelectItem>
                              <SelectItem value="'Georgia', 'Times New Roman', serif">Georgia (Executive Serif)</SelectItem>
                              <SelectItem value="'Arial', 'Helvetica Neue', sans-serif">Arial (ATS Classic)</SelectItem>
                              <SelectItem value="'Fira Code', monospace">Fira Code (Tech Mono)</SelectItem>
                              <SelectItem value="'Garamond', serif">Garamond (Editorial)</SelectItem>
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
                            setCustomFontSize(10);
                          }}
                          className="text-xs h-7 text-muted-foreground"
                          type="button"
                        >
                          Reset to Template Defaults
                        </Button>
                      )}
                    </div>
                  </StudioCard>

                  {/* Section Order & Visibility */}
                  <StudioCard
                    title="Section Order & Visibility"
                    subtitle="Reorder sections or toggle visibility in the preview"
                    icon={Layers}
                  >
                    <div className="space-y-2">
                      {sectionOrder.map((key, index) => {
                        const isHidden = hiddenSections.has(key);
                        const label = getSectionTitle(key);
                        return (
                          <div
                            key={key}
                            className={`flex items-center justify-between p-2.5 rounded-xl border text-xs transition-all ${
                              isHidden
                                ? "bg-muted/30 border-dashed border-border/80 text-muted-foreground"
                                : "bg-background/70 border-border/80"
                            }`}
                          >
                            <div className="flex items-center gap-2 truncate">
                              <span className="font-mono text-[10px] text-muted-foreground w-4">
                                {index + 1}.
                              </span>
                              <span
                                className={`truncate font-medium ${
                                  isHidden ? "line-through opacity-70" : "text-foreground"
                                }`}
                              >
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
                                className="h-7 w-7 p-0"
                              >
                                <ChevronUp className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                disabled={index === sectionOrder.length - 1}
                                onClick={() => moveSection(key, "down")}
                                className="h-7 w-7 p-0"
                              >
                                <ChevronDown className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => toggleSectionVisibility(key)}
                                className={`h-7 w-7 p-0 ${isHidden ? "text-amber-500" : ""}`}
                              >
                                {isHidden ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                              </Button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={addCustomSection}
                      className="w-full gap-1.5 rounded-xl text-xs h-8 mt-2"
                    >
                      <Plus className="h-3.5 w-3.5" /> Add Custom Section
                    </Button>
                  </StudioCard>
                </>
              )}

              {studioTab === "ats" && (
                <AtsScoreChecker
                  data={data}
                  resumeId={resumeId}
                  onUpdateField={update}
                  onApplyParsedResume={handleApplyParsedResume}
                />
              )}
            </div>
          </div>

          {/* RIGHT WORKSPACE: Sticky Live A4 Resume Stage */}
          <div
            className={`lg:col-span-7 xl:col-span-7 space-y-3 lg:sticky lg:top-[8.5rem] ${
              mobileView !== "preview" ? "hidden lg:block" : "block"
            }`}
          >
            {/* Preview Controls Bar */}
            <div className="glass-panel rounded-2xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-foreground">{themeMeta[theme].label}</span>
                <span className="hidden sm:inline">•</span>
                <span className="hidden sm:inline">A4 Portrait (210 × 297 mm)</span>
                <Button
                  size="sm"
                  variant={showPageGuides ? "secondary" : "ghost"}
                  onClick={() => setShowPageGuides((v) => !v)}
                  className={`h-7 px-2.5 text-[11px] gap-1.5 rounded-lg ${
                    showPageGuides ? "text-primary font-medium" : ""
                  }`}
                  type="button"
                >
                  <Layers className="h-3.5 w-3.5" />
                  Guides {showPageGuides ? "ON" : "OFF"}
                </Button>
              </div>

              <div className="flex items-center gap-1.5">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setZoomLevel((z) => Math.max(55, z - 10))}
                  className="h-7 w-7 p-0 rounded-lg"
                  type="button"
                  aria-label="Zoom out"
                >
                  <ZoomOut className="h-3.5 w-3.5" />
                </Button>
                <span className="text-[11px] font-mono w-10 text-center text-foreground">
                  {zoomLevel}%
                </span>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setZoomLevel((z) => Math.min(130, z + 10))}
                  className="h-7 w-7 p-0 rounded-lg"
                  type="button"
                  aria-label="Zoom in"
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setFullscreenOpen(true)}
                  className="h-7 px-2.5 text-[11px] gap-1 rounded-lg ml-1"
                  type="button"
                >
                  <Maximize2 className="h-3.5 w-3.5 text-primary" />
                  <span className="hidden sm:inline">Fullscreen</span>
                </Button>
              </div>
            </div>

            {/* Drafting Board Paper Canvas */}
            <div className="glass-card rounded-2xl p-4 sm:p-6 lg:max-h-[calc(100vh-14.5rem)] overflow-auto flex justify-center bg-muted/30">
              <div
                style={{
                  width: `${Math.round(595 * (zoomLevel / 100))}px`,
                  minWidth: `${Math.round(595 * (zoomLevel / 100))}px`,
                }}
                className="transition-all duration-150"
              >
                <div
                  id="resume-preview"
                  className="w-[595px] bg-white text-black shadow-xl rounded-sm relative origin-top-left"
                  style={{
                    transform: `scale(${zoomLevel / 100})`,
                    transformOrigin: "top left",
                  }}
                >
                  {showPageGuides && (
                    <div className="page-break-overlay pointer-events-none absolute inset-0 select-none print:hidden no-export z-20">
                      <div
                        className="absolute left-0 right-0 border-b-2 border-dashed border-rose-500/75 flex items-center justify-end pr-2"
                        style={{ top: "842px" }}
                      >
                        <span className="bg-rose-600/90 text-white text-[9px] font-semibold px-2 py-0.5 rounded-full shadow-sm -translate-y-1/2">
                          Page 1 Boundary (A4)
                        </span>
                      </div>
                      <div
                        className="absolute left-0 right-0 border-b-2 border-dashed border-rose-500/75 flex items-center justify-end pr-2"
                        style={{ top: "1684px" }}
                      >
                        <span className="bg-rose-600/90 text-white text-[9px] font-semibold px-2 py-0.5 rounded-full shadow-sm -translate-y-1/2">
                          Page 2 Boundary (A4)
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

      {/* Template Gallery Modal */}
      <Dialog open={templatePickerOpen} onOpenChange={setTemplatePickerOpen}>
        <DialogContent className="max-w-5xl max-h-[88vh] overflow-y-auto p-6">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <LayoutTemplate className="h-5 w-5 text-primary" /> Choose a Professional Resume Template
            </DialogTitle>
            <DialogDescription>
              Switch templates anytime — all your content and styling automatically adapt.
            </DialogDescription>
          </DialogHeader>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 pt-2">
            {primaryTemplates.map((tpl) => {
              const active = theme === tpl.id;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => {
                    selectTheme(tpl.id);
                    setTemplatePickerOpen(false);
                  }}
                  className={`text-left rounded-2xl border overflow-hidden transition-all hover:-translate-y-0.5 ${
                    active ? "border-primary ring-2 ring-primary/30" : "border-border hover:border-primary/50"
                  }`}
                >
                  <div className="h-44 bg-muted/40 border-b border-border overflow-hidden p-3 flex justify-center">
                    <div className="w-[595px] origin-top scale-[0.28] shadow rounded-sm bg-white pointer-events-none shrink-0">
                      <ResumeThemePreview data={data} theme={tpl.id} accent={tpl.accent} />
                    </div>
                  </div>
                  <div className="p-3.5 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display font-semibold text-sm text-foreground">
                        {tpl.label}
                      </span>
                      {active && <Check className="h-4 w-4 text-primary shrink-0" />}
                    </div>
                    <p className="text-[11px] text-primary font-medium">{tpl.bestFor}</p>
                    <p className="text-[11px] text-muted-foreground line-clamp-2">{tpl.description}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </DialogContent>
      </Dialog>

      {/* Fullscreen Preview Dialog */}
      <Dialog open={fullscreenOpen} onOpenChange={setFullscreenOpen}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto p-6">
          <DialogHeader>
            <DialogTitle className="flex flex-wrap items-center justify-between gap-2 pr-6">
              <span>Fullscreen Resume Preview</span>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" onClick={printResume} className="gap-1.5 text-xs rounded-xl">
                  <Printer className="h-3.5 w-3.5" /> Print / Vector PDF
                </Button>
                <Button
                  size="sm"
                  onClick={() => void handlePrimaryPdfDownload()}
                  className="gap-1.5 text-xs rounded-xl hero-gradient text-primary-foreground"
                >
                  <Download className="h-3.5 w-3.5" /> Download PDF
                </Button>
              </div>
            </DialogTitle>
          </DialogHeader>
          <div className="flex justify-center p-4 bg-muted/35 rounded-2xl">
            <div className="w-full max-w-[680px] bg-white text-black shadow-lg rounded-sm relative overflow-hidden">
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
              Select an ATS-calibrated summary or regenerate tailored options for your target role.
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
                  disabled={summaryLoading}
                  onClick={() => void fetchAiSummaries(targetRole)}
                  className="shrink-0 gap-1 text-xs"
                >
                  {summaryLoading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="h-3.5 w-3.5" />
                  )}
                  Regenerate
                </Button>
              </div>
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <Label className="text-xs text-muted-foreground">Select a Summary Option:</Label>
                <Badge variant={summarySource === "gemini" ? "default" : "secondary"} className="text-[10px]">
                  {summarySource === "gemini" ? "Gemini AI" : "Offline Fallback"}
                </Badge>
              </div>
              {summaryLoading && summaryOptions.length === 0 ? (
                <div className="flex items-center justify-center py-6 text-xs text-muted-foreground gap-2">
                  <Loader2 className="h-4 w-4 animate-spin text-primary" />
                  Drafting tailored summaries with Gemini AI...
                </div>
              ) : (
                summaryOptions.map((opt, idx) => (
                  <div
                    key={idx}
                    onClick={() => {
                      update("summary", opt);
                      setAiSummaryModalOpen(false);
                      toast.success("Applied summary to your resume!");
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
                ))
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <AiResumeGeneratorModal
        open={aiGeneratorOpen}
        onOpenChange={setAiGeneratorOpen}
        currentData={data}
        onApplyGenerated={handleApplyGeneratedResume}
      />
    </div>
  );
};

export default ResumeBuilder;
