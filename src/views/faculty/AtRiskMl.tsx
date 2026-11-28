import React, { useEffect, useMemo, useState } from 'react';
import { HeroBanner, PALETTE, RiskPill } from '../../components/ThemeComponents';
import { rescoreCohort, simulateMlRisk } from '../../lib/api';
import type { MlSimulationResult, StudentOverallSummary } from '../../types';

function RiskGauge({ probability, tier }: { probability: number; tier: 'High' | 'Medium' | 'Low' }) {
  const pct = Math.max(0, Math.min(100, Math.round(probability * 1000) / 10));
  const color = tier === 'High' ? PALETTE.coral : tier === 'Medium' ? PALETTE.amber : PALETTE.cyan;

  // Semi-circle gauge arc (180 degrees)
  const r = 88;
  const cx = 120;
  const cy = 110;
  const circumference = Math.PI * r;
  const dashOffset = circumference * (1 - pct / 100);

  return (
    <div className="flex flex-col items-center py-2">
      <div className="text-sm font-semibold text-slate-200 mb-2">
        Predicted At-Risk Probability ({tier} Tier)
      </div>
      <svg width="240" height="135" viewBox="0 0 240 135">
        {/* Background zone segments */}
        <path
          d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
          fill="none"
          stroke="rgba(148,163,184,0.16)"
          strokeWidth="18"
          strokeLinecap="round"
        />
        {/* Active probability arc */}
        <path
          d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
          fill="none"
          stroke={color}
          strokeWidth="18"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          style={{ transition: 'stroke-dashoffset 0.25s ease, stroke 0.25s ease' }}
        />
        <text
          x={cx}
          y={cy - 10}
          textAnchor="middle"
          fill="#F8FAFC"
          className="font-mono-code"
          fontSize="34"
          fontWeight="700"
        >
          {pct.toFixed(1)}%
        </text>
        <text x={cx - r} y={cy + 18} textAnchor="middle" fill="#64748B" fontSize="11">
          0%
        </text>
        <text x={cx} y={cy - r - 8} textAnchor="middle" fill="#64748B" fontSize="11">
          50%
        </text>
        <text x={cx + r} y={cy + 18} textAnchor="middle" fill="#64748B" fontSize="11">
          100%
        </text>
      </svg>
    </div>
  );
}

export function AtRiskMl({
  overallData,
  onDataUpdated,
}: {
  overallData: StudentOverallSummary[];
  onDataUpdated: () => Promise<void>;
}) {
  const sortedStudents = useMemo(
    () => [...overallData].sort((a, b) => b.risk_probability - a.risk_probability),
    [overallData],
  );

  const [selectedRoll, setSelectedRoll] = useState<string>('');
  const activeStudent = useMemo(
    () =>
      sortedStudents.find((s) => s.institutional_id === selectedRoll) ||
      sortedStudents[0],
    [sortedStudents, selectedRoll],
  );

  const [simAtt, setSimAtt] = useState<number>(70);
  const [simMinAtt, setSimMinAtt] = useState<number>(60);
  const [simMarks, setSimMarks] = useState<number>(50);
  const [simTrend, setSimTrend] = useState<number>(0);

  const [simResult, setSimResult] = useState<MlSimulationResult | null>(null);
  const [rescoring, setRescoring] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Sync sliders when selected student changes
  useEffect(() => {
    if (!activeStudent) return;
    setSimAtt(activeStudent.overall_attendance_pct ?? 70);
    setSimMinAtt(activeStudent.min_subject_attendance_pct ?? 60);
    setSimMarks(activeStudent.overall_marks_avg_pct ?? 50);
    setSimTrend(activeStudent.attendance_trend_delta ?? 0);
  }, [activeStudent?.institutional_id]);

  // Live simulation call when sliders adjust
  useEffect(() => {
    if (!activeStudent) return;
    let cancelled = false;
    simulateMlRisk({
      overall_attendance_pct: simAtt,
      min_subject_attendance_pct: simMinAtt,
      attendance_trend_delta: simTrend,
      overall_marks_avg_pct: simMarks,
      marks_trend_delta: activeStudent.marks_trend_delta ?? 0,
      marks_std_dev: activeStudent.marks_std_dev ?? 0,
      total_missing_assessments: activeStudent.total_missing_assessments ?? 0,
    })
      .then((res) => {
        if (!cancelled) setSimResult(res);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [activeStudent, simAtt, simMinAtt, simMarks, simTrend]);

  async function handleRescore() {
    setRescoring(true);
    setStatusMsg(null);
    try {
      const res = await rescoreCohort();
      await onDataUpdated();
      setStatusMsg(`Updated ML risk predictions for ${res.count} students.`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Failed to re-score cohort.');
    } finally {
      setRescoring(false);
    }
  }

  if (!activeStudent) {
    return (
      <div>
        <HeroBanner
          eyebrow="EXPLAINABLE ML ENGINE • LOGISTIC REGRESSION"
          title="At-Risk Student Predictor & Recovery Simulator"
          subtitle="Standardized Logistic Regression scores each student using attendance, marks momentum, and missing assessments—with exact per-feature attribution."
        />
        <div className="glass-panel text-slate-300">No students found.</div>
      </div>
    );
  }

  const displayedProb = simResult?.probability ?? activeStudent.risk_probability;
  const displayedTier = simResult?.tier ?? activeStudent.risk_tier;
  const displayedDrivers = simResult?.drivers ?? activeStudent.top_factors;

  return (
    <div className="space-y-6">
      <HeroBanner
        eyebrow="EXPLAINABLE ML ENGINE • LOGISTIC REGRESSION"
        title="At-Risk Student Predictor & Recovery Simulator"
        subtitle="Standardized Logistic Regression scores each student using attendance, marks momentum, and missing assessments—with exact per-feature attribution."
      />

      <div className="glass-panel flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <button
          type="button"
          onClick={handleRescore}
          disabled={rescoring}
          className="btn-primary-glow text-sm"
        >
          {rescoring ? 'Re-Scoring Cohort...' : 'Re-Score Entire Cohort & Save to DB'}
        </button>
        <div className="text-xs text-slate-400">
          Model uses standardized Logistic Regression with median imputation and per-feature log-odds attribution.
        </div>
      </div>

      {statusMsg && (
        <div className="rounded-xl bg-emerald-500/15 border border-emerald-500/40 px-4 py-2.5 text-sm text-emerald-300">
          {statusMsg}
        </div>
      )}

      <div className="glass-panel space-y-5">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <h3 className="text-lg font-bold text-slate-50">
            Individual Student Explainability &amp; What-If Recovery Simulator
          </h3>
          <div className="w-full md:w-96">
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
              Select Student to Inspect
            </label>
            <select
              value={activeStudent.institutional_id}
              onChange={(e) => setSelectedRoll(e.target.value)}
              className="w-full rounded-xl bg-slate-900/90 border border-slate-700/80 px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-[#00F5D4]"
            >
              {sortedStudents.map((s) => (
                <option key={s.student_id} value={s.institutional_id}>
                  {s.institutional_id} — {s.full_name} ({s.risk_tier} Risk)
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 space-y-4 rounded-2xl bg-slate-900/55 border border-slate-800 p-5">
            <h4 className="text-base font-bold text-slate-100">Simulate Academic Recovery</h4>

            <div>
              <div className="flex justify-between text-xs text-slate-300 mb-1.5">
                <span>Projected Overall Attendance (%)</span>
                <span className="font-mono-code text-[#00F5D4]">{simAtt.toFixed(1)}%</span>
              </div>
              <input
                type="range"
                min={30}
                max={100}
                step={0.5}
                value={simAtt}
                onChange={(e) => setSimAtt(Number(e.target.value))}
                className="w-full cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs text-slate-300 mb-1.5">
                <span>Lowest Subject Attendance (%)</span>
                <span className="font-mono-code text-[#38BDF8]">{simMinAtt.toFixed(1)}%</span>
              </div>
              <input
                type="range"
                min={20}
                max={100}
                step={0.5}
                value={simMinAtt}
                onChange={(e) => setSimMinAtt(Number(e.target.value))}
                className="w-full cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs text-slate-300 mb-1.5">
                <span>Projected Internal Marks Average (%)</span>
                <span className="font-mono-code text-[#8B5CF6]">{simMarks.toFixed(1)}%</span>
              </div>
              <input
                type="range"
                min={10}
                max={100}
                step={0.5}
                value={simMarks}
                onChange={(e) => setSimMarks(Number(e.target.value))}
                className="w-full cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs text-slate-300 mb-1.5">
                <span>Recent Attendance Trend Delta (%)</span>
                <span className="font-mono-code text-[#F59E0B]">{simTrend.toFixed(1)}%</span>
              </div>
              <input
                type="range"
                min={-35}
                max={35}
                step={1}
                value={simTrend}
                onChange={(e) => setSimTrend(Number(e.target.value))}
                className="w-full cursor-pointer"
              />
            </div>
          </div>

          <div className="lg:col-span-7 space-y-4 rounded-2xl bg-slate-900/55 border border-slate-800 p-5">
            <RiskGauge probability={displayedProb} tier={displayedTier} />

            <div className="flex items-center gap-2 pt-2 border-t border-slate-800">
              <span className="text-sm font-semibold text-slate-300">Standing:</span>
              <RiskPill tier={displayedTier} />
            </div>

            <div>
              <div className="text-sm font-semibold text-slate-200 mb-2">
                Top Contributing Factors (Log-Odds Attribution):
              </div>
              <ul className="space-y-2">
                {displayedDrivers.map((d) => {
                  const increases = d.contribution > 0;
                  return (
                    <li
                      key={d.feature}
                      className="flex items-center justify-between gap-3 rounded-xl bg-slate-950/60 border border-slate-800 px-3.5 py-2.5 text-sm"
                    >
                      <div className="flex items-center gap-2.5">
                        <span
                          className={`w-2.5 h-2.5 rounded-full ${
                            increases ? 'bg-rose-500' : 'bg-emerald-400'
                          }`}
                        />
                        <span className="font-medium text-slate-100">{d.label}</span>
                        <code className="text-xs font-mono-code text-[#00F5D4] bg-slate-900 px-2 py-0.5 rounded">
                          {d.value ?? 'N/A'}
                        </code>
                      </div>
                      <div className="text-xs font-mono-code text-slate-300">
                        {d.contribution >= 0 ? `+${d.contribution.toFixed(2)}` : d.contribution.toFixed(2)}{' '}
                        <span className="text-slate-400">({d.direction})</span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
