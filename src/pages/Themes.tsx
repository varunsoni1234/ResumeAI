import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { FileText, CheckCircle2, Sparkles, Search } from "lucide-react";
import type { ResumeTheme } from "@/features/resume-builder/types";

interface ThemeItem {
  id: ResumeTheme;
  name: string;
  category: "tech" | "business" | "creative" | "entry";
  desc: string;
  color: string;
  atsFriendly: boolean;
}

const themes: ThemeItem[] = [
  {
    id: "classic",
    name: "1. ATS-Friendly Minimal Professional",
    category: "business",
    desc: "Single-column, clean semantic layout guaranteed to pass any legacy or modern ATS scanner.",
    color: "hsl(220 30% 12%)",
    atsFriendly: true,
  },
  {
    id: "modern",
    name: "2. Modern Corporate",
    category: "business",
    desc: "Polished two-column layout with corporate accent bar for Fortune 500 & enterprise roles.",
    color: "hsl(217 91% 50%)",
    atsFriendly: true,
  },
  {
    id: "software-engineer",
    name: "3. Software Developer / IT",
    category: "tech",
    desc: "Engineered for developers, showcasing tech stacks, GitHub projects, and system metrics.",
    color: "hsl(240 60% 55%)",
    atsFriendly: true,
  },
  {
    id: "data-scientist",
    name: "4. Data Science / AI / ML",
    category: "tech",
    desc: "Data-centric layout emphasizing statistical modeling, machine learning, and quantitative impact.",
    color: "hsl(200 80% 45%)",
    atsFriendly: true,
  },
  {
    id: "marketing-sales",
    name: "5. Marketing & Sales",
    category: "creative",
    desc: "High-impact layout with revenue metrics, campaign highlights, and customer growth numbers.",
    color: "hsl(15 85% 50%)",
    atsFriendly: true,
  },
  {
    id: "finance-accounting",
    name: "6. Finance & Accounting",
    category: "business",
    desc: "Traditional precision layout with structured borders for banking, auditing, and corporate finance.",
    color: "hsl(220 40% 25%)",
    atsFriendly: true,
  },
  {
    id: "fresher",
    name: "7. Fresher / Student",
    category: "entry",
    desc: "Education and project-first hierarchy designed for recent graduates and internship applicants.",
    color: "hsl(160 60% 40%)",
    atsFriendly: true,
  },
  {
    id: "creative-design",
    name: "8. Creative / Design",
    category: "creative",
    desc: "Distinct editorial typography and visual hierarchy for UX/UI designers, art directors, and media.",
    color: "hsl(285 75% 55%)",
    atsFriendly: true,
  },
  {
    id: "management-executive",
    name: "9. Management / Executive",
    category: "business",
    desc: "Leadership-focused summary with milestone timelines, P&L management, and team leadership.",
    color: "hsl(225 65% 30%)",
    atsFriendly: true,
  },
  {
    id: "academic-research",
    name: "10. Academic / Research",
    category: "entry",
    desc: "Scholarly CV structure tailored for grant funding, peer-reviewed publications, and faculty posts.",
    color: "hsl(210 25% 35%)",
    atsFriendly: true,
  },
];

/* ── Mini Visual Previews ── */
const ClassicPreview = ({ color }: { color: string }) => (
  <div className="w-full h-full bg-white rounded border border-gray-200 p-4 flex flex-col gap-1.5" style={{ fontFamily: "Georgia, serif" }}>
    <div className="text-center border-b-2 pb-2" style={{ borderColor: color }}>
      <div className="h-2.5 rounded w-1/2 mx-auto" style={{ backgroundColor: color }} />
      <div className="h-1 bg-gray-200 rounded w-2/3 mx-auto mt-1" />
    </div>
    <div className="h-1.5 rounded w-1/4 mt-1" style={{ backgroundColor: color, opacity: 0.6 }} />
    <div className="space-y-0.5"><div className="h-1 bg-gray-100 rounded w-full" /><div className="h-1 bg-gray-100 rounded w-5/6" /></div>
    <hr className="border-gray-200" />
    <div className="h-1.5 rounded w-1/4" style={{ backgroundColor: color, opacity: 0.6 }} />
    <div className="space-y-0.5 flex-1"><div className="h-1 bg-gray-100 rounded w-full" /><div className="h-1 bg-gray-100 rounded w-4/5" /></div>
  </div>
);

const ModernPreview = ({ color }: { color: string }) => (
  <div className="w-full h-full bg-white rounded border border-gray-200 flex overflow-hidden">
    <div className="w-[36%] p-3 flex flex-col items-center gap-2 text-white" style={{ backgroundColor: color }}>
      <div className="h-7 w-7 rounded-full bg-white/30" />
      <div className="h-1 bg-white/50 rounded w-3/4" />
      <div className="mt-auto w-full space-y-1">{[1, 2, 3].map((n) => <div key={n} className="h-1.5 bg-white/20 rounded" />)}</div>
    </div>
    <div className="flex-1 p-3 space-y-2">
      <div className="h-2 rounded w-3/4" style={{ backgroundColor: color }} />
      <div className="h-1 bg-gray-100 rounded w-full" />
      <div className="h-1 bg-gray-100 rounded w-5/6" />
      <div className="border-t pt-2 mt-1 space-y-1">
        <div className="h-1.5 rounded w-1/3" style={{ backgroundColor: color, opacity: 0.5 }} />
        <div className="h-1 bg-gray-100 rounded w-full" />
      </div>
    </div>
  </div>
);

const SWEPreview = ({ color }: { color: string }) => (
  <div className="w-full h-full bg-white rounded border border-gray-200 flex flex-col overflow-hidden">
    <div className="p-3 text-white" style={{ background: `linear-gradient(135deg, ${color}, ${color}dd)` }}>
      <div className="h-2.5 bg-white/50 rounded w-2/3" />
      <div className="h-1 bg-white/30 rounded w-1/3 mt-1" />
    </div>
    <div className="grid grid-cols-[35%_65%] flex-1">
      <div className="p-2 space-y-1" style={{ background: "#f8f9fa" }}>
        <div className="flex flex-wrap gap-0.5">{[1, 2, 3, 4].map((n) => <div key={n} className="h-1.5 w-5 rounded" style={{ background: `${color}25`, border: `1px solid ${color}40` }} />)}</div>
      </div>
      <div className="p-2 space-y-1">
        <div className="h-1.5 rounded w-1/3" style={{ backgroundColor: color, opacity: 0.6 }} />
        <div className="h-1 bg-gray-100 rounded w-full" />
        <div className="h-1 bg-gray-100 rounded w-4/5" />
      </div>
    </div>
  </div>
);

const DSPreview = ({ color }: { color: string }) => (
  <div className="w-full h-full bg-white rounded border border-gray-200 flex overflow-hidden">
    <div className="w-1.5" style={{ background: `linear-gradient(180deg, ${color}, ${color}60)` }} />
    <div className="flex-1 p-3 space-y-1.5">
      <div className="h-2 rounded w-1/2" style={{ background: "#1a1a1a" }} />
      {["80%", "65%", "90%"].map((w, i) => (
        <div key={i} className="flex items-center gap-1">
          <div className="h-1 bg-gray-300 rounded w-1/4" />
          <div className="flex-1 h-1.5 rounded-full bg-gray-100">
            <div className="h-full rounded-full" style={{ width: w, background: color }} />
          </div>
        </div>
      ))}
    </div>
  </div>
);

const MarketingPreview = ({ color }: { color: string }) => (
  <div className="w-full h-full bg-white rounded border border-gray-200 flex flex-col overflow-hidden">
    <div className="p-2.5 border-b-2" style={{ borderColor: color, background: `${color}10` }}>
      <div className="h-2 rounded w-1/2" style={{ backgroundColor: color }} />
      <div className="h-1 bg-gray-200 rounded w-1/3 mt-1" />
    </div>
    <div className="p-2.5 space-y-2 flex-1">
      <div className="grid grid-cols-2 gap-1.5">
        <div className="p-1 rounded bg-orange-50 border border-orange-100"><div className="h-1 bg-orange-300 rounded w-3/4" /></div>
        <div className="p-1 rounded bg-orange-50 border border-orange-100"><div className="h-1 bg-orange-300 rounded w-2/3" /></div>
      </div>
      <div className="space-y-1"><div className="h-1.5 bg-gray-200 rounded w-full" /><div className="h-1 bg-gray-100 rounded w-4/5" /></div>
    </div>
  </div>
);

const FinancePreview = ({ color }: { color: string }) => (
  <div className="w-full h-full bg-white rounded border-2 p-3 flex flex-col gap-1.5" style={{ borderColor: color, fontFamily: "serif" }}>
    <div className="text-center border-b pb-1.5" style={{ borderColor: color }}>
      <div className="h-2 rounded w-1/2 mx-auto" style={{ backgroundColor: color }} />
      <div className="h-0.5 bg-gray-300 rounded w-1/3 mx-auto mt-1" />
    </div>
    <div className="space-y-1">
      <div className="h-1 rounded w-1/4" style={{ backgroundColor: color }} />
      <div className="h-0.5 bg-gray-200 rounded w-full" />
      <div className="h-0.5 bg-gray-200 rounded w-5/6" />
    </div>
  </div>
);

const FresherPreview = ({ color }: { color: string }) => (
  <div className="w-full h-full bg-white rounded border border-gray-200 flex flex-col overflow-hidden">
    <div className="p-3 text-white" style={{ backgroundColor: color }}>
      <div className="h-2.5 bg-white/40 rounded w-2/3" />
      <div className="h-1 bg-white/25 rounded w-1/3 mt-1" />
    </div>
    <div className="p-3 space-y-2 flex-1">
      <div className="h-1.5 rounded w-1/3" style={{ backgroundColor: color, opacity: 0.7 }} />
      <div className="h-1 bg-gray-100 rounded w-full" />
      <div className="flex gap-1 flex-wrap mt-2">{[1, 2, 3, 4].map((n) => <div key={n} className="h-2 w-7 rounded-full" style={{ backgroundColor: color, opacity: 0.3 }} />)}</div>
    </div>
  </div>
);

const CreativePreview = ({ color }: { color: string }) => (
  <div className="w-full h-full bg-neutral-50 rounded border border-gray-200 flex flex-col overflow-hidden">
    <div className="p-3 bg-white border-b-2" style={{ borderColor: color }}>
      <div className="h-3 rounded w-1/2" style={{ backgroundColor: color }} />
    </div>
    <div className="grid grid-cols-[30%_70%] p-2.5 gap-2 flex-1">
      <div className="space-y-1"><div className="h-1 bg-gray-300 rounded w-3/4" /><div className="h-1 bg-gray-200 rounded w-full" /></div>
      <div className="space-y-1.5"><div className="h-1.5 rounded w-2/3" style={{ backgroundColor: color, opacity: 0.7 }} /><div className="h-1 bg-gray-200 rounded w-full" /><div className="h-1 bg-gray-200 rounded w-4/5" /></div>
    </div>
  </div>
);

const ExecutivePreview = ({ color }: { color: string }) => (
  <div className="w-full h-full bg-white rounded border border-gray-200 p-3 flex flex-col gap-1.5">
    <div className="border-l-4 pl-2 py-1" style={{ borderColor: color }}>
      <div className="h-2.5 rounded w-2/3" style={{ backgroundColor: color }} />
      <div className="h-1 bg-gray-200 rounded w-1/2 mt-1" />
    </div>
    {[1, 2].map((n) => (
      <div key={n} className="flex gap-2 items-start">
        <div className="mt-1 h-2 w-2 rounded-full shrink-0" style={{ backgroundColor: color }} />
        <div className="flex-1 space-y-0.5">
          <div className="h-1.5 rounded w-1/3" style={{ backgroundColor: color, opacity: 0.5 }} />
          <div className="h-1 bg-gray-100 rounded w-full" />
        </div>
      </div>
    ))}
  </div>
);

const AcademicPreview = ({ color }: { color: string }) => (
  <div className="w-full h-full bg-white rounded border border-gray-200 p-3 flex flex-col gap-1.5" style={{ fontFamily: "serif" }}>
    <div className="text-center border-b pb-1.5" style={{ borderColor: `${color}40` }}>
      <div className="h-2.5 rounded w-1/2 mx-auto" style={{ backgroundColor: color }} />
      <div className="h-0.5 bg-gray-300 rounded w-2/3 mx-auto mt-1" />
    </div>
    <div className="space-y-1">
      <div className="h-1.5 rounded w-1/3" style={{ backgroundColor: color, opacity: 0.7 }} />
      <div className="h-0.5 bg-gray-200 rounded w-full" />
      <div className="h-0.5 bg-gray-200 rounded w-full" />
    </div>
  </div>
);

const previewMap: Record<ResumeTheme, React.FC<{ color: string }>> = {
  classic: ClassicPreview,
  modern: ModernPreview,
  "software-engineer": SWEPreview,
  "data-scientist": DSPreview,
  "marketing-sales": MarketingPreview,
  "finance-accounting": FinancePreview,
  fresher: FresherPreview,
  "creative-design": CreativePreview,
  "management-executive": ExecutivePreview,
  "academic-research": AcademicPreview,
  // Aliases
  experienced: ExecutivePreview,
  compact: FinancePreview,
  technical: CreativePreview,
  "ml-engineer": DSPreview,
  devops: SWEPreview,
};

const Themes = () => {
  const navigate = useNavigate();
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");

  const filteredThemes = themes.filter((theme) => {
    const matchesCategory = selectedCategory === "all" || theme.category === selectedCategory;
    const matchesSearch =
      theme.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      theme.desc.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCategory && matchesSearch;
  });

  return (
    <div className="min-h-screen bg-background">
      <section className="container mx-auto px-4 py-14 max-w-6xl space-y-10">
        <div className="text-center max-w-2xl mx-auto space-y-3">
          <Badge variant="outline" className="text-xs bg-primary/10 text-primary border-primary/20">
            <Sparkles className="h-3 w-3 mr-1" /> 10 Professional Industry Themes
          </Badge>
          <h1 className="text-3xl md:text-4xl font-bold font-display text-foreground">
            ATS-Optimized Resume Templates
          </h1>
          <p className="text-muted-foreground text-sm">
            Carefully crafted typography, semantic hierarchy, and formatting tailored for applicant tracking systems and human recruiters.
          </p>
        </div>

        {/* Filter Controls */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: "all", label: "All 10 Themes" },
              { id: "tech", label: "Engineering & IT" },
              { id: "business", label: "Corporate & Finance" },
              { id: "creative", label: "Marketing & Creative" },
              { id: "entry", label: "Fresher & Academic" },
            ].map((cat) => (
              <Button
                key={cat.id}
                variant={selectedCategory === cat.id ? "default" : "outline"}
                size="sm"
                onClick={() => setSelectedCategory(cat.id)}
                className="text-xs"
              >
                {cat.label}
              </Button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              placeholder="Search templates..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-8 text-xs h-9"
            />
          </div>
        </div>

        {/* Templates Grid */}
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {filteredThemes.map((theme) => {
            const Preview = previewMap[theme.id] || ClassicPreview;
            return (
              <div
                key={theme.id}
                className="bg-card rounded-2xl border border-border card-shadow hover:card-shadow-hover transition-all duration-300 overflow-hidden group flex flex-col justify-between hover:-translate-y-1"
              >
                <div className="p-4 aspect-[4/3] bg-muted/20 border-b border-border/80">
                  <Preview color={theme.color} />
                </div>
                <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-1">
                      <h3 className="font-display font-semibold text-sm text-foreground line-clamp-1">
                        {theme.name}
                      </h3>
                      {theme.atsFriendly && (
                        <span className="text-[10px] text-emerald-600 bg-emerald-500/10 px-1.5 py-0.5 rounded font-medium shrink-0 flex items-center gap-0.5">
                          <CheckCircle2 className="h-2.5 w-2.5" /> ATS Safe
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground leading-relaxed line-clamp-2">
                      {theme.desc}
                    </p>
                  </div>
                  <Button
                    className="w-full text-xs h-8"
                    size="sm"
                    onClick={() => navigate(`/builder?theme=${theme.id}`)}
                  >
                    Use Template
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};

export default Themes;
