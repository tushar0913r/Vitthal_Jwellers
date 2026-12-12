import { create } from 'zustand';
import type { User } from '../../lib/types';

interface AuthState {
  accessToken: string | null;
  user: User | null;
  isHydrated: boolean;
  setSession: (accessToken: string, user: User) => void;
  setUser: (user: User) => void;
  clearSession: () => void;
  markHydrated: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  accessToken: null,
  user: null,
  isHydrated: false,
  setSession: (accessToken, user) => set({ accessToken, user, isHydrated: true }),
  setUser: (user) => set({ user }),
  clearSession: () => set({ accessToken: null, user: null, isHydrated: true }),
  markHydrated: () => set({ isHydrated: true }),
}));
