import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  Search,
  Sparkles,
} from "lucide-react";
import {
  defaultResumeData,
  demoProfiles,
  primaryTemplates,
  type TemplateCatalogItem,
} from "@/features/resume-builder/data";
import { ResumeThemePreview } from "@/features/resume-builder/ResumeThemePreview";
import type { ResumeData, ResumeTheme } from "@/features/resume-builder/types";

function getSampleDataForTheme(id: ResumeTheme): ResumeData {
  switch (id) {
    case "data-scientist":
      return demoProfiles.dataScientist.data;
    case "fresher":
      return demoProfiles.fresher.data;
    case "classic-academic":
      return demoProfiles.classicAcademic.data;
    case "management-executive":
    case "modern":
    case "finance-accounting":
      return demoProfiles.productManager.data;
    default:
      return defaultResumeData;
  }
}

const CATEGORIES: { id: string; label: string }[] = [
  { id: "all", label: `All ${primaryTemplates.length} Templates` },
  { id: "corporate", label: "Corporate & Executive" },
  { id: "technical", label: "Technical & Data" },
  { id: "modern", label: "Modern & Growth" },
  { id: "traditional", label: "Traditional & Academic" },
];

const Themes = () => {
  const navigate = useNavigate();
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [previewTarget, setPreviewTarget] = useState<TemplateCatalogItem | null>(null);

  const filteredThemes = primaryTemplates.filter((theme) => {
    const matchesCategory = selectedCategory === "all" || theme.category === selectedCategory;
    const q = searchQuery.toLowerCase();
    const matchesSearch =
      theme.label.toLowerCase().includes(q) ||
      theme.description.toLowerCase().includes(q) ||
      theme.bestFor.toLowerCase().includes(q);
    return matchesCategory && matchesSearch;
  });

  return (
    <div className="min-h-screen auth-mesh-bg">
      <section className="container mx-auto px-4 py-12 max-w-7xl space-y-8">
        {/* Header */}
        <div className="glass-panel rounded-3xl p-7 sm:p-9 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="space-y-2.5 max-w-2xl">
            <Badge variant="outline" className="text-xs bg-primary/10 text-primary border-primary/20">
              <Sparkles className="h-3 w-3 mr-1" /> Recruiter-Calibrated Template Library
            </Badge>
            <h1 className="text-3xl md:text-4xl font-bold font-display text-foreground">
              ATS-Ready Professional Templates
            </h1>
            <p className="text-muted-foreground text-sm leading-relaxed">
              Every template uses clean semantic hierarchy, balanced margins, and ATS-parseable typography — preview realistic samples below before launching the builder.
            </p>
          </div>

          <div className="relative w-full lg:w-72">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search by role or style..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10 h-10 rounded-xl bg-background/70 text-sm"
            />
          </div>
        </div>

        {/* Category Filter Pills */}
        <div className="flex flex-wrap items-center gap-2">
          {CATEGORIES.map((cat) => (
            <Button
              key={cat.id}
              variant={selectedCategory === cat.id ? "default" : "outline"}
              size="sm"
              onClick={() => setSelectedCategory(cat.id)}
              className="text-xs rounded-xl"
            >
              {cat.label}
            </Button>
          ))}
        </div>

        {/* Templates Grid with Real Scaled Resume Thumbnails */}
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-7">
          {filteredThemes.map((theme) => {
            const sampleData = getSampleDataForTheme(theme.id);
            return (
              <div
                key={theme.id}
                className="glass-card rounded-2xl overflow-hidden hover-lift flex flex-col justify-between group"
              >
                {/* Live Miniature Resume Preview */}
                <div className="relative h-72 bg-muted/40 border-b border-border/80 overflow-hidden p-4 flex justify-center">
                  <div className="w-[595px] origin-top scale-[0.42] sm:scale-[0.44] shadow-lg rounded-sm overflow-hidden pointer-events-none select-none bg-white shrink-0">
                    <ResumeThemePreview
                      data={sampleData}
                      theme={theme.id}
                      accent={theme.accent}
                    />
                  </div>

                  {/* Quick Preview Hover Overlay */}
                  <div className="absolute inset-0 bg-background/50 backdrop-blur-[2px] opacity-0 group-hover:opacity-100 transition-opacity duration-200 flex items-center justify-center gap-2.5">
                    <Button
                      size="sm"
                      variant="secondary"
                      className="rounded-xl gap-1.5 shadow-md"
                      onClick={() => setPreviewTarget(theme)}
                    >
                      <Eye className="h-3.5 w-3.5" /> Inspect
                    </Button>
                    <Button
                      size="sm"
                      className="rounded-xl gap-1.5 shadow-md hero-gradient text-primary-foreground"
                      onClick={() => navigate(`/builder?theme=${theme.id}`)}
                    >
                      Use Template <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>

                {/* Metadata Footer */}
                <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="h-3 w-3 rounded-full shrink-0"
                          style={{ backgroundColor: theme.accent }}
                        />
                        <h3 className="font-display font-semibold text-base text-foreground truncate">
                          {theme.label}
                        </h3>
                      </div>
                      <span className="text-[10px] text-emerald-600 bg-emerald-500/10 px-2 py-0.5 rounded-full font-medium shrink-0 flex items-center gap-1">
                        <CheckCircle2 className="h-3 w-3" /> ATS Safe
                      </span>
                    </div>
                    <p className="text-xs text-primary/90 font-medium">{theme.bestFor}</p>
                    <p className="text-xs text-muted-foreground leading-relaxed line-clamp-2">
                      {theme.description}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <Button
                      variant="outline"
                      size="sm"
                      className="rounded-xl text-xs gap-1.5"
                      onClick={() => setPreviewTarget(theme)}
                    >
                      <Eye className="h-3.5 w-3.5" /> Preview
                    </Button>
                    <Button
                      className="flex-1 rounded-xl text-xs gap-1.5 hero-gradient text-primary-foreground"
                      size="sm"
                      onClick={() => navigate(`/builder?theme=${theme.id}`)}
                    >
                      Use Template <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Full Template Inspection Modal */}
      <Dialog open={!!previewTarget} onOpenChange={(open) => !open && setPreviewTarget(null)}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto p-6">
          {previewTarget && (
            <>
              <DialogHeader>
                <DialogTitle className="flex flex-wrap items-center justify-between gap-3 pr-6">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="h-3.5 w-3.5 rounded-full"
                      style={{ backgroundColor: previewTarget.accent }}
                    />
                    <span>{previewTarget.label}</span>
                    <Badge variant="secondary" className="text-xs font-normal">
                      {previewTarget.bestFor}
                    </Badge>
                  </div>
                  <Button
                    size="sm"
                    onClick={() => navigate(`/builder?theme=${previewTarget.id}`)}
                    className="gap-1.5 rounded-xl hero-gradient text-primary-foreground"
                  >
                    Open in Builder <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                </DialogTitle>
              </DialogHeader>
              <div className="bg-muted/40 p-4 sm:p-6 rounded-2xl flex justify-center">
                <div className="w-full max-w-[680px] shadow-xl rounded overflow-hidden bg-white">
                  <ResumeThemePreview
                    data={getSampleDataForTheme(previewTarget.id)}
                    theme={previewTarget.id}
                    accent={previewTarget.accent}
                  />
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Themes;
