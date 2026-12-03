import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  updatePassword as firebaseUpdatePassword,
  updateProfile as firebaseUpdateProfile,
  type User,
} from "firebase/auth";
import { toast } from "sonner";

import { api, type AppThemeId, type BackendUser } from "@/lib/api";
import { auth, googleProvider, isFirebaseConfigured } from "@/lib/firebase";

interface AuthContextType {
  user: User | null;
  profile: BackendUser | null;
  loading: boolean;
  profileLoading: boolean;
  firebaseConfigured: boolean;
  backendSynced: boolean;
  signInWithEmail: (email: string, password: string) => Promise<{ error: Error | null }>;
  signUpWithEmail: (
    fullName: string,
    email: string,
    password: string,
  ) => Promise<{ error: Error | null }>;
  signInWithGoogle: () => Promise<{ error: Error | null }>;
  signOut: () => Promise<void>;
  resetPassword: (email: string) => Promise<{ error: Error | null }>;
  updateProfile: (profileData: {
    full_name?: string;
    avatar_url?: string;
    app_theme?: AppThemeId;
  }) => Promise<{ error: Error | null }>;
  updatePassword: (password: string) => Promise<{ error: Error | null }>;
  refreshProfile: () => Promise<void>;
  getIdToken: () => Promise<string | null>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

function mapFirebaseError(err: unknown): Error {
  if (err && typeof err === "object" && "code" in err) {
    const code = String((err as { code: string }).code);
    switch (code) {
      case "auth/invalid-credential":
      case "auth/wrong-password":
      case "auth/user-not-found":
        return new Error("Invalid email or password.");
      case "auth/email-already-in-use":
        return new Error("An account with this email already exists.");
      case "auth/weak-password":
        return new Error("Password should be at least 6 characters.");
      case "auth/invalid-email":
        return new Error("Please enter a valid email address.");
      case "auth/popup-closed-by-user":
        return new Error("Google sign-in popup was closed before completion.");
      case "auth/too-many-requests":
        return new Error("Too many attempts. Please wait a moment and try again.");
      default:
        break;
    }
  }
  return err instanceof Error ? err : new Error("Authentication failed.");
}

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<BackendUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [profileLoading, setProfileLoading] = useState(false);
  const [backendSynced, setBackendSynced] = useState(false);

  const firebaseConfigured = isFirebaseConfigured();

  const syncBackendProfile = useCallback(async (firebaseUser: User | null) => {
    if (!firebaseUser) {
      setProfile(null);
      setProfileLoading(false);
      setBackendSynced(false);
      return;
    }
    setProfileLoading(true);
    try {
      const me = await api.fetchMe();
      setProfile(me);
      setBackendSynced(true);
    } catch (err) {
      console.warn("Backend profile sync deferred:", err);
      setBackendSynced(false);
    } finally {
      setProfileLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!firebaseConfigured || !auth) {
      setLoading(false);
      return;
    }

    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setLoading(false);
      if (firebaseUser) {
        setProfileLoading(true);
      } else {
        setProfile(null);
        setProfileLoading(false);
      }
      // Sync PostgreSQL profile asynchronously so UI never blocks if backend is waking up
      void syncBackendProfile(firebaseUser);
    });

    return () => unsubscribe();
  }, [firebaseConfigured, syncBackendProfile]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const handleAccountInactive = () => {
      void syncBackendProfile(auth?.currentUser ?? null);
    };
    window.addEventListener("resumeai:account-inactive", handleAccountInactive);
    return () => window.removeEventListener("resumeai:account-inactive", handleAccountInactive);
  }, [syncBackendProfile]);

  const ensureAuthReady = (): Error | null => {
    if (!firebaseConfigured || !auth) {
      return new Error(
        "Firebase is not configured. Add your VITE_FIREBASE_* keys to the root .env file.",
      );
    }
    return null;
  };

  const signInWithEmail = async (email: string, password: string) => {
    const configErr = ensureAuthReady();
    if (configErr || !auth) return { error: configErr };

    try {
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      await syncBackendProfile(cred.user);
      return { error: null };
    } catch (err) {
      return { error: mapFirebaseError(err) };
    }
  };

  const signUpWithEmail = async (fullName: string, email: string, password: string) => {
    const configErr = ensureAuthReady();
    if (configErr || !auth) return { error: configErr };

    try {
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      if (fullName.trim()) {
        await firebaseUpdateProfile(cred.user, { displayName: fullName.trim() });
      }
      await syncBackendProfile(cred.user);
      if (fullName.trim()) {
        try {
          const updated = await api.updateProfile({ full_name: fullName.trim() });
          setProfile(updated);
        } catch {
          // Backend sync may retry on next navigation
        }
      }
      return { error: null };
    } catch (err) {
      return { error: mapFirebaseError(err) };
    }
  };

  const signInWithGoogle = async () => {
    const configErr = ensureAuthReady();
    if (configErr || !auth) return { error: configErr };

    try {
      const cred = await signInWithPopup(auth, googleProvider);
      await syncBackendProfile(cred.user);
      return { error: null };
    } catch (err) {
      return { error: mapFirebaseError(err) };
    }
  };

  const signOut = async () => {
    if (!auth) return;
    try {
      await firebaseSignOut(auth);
      setUser(null);
      setProfile(null);
      setBackendSynced(false);
      toast.success("Signed out successfully");
    } catch {
      toast.error("Failed to sign out. Please try again.");
    }
  };

  const resetPassword = async (email: string) => {
    const configErr = ensureAuthReady();
    if (configErr || !auth) return { error: configErr };

    try {
      await sendPasswordResetEmail(auth, email.trim());
      return { error: null };
    } catch (err) {
      return { error: mapFirebaseError(err) };
    }
  };

  const updateProfile = async (profileData: {
    full_name?: string;
    avatar_url?: string;
    app_theme?: AppThemeId;
  }) => {
    if (!auth?.currentUser) {
      return { error: new Error("Not authenticated.") };
    }

    try {
      if (profileData.full_name !== undefined || profileData.avatar_url !== undefined) {
        await firebaseUpdateProfile(auth.currentUser, {
          displayName: profileData.full_name ?? auth.currentUser.displayName ?? undefined,
          photoURL: profileData.avatar_url ?? auth.currentUser.photoURL ?? undefined,
        });
      }

      const updated = await api.updateProfile(profileData);
      setProfile(updated);
      setBackendSynced(true);
      if (profileData.full_name !== undefined || profileData.avatar_url !== undefined) {
        toast.success("Profile updated successfully!");
      }
      return { error: null };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to update profile";
      toast.error(msg);
      return { error: err instanceof Error ? err : new Error(msg) };
    }
  };

  const updatePassword = async (password: string) => {
    if (!auth?.currentUser) {
      return { error: new Error("Not authenticated.") };
    }

    try {
      await firebaseUpdatePassword(auth.currentUser, password);
      toast.success("Password updated successfully!");
      return { error: null };
    } catch (err) {
      const mapped = mapFirebaseError(err);
      toast.error(mapped.message);
      return { error: mapped };
    }
  };

  const refreshProfile = useCallback(async () => {
    await syncBackendProfile(auth?.currentUser ?? null);
  }, [syncBackendProfile]);

  const getIdToken = useCallback(async () => {
    if (!auth?.currentUser) return null;
    return auth.currentUser.getIdToken();
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        loading,
        profileLoading,
        firebaseConfigured,
        backendSynced,
        signInWithEmail,
        signUpWithEmail,
        signInWithGoogle,
        signOut,
        resetPassword,
        updateProfile,
        updatePassword,
        refreshProfile,
        getIdToken,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};
