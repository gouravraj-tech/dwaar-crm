import { useState } from 'react';
import type { FormEvent } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { useAuth } from './authContext';

type LoginLocationState = { from?: string };

export default function Login() {
  const { session, loading } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const from = (location.state as LoginLocationState | null)?.from || '/';

  if (loading) {
    return (
      <div className="grid min-h-screen place-items-center" role="status" aria-label="Loading">
        <span className="h-8 w-8 animate-spin rounded-full border-2 border-[#C9A961]/30 border-t-[#C9A961]" />
      </div>
    );
  }

  if (session) return <Navigate to="/" replace />;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      if (!supabase) throw new Error('Supabase is not configured');
      const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
      if (signInError) throw signInError;
      navigate(from, { replace: true });
    } catch {
      setError('Incorrect email or password.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="grid min-h-screen place-items-center bg-[#0B0B0F] px-5 py-10 text-[#F4EFE6]">
      <section className="w-full max-w-md rounded-3xl border border-[#C9A961]/20 bg-[#15161B] p-8 shadow-2xl shadow-black/20 sm:p-10">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-5 flex h-12 w-12 items-center justify-center rounded-2xl border border-[#C9A961]/30 bg-[#C9A961]/10 font-display text-2xl text-[#C9A961]">D</div>
          <p className="mb-2 text-xs uppercase tracking-[0.24em] text-[#9A968C]">Dwaar CRM</p>
          <h1 className="font-display text-4xl">Welcome back</h1>
          <p className="mt-2 text-sm text-[#9A968C]">Sign in to continue to your workspace.</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label htmlFor="email" className="mb-2 block text-sm text-[#9A968C]">Email</label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="w-full rounded-xl border border-[#C9A961]/20 bg-[#0B0B0F] px-4 py-3 text-[#F4EFE6] outline-none transition placeholder:text-[#9A968C]/60 focus:border-[#C9A961] focus:ring-2 focus:ring-[#C9A961]/40"
            />
          </div>
          <div>
            <label htmlFor="password" className="mb-2 block text-sm text-[#9A968C]">Password</label>
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="w-full rounded-xl border border-[#C9A961]/20 bg-[#0B0B0F] px-4 py-3 text-[#F4EFE6] outline-none transition placeholder:text-[#9A968C]/60 focus:border-[#C9A961] focus:ring-2 focus:ring-[#C9A961]/40"
            />
          </div>
          {error && <p className="text-sm text-red-300" role="alert">{error}</p>}
          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-[#C9A961] px-4 py-3 font-medium text-[#0B0B0F] transition hover:bg-[#d6b96e] focus:outline-none focus:ring-2 focus:ring-[#F4EFE6] focus:ring-offset-2 focus:ring-offset-[#15161B] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
      </section>
    </main>
  );
}
