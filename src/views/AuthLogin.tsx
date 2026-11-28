import React, { useState } from 'react';
import { BellRing, FileSpreadsheet, GraduationCap, MessageSquareHeart } from 'lucide-react';
import { ACADALERT_ASSETS, AcadAlertLogo } from '../components/AcadAlertBrand';
import { login } from '../lib/api';
import type { AuthSession } from '../types';

const FEATURE_CARDS = [
  {
    title: 'Instant Parent Alerts',
    desc: 'One-click PDF reports & warning dispatch when students fall below threshold.',
    accent: '#F43F5E',
    bg: 'rgba(244, 63, 94, 0.12)',
    icon: <BellRing size={18} className="text-[#FB7185]" />,
  },
  {
    title: 'AI Study Mentor',
    desc: 'Friendly academic mascot & live recovery plans tailored to each student.',
    accent: '#22D3EE',
    bg: 'rgba(34, 211, 238, 0.12)',
    icon: <MessageSquareHeart size={18} className="text-[#22D3EE]" />,
  },
  {
    title: 'Live Sheets Sync',
    desc: 'Two-way Google Sheets roster import with real-time risk rescoring.',
    accent: '#10B981',
    bg: 'rgba(16, 185, 129, 0.12)',
    icon: <FileSpreadsheet size={18} className="text-[#34D399]" />,
  },
  {
    title: 'Subject Recovery',
    desc: 'Exact class counts & what-if mark simulators to keep everyone on track.',
    accent: '#F59E0B',
    bg: 'rgba(245, 158, 11, 0.12)',
    icon: <GraduationCap size={18} className="text-[#FBBF24]" />,
  },
];

export function AuthLogin({ onLogin }: { onLogin: (session: AuthSession) => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [heroImgFailed, setHeroImgFailed] = useState(false);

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
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-[#070B14]">
      {/* Left Multi-Color Cartoon Showcase & AcadAlert Brand Lockup */}
      <div
        className="lg:col-span-7 relative flex flex-col justify-between border-b lg:border-b-0 lg:border-r border-slate-700/40 p-6 sm:p-10 overflow-hidden"
        style={{
          background:
            'radial-gradient(circle at 12% 10%, rgba(34,211,238,0.16), transparent 44%), radial-gradient(circle at 88% 18%, rgba(245,158,11,0.15), transparent 42%), radial-gradient(circle at 50% 95%, rgba(244,63,94,0.12), transparent 46%), #080D1A',
        }}
      >
        <div className="relative z-10 space-y-6 max-w-2xl mx-auto w-full my-auto page-enter">
          {/* Custom AcadAlert Logo replacing bold headline text */}
          <div className="space-y-3">
            <AcadAlertLogo size="lg" showTagline />
            <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-xl">
              Track class attendance, spot academic risk early, send instant parent PDF alerts, and guide every student with your friendly AI study mentor.
            </p>
          </div>

          {/* Centerpiece Cartoon Character Scene */}
          <div
            className="rounded-2xl p-[2px] shadow-2xl"
            style={{
              background:
                'linear-gradient(135deg, #22D3EE 0%, #A78BFA 34%, #F43F5E 68%, #F59E0B 100%)',
            }}
          >
            <div className="rounded-[14px] overflow-hidden bg-[#0F172A]">
              {!heroImgFailed ? (
                <img
                  src={ACADALERT_ASSETS.heroCharacters}
                  alt="AcadAlert cartoon students and owl mascot collaborating around charts and alert bells"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgFailed(true)}
                  className="w-full h-56 sm:h-72 object-cover transition-transform duration-300 hover:scale-[1.015]"
                />
              ) : (
                <div className="h-56 sm:h-72 flex flex-col items-center justify-center p-6 text-center bg-gradient-to-br from-[#16223B] via-[#1E1B4B] to-[#0F172A]">
                  <AcadAlertLogo size="lg" />
                  <p className="text-sm text-slate-300 mt-3">
                    Bright multi-color student insights &amp; parent alert hub
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Colorful 4-Card Highlight Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {FEATURE_CARDS.map((card) => (
              <div
                key={card.title}
                className="rounded-xl p-3.5 border border-slate-700/50 transition-transform duration-150 hover:-translate-y-0.5"
                style={{
                  backgroundColor: card.bg,
                  borderTop: `2px solid ${card.accent}`,
                }}
              >
                <div className="flex items-center gap-2 font-bold text-sm text-white">
                  {card.icon}
                  <span>{card.title}</span>
                </div>
                <p className="text-xs text-slate-300 mt-1 leading-relaxed">{card.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Right Vibrant Sign-In Panel */}
      <div className="lg:col-span-5 flex items-center justify-center px-6 py-10 sm:px-12 bg-[#0B1222]">
        <div className="w-full max-w-md space-y-6 page-enter">
          <div className="space-y-3">
            <AcadAlertLogo size="sm" />
            <div>
              <h2 className="text-2xl font-bold text-white">Portal Sign In</h2>
              <p className="text-xs text-slate-400 mt-1">
                Sign in with your institutional credentials to launch your faculty or student workspace.
              </p>
            </div>
          </div>

          <div
            className="rounded-2xl p-[1.5px]"
            style={{
              background:
                'linear-gradient(135deg, rgba(34,211,238,0.55), rgba(167,139,250,0.45), rgba(245,158,11,0.5))',
            }}
          >
            <div className="glass-panel rounded-[14px]">
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
                    Institutional Email
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="faculty@sw12.edu or stu001@sw12.edu"
                    className="w-full rounded-lg bg-[#080D1A] border border-slate-700/80 px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-[#22D3EE]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
                    Password
                  </label>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-lg bg-[#080D1A] border border-slate-700/80 px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-[#F59E0B]"
                  />
                </div>

                {error && (
                  <div className="rounded-lg bg-rose-500/15 border border-rose-500/40 px-3.5 py-2.5 text-sm text-rose-300">
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 px-4 rounded-xl font-bold text-sm text-slate-950 shadow-lg transition-all hover:brightness-110 hover:-translate-y-0.5 cursor-pointer disabled:opacity-50"
                  style={{
                    background:
                      'linear-gradient(90deg, #22D3EE 0%, #34D399 45%, #F59E0B 100%)',
                  }}
                >
                  {loading ? 'Authenticating & verifying role...' : 'Launch AcadAlert Workspace'}
                </button>
              </form>
            </div>
          </div>

          <div className="rounded-xl bg-[#0F172A] border border-slate-700/45 p-4 space-y-3">
            <div className="text-xs text-slate-300 leading-relaxed">
              Demo Credentials:{' '}
              <code className="text-[#22D3EE] font-mono-code">faculty@sw12.edu</code> /{' '}
              <code className="text-slate-200 font-mono-code">Faculty@1234</code> ·{' '}
              <code className="text-[#F59E0B] font-mono-code">stu001@sw12.edu</code> /{' '}
              <code className="text-slate-200 font-mono-code">Student@1234</code>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setEmail('faculty@sw12.edu');
                  setPassword('Faculty@1234');
                  setError(null);
                }}
                className="px-3 py-2 rounded-lg bg-[#16223B] border border-cyan-400/35 text-xs font-semibold text-cyan-200 hover:border-[#22D3EE] hover:bg-cyan-500/15 transition-colors cursor-pointer"
              >
                Fill Faculty Demo
              </button>
              <button
                type="button"
                onClick={() => {
                  setEmail('stu001@sw12.edu');
                  setPassword('Student@1234');
                  setError(null);
                }}
                className="px-3 py-2 rounded-lg bg-[#16223B] border border-amber-400/35 text-xs font-semibold text-amber-200 hover:border-[#F59E0B] hover:bg-amber-500/15 transition-colors cursor-pointer"
              >
                Fill Student Demo
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
