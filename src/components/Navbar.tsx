import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  FileText,
  Menu,
  X,
  LayoutDashboard,
  LogOut,
  User,
  Plus,
  Sparkles,
  Wrench,
  MessageSquare,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useState } from "react";
import { useAuth } from "@/context/AuthContext";
import ThemeToggle from "./ThemeToggle";

const Navbar = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, profile, signOut } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const isInactive = profile?.is_active === false;

  const navLinks = isInactive
    ? [{ to: "/dashboard", label: "Dashboard", icon: LayoutDashboard }]
    : [
        { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
        { to: "/themes", label: "Themes", icon: Sparkles },
        { to: "/builder", label: "Builder", icon: Wrench },
        { to: "/contact", label: "Contact", icon: MessageSquare },
      ];

  const displayName = profile?.full_name || user?.displayName || user?.email?.split("@")[0] || "User";
  const avatarUrl = profile?.avatar_url || user?.photoURL || undefined;
  const email = profile?.email || user?.email || "";

  const handleSignOut = async () => {
    await signOut();
    navigate("/login", { replace: true });
  };

  const getUserInitials = () => {
    const source = displayName || email || "U";
    const parts = source.trim().split(/\s+/);
    if (parts.length > 1) {
      return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    }
    return source.slice(0, 2).toUpperCase();
  };

  return (
    <nav className="sticky top-0 z-50 glass-nav">
      <div className="container mx-auto flex items-center justify-between h-16 px-4">
        {/* Brand Logo */}
        <Link
          to={user ? "/dashboard" : "/login"}
          className="flex items-center gap-2.5 font-display text-xl font-bold text-foreground group"
        >
          <div className="h-9 w-9 rounded-xl hero-gradient flex items-center justify-center shadow-sm shadow-primary/25 transition-transform duration-200 group-hover:scale-105">
            <FileText className="h-5 w-5 text-primary-foreground" />
          </div>
          <span>
            Resume<span className="text-primary">AI</span>
          </span>
        </Link>

        {/* Desktop Navigation Links */}
        {user && (
          <div className="hidden md:flex items-center gap-1 p-1 rounded-xl bg-muted/50 border border-border/60">
            {navLinks.map((link) => {
              const Icon = link.icon;
              const active = location.pathname === link.to;
              return (
                <Link
                  key={link.to}
                  to={link.to}
                  className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-sm font-medium transition-all duration-200 ${
                    active
                      ? "bg-card text-foreground shadow-sm font-semibold"
                      : "text-muted-foreground hover:text-foreground hover:bg-card/60"
                  }`}
                >
                  <Icon className={`h-3.5 w-3.5 ${active ? "text-primary" : ""}`} />
                  {link.label}
                </Link>
              );
            })}
          </div>
        )}

        {/* Desktop Actions */}
        <div className="hidden md:flex items-center gap-2.5">
          <ThemeToggle />

          {user ? (
            <div className="flex items-center gap-2.5">
              {isInactive ? (
                <Badge variant="destructive" className="rounded-lg px-2.5 py-1 text-xs">
                  Account Inactive
                </Badge>
              ) : (
                <Link to="/builder">
                  <Button size="sm" className="gap-1.5 rounded-xl hero-gradient shadow-sm shadow-primary/20">
                    <Plus className="h-4 w-4" /> New Resume
                  </Button>
                </Link>
              )}

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    className="relative h-9 w-9 rounded-full p-0 border border-border/80 hover:ring-2 hover:ring-primary/25 transition-all"
                  >
                    <Avatar className="h-8 w-8">
                      <AvatarImage src={avatarUrl} alt={displayName} />
                      <AvatarFallback className="bg-primary/10 text-primary text-xs font-bold">
                        {getUserInitials()}
                      </AvatarFallback>
                    </Avatar>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent className="w-60 rounded-2xl p-1.5" align="end" forceMount>
                  <DropdownMenuLabel className="font-normal px-2.5 py-2">
                    <div className="flex flex-col space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-semibold leading-none text-foreground truncate">
                          {displayName}
                        </p>
                        {profile?.role && (
                          <Badge variant="secondary" className="text-[10px] px-1.5 py-0 capitalize">
                            {profile.role}
                          </Badge>
                        )}
                      </div>
                      <p className="text-xs leading-none text-muted-foreground truncate">
                        {email}
                      </p>
                    </div>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => navigate("/dashboard")} className="cursor-pointer gap-2 rounded-lg">
                    <LayoutDashboard className="h-4 w-4" />
                    <span>Dashboard</span>
                  </DropdownMenuItem>
                  {!isInactive && (
                    <>
                      <DropdownMenuItem onClick={() => navigate("/profile")} className="cursor-pointer gap-2 rounded-lg">
                        <User className="h-4 w-4" />
                        <span>Profile Settings</span>
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => navigate("/builder")} className="cursor-pointer gap-2 rounded-lg">
                        <Plus className="h-4 w-4" />
                        <span>New Resume</span>
                      </DropdownMenuItem>
                    </>
                  )}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={handleSignOut}
                    className="cursor-pointer gap-2 rounded-lg text-destructive focus:text-destructive"
                  >
                    <LogOut className="h-4 w-4" />
                    <span>Sign Out</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Link to="/login">
                <Button variant="ghost" size="sm">Log In</Button>
              </Link>
              <Link to="/signup">
                <Button size="sm">Sign Up</Button>
              </Link>
            </div>
          )}
        </div>

        {/* Mobile Hamburger Button */}
        <div className="flex md:hidden items-center gap-1.5">
          <ThemeToggle />
          <button
            className="p-2 rounded-lg border border-border text-foreground hover:bg-muted transition-colors"
            onClick={() => setMobileOpen(!mobileOpen)}
            aria-label="Toggle menu"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Dropdown Menu */}
      {mobileOpen && (
        <div className="md:hidden border-t border-border bg-card/95 backdrop-blur-lg p-4 space-y-3 animate-fade-in">
          {user &&
            (isInactive ? (
              <div className="p-3 bg-muted/50 rounded-xl flex items-center gap-3">
                <Avatar className="h-9 w-9">
                  <AvatarImage src={avatarUrl} alt={displayName} />
                  <AvatarFallback className="bg-primary/10 text-primary text-xs font-bold">
                    {getUserInitials()}
                  </AvatarFallback>
                </Avatar>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-foreground truncate">{displayName}</p>
                  <p className="text-xs text-muted-foreground truncate">{email}</p>
                </div>
                <Badge variant="destructive" className="text-[10px]">
                  Inactive
                </Badge>
              </div>
            ) : (
              <Link
                to="/profile"
                onClick={() => setMobileOpen(false)}
                className="p-3 bg-muted/50 hover:bg-muted/80 rounded-xl flex items-center gap-3 transition-colors"
              >
                <Avatar className="h-9 w-9">
                  <AvatarImage src={avatarUrl} alt={displayName} />
                  <AvatarFallback className="bg-primary/10 text-primary text-xs font-bold">
                    {getUserInitials()}
                  </AvatarFallback>
                </Avatar>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-foreground truncate">{displayName}</p>
                  <p className="text-xs text-muted-foreground truncate">{email}</p>
                </div>
                <span className="text-xs text-primary font-medium">Profile →</span>
              </Link>
            ))}

          {user && (
            <div className="space-y-1">
              {navLinks.map((link) => (
                <Link
                  key={link.to}
                  to={link.to}
                  onClick={() => setMobileOpen(false)}
                  className={`block px-3.5 py-2 rounded-lg text-sm font-medium transition-colors ${
                    location.pathname === link.to
                      ? "bg-accent text-accent-foreground font-semibold"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {link.label}
                </Link>
              ))}
            </div>
          )}

          <div className="pt-2 border-t border-border">
            {user ? (
              <div className="space-y-2">
                {!isInactive && (
                  <Link to="/builder" onClick={() => setMobileOpen(false)}>
                    <Button className="w-full gap-1.5" size="sm">
                      <Plus className="h-4 w-4" /> Create New Resume
                    </Button>
                  </Link>
                )}
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setMobileOpen(false);
                    handleSignOut();
                  }}
                  className="w-full gap-1.5 text-destructive hover:text-destructive"
                >
                  <LogOut className="h-4 w-4" /> Sign Out
                </Button>
              </div>
            ) : (
              <div className="flex gap-2">
                <Link to="/login" className="flex-1" onClick={() => setMobileOpen(false)}>
                  <Button variant="outline" size="sm" className="w-full">Log In</Button>
                </Link>
                <Link to="/signup" className="flex-1" onClick={() => setMobileOpen(false)}>
                  <Button size="sm" className="w-full">Sign Up</Button>
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </nav>
  );
};

export default Navbar;
