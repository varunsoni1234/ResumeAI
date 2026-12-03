import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FileText,
  KeyRound,
  LayoutDashboard,
  Loader2,
  LogOut,
  Mail,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Target,
  Trash2,
  UserCheck,
  Users,
  UserX,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import ThemeToggle from "@/components/ThemeToggle";
import { useAdminAuth } from "@/context/AdminAuthContext";
import {
  adminApi,
  type AdminAtsActivityPage,
  type AdminContactsPage,
  type AdminOverviewResponse,
  type AdminResumesPage,
  type AdminUsersPage,
} from "@/lib/adminApi";
import { primaryTemplates, themeMeta } from "@/features/resume-builder/data";
import type { ResumeTheme } from "@/features/resume-builder/types";

type AdminTab = "overview" | "users" | "resumes" | "ats" | "security";

interface PaginationProps {
  page: number;
  totalPages: number;
  total: number;
  onPageChange: (nextPage: number) => void;
}

const PaginationBar = ({ page, totalPages, total, onPageChange }: PaginationProps) => (
  <div className="flex items-center justify-between gap-2 pt-3 border-t border-border/60 text-xs text-muted-foreground">
    <span>
      Page <strong className="text-foreground">{page}</strong> of{" "}
      <strong className="text-foreground">{totalPages}</strong> ({total} total)
    </span>
    <div className="flex items-center gap-1.5">
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={page <= 1}
        onClick={() => onPageChange(page - 1)}
        className="h-7 px-2.5 text-xs gap-1"
      >
        <ChevronLeft className="h-3.5 w-3.5" /> Prev
      </Button>
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={page >= totalPages}
        onClick={() => onPageChange(page + 1)}
        className="h-7 px-2.5 text-xs gap-1"
      >
        Next <ChevronRight className="h-3.5 w-3.5" />
      </Button>
    </div>
  </div>
);

function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  } catch {
    return iso;
  }
}

const AdminDashboard = () => {
  const { admin, signOutAdmin, refreshAdmin } = useAdminAuth();
  const navigate = useNavigate();

  const [tab, setTab] = useState<AdminTab>("overview");
  const [loading, setLoading] = useState(false);

  // Overview state
  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);

  // Users tab state
  const [usersSearch, setUsersSearch] = useState("");
  const [usersStatus, setUsersStatus] = useState("all");
  const [usersPage, setUsersPage] = useState(1);
  const [usersData, setUsersData] = useState<AdminUsersPage | null>(null);

  // Resumes tab state
  const [resumesSearch, setResumesSearch] = useState("");
  const [resumesTheme, setResumesTheme] = useState("all");
  const [resumesPage, setResumesPage] = useState(1);
  const [resumesData, setResumesData] = useState<AdminResumesPage | null>(null);

  // ATS & Contacts tab state
  const [atsSearch, setAtsSearch] = useState("");
  const [atsMode, setAtsMode] = useState("all");
  const [atsPage, setAtsPage] = useState(1);
  const [atsData, setAtsData] = useState<AdminAtsActivityPage | null>(null);
  const [contactsPage, setContactsPage] = useState(1);
  const [contactsData, setContactsData] = useState<AdminContactsPage | null>(null);

  // Password Change state
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [changingPw, setChangingPw] = useState(false);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const data = await adminApi.overview();
      setOverview(data);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load platform overview.");
    } finally {
      setLoading(false);
    }
  }, []);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const data = await adminApi.listUsers({
        q: usersSearch,
        status: usersStatus,
        page: usersPage,
        page_size: 10,
      });
      setUsersData(data);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load users.");
    } finally {
      setLoading(false);
    }
  }, [usersSearch, usersStatus, usersPage]);

  const loadResumes = useCallback(async () => {
    setLoading(true);
    try {
      const data = await adminApi.listResumes({
        q: resumesSearch,
        theme: resumesTheme,
        page: resumesPage,
        page_size: 10,
      });
      setResumesData(data);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load resumes.");
    } finally {
      setLoading(false);
    }
  }, [resumesSearch, resumesTheme, resumesPage]);

  const loadAtsAndContacts = useCallback(async () => {
    setLoading(true);
    try {
      const [ats, contacts] = await Promise.all([
        adminApi.listAtsActivity({ q: atsSearch, mode: atsMode, page: atsPage, page_size: 8 }),
        adminApi.listContacts({ page: contactsPage, page_size: 6 }),
      ]);
      setAtsData(ats);
      setContactsData(contacts);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load ATS activity.");
    } finally {
      setLoading(false);
    }
  }, [atsSearch, atsMode, atsPage, contactsPage]);

  useEffect(() => {
    if (tab === "overview") void loadOverview();
    else if (tab === "users") void loadUsers();
    else if (tab === "resumes") void loadResumes();
    else if (tab === "ats") void loadAtsAndContacts();
  }, [tab, loadOverview, loadUsers, loadResumes, loadAtsAndContacts]);

  const handleToggleUserStatus = async (userId: string, nextActive: boolean) => {
    try {
      await adminApi.updateUserStatus(userId, nextActive);
      toast.success(nextActive ? "User account activated." : "User account marked inactive.");
      void loadUsers();
      void loadOverview();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update user status.");
    }
  };

  const handleDeleteResume = async (resumeId: string, title: string) => {
    if (!window.confirm(`Delete resume record "${title}"? This action cannot be undone.`)) return;
    try {
      await adminApi.deleteResume(resumeId);
      toast.success("Resume record deleted.");
      void loadResumes();
      void loadOverview();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete resume.");
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      toast.error("New password must be at least 8 characters long.");
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error("New password and confirmation do not match.");
      return;
    }
    setChangingPw(true);
    try {
      await adminApi.changePassword(currentPassword, newPassword);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      await refreshAdmin();
      toast.success("Administrator password updated securely!");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to change password.");
    } finally {
      setChangingPw(false);
    }
  };

  const handleSignOut = () => {
    signOutAdmin();
    navigate("/admin/login", { replace: true });
    toast.success("Signed out of Admin Console.");
  };

  const chartData = (overview?.template_distribution || []).map((row) => ({
    name:
      row.theme in themeMeta ? themeMeta[row.theme as ResumeTheme].label : row.theme,
    count: row.count,
  }));

  return (
    <div className="min-h-screen auth-mesh-bg flex flex-col">
      {/* Top SaaS Admin Bar */}
      <header className="glass-nav sticky top-0 z-40 border-b border-border/70">
        <div className="container mx-auto px-4 py-3 max-w-7xl flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-xl hero-gradient flex items-center justify-center shadow-sm">
              <ShieldCheck className="h-5 w-5 text-primary-foreground" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-display font-bold text-base text-foreground">
                  ResumeAI Admin Console
                </h1>
                <Badge variant="outline" className="text-[10px] uppercase">
                  {admin?.role || "admin"}
                </Badge>
              </div>
              <p className="text-[11px] text-muted-foreground">
                Signed in as <strong>{admin?.login_id}</strong> • Last login: {formatDate(admin?.last_login_at)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Button asChild variant="outline" size="sm" className="h-8 text-xs rounded-xl">
              <Link to="/login">User Portal</Link>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleSignOut}
              className="h-8 text-xs gap-1.5 rounded-xl text-destructive hover:text-destructive"
            >
              <LogOut className="h-3.5 w-3.5" /> Sign Out
            </Button>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-6 max-w-7xl flex-1 space-y-5">
        {/* Forced Default Password Reminder Banner */}
        {admin?.must_change_password && (
          <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-200">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <div>
                <strong className="block text-sm">Default Initial Password Active</strong>
                Please update the default administrator password to secure production access.
              </div>
            </div>
            <Button
              type="button"
              size="sm"
              onClick={() => setTab("security")}
              className="h-8 text-xs rounded-xl hero-gradient text-primary-foreground"
            >
              Change Password Now
            </Button>
          </div>
        )}

        {/* Section Tabs */}
        <div className="glass-panel rounded-2xl p-1.5 flex flex-wrap gap-1">
          {[
            { id: "overview" as const, label: "Overview", icon: LayoutDashboard },
            { id: "users" as const, label: "User Management", icon: Users },
            { id: "resumes" as const, label: "Resume Records", icon: FileText },
            { id: "ats" as const, label: "ATS & Inquiries", icon: Activity },
            { id: "security" as const, label: "Security", icon: KeyRound },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium transition-all ${
                  active
                    ? "hero-gradient text-primary-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted/50"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </button>
            );
          })}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              if (tab === "overview") void loadOverview();
              else if (tab === "users") void loadUsers();
              else if (tab === "resumes") void loadResumes();
              else if (tab === "ats") void loadAtsAndContacts();
            }}
            className="ml-auto h-8 text-xs gap-1.5"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </div>

        {/* OVERVIEW TAB */}
        {tab === "overview" && overview && (
          <div className="space-y-5">
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="glass-panel rounded-2xl p-4 space-y-1">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>Registered Users</span>
                  <Users className="h-4 w-4 text-primary" />
                </div>
                <div className="text-2xl font-display font-bold text-foreground">{overview.total_users}</div>
                <p className="text-[11px] text-muted-foreground">
                  {overview.active_users} active • {overview.suspended_users} inactive
                </p>
              </div>

              <div className="glass-panel rounded-2xl p-4 space-y-1">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>Generated Resumes</span>
                  <FileText className="h-4 w-4 text-primary" />
                </div>
                <div className="text-2xl font-display font-bold text-foreground">{overview.total_resumes}</div>
                <p className="text-[11px] text-muted-foreground">
                  Across {overview.template_distribution.length} active templates
                </p>
              </div>

              <div className="glass-panel rounded-2xl p-4 space-y-1">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>ATS Evaluations</span>
                  <Target className="h-4 w-4 text-primary" />
                </div>
                <div className="text-2xl font-display font-bold text-foreground">
                  {overview.total_ats_evaluations}
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Average Readiness:{" "}
                  <strong className="text-foreground">
                    {overview.average_ats_score !== null ? `${overview.average_ats_score}/100` : "N/A"}
                  </strong>
                </p>
              </div>

              <div className="glass-panel rounded-2xl p-4 space-y-1">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>Support Inquiries</span>
                  <Mail className="h-4 w-4 text-primary" />
                </div>
                <div className="text-2xl font-display font-bold text-foreground">{overview.total_contacts}</div>
                <p className="text-[11px] text-muted-foreground">Submitted via Contact Portal</p>
              </div>
            </div>

            <div className="grid lg:grid-cols-3 gap-4">
              <div className="lg:col-span-2 glass-panel rounded-2xl p-5 space-y-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                  <BarChart3 className="h-4 w-4 text-primary" /> Resume Template Usage
                </div>
                {chartData.length > 0 ? (
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={chartData}>
                        <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.18} />
                        <XAxis dataKey="name" tick={{ fontSize: 11 }} interval={0} angle={-15} textAnchor="end" height={55} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Bar dataKey="count" fill="#3b82f6" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground py-10 text-center">
                    No saved resume templates recorded yet.
                  </p>
                )}
              </div>

              <div className="glass-panel rounded-2xl p-5 space-y-3">
                <h3 className="text-sm font-semibold text-foreground">Recent User Signups</h3>
                <div className="space-y-2.5">
                  {overview.recent_signups.length === 0 ? (
                    <p className="text-xs text-muted-foreground">No registered users yet.</p>
                  ) : (
                    overview.recent_signups.map((u) => (
                      <div key={u.id} className="p-2.5 rounded-xl bg-background/60 border border-border/60 text-xs flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-medium text-foreground truncate">{u.full_name || u.email}</p>
                          <p className="text-[11px] text-muted-foreground truncate">{u.email}</p>
                        </div>
                        <Badge variant={u.is_active ? "outline" : "destructive"} className="text-[10px] shrink-0">
                          {u.resume_count} res
                        </Badge>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* USERS MANAGEMENT TAB */}
        {tab === "users" && (
          <div className="glass-panel rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                <Input
                  placeholder="Search users by name or email..."
                  value={usersSearch}
                  onChange={(e) => {
                    setUsersSearch(e.target.value);
                    setUsersPage(1);
                  }}
                  className="pl-9 h-9 text-xs bg-background/60"
                />
              </div>
              <Select
                value={usersStatus}
                onValueChange={(val) => {
                  setUsersStatus(val);
                  setUsersPage(1);
                }}
              >
                <SelectTrigger className="w-40 h-9 text-xs bg-background/60">
                  <SelectValue placeholder="Filter status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Statuses</SelectItem>
                  <SelectItem value="active">Active Only</SelectItem>
                  <SelectItem value="suspended">Inactive Only</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="border-b border-border/70 text-[11px] uppercase text-muted-foreground">
                  <tr>
                    <th className="py-2.5 pr-3">User</th>
                    <th className="py-2.5 px-3">Provider</th>
                    <th className="py-2.5 px-3">Resumes / ATS</th>
                    <th className="py-2.5 px-3">Registered</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 pl-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50">
                  {(usersData?.items || []).map((u) => (
                    <tr key={u.id} className="hover:bg-muted/30">
                      <td className="py-3 pr-3">
                        <div className="font-medium text-foreground">{u.full_name || "Unnamed User"}</div>
                        <div className="text-[11px] text-muted-foreground">{u.email}</div>
                      </td>
                      <td className="py-3 px-3 text-muted-foreground">{u.auth_provider || "firebase"}</td>
                      <td className="py-3 px-3">
                        <span className="font-medium text-foreground">{u.resume_count}</span> resumes •{" "}
                        <span className="font-medium text-foreground">{u.ats_count}</span> scans
                      </td>
                      <td className="py-3 px-3 text-muted-foreground">{formatDate(u.created_at)}</td>
                      <td className="py-3 px-3">
                        <Badge
                          variant={u.is_active ? "outline" : "destructive"}
                          className={u.is_active ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30 text-[10px]" : "text-[10px]"}
                        >
                          {u.is_active ? "Active" : "Inactive"}
                        </Badge>
                      </td>
                      <td className="py-3 pl-3 text-right">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => void handleToggleUserStatus(u.id, !u.is_active)}
                          className="h-7 text-[11px] gap-1"
                        >
                          {u.is_active ? (
                            <>
                              <UserX className="h-3 w-3 text-destructive" /> Set Inactive
                            </>
                          ) : (
                            <>
                              <UserCheck className="h-3 w-3 text-emerald-500" /> Activate
                            </>
                          )}
                        </Button>
                      </td>
                    </tr>
                  ))}
                  {usersData && usersData.items.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-muted-foreground">
                        No matching users found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {usersData && (
              <PaginationBar
                page={usersData.page}
                totalPages={usersData.total_pages}
                total={usersData.total}
                onPageChange={setUsersPage}
              />
            )}
          </div>
        )}

        {/* RESUMES MANAGEMENT TAB */}
        {tab === "resumes" && (
          <div className="glass-panel rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                <Input
                  placeholder="Search resumes by title, target role, or owner email..."
                  value={resumesSearch}
                  onChange={(e) => {
                    setResumesSearch(e.target.value);
                    setResumesPage(1);
                  }}
                  className="pl-9 h-9 text-xs bg-background/60"
                />
              </div>
              <Select
                value={resumesTheme}
                onValueChange={(val) => {
                  setResumesTheme(val);
                  setResumesPage(1);
                }}
              >
                <SelectTrigger className="w-52 h-9 text-xs bg-background/60">
                  <SelectValue placeholder="Filter template" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Templates</SelectItem>
                  {primaryTemplates.map((tpl) => (
                    <SelectItem key={tpl.id} value={tpl.id}>
                      {tpl.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="border-b border-border/70 text-[11px] uppercase text-muted-foreground">
                  <tr>
                    <th className="py-2.5 pr-3">Resume Title</th>
                    <th className="py-2.5 px-3">Template</th>
                    <th className="py-2.5 px-3">Owner</th>
                    <th className="py-2.5 px-3">Latest ATS</th>
                    <th className="py-2.5 px-3">Created</th>
                    <th className="py-2.5 pl-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50">
                  {(resumesData?.items || []).map((r) => (
                    <tr key={r.id} className="hover:bg-muted/30">
                      <td className="py-3 pr-3">
                        <div className="font-medium text-foreground">{r.title}</div>
                        <div className="text-[11px] text-muted-foreground">{r.target_role || "No target role"}</div>
                      </td>
                      <td className="py-3 px-3">
                        <Badge variant="outline" className="text-[10px]">
                          {r.theme in themeMeta ? themeMeta[r.theme as ResumeTheme].label : r.theme}
                        </Badge>
                      </td>
                      <td className="py-3 px-3">
                        <div className="text-foreground">{r.owner_name || "User"}</div>
                        <div className="text-[11px] text-muted-foreground">{r.owner_email}</div>
                      </td>
                      <td className="py-3 px-3">
                        {r.last_ats_score !== null ? (
                          <Badge variant="secondary" className="text-[10px]">
                            {r.last_ats_score}/100
                          </Badge>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-muted-foreground">{formatDate(r.created_at)}</td>
                      <td className="py-3 pl-3 text-right">
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => void handleDeleteResume(r.id, r.title)}
                          className="h-7 px-2 text-destructive hover:text-destructive"
                          aria-label={`Delete ${r.title}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </td>
                    </tr>
                  ))}
                  {resumesData && resumesData.items.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-muted-foreground">
                        No resumes found matching your criteria.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {resumesData && (
              <PaginationBar
                page={resumesData.page}
                totalPages={resumesData.total_pages}
                total={resumesData.total}
                onPageChange={setResumesPage}
              />
            )}
          </div>
        )}

        {/* ATS ACTIVITY & CONTACT INQUIRIES TAB */}
        {tab === "ats" && (
          <div className="space-y-5">
            <div className="glass-panel rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-sm font-semibold text-foreground">ATS Scoring Activity</h3>
                {atsData && (
                  <div className="flex flex-wrap gap-1.5 text-[11px]">
                    <Badge variant="outline">85+: {atsData.score_bands.excellent_85_plus ?? 0}</Badge>
                    <Badge variant="outline">70–84: {atsData.score_bands.strong_70_84 ?? 0}</Badge>
                    <Badge variant="outline">50–69: {atsData.score_bands.moderate_50_69 ?? 0}</Badge>
                    <Badge variant="outline">&lt;50: {atsData.score_bands.needs_work_under_50 ?? 0}</Badge>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap gap-3">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                  <Input
                    placeholder="Filter by role, resume title, or user email..."
                    value={atsSearch}
                    onChange={(e) => {
                      setAtsSearch(e.target.value);
                      setAtsPage(1);
                    }}
                    className="pl-9 h-9 text-xs bg-background/60"
                  />
                </div>
                <Select
                  value={atsMode}
                  onValueChange={(val) => {
                    setAtsMode(val);
                    setAtsPage(1);
                  }}
                >
                  <SelectTrigger className="w-44 h-9 text-xs bg-background/60">
                    <SelectValue placeholder="Scoring Mode" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Modes</SelectItem>
                    <SelectItem value="jd_matched">JD Matched</SelectItem>
                    <SelectItem value="role_baseline">Role Baseline</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="border-b border-border/70 text-[11px] uppercase text-muted-foreground">
                    <tr>
                      <th className="py-2 pr-3">User</th>
                      <th className="py-2 px-3">Resume / Target Role</th>
                      <th className="py-2 px-3">Mode</th>
                      <th className="py-2 px-3">TF-IDF Cos</th>
                      <th className="py-2 px-3">Score</th>
                      <th className="py-2 pl-3">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {(atsData?.items || []).map((ev) => (
                      <tr key={ev.id}>
                        <td className="py-2.5 pr-3 text-foreground">{ev.user_email}</td>
                        <td className="py-2.5 px-3">
                          <div className="font-medium text-foreground">{ev.target_role || "General"}</div>
                          <div className="text-[11px] text-muted-foreground">{ev.resume_title || "Unsaved draft"}</div>
                        </td>
                        <td className="py-2.5 px-3">
                          <Badge variant="outline" className="text-[10px]">
                            {ev.mode}
                          </Badge>
                        </td>
                        <td className="py-2.5 px-3 text-muted-foreground">
                          {ev.tfidf_cosine_similarity !== null && ev.tfidf_cosine_similarity !== undefined
                            ? ev.tfidf_cosine_similarity.toFixed(2)
                            : "—"}
                        </td>
                        <td className="py-2.5 px-3 font-semibold text-primary">{ev.overall_score}/100</td>
                        <td className="py-2.5 pl-3 text-muted-foreground">{formatDate(ev.created_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {atsData && (
                <PaginationBar
                  page={atsData.page}
                  totalPages={atsData.total_pages}
                  total={atsData.total}
                  onPageChange={setAtsPage}
                />
              )}
            </div>

            <div className="glass-panel rounded-2xl p-5 space-y-3">
              <h3 className="text-sm font-semibold text-foreground">Contact & Support Messages</h3>
              <div className="space-y-2.5">
                {(contactsData?.items || []).map((c) => (
                  <div key={c.id} className="p-3 rounded-xl border border-border/70 bg-background/60 space-y-1 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-foreground">{c.subject}</span>
                      <span className="text-[11px] text-muted-foreground">
                        {c.name} ({c.email}) • {formatDate(c.created_at)}
                      </span>
                    </div>
                    <p className="text-muted-foreground leading-relaxed">{c.message}</p>
                  </div>
                ))}
                {contactsData && contactsData.items.length === 0 && (
                  <p className="text-xs text-muted-foreground">No contact messages submitted yet.</p>
                )}
              </div>
              {contactsData && contactsData.total > 0 && (
                <PaginationBar
                  page={contactsData.page}
                  totalPages={contactsData.total_pages}
                  total={contactsData.total}
                  onPageChange={setContactsPage}
                />
              )}
            </div>
          </div>
        )}

        {/* SECURITY / PASSWORD CHANGE TAB */}
        {tab === "security" && (
          <div className="max-w-lg glass-panel rounded-2xl p-6 space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
                <ShieldAlert className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-foreground">Change Administrator Password</h3>
                <p className="text-[11px] text-muted-foreground">
                  Passwords are hashed server-side using bcrypt.
                </p>
              </div>
            </div>

            {!admin?.must_change_password && (
              <div className="flex items-center gap-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                Default initial password has already been updated.
              </div>
            )}

            <form onSubmit={handleChangePassword} className="space-y-3.5">
              <div className="space-y-1">
                <Label className="text-xs">Current Password</Label>
                <Input
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  required
                  className="h-9 text-xs bg-background/60"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">New Password (minimum 8 characters)</Label>
                <Input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                  minLength={8}
                  className="h-9 text-xs bg-background/60"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Confirm New Password</Label>
                <Input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                  minLength={8}
                  className="h-9 text-xs bg-background/60"
                />
              </div>
              <Button
                type="submit"
                disabled={changingPw}
                className="w-full h-9 rounded-xl hero-gradient text-primary-foreground text-xs gap-2"
              >
                {changingPw ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
                Update Admin Password
              </Button>
            </form>
          </div>
        )}
      </main>
    </div>
  );
};

export default AdminDashboard;
