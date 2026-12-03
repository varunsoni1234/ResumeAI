import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import ThemeToggle from "@/components/ThemeToggle";
import { useAuth } from "@/context/AuthContext";
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  FileText,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  Sparkles,
} from "lucide-react";

const Login = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { signInWithEmail, signInWithGoogle, firebaseConfigured } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  const redirectTo =
    (location.state as { from?: { pathname?: string } } | null)?.from?.pathname || "/dashboard";

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      toast.error("Please enter both email and password.");
      return;
    }
    setLoading(true);
    const { error } = await signInWithEmail(email, password);
    setLoading(false);

    if (error) {
      toast.error(error.message);
      return;
    }

    toast.success("Welcome back to ResumeAI!");
    navigate(redirectTo, { replace: true });
  };

  const handleGoogleLogin = async () => {
    setGoogleLoading(true);
    const { error } = await signInWithGoogle();
    setGoogleLoading(false);

    if (error) {
      toast.error(error.message);
      return;
    }

    toast.success("Signed in with Google!");
    navigate(redirectTo, { replace: true });
  };

  return (
    <div className="min-h-screen auth-mesh-bg relative overflow-hidden flex flex-col">
      {/* Ambient glowing orbs */}
      <div className="pointer-events-none absolute -top-24 -left-24 h-80 w-80 rounded-full bg-primary/15 blur-3xl animate-float-slow" />
      <div className="pointer-events-none absolute -bottom-28 -right-20 h-96 w-96 rounded-full bg-indigo-500/15 blur-3xl animate-float-slow" />

      {/* Top minimal bar */}
      <header className="relative z-10 container mx-auto px-4 pt-6 flex items-center justify-between">
        <div className="flex items-center gap-2.5 font-display text-xl font-bold text-foreground">
          <div className="h-9 w-9 rounded-xl hero-gradient flex items-center justify-center shadow-md shadow-primary/25">
            <FileText className="h-5 w-5 text-primary-foreground" />
          </div>
          <span>
            Resume<span className="text-primary">AI</span>
          </span>
        </div>
        <ThemeToggle />
      </header>

      <div className="relative z-10 flex-1 container mx-auto px-4 py-8 flex items-center justify-center">
        <div className="w-full max-w-5xl grid lg:grid-cols-12 gap-8 items-center">
          {/* Left SaaS Value Panel */}
          <div className="hidden lg:flex lg:col-span-6 flex-col space-y-6 pr-6 animate-fade-in">
            <div className="inline-flex items-center gap-2 self-start px-3.5 py-1.5 rounded-full glass-card text-xs font-medium text-primary">
              <Sparkles className="h-3.5 w-3.5" />
              AI-Powered ATS Resume Studio
            </div>
            <h1 className="text-4xl font-bold font-display leading-tight text-foreground">
              Craft resumes engineered to{" "}
              <span className="text-primary">beat ATS filters</span>.
            </h1>
            <p className="text-muted-foreground leading-relaxed">
              Sign in to access your cloud resume workspace, 10 ATS-tested templates, real-time compatibility scoring, and multi-format exports.
            </p>
            <div className="space-y-3 pt-2">
              {[
                "Firebase-secured authentication with Google & Email",
                "Cloud-synced resume drafts backed by PostgreSQL",
                "10 industry-calibrated ATS layouts & instant PDF export",
              ].map((item) => (
                <div key={item} className="flex items-center gap-3 text-sm text-foreground/90">
                  <div className="h-6 w-6 rounded-full bg-primary/10 text-primary flex items-center justify-center shrink-0">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  </div>
                  <span>{item}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Right Glassmorphic Login Card */}
          <div className="lg:col-span-6 w-full max-w-md mx-auto">
            <div className="glass-panel rounded-3xl p-7 sm:p-9 space-y-6 animate-scale-in">
              <div className="space-y-1.5 text-center">
                <div className="h-12 w-12 rounded-2xl hero-gradient flex items-center justify-center mx-auto mb-3 shadow-lg shadow-primary/25">
                  <ShieldCheck className="h-6 w-6 text-primary-foreground" />
                </div>
                <h2 className="text-2xl font-bold font-display text-foreground">Welcome Back</h2>
                <p className="text-sm text-muted-foreground">
                  Sign in to continue to your ResumeAI dashboard
                </p>
              </div>

              {!firebaseConfigured && (
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-700 dark:text-amber-300 flex items-start gap-2.5">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>
                    Firebase Web credentials are currently placeholders. Add your{" "}
                    <code className="font-mono">VITE_FIREBASE_*</code> keys in{" "}
                    <code className="font-mono">.env</code> to enable sign-in.
                  </span>
                </div>
              )}

              <Button
                type="button"
                variant="outline"
                className="w-full h-11 rounded-xl bg-background/60 hover:bg-background/90 transition-all duration-200 font-medium"
                onClick={handleGoogleLogin}
                disabled={googleLoading || loading}
              >
                {googleLoading ? (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                ) : (
                  <svg className="h-4 w-4 mr-2.5" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"
                      fill="#4285F4"
                    />
                    <path
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                      fill="#34A853"
                    />
                    <path
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                      fill="#FBBC05"
                    />
                    <path
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                      fill="#EA4335"
                    />
                  </svg>
                )}
                Continue with Google
              </Button>

              <div className="flex items-center gap-3">
                <Separator className="flex-1" />
                <span className="text-[11px] uppercase tracking-wider text-muted-foreground font-medium">
                  or email
                </span>
                <Separator className="flex-1" />
              </div>

              <form onSubmit={handleLogin} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="email" className="text-xs font-medium">
                    Email Address
                  </Label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="email"
                      type="email"
                      autoComplete="email"
                      placeholder="you@example.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="pl-9 h-11 rounded-xl bg-background/60"
                      disabled={loading}
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="password" className="text-xs font-medium">
                      Password
                    </Label>
                    <Link
                      to="/forgot-password"
                      className="text-xs text-primary hover:underline font-medium"
                    >
                      Forgot password?
                    </Link>
                  </div>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="current-password"
                      placeholder="••••••••"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="pl-9 pr-10 h-11 rounded-xl bg-background/60"
                      disabled={loading}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                      aria-label={showPassword ? "Hide password" : "Show password"}
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <Button
                  type="submit"
                  className="w-full h-11 rounded-xl hero-gradient text-primary-foreground font-semibold shadow-md shadow-primary/20 hover:opacity-95 transition-all"
                  disabled={loading || googleLoading}
                >
                  {loading ? (
                    <>
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      Signing in...
                    </>
                  ) : (
                    <>
                      Sign In
                      <ArrowRight className="h-4 w-4 ml-2" />
                    </>
                  )}
                </Button>
              </form>

              <p className="text-center text-sm text-muted-foreground pt-1">
                Don&apos;t have an account?{" "}
                <Link to="/signup" className="text-primary hover:underline font-semibold">
                  Create one free
                </Link>
              </p>
              <div className="pt-2 border-t border-border/50 text-center">
                <Link to="/admin/login" className="text-xs text-muted-foreground hover:text-primary transition-colors">
                  Administrator Console Sign-In →
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Login;
