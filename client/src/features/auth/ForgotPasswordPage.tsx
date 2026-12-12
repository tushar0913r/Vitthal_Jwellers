import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Input } from '../../components/ui/Input';
import { useToastStore } from '../../components/ui/Toast';
import { api, getApiErrorMessage } from '../../lib/api';

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const pushToast = useToastStore((s) => s.push);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      await api.post('/auth/forgot-password', { email });
      setSent(true);
      pushToast('Reset instructions sent if account exists.', 'info');
    } catch (err) {
      pushToast(getApiErrorMessage(err), 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-md rounded-2xl border border-[#BAE7E0] bg-white p-8 shadow-sm">
      <h1 className="mb-2 text-2xl font-bold text-[#0F2E2A]">Reset password</h1>
      {sent ? (
        <div className="space-y-4">
          <p className="text-sm text-slate-600">
            If an account matches <strong>{email}</strong>, a 15-minute reset link has
            been sent.
          </p>
          <Link
            to="/login"
            className="inline-block text-sm font-semibold text-[#0F2E2A] underline"
          >
            Back to Sign In
          </Link>
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            void handleSubmit(e);
          }}
          className="space-y-4"
        >
          <Input
            label="Email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full rounded-xl bg-[#BAE7E0] py-3 text-sm font-semibold text-[#0F2E2A] hover:bg-[#a3ded5] disabled:opacity-60"
          >
            {isSubmitting ? 'Sending...' : 'Send Reset Link'}
          </button>
        </form>
      )}
    </div>
  );
}
