import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import type { AuthResponse, UserDto } from "@buntu-commons/contracts";
import { post, setAccessToken } from "../lib/api";

const Auth = createContext<{
  user: UserDto | null;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  logout: () => void;
}>({
  user: null,
  login: async () => {},
  register: async () => {},
  logout: () => {},
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserDto | null>(null);

  const logout = useCallback(() => {
    setAccessToken("");
    setUser(null);
  }, []);

  useEffect(() => {
    window.addEventListener("auth-expired", logout);
    return () => window.removeEventListener("auth-expired", logout);
  }, [logout]);

  async function login(email: string, password: string) {
    const response = await post<AuthResponse>("/auth/login", {
      email: email.trim(),
      password,
    });
    if (!response.user) {
      throw new Error(
        "Authentication is not available: the team API did not return account details.",
      );
    }
    setAccessToken(response.accessToken);
    setUser(response.user);
  }

  async function register(name: string, email: string, password: string) {
    const response = await post<AuthResponse>("/auth/register", {
      name: name.trim(),
      email: email.trim(),
      password,
    });
    if (!response.user) {
      throw new Error(
        "Registration is not available: the team API did not return account details.",
      );
    }
    setAccessToken(response.accessToken);
    setUser(response.user);
  }

  return (
    <Auth.Provider value={{ user, login, register, logout }}>
      {children}
    </Auth.Provider>
  );
}

export const useAuth = () => useContext(Auth);
