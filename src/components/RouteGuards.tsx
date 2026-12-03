import type { ReactNode } from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { Loader2, Sparkles } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useAdminAuth } from "@/context/AdminAuthContext";

const AuthLoadingScreen = () => (
  <div className="min-h-screen flex items-center justify-center auth-mesh-bg px-4">
    <div className="glass-panel rounded-3xl px-8 py-7 flex flex-col items-center gap-3 text-center animate-scale-in">
      <div className="h-12 w-12 rounded-2xl hero-gradient flex items-center justify-center shadow-lg shadow-primary/25">
        <Sparkles className="h-6 w-6 text-primary-foreground animate-pulse" />
      </div>
      <div className="flex items-center gap-2 text-sm font-medium text-foreground">
        <Loader2 className="h-4 w-4 animate-spin text-primary" />
        <span>Verifying session...</span>
      </div>
    </div>
  </div>
);

export const ProtectedRoute = () => {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <AuthLoadingScreen />;
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;

  return <Outlet />;
};

export const ActiveUserRoute = () => {
  const { user, profile, loading, profileLoading } = useAuth();
  const location = useLocation();

  if (loading || (user && !profile && profileLoading)) {
    return <AuthLoadingScreen />;
  }
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;
  if (profile?.is_active === false) {
    return (
      <Navigate
        to="/dashboard"
        replace
        state={{ from: location, inactiveBlocked: true }}
      />
    );
  }

  return <Outlet />;
};

export const InactiveUserFallback = ({ children }: { children: ReactNode }) => {
  const { user, profile, loading, profileLoading } = useAuth();

  if (loading || (user && !profile && profileLoading)) {
    return <AuthLoadingScreen />;
  }
  if (user && profile?.is_active === false) {
    return <Navigate to="/dashboard" replace state={{ inactiveBlocked: true }} />;
  }

  return <>{children}</>;
};

export const PublicOnlyRoute = () => {
  const { user, loading } = useAuth();

  if (loading) return <AuthLoadingScreen />;
  if (user) return <Navigate to="/dashboard" replace />;

  return <Outlet />;
};

export const RootRedirect = () => {
  const { user, loading } = useAuth();

  if (loading) return <AuthLoadingScreen />;
  return <Navigate to={user ? "/dashboard" : "/login"} replace />;
};

export const AdminProtectedRoute = () => {
  const { admin, loading } = useAdminAuth();
  const location = useLocation();

  if (loading) return <AuthLoadingScreen />;
  if (!admin) return <Navigate to="/admin/login" replace state={{ from: location }} />;

  return <Outlet />;
};

export const AdminPublicOnlyRoute = () => {
  const { admin, loading } = useAdminAuth();

  if (loading) return <AuthLoadingScreen />;
  if (admin) return <Navigate to="/admin" replace />;

  return <Outlet />;
};
