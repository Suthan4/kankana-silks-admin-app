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

  // Restore the session from the API cookie, not from JavaScript-readable
  // token values. The API client transparently rotates an expired session.
  useEffect(() => {
    let mounted = true;

    const handleSessionExpired = () => {
      clearAuthStorage();
      setUser(null);
      setPermissions(null);
      setIsLoading(false);
    };

    window.addEventListener("auth:session-expired", handleSessionExpired);

    const initAuth = async () => {
      try {
        const response = await authApi.getProfile();
        if (!mounted) return;

        if (response.success && response.data) {
          setUser(response.data);
          localStorage.setItem("user", JSON.stringify(response.data));

          if (response.data.role === "ADMIN") {
            await fetchPermissions(response.data.id);
          } else {
            setPermissions(null);
          }
        } else {
          clearAuthStorage();
          setUser(null);
          setPermissions(null);
        }
      } catch {
        if (mounted) {
          clearAuthStorage();
          setUser(null);
          setPermissions(null);
        }
      } finally {
        if (mounted) setIsLoading(false);
      }
    };

    void initAuth();

    return () => {
      mounted = false;
      window.removeEventListener("auth:session-expired", handleSessionExpired);
    };
  }, []);

  // The server sets the HTTP-only admin access and refresh cookies on login.
  const login = async (authenticatedUser: User) => {
    clearAuthStorage();
    setUser(authenticatedUser);
    localStorage.setItem("user", JSON.stringify(authenticatedUser));
    setIsLoading(false);

    if (authenticatedUser.role === "ADMIN") {
      await fetchPermissions(authenticatedUser.id);
    } else {
      setPermissions(null);
    }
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
    setUser(updatedUser);
    localStorage.setItem("user", JSON.stringify(updatedUser));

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
