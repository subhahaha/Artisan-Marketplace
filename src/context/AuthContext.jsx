import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { fetchCurrentUser, loginUser, registerUser } from "../api/authApi";
import { tokenStore } from "../api/client";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  // True while a saved login is being checked with the server on first load,
  // so pages don't flash "logged out" for a user who is actually logged in.
  const [isLoading, setIsLoading] = useState(() => Boolean(tokenStore.get()));

  useEffect(() => {
    // The old mock login stored its own key; tidy it up.
    try {
      localStorage.removeItem("kaarigar-seller-auth");
    } catch {
      /* ignore */
    }

    if (!tokenStore.get()) return;

    let cancelled = false;
    fetchCurrentUser()
      .then(({ user }) => {
        if (!cancelled) setUser(user);
      })
      .catch(() => {
        // A 401 has already cleared the token. If the server was just
        // unreachable, the token stays and the next page load tries again.
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // api/client.js fires this when the server rejects the saved login
  useEffect(() => {
    const handleExpired = () => setUser(null);
    window.addEventListener("auth:expired", handleExpired);
    return () => window.removeEventListener("auth:expired", handleExpired);
  }, []);

  const login = useCallback(async (email, password) => {
    const { token, user } = await loginUser({ email, password });
    tokenStore.set(token);
    setUser(user);
    return user;
  }, []);

  const register = useCallback(async (details) => {
    const { token, user } = await registerUser(details);
    tokenStore.set(token);
    setUser(user);
    return user;
  }, []);

  const logout = useCallback(() => {
    tokenStore.clear();
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({
      user,
      // Kept under this name so the existing seller dashboard keeps working
      seller: user,
      isAuthenticated: Boolean(user),
      isSeller: user?.role === "seller",
      isLoading,
      login,
      register,
      logout,
    }),
    [user, isLoading, login, register, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used inside an AuthProvider");
  }
  return context;
}