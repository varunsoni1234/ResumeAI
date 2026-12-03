import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Eye, EyeOff, Loader2, Lock, ShieldCheck, UserCheck } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAdminAuth } from "@/context/AdminAuthContext";
import ThemeToggle from "@/components/ThemeToggle";

const AdminLogin = () => {
  const { signInAdmin } = useAdminAuth();
  const navigate = useNavigate();
  const [loginId, setLoginId] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!loginId.trim() || !password) {
      setErrorMsg("Enter your administrator ID and password.");
      return;
    }

    setSubmitting(true);
    try {
      const admin = await signInAdmin(loginId.trim(), password);
      toast.success(`Signed in to Admin Console as ${admin.login_id}`);
      navigate("/admin", { replace: true });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Invalid admin credentials.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen auth-mesh-bg flex flex-col justify-between p-4">
      <div className="container max-w-6xl mx-auto flex items-center justify-between pt-2">
        <Link to="/login" className="text-xs font-medium text-muted-foreground hover:text-foreground transition-colors">
          ← Back to User Portal
        </Link>
        <ThemeToggle />
      </div>

      <div className="w-full max-w-md mx-auto my-auto">
        <div className="glass-card rounded-3xl p-7 sm:p-8 border border-border/80 shadow-xl space-y-6">
          <div className="text-center space-y-2">
            <div className="mx-auto h-12 w-12 rounded-2xl hero-gradient flex items-center justify-center shadow-lg shadow-primary/25">
              <ShieldCheck className="h-6 w-6 text-primary-foreground" />
            </div>
            <h1 className="text-2xl font-display font-bold text-foreground">Admin Console</h1>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Restricted platform governance portal. Standard Firebase user sessions do not grant access.
            </p>
          </div>

          {errorMsg && (
            <div className="rounded-xl border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-xs text-destructive">
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="admin-id" className="text-xs font-medium">
                Admin Login ID
              </Label>
              <div className="relative">
                <UserCheck className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                <Input
                  id="admin-id"
                  type="text"
                  autoComplete="username"
                  placeholder="Enter admin ID"
                  value={loginId}
                  onChange={(e) => setLoginId(e.target.value)}
                  className="pl-9 h-10 text-sm bg-background/60"
                  disabled={submitting}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="admin-password" className="text-xs font-medium">
                Password
              </Label>
              <div className="relative">
                <Lock className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                <Input
                  id="admin-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="Enter admin password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="pl-9 pr-10 h-10 text-sm bg-background/60"
                  disabled={submitting}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <Button
              type="submit"
              disabled={submitting}
              className="w-full h-10 rounded-xl hero-gradient text-primary-foreground text-sm font-medium gap-2"
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
              Sign In to Admin Dashboard
            </Button>
          </form>
        </div>
      </div>

      <p className="text-center text-[11px] text-muted-foreground pb-2">
        Role-based access enforced server-side via JWT & hashed credentials.
      </p>
    </div>
  );
};

export default AdminLogin;
