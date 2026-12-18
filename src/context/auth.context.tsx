import { adminUserApi, authApi } from "@/lib/api/api.auth.service";
import type { Permission, User } from "@/lib/types/user/user";
import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  type ReactNode,
} from "react";

interface AuthContextType {
  user: User | null;
  permissions: Permission[] | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (user: User) => Promise<void>;
  logout: () => Promise<void>;
  updateUser: (user: User) => Promise<void>;
  refreshPermissions: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: ReactNode }> = ({
  children,
}) => {
  const [user, setUser] = useState<User | null>(null);
  const [permissions, setPermissions] = useState<Permission[] | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const clearAuthStorage = () => {
    // Older builds stored tokens in localStorage. The current API uses
    // HTTP-only cookies, so remove any stale legacy token values.
    localStorage.removeItem("accessToken");
    localStorage.removeItem("refreshToken");
    localStorage.removeItem("user");
  };

  const fetchPermissions = async (userId: string) => {
    try {
      const response = await adminUserApi.getUserPermissions(userId);
      if (response.success && response.data) {
        setPermissions(response.data);
      } else {
        setPermissions(null);
      }
    } catch (error) {
      console.error("Error fetching permissions:", error);
      setPermissions(null);
    }
  };

  // Restore only an ADMIN or SUPER_ADMIN session from the admin-only HttpOnly cookie.
  useEffect(() => {
    let active = true;
    const initAuth = async () => {
      clearAuthStorage();
      try {
        let response;
        try {
          response = await authApi.getProfile();
        } catch {
          await authApi.refreshToken();
          response = await authApi.getProfile();
        }
        if (!active) return;
        const profile = response.data;
        if (response.success && profile && (profile.role === "ADMIN" || profile.role === "SUPER_ADMIN")) {
          setUser(profile);
          if (profile.role === "ADMIN") await fetchPermissions(profile.id);
        } else {
          setUser(null);
          setPermissions(null);
          await authApi.logout().catch(() => undefined);
        }
      } catch {
        if (active) {
          setUser(null);
          setPermissions(null);
        }
      } finally {
        if (active) setIsLoading(false);
      }
    };
    initAuth();
    return () => { active = false; };
  }, []);

  // Login response contains the profile only. The API sets admin HttpOnly cookies.
  const login = async (authenticatedUser: User) => {
    if (authenticatedUser.role !== "ADMIN" && authenticatedUser.role !== "SUPER_ADMIN") {
      await authApi.logout().catch(() => undefined);
      throw new Error("Only administrator accounts can sign in here.");
    }
    clearAuthStorage();
    setUser(authenticatedUser);
    setPermissions(null);
    if (authenticatedUser.role === "ADMIN") await fetchPermissions(authenticatedUser.id);
  };

  const logout = async () => {
    try {
      await authApi.logout();
    } catch (error) {
      console.error("Logout error:", error);
    } finally {
      clearAuthStorage();
      setUser(null);
      setPermissions(null);
    }
  };

  const updateUser = async (updatedUser: User) => {
    if (updatedUser.role !== "ADMIN" && updatedUser.role !== "SUPER_ADMIN") throw new Error("Invalid administrator role.");
    setUser(updatedUser);

    if (updatedUser.role === "ADMIN") {
      await fetchPermissions(updatedUser.id);
    } else {
      setPermissions(null);
    }
  };

  const refreshPermissions = async () => {
    if (user?.role === "ADMIN") {
      await fetchPermissions(user.id);
    }
  };

  const clearAuthStorage = () => {
    // Remove legacy plaintext tokens/user snapshots from previous admin builds.
    localStorage.removeItem("accessToken");
    localStorage.removeItem("refreshToken");
    localStorage.removeItem("user");
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        permissions,
        isLoading,
        isAuthenticated: !!user,
        login,
        logout,
        updateUser,
        refreshPermissions,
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
