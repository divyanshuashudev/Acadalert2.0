import React from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { MessageSquareHeart } from 'lucide-react';
import { HeroBanner, KpiCard, PALETTE, RiskPill } from '../../components/ThemeComponents';
import { ACADALERT_ASSETS } from '../../components/AcadAlertBrand';
import type { AuthSession, StudentOverallSummary, StudentSubjectSummary } from '../../types';

export function MyDashboard({
  auth,
  overallData,
  subjectData,
  onOpenMentor,
}: {
  auth: AuthSession;
  overallData: StudentOverallSummary[];
  subjectData: StudentSubjectSummary[];
  onOpenMentor?: () => void;
}) {
  const profile = auth.profile;
  const row = overallData[0];

  if (!row) {
    return (
      <div>
        <HeroBanner
          eyebrow={`STUDENT PORTAL • ROLL ${profile.institutional_id} • ROLE ISOLATED`}
          title={`Welcome back, ${profile.full_name}`}
          subtitle={`${profile.department} • Semester ${profile.semester} • Only your personal records are visible.`}
        />
        <div className="glass-panel text-slate-300">
          Your attendance and internal marks have not been published yet.
        </div>
      </div>
    );
  }

  const tier = row.risk_tier || 'Low';
  const probStr = `${Math.round(row.risk_probability * 100)}%`;
  const att = row.overall_attendance_pct || 0;
  const mks = row.overall_marks_avg_pct || 0;
  const flagged = row.low_attendance_subjects + row.below_pass_subjects;
  const factors = row.top_factors || [];

  return (
    <div className="space-y-6">
      <HeroBanner
        eyebrow={`STUDENT PORTAL • ROLL ${profile.institutional_id} • ROLE ISOLATED`}
        title={`Welcome back, ${profile.full_name}`}
        subtitle={`${profile.department} • Semester ${profile.semester} • Only your personal records are visible via role-based isolation.`}
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          label="My Attendance"
          value={`${att.toFixed(1)}%`}
          subtext="Min required: 75%"
          accent={att < 75 ? PALETTE.coral : PALETTE.cyan}
        />
        <KpiCard
          label="My Internal Avg"
          value={`${mks.toFixed(1)}%`}
          subtext="Pass benchmark: 40%"
          accent={PALETTE.violet}
        />
        <KpiCard
          label="Active Alerts"
          value={String(flagged)}
          subtext="Subjects needing focus"
          accent={flagged ? PALETTE.amber : PALETTE.emerald}
        />
        <KpiCard
          label="AI Risk Standing"
          value={tier}
          subtext={`Predicted probability: ${probStr}`}
          accent={tier === 'High' ? PALETTE.coral : PALETTE.cyan}
        />
      </div>

      {/* Colorful Cartoon Mentor Mascot & Subject Recovery Card */}
      <div
        className="rounded-2xl p-[1.5px]"
        style={{
          background:
            'linear-gradient(135deg, rgba(34,211,238,0.45), rgba(167,139,250,0.4), rgba(245,158,11,0.45))',
        }}
      >
        <div className="glass-panel rounded-[14px] grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
          <div className="lg:col-span-4 flex flex-col sm:flex-row lg:flex-col items-center sm:items-start lg:items-center gap-4 text-center sm:text-left lg:text-center">
            <div
              className="w-28 h-28 rounded-2xl p-[2px] shrink-0 shadow-lg"
              style={{
                background:
                  'linear-gradient(135deg, #22D3EE 0%, #10B981 35%, #F59E0B 70%, #F43F5E 100%)',
              }}
            >
              <img
                src={ACADALERT_ASSETS.mentorMascot}
                alt="AcadAlert Professor Owl Mascot"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover rounded-[14px] bg-[#0F172A]"
              />
            </div>
            <div className="space-y-2">
              <div className="text-xs font-mono-code uppercase tracking-wider text-[#F59E0B]">
                AcadAlert Study Buddy
              </div>
              <h3 className="text-base font-bold text-white">
                {flagged > 0
                  ? `Let's tackle ${flagged} subject${flagged > 1 ? 's' : ''} together, ${profile.full_name.split(' ')[0]}!`
                  : `Awesome work, ${profile.full_name.split(' ')[0]}! All subjects are on track.`}
              </h3>
              {onOpenMentor && (
                <button
                  type="button"
                  onClick={onOpenMentor}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold text-slate-950 shadow-md transition-transform hover:-translate-y-0.5 cursor-pointer"
                  style={{
                    background: 'linear-gradient(90deg, #22D3EE 0%, #34D399 55%, #F59E0B 100%)',
                  }}
                >
                  <MessageSquareHeart size={15} />
                  <span>Chat with Mentor Owl</span>
                </button>
              )}
            </div>
          </div>

          <div className="lg:col-span-8 space-y-2.5">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-300 mb-1">
              <span>Subject Attendance vs. 75% Target</span>
              <span className="font-mono-code text-[#22D3EE]">{subjectData.length} Enrolled</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {subjectData.map((s) => {
                const needed =
                  s.total_held > 0 && s.total_attended / s.total_held < 0.75
                    ? Math.max(0, Math.ceil((0.75 * s.total_held - s.total_attended) / 0.25))
                    : 0;
                const barColor =
                  s.attendance_pct < 65
                    ? PALETTE.coral
                    : s.attendance_pct < 75
                    ? PALETTE.amber
                    : PALETTE.emerald;
                return (
                  <div
                    key={s.subject_id}
                    className="rounded-xl bg-[#080D1A] border border-slate-700/60 px-3.5 py-2.5 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-slate-100 truncate">
                        {s.subject_code} · {s.subject_name}
                      </span>
                      <span
                        className="font-mono-code font-bold shrink-0"
                        style={{ color: barColor }}
                      >
                        {s.attendance_pct.toFixed(1)}%
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300 ease-out"
                        style={{
                          width: `${Math.min(100, s.attendance_pct)}%`,
                          backgroundColor: barColor,
                        }}
                      />
                    </div>
                    <div className="text-[11px] font-mono-code text-slate-400">
                      {needed > 0
                        ? `Attend +${needed} class${needed > 1 ? 'es' : ''} to reach 75%`
                        : 'On track above 75% floor'}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      <div className="glass-panel">
        <h3 className="text-base font-bold text-slate-50 mb-3">
          My Subject Performance Overview
        </h3>
        <div className="h-[360px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={subjectData} margin={{ top: 18, right: 24, bottom: 8, left: 0 }}>
              <CartesianGrid stroke="rgba(148,163,184,0.12)" strokeDasharray="3 3" />
              <XAxis dataKey="subject_code" stroke="#94A3B8" tick={{ fill: '#E2E8F0', fontSize: 12 }} />
              <YAxis domain={[0, 108]} stroke="#94A3B8" tick={{ fill: '#94A3B8', fontSize: 12 }} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#090E1C',
                  borderColor: '#334155',
                  borderRadius: '10px',
                  color: '#F8FAFC',
                }}
              />
              <Legend verticalAlign="top" height={34} />
              <ReferenceLine
                y={75}
                stroke={PALETTE.coral}
                strokeDasharray="5 5"
                label={{ value: '75% Attendance Floor', fill: PALETTE.coral, fontSize: 11, position: 'insideTopRight' }}
              />
              <Bar dataKey="attendance_pct" name="Attendance %" fill={PALETTE.cyan} radius={[6, 6, 0, 0]} />
              <Bar dataKey="avg_marks_pct" name="Marks %" fill={PALETTE.violet} radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="glass-panel space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <h3 className="text-lg font-bold text-slate-50">Personalized Risk Insights</h3>
            <RiskPill tier={tier} />
          </div>
          {onOpenMentor && (
            <button
              type="button"
              onClick={onOpenMentor}
              className="btn-primary-glow inline-flex items-center gap-2 text-xs whitespace-nowrap shrink-0"
            >
              <MessageSquareHeart size={15} />
              <span>Ask Academic Mentor</span>
            </button>
          )}
        </div>
        {factors.length > 0 ? (
          <ul className="space-y-2">
            {factors.slice(0, 3).map((f) => {
              const warns = f.contribution > 0;
              return (
                <li
                  key={f.feature}
                  className="flex items-center justify-between gap-3 rounded-lg bg-[#080D1A] border border-white/[0.08] px-3.5 py-2.5 text-sm"
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`w-2.5 h-2.5 rounded-sm ${
                        warns ? 'bg-amber-400' : 'bg-emerald-400'
                      }`}
                    />
                    <span className="font-semibold text-slate-100">{f.label}:</span>
                    <code className="text-xs font-mono-code text-[#22D3EE] bg-[#16223B] px-2 py-0.5 rounded">
                      {f.value ?? 'N/A'}
                    </code>
                  </div>
                  <span className="text-xs text-slate-400">({f.direction})</span>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="rounded-xl bg-emerald-500/15 border border-emerald-500/40 px-4 py-3 text-sm text-emerald-300">
            All metrics look steady. Keep maintaining &gt;75% attendance across subjects.
          </div>
        )}
      </div>
    </div>
  );
}
