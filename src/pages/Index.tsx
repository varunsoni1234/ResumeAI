import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { FileText, Link2, Palette, Download, Star, CheckCircle, Zap, Edit3, FileDown, ArrowRight } from "lucide-react";

const steps = [
  { icon: Link2, title: "Add Your Links", desc: "Paste your LinkedIn, GitHub, or portfolio URLs and we extract your info." },
  { icon: Palette, title: "Pick a Theme", desc: "Choose from our curated collection of ATS-friendly resume templates." },
  { icon: Download, title: "Download Resume", desc: "Export your polished resume as PDF, PNG, or JPEG instantly." },
];

const features = [
  { icon: CheckCircle, title: "ATS-Friendly Templates", desc: "Every template is optimized to pass Applicant Tracking Systems with flying colors." },
  { icon: Zap, title: "Auto-Generate from Links", desc: "Import skills, projects, and experience directly from your online profiles." },
  { icon: Edit3, title: "Live Editing", desc: "See changes in real time as you edit your resume sections." },
  { icon: FileDown, title: "Multiple Formats", desc: "Download in PDF, PNG, or JPEG — ready for any application portal." },
];

const testimonials = [
  { name: "Sarah Chen", role: "Software Engineer", rating: 5, text: "ResumeAI helped me land interviews at 3 FAANG companies. The ATS optimization is game-changing!", avatar: "SC" },
  { name: "James Wilson", role: "Product Manager", rating: 5, text: "I went from zero callbacks to 5 interviews in a week. The templates are clean and professional.", avatar: "JW" },
  { name: "Priya Sharma", role: "UX Designer", rating: 4, text: "Love how it pulls data from my portfolio. Saved me hours of formatting. Highly recommended!", avatar: "PS" },
];

const Index = () => {
  return (
    <div className="min-h-screen">
      {/* Hero */}
      <section className="relative overflow-hidden min-h-[85vh] flex items-center justify-center">
        {/* Animated mesh background */}
        <div className="absolute inset-0 bg-background">
          {/* Cross-hatch pattern */}
          <div className="absolute inset-0" style={{
            backgroundImage: `
              linear-gradient(45deg, hsl(var(--primary) / 0.04) 25%, transparent 25%),
              linear-gradient(-45deg, hsl(var(--primary) / 0.04) 25%, transparent 25%),
              linear-gradient(45deg, transparent 75%, hsl(var(--primary) / 0.04) 75%),
              linear-gradient(-45deg, transparent 75%, hsl(var(--primary) / 0.04) 75%)
            `,
            backgroundSize: '20px 20px',
            backgroundPosition: '0 0, 0 10px, 10px -10px, -10px 0px'
          }} />
          {/* Floating gradient orbs */}
          <div className="absolute inset-0" style={{
            backgroundImage: `
              radial-gradient(ellipse 600px 400px at 15% 30%, hsl(var(--primary) / 0.08) 0%, transparent 70%),
              radial-gradient(ellipse 500px 500px at 85% 60%, hsl(var(--primary) / 0.06) 0%, transparent 70%),
              radial-gradient(ellipse 400px 300px at 50% 80%, hsl(var(--accent) / 0.1) 0%, transparent 70%)
            `
          }} />
          {/* Scattered dots */}
          <div className="absolute inset-0" style={{
            backgroundImage: `radial-gradient(circle 1.5px, hsl(var(--primary) / 0.12) 100%, transparent 100%)`,
            backgroundSize: '48px 48px',
            backgroundPosition: '24px 24px'
          }} />
          <div className="absolute inset-0" style={{
            backgroundImage: `radial-gradient(circle 1px, hsl(var(--primary) / 0.08) 100%, transparent 100%)`,
            backgroundSize: '48px 48px',
          }} />
        </div>
        <div className="container mx-auto px-4 py-20 md:py-28 relative text-center max-w-3xl">
          <div className="space-y-6 animate-fade-in flex flex-col items-center">
            <div className="inline-flex items-center gap-2 bg-accent text-accent-foreground px-3 py-1.5 rounded-full text-xs font-medium">
              <Zap className="h-3.5 w-3.5" />
              AI-Powered Resume Builder
            </div>
            <h1 className="text-4xl md:text-5xl lg:text-6xl font-bold font-display leading-tight text-foreground">
              Build Your Perfect <span className="text-primary">ATS-Friendly</span> Resume
            </h1>
            <p className="text-lg text-muted-foreground max-w-xl">
              Create professional resumes that pass ATS screening. Import from LinkedIn & GitHub, choose a theme, and download in seconds.
            </p>
            <div className="flex flex-wrap gap-3 justify-center">
              <Button size="lg" asChild>
                <Link to="/themes">Get Started Free <ArrowRight className="ml-2 h-4 w-4" /></Link>
              </Button>
              <Button size="lg" variant="outline" asChild>
                <Link to="/themes">Browse Templates</Link>
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* Steps */}
      <section className="container mx-auto px-4 py-20">
        <div className="text-center mb-14">
          <h2 className="text-3xl md:text-4xl font-bold font-display text-foreground">How It Works</h2>
          <p className="mt-3 text-muted-foreground max-w-xl mx-auto">Three simple steps to your perfect resume</p>
        </div>
        <div className="grid md:grid-cols-3 gap-8">
          {steps.map((step, i) => (
            <div key={i} className="relative text-center p-8 rounded-2xl bg-card card-shadow hover:card-shadow-hover transition-all duration-300 hover:-translate-y-2 hover:scale-[1.02] group">
              <div className="absolute -top-4 left-1/2 -translate-x-1/2 h-8 w-8 rounded-full hero-gradient flex items-center justify-center text-sm font-bold text-primary-foreground">
                {i + 1}
              </div>
              <div className="mx-auto h-14 w-14 rounded-xl bg-accent flex items-center justify-center mb-5 mt-2 group-hover:scale-110 transition-transform">
                <step.icon className="h-7 w-7 text-accent-foreground" />
              </div>
              <h3 className="text-xl font-display font-semibold text-foreground mb-2">{step.title}</h3>
              <p className="text-sm text-muted-foreground">{step.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Features */}
      <section className="surface-gradient py-20">
        <div className="container mx-auto px-4">
          <div className="text-center mb-14">
            <h2 className="text-3xl md:text-4xl font-bold font-display text-foreground">Why ResumeAI?</h2>
            <p className="mt-3 text-muted-foreground max-w-xl mx-auto">Everything you need to create a standout resume</p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {features.map((f, i) => (
              <div key={i} className="p-6 rounded-2xl bg-card card-shadow hover:card-shadow-hover transition-all duration-300 hover:-translate-y-2 hover:scale-[1.02] group">
                <div className="h-12 w-12 rounded-xl hero-gradient flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
                  <f.icon className="h-6 w-6 text-primary-foreground" />
                </div>
                <h3 className="font-display font-semibold text-foreground mb-2">{f.title}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">{f.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Testimonials */}
      <section className="container mx-auto px-4 py-20">
        <div className="text-center mb-14">
          <h2 className="text-3xl md:text-4xl font-bold font-display text-foreground">What Users Say</h2>
          <p className="mt-3 text-muted-foreground max-w-xl mx-auto">Join thousands who landed their dream jobs</p>
        </div>
        <div className="grid md:grid-cols-3 gap-8">
          {testimonials.map((t, i) => (
            <div key={i} className="p-6 rounded-2xl bg-card card-shadow hover:card-shadow-hover transition-all duration-300 hover:-translate-y-2 hover:scale-[1.02] group">
              <div className="flex gap-1 mb-4">
                {Array.from({ length: 5 }).map((_, si) => (
                  <Star key={si} className={`h-4 w-4 ${si < t.rating ? "text-primary fill-primary" : "text-muted"}`} />
                ))}
              </div>
              <p className="text-sm text-muted-foreground mb-5 leading-relaxed">"{t.text}"</p>
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-full hero-gradient flex items-center justify-center text-sm font-bold text-primary-foreground group-hover:scale-110 transition-transform">
                  {t.avatar}
                </div>
                <div>
                  <div className="text-sm font-semibold text-foreground">{t.name}</div>
                  <div className="text-xs text-muted-foreground">{t.role}</div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="container mx-auto px-4 pb-20">
        <div className="hero-gradient rounded-3xl p-10 md:p-16 text-center">
          <h2 className="text-3xl md:text-4xl font-bold font-display text-primary-foreground mb-4">
            Ready to Build Your Resume?
          </h2>
          <p className="text-primary-foreground/80 max-w-lg mx-auto mb-8">
            Join thousands of professionals who landed their dream jobs with ResumeAI.
          </p>
          <Button size="lg" variant="secondary" asChild>
            <Link to="/themes">Start Building — It's Free <ArrowRight className="ml-2 h-4 w-4" /></Link>
          </Button>
        </div>
      </section>
    </div>
  );
};

export default Index;
