import { useState, useEffect } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { api, type CandidateProfileRecord } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { toast } from "sonner";
import {
  User,
  Lock,
  Calendar,
  FileText,
  ShieldCheck,
  Save,
  Loader2,
  LogOut,
  ArrowRight,
  Sparkles,
  KeyRound,
  Link2,
  AlertCircle,
  RefreshCw,
} from "lucide-react";

const AVATAR_PRESETS = [
  "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=256&q=80",
  "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=256&q=80",
  "https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=256&q=80",
  "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=256&q=80",
];

const Profile = () => {
  const { user, profile, loading: authLoading, updateProfile, updatePassword, signOut } = useAuth();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);

  const [resumeCount, setResumeCount] = useState<number | null>(null);
  const [candidateProfile, setCandidateProfile] = useState<CandidateProfileRecord | null>(null);
  const [cpHeadline, setCpHeadline] = useState("");
  const [cpPhone, setCpPhone] = useState("");
  const [cpLocation, setCpLocation] = useState("");
  const [cpSummary, setCpSummary] = useState("");
  const [cpSkillsText, setCpSkillsText] = useState("");
  const [cpGithub, setCpGithub] = useState("");
  const [cpLinkedin, setCpLinkedin] = useState("");
  const [cpPortfolio, setCpPortfolio] = useState("");
  const [cpWebsite, setCpWebsite] = useState("");
  const [cpPastedText, setCpPastedText] = useState("");
  const [savingCandidate, setSavingCandidate] = useState(false);
  const [extractingCandidate, setExtractingCandidate] = useState(false);

  const hydrateCandidateFields = (cp: CandidateProfileRecord) => {
    setCandidateProfile(cp);
    setCpHeadline(cp.headline || "");
    setCpPhone(cp.phone || "");
    setCpLocation(cp.location || "");
    setCpSummary(cp.summary || "");
    setCpSkillsText((cp.skills || []).join(", "));
    setCpGithub(cp.links?.github || "");
    setCpLinkedin(cp.links?.linkedin || "");
    setCpPortfolio(cp.links?.portfolio || "");
    setCpWebsite(cp.links?.website || "");
  };

  useEffect(() => {
    if (user) {
      setFullName(profile?.full_name || user.displayName || "");
      setAvatarUrl(profile?.avatar_url || user.photoURL || "");
      if (typeof profile?.resume_count === "number") {
        setResumeCount(profile.resume_count);
      } else {
        api
          .listResumes()
          .then((list) => setResumeCount(list.length))
          .catch(() => {});
      }
      api
        .getCandidateProfile()
        .then(hydrateCandidateFields)
        .catch(() => {});
    }
  }, [user, profile]);

  const handleCandidateSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCandidate(true);
    try {
      const skills = cpSkillsText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const updated = await api.updateCandidateProfile({
        full_name: fullName.trim() || undefined,
        headline: cpHeadline.trim() || null,
        email: user?.email || undefined,
        phone: cpPhone.trim() || null,
        location: cpLocation.trim() || null,
        summary: cpSummary.trim() || null,
        skills,
        links: {
          github: cpGithub.trim(),
          linkedin: cpLinkedin.trim(),
          portfolio: cpPortfolio.trim(),
          website: cpWebsite.trim(),
        },
      });
      hydrateCandidateFields(updated);
      toast.success("Centralized Candidate Profile saved!");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save candidate profile.");
    } finally {
      setSavingCandidate(false);
    }
  };

  const handleCandidateExtract = async () => {
    if (!cpGithub.trim() && !cpPortfolio.trim() && !cpWebsite.trim() && !cpLinkedin.trim() && !cpPastedText.trim()) {
      toast.error("Enter a GitHub/Portfolio/Website URL or paste profile text first.");
      return;
    }
    setExtractingCandidate(true);
    try {
      const updated = await api.extractCandidateProfile({
        github: cpGithub.trim() || undefined,
        linkedin: cpLinkedin.trim() || undefined,
        portfolio: cpPortfolio.trim() || undefined,
        website: cpWebsite.trim() || undefined,
        pasted_text: cpPastedText.trim() || undefined,
        overwrite_existing: false,
      });
      hydrateCandidateFields(updated);
      toast.success("Extracted profile facts and safely merged without overwriting your entries!");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Extraction failed.");
    } finally {
      setExtractingCandidate(false);
    }
  };

  const handleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    await updateProfile({
      full_name: fullName.trim(),
      avatar_url: avatarUrl.trim(),
    });
    setSavingProfile(false);
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      toast.error("Password must be at least 6 characters long.");
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error("New passwords do not match.");
      return;
    }

    setSavingPassword(true);
    const { error } = await updatePassword(newPassword);
    setSavingPassword(false);
    if (!error) {
      setNewPassword("");
      setConfirmPassword("");
    }
  };

  const getUserInitials = () => {
    if (fullName.trim()) {
      const parts = fullName.trim().split(/\s+/);
      return parts.length > 1
        ? `${parts[0][0]}${parts[1][0]}`.toUpperCase()
        : fullName.slice(0, 2).toUpperCase();
    }
    if (user?.email) {
      return user.email.slice(0, 2).toUpperCase();
    }
    return "US";
  };

  const createdRaw = profile?.created_at || user?.metadata?.creationTime;
  const memberSince = createdRaw
    ? new Date(createdRaw).toLocaleDateString("en-US", {
        year: "numeric",
        month: "short",
        day: "numeric",
      })
    : "Recently";

  if (authLoading || !user) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="min-h-screen auth-mesh-bg pb-16">
      <section className="glass-card border-b border-border py-12">
        <div className="container mx-auto px-4 max-w-4xl">
          <div className="flex flex-col sm:flex-row items-center sm:items-start gap-6">
            <Avatar className="h-24 w-24 border-4 border-card shadow-lg ring-2 ring-primary/20">
              <AvatarImage src={avatarUrl} alt={fullName || user.email || ""} />
              <AvatarFallback className="bg-primary/10 text-primary text-2xl font-bold">
                {getUserInitials()}
              </AvatarFallback>
            </Avatar>
            <div className="space-y-2 text-center sm:text-left flex-1">
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                <h1 className="text-2xl sm:text-3xl font-bold font-display text-foreground">
                  {fullName || "User Profile"}
                </h1>
                <Badge
                  variant="outline"
                  className="text-xs bg-emerald-500/10 text-emerald-600 border-emerald-500/20"
                >
                  <ShieldCheck className="h-3 w-3 mr-1" /> Firebase Verified
                </Badge>
                {profile?.role && (
                  <Badge variant="secondary" className="text-xs capitalize">
                    {profile.role}
                  </Badge>
                )}
              </div>
              <p className="text-sm text-muted-foreground">{user.email}</p>
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-4 text-xs text-muted-foreground pt-1">
                <span className="flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5" /> Member since {memberSince}
                </span>
                {resumeCount !== null && (
                  <span className="flex items-center gap-1 font-medium text-foreground">
                    <FileText className="h-3.5 w-3.5 text-primary" /> {resumeCount} Cloud Resumes
                  </span>
                )}
              </div>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" asChild className="gap-1.5 text-xs rounded-xl">
                <Link to="/dashboard">
                  <FileText className="h-3.5 w-3.5" /> My Resumes
                </Link>
              </Button>
            </div>
          </div>
        </div>
      </section>

      <div className="container mx-auto px-4 py-8 max-w-4xl space-y-8">
        <div className="grid md:grid-cols-12 gap-8 items-start">
          <div className="md:col-span-8 space-y-6">
            <div className="glass-panel rounded-2xl p-6 space-y-5">
              <div className="flex items-center gap-2 border-b border-border/80 pb-3">
                <User className="h-4 w-4 text-primary" />
                <h2 className="font-display font-semibold text-base text-foreground">
                  Personal Information
                </h2>
              </div>

              <form onSubmit={handleProfileSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="full_name" className="text-xs font-medium">
                    Full Name
                  </Label>
                  <Input
                    id="full_name"
                    placeholder="e.g. Sarah Connor"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    disabled={savingProfile}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="email" className="text-xs font-medium">
                    Email Address
                  </Label>
                  <Input
                    id="email"
                    type="email"
                    value={user.email || ""}
                    disabled
                    className="bg-muted/50 cursor-not-allowed text-muted-foreground"
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Your account email is managed by Firebase Authentication.
                  </p>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="avatar_url" className="text-xs font-medium">
                    Avatar Image URL (Optional)
                  </Label>
                  <Input
                    id="avatar_url"
                    placeholder="https://example.com/photo.jpg"
                    value={avatarUrl}
                    onChange={(e) => setAvatarUrl(e.target.value)}
                    disabled={savingProfile}
                  />

                  <div className="pt-1">
                    <span className="text-[11px] text-muted-foreground block mb-2">
                      Or select a preset avatar:
                    </span>
                    <div className="flex items-center gap-3">
                      {AVATAR_PRESETS.map((preset, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() => setAvatarUrl(preset)}
                          className={`rounded-full p-0.5 border-2 transition-all hover:scale-105 ${
                            avatarUrl === preset ? "border-primary" : "border-transparent"
                          }`}
                        >
                          <img
                            src={preset}
                            alt={`Preset ${i + 1}`}
                            className="h-10 w-10 rounded-full object-cover"
                          />
                        </button>
                      ))}
                      {avatarUrl && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => setAvatarUrl("")}
                          className="text-[11px] h-8 text-muted-foreground"
                        >
                          Clear
                        </Button>
                      )}
                    </div>
                  </div>
                </div>

                <Button type="submit" disabled={savingProfile} className="gap-2 rounded-xl">
                  {savingProfile ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" /> Saving Changes...
                    </>
                  ) : (
                    <>
                      <Save className="h-4 w-4" /> Save Profile
                    </>
                  )}
                </Button>
              </form>
            </div>

            <div className="glass-panel rounded-2xl p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/80 pb-3">
                <div className="flex items-center gap-2">
                  <Link2 className="h-4 w-4 text-primary" />
                  <h2 className="font-display font-semibold text-base text-foreground">
                    Centralized Candidate Profile & Link Extraction
                  </h2>
                </div>
                {candidateProfile && (
                  <div className="flex flex-wrap gap-1.5 text-[10px]">
                    <Badge variant="outline">{candidateProfile.projects.length} projects</Badge>
                    <Badge variant="outline">{candidateProfile.experience.length} roles</Badge>
                    <Badge variant="outline">{candidateProfile.education.length} education</Badge>
                  </div>
                )}
              </div>

              {candidateProfile?.missing_fields && candidateProfile.missing_fields.length > 0 && (
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 space-y-1.5 text-xs">
                  <div className="flex items-center gap-1.5 font-semibold text-amber-700 dark:text-amber-300">
                    <AlertCircle className="h-3.5 w-3.5" />
                    Missing Profile Details (never fabricated — please complete)
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {candidateProfile.missing_fields.map((mf) => (
                      <Badge key={mf.field} variant="outline" className="text-[10px] border-amber-500/40">
                        {mf.label}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}

              <form onSubmit={handleCandidateSave} className="space-y-4">
                <div className="grid sm:grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <Label htmlFor="cp_headline" className="text-xs font-medium">
                      Professional Headline
                    </Label>
                    <Input
                      id="cp_headline"
                      placeholder="e.g. Full-Stack Python & React Engineer"
                      value={cpHeadline}
                      onChange={(e) => setCpHeadline(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="cp_phone" className="text-xs font-medium">
                      Phone Number
                    </Label>
                    <Input
                      id="cp_phone"
                      placeholder="+1 (555) 000-0000"
                      value={cpPhone}
                      onChange={(e) => setCpPhone(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="cp_location" className="text-xs font-medium">
                      Location
                    </Label>
                    <Input
                      id="cp_location"
                      placeholder="City, Country"
                      value={cpLocation}
                      onChange={(e) => setCpLocation(e.target.value)}
                    />
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label htmlFor="cp_github" className="text-xs font-medium">
                      GitHub Profile URL
                    </Label>
                    <Input
                      id="cp_github"
                      placeholder="https://github.com/username"
                      value={cpGithub}
                      onChange={(e) => setCpGithub(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="cp_portfolio" className="text-xs font-medium">
                      Portfolio Website URL
                    </Label>
                    <Input
                      id="cp_portfolio"
                      placeholder="https://yourportfolio.dev"
                      value={cpPortfolio}
                      onChange={(e) => setCpPortfolio(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="cp_linkedin" className="text-xs font-medium">
                      LinkedIn URL (Permitted Only)
                    </Label>
                    <Input
                      id="cp_linkedin"
                      placeholder="https://linkedin.com/in/username"
                      value={cpLinkedin}
                      onChange={(e) => setCpLinkedin(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="cp_website" className="text-xs font-medium">
                      Personal Website / Blog
                    </Label>
                    <Input
                      id="cp_website"
                      placeholder="https://blog.example.com"
                      value={cpWebsite}
                      onChange={(e) => setCpWebsite(e.target.value)}
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <Label htmlFor="cp_skills" className="text-xs font-medium">
                    Verified Technical & Core Skills (comma-separated)
                  </Label>
                  <Input
                    id="cp_skills"
                    placeholder="Python, FastAPI, React, TypeScript, PostgreSQL"
                    value={cpSkillsText}
                    onChange={(e) => setCpSkillsText(e.target.value)}
                  />
                </div>

                <div className="space-y-1">
                  <Label htmlFor="cp_summary" className="text-xs font-medium">
                    Career Summary
                  </Label>
                  <Textarea
                    id="cp_summary"
                    rows={3}
                    placeholder="Concise summary of your experience, domain focus, and core strengths..."
                    value={cpSummary}
                    onChange={(e) => setCpSummary(e.target.value)}
                  />
                </div>

                <div className="space-y-1">
                  <Label htmlFor="cp_pasted" className="text-xs font-medium">
                    Optional Pasted Profile / LinkedIn About & Experience Text
                  </Label>
                  <Textarea
                    id="cp_pasted"
                    rows={2}
                    placeholder="Paste LinkedIn About/Experience or raw bio text to merge verified facts safely..."
                    value={cpPastedText}
                    onChange={(e) => setCpPastedText(e.target.value)}
                  />
                </div>

                {candidateProfile?.field_sources && Object.keys(candidateProfile.field_sources).length > 0 && (
                  <div className="flex flex-wrap gap-1.5 text-[10px]">
                    {Object.entries(candidateProfile.field_sources).map(([field, source]) => (
                      <Badge key={field} variant="secondary" className="text-[10px]">
                        {field}: {source}
                      </Badge>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2.5">
                  <Button type="submit" disabled={savingCandidate} className="gap-2 rounded-xl">
                    {savingCandidate ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" /> Saving Candidate Profile...
                      </>
                    ) : (
                      <>
                        <Save className="h-4 w-4" /> Save Candidate Profile
                      </>
                    )}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={extractingCandidate}
                    onClick={() => void handleCandidateExtract()}
                    className="gap-2 rounded-xl"
                  >
                    {extractingCandidate ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" /> Extracting...
                      </>
                    ) : (
                      <>
                        <RefreshCw className="h-4 w-4 text-primary" /> Extract & Merge from Links
                      </>
                    )}
                  </Button>
                </div>
              </form>
            </div>

            <div className="glass-panel rounded-2xl p-6 space-y-5">
              <div className="flex items-center gap-2 border-b border-border/80 pb-3">
                <Lock className="h-4 w-4 text-primary" />
                <h2 className="font-display font-semibold text-base text-foreground">
                  Account Security
                </h2>
              </div>

              <form onSubmit={handlePasswordSubmit} className="space-y-4">
                <div className="grid sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="new_password" className="text-xs font-medium">
                      New Password
                    </Label>
                    <Input
                      id="new_password"
                      type="password"
                      placeholder="At least 6 characters"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      disabled={savingPassword}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="confirm_password" className="text-xs font-medium">
                      Confirm New Password
                    </Label>
                    <Input
                      id="confirm_password"
                      type="password"
                      placeholder="Re-enter new password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      disabled={savingPassword}
                      required
                    />
                  </div>
                </div>

                <Button type="submit" disabled={savingPassword} variant="outline" className="gap-2 rounded-xl">
                  {savingPassword ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" /> Updating Password...
                    </>
                  ) : (
                    <>
                      <KeyRound className="h-4 w-4" /> Update Password
                    </>
                  )}
                </Button>
              </form>
            </div>
          </div>

          <div className="md:col-span-4 space-y-6">
            <div className="glass-panel rounded-2xl p-5 space-y-4">
              <div className="flex items-center gap-2 border-b border-border/80 pb-2.5">
                <Sparkles className="h-4 w-4 text-primary" />
                <h3 className="font-display font-semibold text-sm text-foreground">Quick Actions</h3>
              </div>
              <div className="space-y-2">
                <Button variant="outline" asChild className="w-full justify-between text-xs h-9 rounded-xl">
                  <Link to="/builder">
                    <span>Create New Resume</span>
                    <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
                  </Link>
                </Button>
                <Button variant="outline" asChild className="w-full justify-between text-xs h-9 rounded-xl">
                  <Link to="/dashboard">
                    <span>Manage My Resumes</span>
                    <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
                  </Link>
                </Button>
                <Button variant="outline" asChild className="w-full justify-between text-xs h-9 rounded-xl">
                  <Link to="/themes">
                    <span>Browse 10 ATS Templates</span>
                    <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
                  </Link>
                </Button>
              </div>
            </div>

            <div className="glass-panel rounded-2xl border-destructive/25 p-5 space-y-4">
              <h3 className="font-display font-semibold text-sm text-foreground">Session & Account</h3>
              <p className="text-xs text-muted-foreground">
                Sign out of your active Firebase session on this device.
              </p>
              <Button
                variant="destructive"
                size="sm"
                onClick={async () => {
                  await signOut();
                  navigate("/login", { replace: true });
                }}
                className="w-full gap-2 text-xs rounded-xl"
              >
                <LogOut className="h-3.5 w-3.5" /> Sign Out
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Profile;
