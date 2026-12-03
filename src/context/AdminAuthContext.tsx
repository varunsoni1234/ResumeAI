import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import {
  adminApi,
  getStoredAdminToken,
  setStoredAdminToken,
  type AdminProfile,
} from "@/lib/adminApi";

interface AdminAuthContextType {
  admin: AdminProfile | null;
  loading: boolean;
  signInAdmin: (loginId: string, password: string) => Promise<AdminProfile>;
  signOutAdmin: () => void;
  refreshAdmin: () => Promise<void>;
}

const AdminAuthContext = createContext<AdminAuthContextType | undefined>(undefined);

export const AdminAuthProvider = ({ children }: { children: ReactNode }) => {
  const [admin, setAdmin] = useState<AdminProfile | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshAdmin = useCallback(async () => {
    const token = getStoredAdminToken();
    if (!token) {
      setAdmin(null);
      setLoading(false);
      return;
    }
    try {
      const profile = await adminApi.me();
      setAdmin(profile);
    } catch {
      setStoredAdminToken(null);
      setAdmin(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshAdmin();
  }, [refreshAdmin]);

  const signInAdmin = async (loginId: string, password: string): Promise<AdminProfile> => {
    const res = await adminApi.login(loginId, password);
    setStoredAdminToken(res.access_token);
    setAdmin(res.admin);
    return res.admin;
  };

  const signOutAdmin = () => {
    setStoredAdminToken(null);
    setAdmin(null);
  };

  return (
    <AdminAuthContext.Provider
      value={{
        admin,
        loading,
        signInAdmin,
        signOutAdmin,
        refreshAdmin,
      }}
    >
      {children}
    </AdminAuthContext.Provider>
  );
};

export const useAdminAuth = () => {
  const ctx = useContext(AdminAuthContext);
  if (!ctx) {
    throw new Error("useAdminAuth must be used inside AdminAuthProvider");
  }
  return ctx;
};
