import { useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import ThemeToggle from "@/components/ThemeToggle";
import { useAuth } from "@/context/AuthContext";
import { toast } from "sonner";
import { ArrowLeft, FileText, KeyRound, Loader2, Mail, MailCheck } from "lucide-react";

const ForgotPassword = () => {
  const { resetPassword } = useAuth();
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) {
      toast.error("Please enter your email address.");
      return;
    }

    setLoading(true);
    const { error } = await resetPassword(email.trim());
    setLoading(false);

    if (error) {
      toast.error(error.message || "Could not send reset link. Please try again.");
      return;
    }

    setSubmitted(true);
    toast.success("Password reset email sent! Check your inbox.");
  };

  return (
    <div className="min-h-screen auth-mesh-bg relative overflow-hidden flex flex-col">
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

      <div className="relative z-10 flex-1 flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-md glass-panel rounded-3xl p-8 space-y-6 animate-scale-in">
          {submitted ? (
            <div className="text-center space-y-4">
              <div className="h-12 w-12 rounded-2xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center mx-auto">
                <MailCheck className="h-6 w-6" />
              </div>
              <h1 className="text-2xl font-bold font-display text-foreground">Check Your Email</h1>
              <p className="text-sm text-muted-foreground leading-relaxed">
                We&apos;ve sent a password reset link to <strong className="text-foreground">{email}</strong>. Follow the instructions in the email to choose a new password.
              </p>
              <div className="pt-2">
                <Link to="/login">
                  <Button variant="outline" className="w-full h-11 rounded-xl gap-2">
                    <ArrowLeft className="h-4 w-4" /> Back to Sign In
                  </Button>
                </Link>
              </div>
            </div>
          ) : (
            <>
              <div className="text-center">
                <div className="h-12 w-12 rounded-2xl hero-gradient flex items-center justify-center mx-auto mb-4 shadow-lg shadow-primary/25">
                  <KeyRound className="h-6 w-6 text-primary-foreground" />
                </div>
                <h1 className="text-2xl font-bold font-display text-foreground">Reset Password</h1>
                <p className="text-muted-foreground text-sm mt-1">
                  Enter your email and we&apos;ll send a Firebase recovery link
                </p>
              </div>

              <form onSubmit={handleReset} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="email" className="text-xs font-medium">
                    Email Address
                  </Label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="email"
                      type="email"
                      placeholder="you@example.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="pl-9 h-11 rounded-xl bg-background/60"
                      required
                    />
                  </div>
                </div>

                <Button
                  type="submit"
                  className="w-full h-11 rounded-xl hero-gradient text-primary-foreground font-semibold shadow-md shadow-primary/20"
                  disabled={loading}
                >
                  {loading ? (
                    <>
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" /> Sending link...
                    </>
                  ) : (
                    "Send Reset Link"
                  )}
                </Button>
              </form>

              <div className="text-center">
                <Link
                  to="/login"
                  className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
                >
                  <ArrowLeft className="h-3.5 w-3.5" /> Back to Sign In
                </Link>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default ForgotPassword;
