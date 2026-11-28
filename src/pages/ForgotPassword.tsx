import { useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/context/AuthContext";
import { toast } from "sonner";
import { ArrowLeft, KeyRound, Loader2, MailCheck } from "lucide-react";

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
    <div className="min-h-screen flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md bg-card rounded-2xl card-shadow p-8 space-y-6 border border-border">
        {submitted ? (
          <div className="text-center space-y-4">
            <div className="h-12 w-12 rounded-xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center mx-auto">
              <MailCheck className="h-6 w-6" />
            </div>
            <h1 className="text-2xl font-bold font-display text-foreground">Check Your Email</h1>
            <p className="text-sm text-muted-foreground leading-relaxed">
              We've sent a password reset link to <strong className="text-foreground">{email}</strong>. Please follow the instructions in the email to set a new password.
            </p>
            <div className="pt-2">
              <Link to="/login">
                <Button variant="outline" className="w-full gap-2">
                  <ArrowLeft className="h-4 w-4" /> Back to Sign In
                </Button>
              </Link>
            </div>
          </div>
        ) : (
          <>
            <div className="text-center">
              <div className="h-12 w-12 rounded-xl hero-gradient flex items-center justify-center mx-auto mb-4">
                <KeyRound className="h-6 w-6 text-primary-foreground" />
              </div>
              <h1 className="text-2xl font-bold font-display text-foreground">Reset Password</h1>
              <p className="text-muted-foreground text-sm mt-1">
                Enter your email and we'll send you a password reset link
              </p>
            </div>

            <form onSubmit={handleReset} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="email">Email Address</Label>
                <Input
                  id="email"
                  type="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>

              <Button type="submit" className="w-full" disabled={loading}>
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
  );
};

export default ForgotPassword;
