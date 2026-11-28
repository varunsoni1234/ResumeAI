import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { themeMeta, defaultResumeData } from "@/features/resume-builder/data";
import type { ResumeData, ResumeTheme } from "@/features/resume-builder/types";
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
  Loader2,
  MoreVertical,
  Plus,
  Search,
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

export interface ResumeRecord {
  id: string;
  user_id: string;
  title: string;
  theme: ResumeTheme;
  data: ResumeData;
  styling: {
    customAccent?: string;
    customTextColor?: string;
    customBorderColor?: string;
    customFontSize?: number;
    customFontFamily?: string;
  };
  created_at: string;
  updated_at: string;
}

const LOCAL_STORAGE_KEY = "resume-builder-state";

const Dashboard = () => {
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();

  const [resumes, setResumes] = useState<ResumeRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [hasLocalDraft, setHasLocalDraft] = useState(false);
  const [importingLocal, setImportingLocal] = useState(false);

  // Modals state
  const [renameTarget, setRenameTarget] = useState<ResumeRecord | null>(null);
  const [newTitle, setNewTitle] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<ResumeRecord | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Check for local drafts in browser
  useEffect(() => {
    try {
      const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed.data && (parsed.data.name || parsed.data.summary)) {
          setHasLocalDraft(true);
        }
      }
    } catch {
      setHasLocalDraft(false);
    }
  }, []);

  // Fetch resumes from Supabase
  const fetchResumes = async () => {
    if (!user) {
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      const { data, error } = await supabase
        .from("resumes")
        .select("*")
        .eq("user_id", user.id)
        .order("updated_at", { ascending: false });

      if (error) {
        console.warn("Could not fetch resumes from cloud DB:", error.message);
        // If table does not exist or network issue, fallback gracefully
      } else if (data) {
        setResumes(data as unknown as ResumeRecord[]);
      }
    } catch (err) {
      console.error("Dashboard fetch error:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!authLoading) {
      if (!user) {
        navigate("/login");
      } else {
        fetchResumes();
      }
    }
  }, [user, authLoading]);

  // Handle local draft import into cloud
  const handleImportLocalDraft = async () => {
    if (!user) return;
    try {
      setImportingLocal(true);
      const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);

      const newRecord = {
        user_id: user.id,
        title: parsed.data?.name ? `${parsed.data.name}'s Resume` : "Imported Draft",
        theme: "classic",
        data: parsed.data || defaultResumeData,
        styling: {
          customAccent: parsed.customAccent,
          customTextColor: parsed.customTextColor,
          customBorderColor: parsed.customBorderColor,
          customFontSize: parsed.customFontSize,
          customFontFamily: parsed.customFontFamily,
        },
        updated_at: new Date().toISOString(),
      };

      const { data, error } = await supabase
        .from("resumes")
        .insert(newRecord)
        .select()
        .single();

      if (error) {
        // If supabase table doesn't exist yet, store in local storage session
        toast.info("Imported draft locally. To save to cloud, ensure database schema is applied.");
        setHasLocalDraft(false);
        navigate("/builder");
        return;
      }

      toast.success("Local draft imported to your Cloud Resumes!");
      setHasLocalDraft(false);
      localStorage.removeItem(LOCAL_STORAGE_KEY);
      if (data) {
        setResumes((prev) => [data as unknown as ResumeRecord, ...prev]);
      }
    } catch (err) {
      toast.error("Failed to import local draft.");
    } finally {
      setImportingLocal(false);
    }
  };

  // Create new blank resume
  const handleCreateNew = async () => {
    if (!user) {
      navigate("/builder");
      return;
    }

    try {
      const newResume = {
        user_id: user.id,
        title: "Untitled Resume",
        theme: "classic",
        data: defaultResumeData,
        styling: {},
        updated_at: new Date().toISOString(),
      };

      const { data, error } = await supabase
        .from("resumes")
        .insert(newResume)
        .select()
        .single();

      if (error || !data) {
        // If DB table not ready, go to builder with localStorage
        navigate("/builder");
        return;
      }

      toast.success("Created new resume!");
      navigate(`/builder?id=${data.id}&theme=classic`);
    } catch {
      navigate("/builder");
    }
  };

  // Duplicate resume
  const handleDuplicate = async (resume: ResumeRecord) => {
    if (!user) return;
    try {
      const duplicateRecord = {
        user_id: user.id,
        title: `${resume.title} (Copy)`,
        theme: resume.theme,
        data: resume.data,
        styling: resume.styling,
        updated_at: new Date().toISOString(),
      };

      const { data, error } = await supabase
        .from("resumes")
        .insert(duplicateRecord)
        .select()
        .single();

      if (error) {
        toast.error("Failed to duplicate resume.");
        return;
      }

      toast.success("Resume duplicated!");
      if (data) {
        setResumes((prev) => [data as unknown as ResumeRecord, ...prev]);
      }
    } catch (err) {
      toast.error("An error occurred while duplicating.");
    }
  };

  // Rename resume
  const handleRename = async () => {
    if (!renameTarget || !newTitle.trim()) return;

    try {
      const { error } = await supabase
        .from("resumes")
        .update({ title: newTitle.trim(), updated_at: new Date().toISOString() })
        .eq("id", renameTarget.id);

      if (error) {
        toast.error("Failed to rename resume.");
        return;
      }

      setResumes((prev) =>
        prev.map((r) => (r.id === renameTarget.id ? { ...r, title: newTitle.trim() } : r))
      );
      toast.success("Resume renamed!");
      setRenameTarget(null);
    } catch {
      toast.error("Could not rename resume.");
    }
  };

  // Delete resume
  const handleDelete = async () => {
    if (!deleteTarget) return;

    try {
      setIsDeleting(true);
      const { error } = await supabase.from("resumes").delete().eq("id", deleteTarget.id);

      if (error) {
        toast.error("Failed to delete resume.");
        return;
      }

      setResumes((prev) => prev.filter((r) => r.id !== deleteTarget.id));
      toast.success("Resume deleted.");
      setDeleteTarget(null);
    } catch {
      toast.error("Could not delete resume.");
    } finally {
      setIsDeleting(false);
    }
  };

  const filteredResumes = resumes.filter((r) =>
    r.title.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const formatDate = (isoString: string) => {
    try {
      const date = new Date(isoString);
      return date.toLocaleDateString("en-US", {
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
    <div className="min-h-screen bg-background">
      <div className="container mx-auto px-4 py-10 max-w-6xl space-y-8">
        {/* Header Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-6">
          <div>
            <h1 className="text-3xl font-bold font-display text-foreground flex items-center gap-2.5">
              <FolderOpen className="h-7 w-7 text-primary" /> My Resumes
            </h1>
            <p className="text-muted-foreground text-sm mt-1">
              Manage, edit, duplicate, and download your cloud-saved resumes.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <Button onClick={handleCreateNew} className="gap-2 shadow-sm">
              <Plus className="h-4 w-4" /> Create New Resume
            </Button>
            <Link to="/themes">
              <Button variant="outline" className="gap-2">
                <Sparkles className="h-4 w-4 text-primary" /> Browse Themes
              </Button>
            </Link>
          </div>
        </div>

        {/* Local Draft Import Notice */}
        {hasLocalDraft && (
          <div className="bg-primary/5 border border-primary/20 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shrink-0">
                <UploadCloud className="h-5 w-5" />
              </div>
              <div>
                <h4 className="font-display font-semibold text-foreground text-sm">
                  Unsaved Local Draft Found
                </h4>
                <p className="text-xs text-muted-foreground">
                  You have a resume draft saved in your browser storage. Import it to your cloud account to sync across devices.
                </p>
              </div>
            </div>
            <div className="flex gap-2 shrink-0">
              <Button
                size="sm"
                onClick={handleImportLocalDraft}
                disabled={importingLocal}
                className="gap-1.5"
              >
                {importingLocal ? <Loader2 className="h-4 w-4 animate-spin" /> : <UploadCloud className="h-4 w-4" />}
                Import to Cloud
              </Button>
            </div>
          </div>
        )}

        {/* Search & Filter Bar */}
        {resumes.length > 0 && (
          <div className="flex items-center gap-3 max-w-md">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search resumes by title..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 text-sm"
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
                  className="group bg-card rounded-2xl card-shadow hover:card-shadow-hover border border-border transition-all duration-300 hover:-translate-y-1 flex flex-col overflow-hidden"
                >
                  {/* Card Header & Theme Accent Bar */}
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
                            <Button variant="ghost" size="icon" className="h-8 w-8 -mr-2 text-muted-foreground">
                              <MoreVertical className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-44">
                            <DropdownMenuItem
                              onClick={() => navigate(`/builder?id=${resume.id}&theme=${resume.theme}`)}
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

                      <div className="flex items-center gap-2">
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

                    <div className="pt-3 border-t border-border flex items-center justify-between text-xs text-muted-foreground">
                      <span className="flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5" />
                        {formatDate(resume.updated_at)}
                      </span>
                      <Button
                        size="sm"
                        variant="default"
                        onClick={() => navigate(`/builder?id=${resume.id}&theme=${resume.theme}`)}
                        className="gap-1.5 h-8 text-xs"
                      >
                        <Edit className="h-3.5 w-3.5" /> Open
                      </Button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          /* Empty State */
          <div className="bg-card rounded-3xl border border-dashed border-border p-12 text-center max-w-xl mx-auto space-y-5">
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
              <Button onClick={handleCreateNew} className="gap-2">
                <Plus className="h-4 w-4" /> Create Blank Resume
              </Button>
              <Link to="/themes">
                <Button variant="outline" className="gap-2">
                  <Sparkles className="h-4 w-4 text-primary" /> Browse 10 Templates
                </Button>
              </Link>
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
              {isDeleting ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Trash2 className="h-4 w-4 mr-2" />}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default Dashboard;
