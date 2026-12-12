import axios, { type AxiosError, type InternalAxiosRequestConfig } from 'axios';
import { useAuthStore } from '../features/auth/authStore';
import type { ApiErrorPayload, ApiSuccess, User } from './types';

const API_BASE_URL = import.meta.env.VITE_API_URL?.trim() || '/api';

export const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

interface RetryableConfig extends InternalAxiosRequestConfig {
  _retry?: boolean;
}

let activeRefreshPromise: Promise<string | null> | null = null;

export async function refreshAccessToken(): Promise<string | null> {
  if (!activeRefreshPromise) {
    activeRefreshPromise = axios
      .post<ApiSuccess<{ accessToken: string; user: User }>>(
        `${API_BASE_URL}/auth/refresh`,
        {},
        { withCredentials: true }
      )
      .then((res) => {
        const { accessToken, user } = res.data.data;
        useAuthStore.getState().setSession(accessToken, user);
        return accessToken;
      })
      .catch(() => {
        useAuthStore.getState().clearSession();
        return null;
      })
      .finally(() => {
        activeRefreshPromise = null;
      });
  }

  return activeRefreshPromise;
}

api.interceptors.request.use((config) => {
  const token = useAuthStore.getState().accessToken;
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError<ApiErrorPayload>) => {
    const originalConfig = error.config as RetryableConfig | undefined;
    const status = error.response?.status;
    const url = originalConfig?.url ?? '';

    const isAuthEndpoint =
      url.includes('/auth/login') ||
      url.includes('/auth/register') ||
      url.includes('/auth/refresh');

    if (status === 401 && originalConfig && !originalConfig._retry && !isAuthEndpoint) {
      originalConfig._retry = true;
      const newToken = await refreshAccessToken();
      if (newToken) {
        originalConfig.headers.Authorization = `Bearer ${newToken}`;
        return api(originalConfig);
      }
    }

    return Promise.reject(error);
  }
);

export function getApiErrorMessage(err: unknown): string {
  if (axios.isAxiosError<ApiErrorPayload>(err)) {
    const apiMsg = err.response?.data?.error?.message;
    if (apiMsg) return apiMsg;
    return err.message;
  }
  if (err instanceof Error) return err.message;
  return 'An unexpected error occurred';
}
