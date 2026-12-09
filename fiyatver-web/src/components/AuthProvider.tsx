'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

export interface ClientAuthUser {
  id: string;
  email: string;
  fullName: string | null;
  role: 'admin' | 'user';
  avatarUrl: string | null;
  createdAt: string;
}

interface AuthContextValue {
  user: ClientAuthUser | null;
  isAdmin: boolean;
  isAuthenticated: boolean;
  clearAuth: () => void;
  refreshAuth: () => Promise<ClientAuthUser | null>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

interface AuthProviderProps {
  initialUser?: ClientAuthUser | null;
  initialIsAdmin?: boolean;
  children: ReactNode;
}

function hasSessionHintCookie(): boolean {
  if (typeof document === 'undefined') return false;
  return document.cookie.split(';').some((part) => part.trim() === 'fv_logged_in=1');
}

export function AuthProvider({
  initialUser = null,
  initialIsAdmin = false,
  children,
}: AuthProviderProps) {
  const [user, setUser] = useState<ClientAuthUser | null>(initialUser);
  const [isAdmin, setIsAdmin] = useState<boolean>(initialIsAdmin);

  const clearAuth = useCallback(() => {
    setUser(null);
    setIsAdmin(false);
    if (typeof document !== 'undefined') {
      document.cookie = 'fv_logged_in=; Max-Age=0; path=/; SameSite=Lax';
    }
  }, []);

  const refreshAuth = useCallback(async (): Promise<ClientAuthUser | null> => {
    try {
      const res = await fetch('/api/auth/me', { cache: 'no-store' });
      const data = (res.ok
        ? await res.json()
        : { authenticated: false, isAdmin: false, user: null }) as {
        authenticated?: boolean;
        isAdmin?: boolean;
        user?: ClientAuthUser | null;
      };

      if (data.authenticated && data.user) {
        setUser(data.user);
        setIsAdmin(Boolean(data.isAdmin));
        return data.user;
      }

      setUser(null);
      setIsAdmin(false);
      return null;
    } catch {
      setUser(null);
      setIsAdmin(false);
      return null;
    }
  }, []);

  useEffect(() => {
    if (!initialUser && hasSessionHintCookie()) {
      void refreshAuth();
    }
  }, [initialUser, refreshAuth]);

  useEffect(() => {
    const onAuthChanged = () => {
      void refreshAuth();
    };
    window.addEventListener('fv-auth-changed', onAuthChanged);
    return () => {
      window.removeEventListener('fv-auth-changed', onAuthChanged);
    };
  }, [refreshAuth]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isAdmin,
      isAuthenticated: Boolean(user),
      clearAuth,
      refreshAuth,
    }),
    [user, isAdmin, clearAuth, refreshAuth]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
