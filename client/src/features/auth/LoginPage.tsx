import { useQueryClient } from '@tanstack/react-query';
import { Shield, User as UserIcon } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { z } from 'zod';
import { Input } from '../../components/ui/Input';
import { useToastStore } from '../../components/ui/Toast';
import { api, getApiErrorMessage } from '../../lib/api';
import type { ApiSuccess, User } from '../../lib/types';
import { useCartStore } from '../cart/cartStore';
import { CART_QUERY_KEY } from '../cart/useCart';
import { useAuthStore } from './authStore';

const loginFormSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

export function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [searchParams] = useSearchParams();
  const redirect = searchParams.get('redirect') || '/';
  const navigate = useNavigate();
  const setSession = useAuthStore((s) => s.setSession);
  const mergeIntoServerCart = useCartStore((s) => s.mergeIntoServerCart);
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.push);

  const performLogin = async (creds: { email: string; password: string }) => {
    setIsSubmitting(true);
    try {
      const res = await api.post<ApiSuccess<{ accessToken: string; user: User }>>(
        '/auth/login',
        creds
      );
      const { accessToken, user } = res.data.data;
      setSession(accessToken, user);

      const mergedCart = await mergeIntoServerCart();
      if (mergedCart) {
        queryClient.setQueryData(CART_QUERY_KEY, mergedCart);
      } else {
        await queryClient.invalidateQueries({ queryKey: CART_QUERY_KEY });
      }

      pushToast(`Welcome back, ${user.name}!`, 'success');
      void navigate(user.role === 'admin' && redirect === '/' ? '/admin' : redirect, {
        replace: true,
      });
    } catch (err) {
      pushToast(getApiErrorMessage(err), 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const parsed = loginFormSchema.safeParse({ email, password });
    if (!parsed.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? 'form');
        nextErrors[key] = issue.message;
      }
      setErrors(nextErrors);
      return;
    }
    setErrors({});
    await performLogin(parsed.data);
  };

  return (
    <div className="mx-auto max-w-md rounded-2xl border border-[#BAE7E0] bg-white p-8 shadow-sm">
      <h1 className="mb-1 text-2xl font-bold text-[#0F2E2A]">Sign in</h1>
      <p className="mb-6 text-sm text-slate-500">
        Access your Vitthal Jwellers orders, wishlist, and saved addresses.
      </p>

      <div className="mb-6 grid grid-cols-2 gap-3">
        <button
          type="button"
          disabled={isSubmitting}
          onClick={() => {
            void performLogin({
              email: 'customer@demo.com',
              password: 'DemoPass123!',
            });
          }}
          className="flex items-center justify-center gap-2 rounded-xl border border-[#BAE7E0] bg-[#E8F6F4] px-3 py-2.5 text-xs font-semibold text-[#0F2E2A] transition hover:bg-[#BAE7E0] disabled:opacity-50"
        >
          <UserIcon className="h-4 w-4" />
          Demo Customer
        </button>
        <button
          type="button"
          disabled={isSubmitting}
          onClick={() => {
            void performLogin({
              email: 'admin@demo.com',
              password: 'AdminPass123!',
            });
          }}
          className="flex items-center justify-center gap-2 rounded-xl border border-[#BAE7E0] bg-[#BAE7E0] px-3 py-2.5 text-xs font-semibold text-[#0F2E2A] transition hover:bg-[#a3ded5] disabled:opacity-50"
        >
          <Shield className="h-4 w-4" />
          Demo Admin
        </button>
      </div>

      <form
        onSubmit={(e) => {
          void handleSubmit(e);
        }}
        className="space-y-4"
      >
        <Input
          label="Email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={errors.email}
          autoComplete="email"
        />
        <Input
          label="Password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={errors.password}
          autoComplete="current-password"
        />
        <div className="flex justify-end">
          <Link
            to="/forgot-password"
            className="text-xs font-semibold text-[#0F2E2A] hover:underline"
          >
            Forgot password?
          </Link>
        </div>
        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full rounded-xl bg-[#BAE7E0] py-3 text-sm font-semibold text-[#0F2E2A] transition hover:bg-[#a3ded5] disabled:opacity-60"
        >
          {isSubmitting ? 'Signing in...' : 'Sign In'}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-slate-600">
        New here?{' '}
        <Link to="/register" className="font-semibold text-[#0F2E2A] underline">
          Create an account
        </Link>
      </p>
    </div>
  );
}
