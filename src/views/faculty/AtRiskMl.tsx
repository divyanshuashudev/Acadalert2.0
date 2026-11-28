import React, { useEffect, useMemo, useState } from 'react';
import { HeroBanner, RiskPill } from '../../components/ThemeComponents';
import { ACADALERT_ASSETS } from '../../components/AcadAlertBrand';
import { rescoreCohort, simulateMlRisk } from '../../lib/api';
import type { MlSimulationResult, StudentOverallSummary } from '../../types';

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
              className="w-full rounded-lg bg-[#080D1A] border border-white/12 px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-[#22D3EE]"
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
          <div className="lg:col-span-5 space-y-4 rounded-xl bg-[#0B0E14] border border-white/[0.08] p-5">
            <h4 className="text-base font-bold text-slate-100">Simulate Academic Recovery</h4>

            <div>
              <div className="flex justify-between text-xs text-slate-300 mb-1.5">
                <span>Projected Overall Attendance (%)</span>
                <span className="font-mono-code text-[#22D3EE]">{simAtt.toFixed(1)}%</span>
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
                <span className="font-mono-code text-[#A78BFA]">{simMarks.toFixed(1)}%</span>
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

          <div className="lg:col-span-7 space-y-4 rounded-xl bg-[#0F172A] border border-white/[0.08] p-5">
            {/* Multi-Color Cartoon Recovery Impact & Probability Meter */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center rounded-xl bg-[#080D1A] border border-slate-700/50 p-4">
              <div className="sm:col-span-5">
                <div
                  className="rounded-xl p-[2px]"
                  style={{
                    background:
                      'linear-gradient(135deg, #10B981 0%, #22D3EE 38%, #F59E0B 72%, #F43F5E 100%)',
                  }}
                >
                  <img
                    src={ACADALERT_ASSETS.alertCharacters}
                    alt="AcadAlert cartoon student and cheering alert bell character"
                    referrerPolicy="no-referrer"
                    className="w-full h-36 object-cover rounded-[10px] bg-[#0F172A]"
                  />
                </div>
              </div>

              <div className="sm:col-span-7 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-mono-code uppercase tracking-wider text-[#22D3EE]">
                      Simulated Risk Score
                    </div>
                    <div className="text-3xl font-extrabold font-mono-code tabular-nums text-white mt-0.5">
                      {(displayedProb * 100).toFixed(1)}%
                    </div>
                  </div>
                  <RiskPill tier={displayedTier} />
                </div>

                {/* Smooth Multi-Color Spectrum Gauge */}
                <div className="space-y-1.5">
                  <div className="relative h-3.5 rounded-full overflow-hidden bg-slate-800 border border-slate-700/60">
                    <div
                      className="absolute inset-0"
                      style={{
                        background:
                          'linear-gradient(90deg, #10B981 0%, #22D3EE 32%, #F59E0B 66%, #F43F5E 100%)',
                      }}
                    />
                    <div
                      className="absolute top-0 bottom-0 w-1.5 bg-white shadow-[0_0_8px_#fff] rounded-full transition-all duration-300 ease-out"
                      style={{
                        left: `calc(${Math.min(97, Math.max(3, displayedProb * 100))}% - 3px)`,
                      }}
                    />
                  </div>
                  <div className="flex justify-between text-[10px] font-mono-code text-slate-400">
                    <span className="text-[#34D399]">0% Safe</span>
                    <span className="text-[#FBBF24]">50% Watch</span>
                    <span className="text-[#FB7185]">100% High Risk</span>
                  </div>
                </div>

                <p className="text-xs text-slate-300 leading-relaxed">
                  {displayedTier === 'Low'
                    ? 'Great! At these recovery targets, the student moves safely into the Low Risk zone.'
                    : displayedTier === 'Medium'
                    ? 'Getting closer! Boost attendance above 75% or raise internal marks to reach Low Risk.'
                    : 'Immediate attention recommended — try dragging attendance and marks sliders upward to plan recovery.'}
                </p>
              </div>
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
                      className="flex items-center justify-between gap-3 rounded-lg bg-[#080D1A] border border-white/[0.08] px-3.5 py-2.5 text-sm"
                    >
                      <div className="flex items-center gap-2.5">
                        <span
                          className={`w-2.5 h-2.5 rounded-sm ${
                            increases ? 'bg-rose-500' : 'bg-emerald-400'
                          }`}
                        />
                        <span className="font-medium text-slate-100">{d.label}</span>
                        <code className="text-xs font-mono-code text-[#22D3EE] bg-[#16223B] px-2 py-0.5 rounded">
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
