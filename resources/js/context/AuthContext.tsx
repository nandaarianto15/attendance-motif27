import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import api from '@/lib/api';
import { User } from '@/types';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: (updated: User) => void;
  hasPermission: (permission: string) => boolean;
  hasRole: (...roles: string[]) => boolean;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(() => {
    const token = localStorage.getItem('roadshow_token');
    const cached = localStorage.getItem('roadshow_user');
    if (token && cached) {
      try {
        return JSON.parse(cached) as User;
      } catch {
        return null;
      }
    }
    return null;
  });
  const [loading, setLoading] = useState<boolean>(() => {
    const token = localStorage.getItem('roadshow_token');
    const cached = localStorage.getItem('roadshow_user');
    return Boolean(token && !cached);
  });

  const fetchMe = useCallback(async () => {
    const token = localStorage.getItem('roadshow_token');
    if (!token) {
      localStorage.removeItem('roadshow_user');
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const res = await api.get('/auth/me');
      setUser(res.data.user);
      localStorage.setItem('roadshow_user', JSON.stringify(res.data.user));
    } catch (err: any) {
      if (err?.response?.status === 401) {
        localStorage.removeItem('roadshow_token');
        localStorage.removeItem('roadshow_user');
        setUser(null);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchMe();
  }, [fetchMe]);

  const login = async (email: string, password: string) => {
    const res = await api.post('/auth/login', { email, password });
    localStorage.setItem('roadshow_token', res.data.token);
    localStorage.setItem('roadshow_user', JSON.stringify(res.data.user));
    setUser(res.data.user);
  };

  const logout = async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // ignore
    }
    localStorage.removeItem('roadshow_token');
    localStorage.removeItem('roadshow_user');
    setUser(null);
  };

  const hasPermission = useCallback(
    (permission: string) => {
      if (!user) return false;
      if (user.role?.name === 'super_admin') return true;
      return user.permissions?.includes(permission) ?? false;
    },
    [user]
  );

  const hasRole = useCallback(
    (...roles: string[]) => {
      if (!user?.role) return false;
      return roles.includes(user.role.name);
    },
    [user]
  );

  const refreshUser = useCallback((updated: User) => {
    setUser(updated);
    localStorage.setItem('roadshow_user', JSON.stringify(updated));
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, refreshUser, hasPermission, hasRole }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
};
