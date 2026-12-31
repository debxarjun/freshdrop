import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { User } from '../types';
import { api, saveToken } from '../lib/api';

type AuthContextValue = {
  user: User | null;
  ready: boolean;
  signIn: (identity: string, password: string) => Promise<void>;
  register: (input: { name: string; email: string; phone?: string; password: string }) => Promise<void>;
  sendOtp: (phone: string) => Promise<{ developmentCode?: string; message: string }>;
  verifyOtp: (phone: string, code: string, name?: string) => Promise<void>;
  signOut: () => Promise<void>;
};
const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!localStorage.getItem('freshdrop-token')) { setReady(true); return; }
    api<{ user: User }>('/auth/me').then(({ user: current }) => setUser(current)).catch(() => saveToken(null)).finally(() => setReady(true));
  }, []);

  async function acceptSession(result: { accessToken: string; user: User }) {
    saveToken(result.accessToken);
    setUser(result.user);
  }
  const value = useMemo<AuthContextValue>(() => ({
    user,
    ready,
    async signIn(identity, password) {
      const isEmail = identity.includes('@');
      const result = await api<{ accessToken: string; user: User }>('/auth/login', { method: 'POST', body: JSON.stringify({ [isEmail ? 'email' : 'phone']: identity, password }) });
      await acceptSession(result);
    },
    async register(input) {
      const result = await api<{ accessToken: string; user: User }>('/auth/register', { method: 'POST', body: JSON.stringify(input) });
      await acceptSession(result);
    },
    async sendOtp(phone) {
      return api<{ message: string; developmentCode?: string }>('/auth/otp/send', { method: 'POST', body: JSON.stringify({ phone }) });
    },
    async verifyOtp(phone, code, name) {
      const result = await api<{ accessToken: string; user: User }>('/auth/otp/verify', { method: 'POST', body: JSON.stringify({ phone, code, name }) });
      await acceptSession(result);
    },
    async signOut() {
      await api('/auth/logout', { method: 'POST' }).catch(() => undefined);
      saveToken(null);
      setUser(null);
    },
  }), [user, ready]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used within AuthProvider');
  return value;
}
