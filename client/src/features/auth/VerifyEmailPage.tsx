import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, getApiErrorMessage } from '../../lib/api';

export function VerifyEmailPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') ?? '';
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>(
    token ? 'loading' : 'error'
  );
  const [message, setMessage] = useState(
    token ? 'Verifying your email...' : 'Missing verification token.'
  );

  useEffect(() => {
    if (!token) return;
    api
      .get('/auth/verify-email', { params: { token } })
      .then(() => {
        setStatus('success');
        setMessage('Your email has been verified. You can now sign in.');
      })
      .catch((err: unknown) => {
        setStatus('error');
        setMessage(getApiErrorMessage(err));
      });
  }, [token]);

  return (
    <div className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
      <h1 className="mb-3 text-xl font-bold text-slate-900">Email Verification</h1>
      <p
        className={`mb-6 text-sm ${
          status === 'error' ? 'text-rose-600' : 'text-slate-600'
        }`}
      >
        {message}
      </p>
      <Link
        to="/login"
        className="inline-block rounded-xl bg-[#BAE7E0] px-5 py-2.5 text-sm font-semibold text-[#0F2E2A] hover:bg-[#a3ded5]"
      >
        Go to Sign In
      </Link>
    </div>
  );
}
