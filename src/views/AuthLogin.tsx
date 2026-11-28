import React, { useState } from 'react';
import { HeroBanner } from '../components/ThemeComponents';
import { login } from '../lib/api';
import type { AuthSession } from '../types';

export function AuthLogin({ onLogin }: { onLogin: (session: AuthSession) => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim() || !password) {
      setError('Enter both email and password.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const session = await login(email.trim(), password);
      onLogin(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-xl">
        <HeroBanner
          eyebrow="SW-12 ACADEMIC INTELLIGENCE • ROLE-BASED ACCESS"
          title="Student Attendance & Performance Insights"
          subtitle="Sign in with your institutional credentials. Faculty and Student workspaces load dynamically from verified session claims."
        />

        <div className="glass-panel">
          <h3 className="text-lg font-bold text-slate-50 mb-4">Portal Sign In</h3>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                Institutional Email
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="faculty@sw12.edu or stu001@sw12.edu"
                className="w-full rounded-xl bg-slate-900/80 border border-slate-700/70 px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-[#00F5D4]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                Password
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-xl bg-slate-900/80 border border-slate-700/70 px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-[#00F5D4]"
              />
            </div>

            {error && (
              <div className="rounded-xl bg-rose-500/15 border border-rose-500/40 px-3.5 py-2.5 text-sm text-rose-300">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="btn-primary-glow w-full text-sm"
            >
              {loading ? 'Authenticating & verifying role...' : 'Launch Workspace'}
            </button>
          </form>
        </div>

        <div className="mt-4 text-xs text-slate-400 flex flex-wrap items-center justify-between gap-2 px-1">
          <span>
            Seeded demo credentials:{' '}
            <code className="text-[#00F5D4] font-mono-code">faculty@sw12.edu</code> /{' '}
            <code className="text-slate-300 font-mono-code">Faculty@1234</code> •{' '}
            <code className="text-[#00F5D4] font-mono-code">stu001@sw12.edu</code> /{' '}
            <code className="text-slate-300 font-mono-code">Student@1234</code>
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                setEmail('faculty@sw12.edu');
                setPassword('Faculty@1234');
                setError(null);
              }}
              className="px-2.5 py-1 rounded-lg bg-slate-800/80 border border-slate-700 text-slate-200 hover:border-[#00F5D4]/60 cursor-pointer"
            >
              Fill Faculty
            </button>
            <button
              type="button"
              onClick={() => {
                setEmail('stu001@sw12.edu');
                setPassword('Student@1234');
                setError(null);
              }}
              className="px-2.5 py-1 rounded-lg bg-slate-800/80 border border-slate-700 text-slate-200 hover:border-[#00F5D4]/60 cursor-pointer"
            >
              Fill Student
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
