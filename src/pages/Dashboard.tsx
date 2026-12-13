import { useCallback, useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { api, type ResumeRecord } from "@/lib/api";
import { themeMeta, primaryTemplates, createCleanUserResumeData, isSampleResumeData } from "@/features/resume-builder/data";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import {
  Clock,
  Copy,
  Edit,
  FilePlus2,
  FileText,
  FolderOpen,
  Layers,
  Loader2,
  Lock,
  MoreVertical,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  UploadCloud,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const LOCAL_STORAGE_KEY = "resume-builder-state";

const Dashboard = () => {
  const { user, profile, loading: authLoading, backendSynced, refreshProfile } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const isInactive = profile?.is_active === false;

  const [resumes, setResumes] = useState<ResumeRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [hasLocalDraft, setHasLocalDraft] = useState(false);
  const [importingLocal, setImportingLocal] = useState(false);

  // Modals state
  const [renameTarget, setRenameTarget] = useState<ResumeRecord | null>(null);
  const [newTitle, setNewTitle] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<ResumeRecord | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const displayName =
    profile?.full_name || user?.displayName || user?.email?.split("@")[0] || "Creator";

  // Check for local drafts in browser
  useEffect(() => {
    try {
      const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (
          parsed.data &&
          !isSampleResumeData(parsed.data) &&
          (parsed.data.name || parsed.data.summary || parsed.data.skills)
        ) {
          setHasLocalDraft(true);
        }
      }
    } catch {
      setHasLocalDraft(false);
    }
  }, []);

  const fetchResumes = useCallback(async () => {
    if (!user) {
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setApiError(null);
      const data = await api.listResumes();
      setResumes(data);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not reach FastAPI backend.";
      setApiError(msg);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (!authLoading && user) {
      fetchResumes();
    }
  }, [user, authLoading, fetchResumes]);

  useEffect(() => {
    if (backendSynced && apiError && user) {
      void fetchResumes();
    }
  }, [backendSynced, apiError, user, fetchResumes]);

  useEffect(() => {
    if (!apiError || !user) return;
    const onFocus = () => {
      void fetchResumes();
    };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [apiError, user, fetchResumes]);

  useEffect(() => {
    const state = location.state as { inactiveBlocked?: boolean } | null;
    if (state?.inactiveBlocked) {
      toast.error("Your account is inactive. Only the Dashboard is accessible.");
      navigate(location.pathname, { replace: true, state: null });
    }
  }, [location.state, location.pathname, navigate]);

  useEffect(() => {
    if (!isInactive || !user) return;
    const onFocus = () => {
      void refreshProfile();
    };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [isInactive, user, refreshProfile]);

  // Handle local draft import into FastAPI + PostgreSQL
  const handleImportLocalDraft = async () => {
    if (!user) return;
    if (isInactive) {
      toast.error("Your account is inactive. Resume actions are disabled.");
      return;
    }
    try {
      setImportingLocal(true);
      const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);

      const draftData =
        parsed.data && !isSampleResumeData(parsed.data)
          ? parsed.data
          : createCleanUserResumeData(profile?.full_name || user.displayName, profile?.email || user.email);

      const created = await api.createResume({
        title: draftData.name ? `${draftData.name}'s Resume` : "Imported Draft",
        theme: "classic",
        data: draftData,
        styling: {
          customAccent: parsed.customAccent,
          customTextColor: parsed.customTextColor,
          customBorderColor: parsed.customBorderColor,
          customFontSize: parsed.customFontSize,
          customFontFamily: parsed.customFontFamily,
        },
      });

      toast.success("Local draft imported to your cloud workspace!");
      setHasLocalDraft(false);
      localStorage.removeItem(LOCAL_STORAGE_KEY);
      setResumes((prev) => [created, ...prev]);
      refreshProfile();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to import local draft.";
      toast.error(msg);
    } finally {
      setImportingLocal(false);
    }
  };

  // Create new blank resume
  const handleCreateNew = async () => {
    if (!user) {
      navigate("/login");
      return;
    }
    if (isInactive) {
      toast.error("Your account is inactive. You cannot create or generate resumes.");
      return;
    }

    try {
      const cleanData = createCleanUserResumeData(
        profile?.full_name || user.displayName,
        profile?.email || user.email,
      );
      const created = await api.createResume({
        title: "Untitled Resume",
        theme: "classic",
        data: cleanData,
        styling: {},
      });
      toast.success("Created new resume!");
      refreshProfile();
      navigate(`/builder?id=${created.id}&theme=${created.theme}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not create cloud resume.";
      toast.error(msg);
      navigate("/builder");
    }
  };

  // Duplicate resume
  const handleDuplicate = async (resume: ResumeRecord) => {
    if (isInactive) {
      toast.error("Your account is inactive. Resume actions are disabled.");
      return;
    }
    try {
      const cloned = await api.duplicateResume(resume.id);
      toast.success("Resume duplicated!");
      setResumes((prev) => [cloned, ...prev]);
      refreshProfile();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to duplicate resume.");
    }
  };

  // Rename resume
  const handleRename = async () => {
    if (isInactive) {
      toast.error("Your account is inactive. Resume actions are disabled.");
      return;
    }
    if (!renameTarget || !newTitle.trim()) return;

    try {
      const updated = await api.updateResume(renameTarget.id, {
        title: newTitle.trim(),
      });
      setResumes((prev) => prev.map((r) => (r.id === renameTarget.id ? updated : r)));
      toast.success("Resume renamed!");
      setRenameTarget(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not rename resume.");
    }
  };

  // Delete resume
  const handleDelete = async () => {
    if (isInactive) {
      toast.error("Your account is inactive. Resume actions are disabled.");
      return;
    }
    if (!deleteTarget) return;

    try {
      setIsDeleting(true);
      await api.deleteResume(deleteTarget.id);
      setResumes((prev) => prev.filter((r) => r.id !== deleteTarget.id));
      toast.success("Resume deleted.");
      setDeleteTarget(null);
      refreshProfile();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not delete resume.");
    } finally {
      setIsDeleting(false);
    }
  };

  const filteredResumes = resumes.filter((r) =>
    r.title.toLowerCase().includes(searchQuery.toLowerCase()),
  );

  const formatDate = (isoString: string) => {
    try {
      return new Date(isoString).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return "Recently";
    }
  };

  return (
    <div className="min-h-screen auth-mesh-bg">
      <div className="container mx-auto px-4 py-10 max-w-6xl space-y-8">
        {/* Header Bar */}
        <div className="glass-panel rounded-3xl p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6 animate-scale-in">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 text-xs font-medium text-primary bg-primary/10 px-3 py-1 rounded-full">
              <ShieldCheck className="h-3.5 w-3.5" />
              Welcome back, {displayName}
            </div>
            <h1 className="text-3xl font-bold font-display text-foreground flex items-center gap-2.5">
              <FolderOpen className="h-7 w-7 text-primary" /> My Resumes
            </h1>
            <p className="text-muted-foreground text-sm">
              Manage, tailor, duplicate, and export your cloud-synced ATS resumes.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Button
              onClick={handleCreateNew}
              disabled={isInactive}
              className="gap-2 rounded-xl hero-gradient text-primary-foreground shadow-md shadow-primary/20"
            >
              {isInactive ? <Lock className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
              Create New Resume
            </Button>
            {isInactive ? (
              <Button variant="outline" disabled className="gap-2 rounded-xl bg-background/60">
                <Lock className="h-4 w-4" /> Browse Themes
              </Button>
            ) : (
              <Link to="/themes">
                <Button variant="outline" className="gap-2 rounded-xl bg-background/60">
                  <Sparkles className="h-4 w-4 text-primary" /> Browse Themes
                </Button>
              </Link>
            )}
          </div>
        </div>

        {/* Account Inactive Restriction Banner */}
        {isInactive && (
          <div
            role="alert"
            className="rounded-2xl border border-destructive/35 bg-destructive/10 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-sm"
          >
            <div className="flex items-start gap-3">
              <div className="h-10 w-10 rounded-xl bg-destructive/15 text-destructive flex items-center justify-center shrink-0">
                <ShieldAlert className="h-5 w-5" />
              </div>
              <div className="space-y-1">
                <p className="font-display font-semibold text-foreground">
                  Account Inactive — Read-Only Dashboard Access
                </p>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  An administrator has set your account to inactive. You can sign in and view your
                  dashboard, while resume generation, creation, editing, exporting, and other pages
                  are disabled until an administrator reactivates your account.
                </p>
              </div>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void refreshProfile()}
              className="gap-1.5 shrink-0"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Check Status
            </Button>
          </div>
        )}

        {/* Summary Stats */}
        <div className="grid sm:grid-cols-3 gap-4">
          <div className="glass-card rounded-2xl p-4 flex items-center gap-3.5 hover-lift">
            <div className="h-11 w-11 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
              <FileText className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Saved Resumes</p>
              <p className="text-xl font-bold font-display text-foreground">{resumes.length}</p>
            </div>
          </div>
          <div className="glass-card rounded-2xl p-4 flex items-center gap-3.5 hover-lift">
            <div className="h-11 w-11 rounded-xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
              <Layers className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">ATS Themes Available</p>
              <p className="text-xl font-bold font-display text-foreground">{primaryTemplates.length} Templates</p>
            </div>
          </div>
          <div className="glass-card rounded-2xl p-4 flex items-center gap-3.5 hover-lift">
            <div
              className={`h-11 w-11 rounded-xl flex items-center justify-center ${
                isInactive ? "bg-destructive/10 text-destructive" : "bg-indigo-500/10 text-indigo-500"
              }`}
            >
              {isInactive ? <ShieldAlert className="h-5 w-5" /> : <Sparkles className="h-5 w-5" />}
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Account Status</p>
              <p className="text-xl font-bold font-display text-foreground capitalize">
                {isInactive ? "Inactive" : profile?.role || "Active"}
              </p>
            </div>
          </div>
        </div>

        {/* API Connection Notice if backend is unreachable */}
        {apiError && (
          <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm text-amber-800 dark:text-amber-300">
            <span>
              <strong>Backend Notice:</strong> {apiError}
            </span>
            <Button size="sm" variant="outline" onClick={fetchResumes}>
              Retry Connection
            </Button>
          </div>
        )}

        {/* Local Draft Import Notice */}
        {hasLocalDraft && (
          <div className="glass-card border-primary/25 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shrink-0">
                <UploadCloud className="h-5 w-5" />
              </div>
              <div>
                <h4 className="font-display font-semibold text-foreground text-sm">
                  Unsaved Local Draft Found
                </h4>
                <p className="text-xs text-muted-foreground">
                  Import your browser draft into your PostgreSQL cloud workspace.
                </p>
              </div>
            </div>
            <Button
              size="sm"
              onClick={handleImportLocalDraft}
              disabled={importingLocal || isInactive}
              className="gap-1.5 rounded-xl"
            >
              {importingLocal ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : isInactive ? (
                <Lock className="h-4 w-4" />
              ) : (
                <UploadCloud className="h-4 w-4" />
              )}
              Import to Cloud
            </Button>
          </div>
        )}

        {/* Search Bar */}
        {resumes.length > 0 && (
          <div className="flex items-center gap-3 max-w-md">
            <div className="relative flex-1">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search resumes by title..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10 h-11 rounded-xl bg-card/70 backdrop-blur-sm text-sm"
              />
            </div>
          </div>
        )}

        {/* Resumes Grid */}
        {loading ? (
          <div className="flex flex-col items-center justify-center py-20 space-y-3">
            <Loader2 className="h-8 w-8 text-primary animate-spin" />
            <p className="text-sm text-muted-foreground">Loading your resumes...</p>
          </div>
        ) : filteredResumes.length > 0 ? (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredResumes.map((resume) => {
              const themeInfo = themeMeta[resume.theme] || themeMeta.classic;
              return (
                <div
                  key={resume.id}
                  className="group glass-card rounded-2xl hover-lift flex flex-col overflow-hidden"
                >
                  <div
                    className="h-2 w-full transition-colors"
                    style={{ backgroundColor: resume.styling?.customAccent || themeInfo.accent }}
                  />

                  <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-display font-semibold text-lg text-foreground group-hover:text-primary transition-colors line-clamp-1">
                          {resume.title}
                        </h3>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              disabled={isInactive}
                              className="h-8 w-8 -mr-2 text-muted-foreground"
                            >
                              <MoreVertical className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-44">
                            <DropdownMenuItem
                              onClick={() =>
                                navigate(`/builder?id=${resume.id}&theme=${resume.theme}`)
                              }
                              className="gap-2 cursor-pointer"
                            >
                              <Edit className="h-4 w-4" /> Edit Resume
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => {
                                setRenameTarget(resume);
                                setNewTitle(resume.title);
                              }}
                              className="gap-2 cursor-pointer"
                            >
                              <FileText className="h-4 w-4" /> Rename
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => handleDuplicate(resume)}
                              className="gap-2 cursor-pointer"
                            >
                              <Copy className="h-4 w-4" /> Duplicate
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              onClick={() => setDeleteTarget(resume)}
                              className="gap-2 cursor-pointer text-destructive focus:text-destructive"
                            >
                              <Trash2 className="h-4 w-4" /> Delete
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="secondary" className="text-xs font-normal">
                          {themeInfo.label} Theme
                        </Badge>
                        {resume.data?.name && (
                          <span className="text-xs text-muted-foreground truncate">
                            for {resume.data.name}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="pt-3 border-t border-border/70 flex items-center justify-between text-xs text-muted-foreground">
                      <span className="flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5" />
                        {formatDate(resume.updated_at)}
                      </span>
                      <Button
                        size="sm"
                        variant={isInactive ? "outline" : "default"}
                        disabled={isInactive}
                        onClick={() =>
                          !isInactive && navigate(`/builder?id=${resume.id}&theme=${resume.theme}`)
                        }
                        className="gap-1.5 h-8 text-xs rounded-lg"
                      >
                        {isInactive ? (
                          <>
                            <Lock className="h-3.5 w-3.5" /> Read Only
                          </>
                        ) : (
                          <>
                            <Edit className="h-3.5 w-3.5" /> Open
                          </>
                        )}
                      </Button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="glass-panel rounded-3xl border-dashed p-12 text-center max-w-xl mx-auto space-y-5">
            <div className="h-16 w-16 rounded-2xl hero-gradient flex items-center justify-center text-primary-foreground mx-auto shadow-md">
              <FilePlus2 className="h-8 w-8" />
            </div>
            <div className="space-y-1">
              <h3 className="font-display font-bold text-xl text-foreground">
                No Resumes Created Yet
              </h3>
              <p className="text-sm text-muted-foreground max-w-sm mx-auto">
                Start by creating your first ATS-friendly resume or pick a curated template from our library.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <Button onClick={handleCreateNew} disabled={isInactive} className="gap-2 rounded-xl">
                {isInactive ? <Lock className="h-4 w-4" /> : <Plus className="h-4 w-4" />} Create Blank Resume
              </Button>
              {isInactive ? (
                <Button variant="outline" disabled className="gap-2 rounded-xl">
                  <Lock className="h-4 w-4" /> Browse {primaryTemplates.length} Templates
                </Button>
              ) : (
                <Link to="/themes">
                  <Button variant="outline" className="gap-2 rounded-xl">
                    <Sparkles className="h-4 w-4 text-primary" /> Browse {primaryTemplates.length} Templates
                  </Button>
                </Link>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Rename Dialog */}
      <Dialog open={!!renameTarget} onOpenChange={(open) => !open && setRenameTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rename Resume</DialogTitle>
            <DialogDescription>Enter a new title for your resume.</DialogDescription>
          </DialogHeader>
          <div className="py-3">
            <Input
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="e.g. Senior Frontend Developer Resume"
              autoFocus
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRenameTarget(null)}>
              Cancel
            </Button>
            <Button onClick={handleRename} disabled={!newTitle.trim()}>
              Save Title
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Alert Dialog */}
      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure you want to delete this resume?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete <strong>{deleteTarget?.title}</strong>. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              disabled={isDeleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isDeleting ? (
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
              ) : (
                <Trash2 className="h-4 w-4 mr-2" />
              )}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default Dashboard;
