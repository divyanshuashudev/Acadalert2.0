import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Download, MessageSquareWarning, Pencil, Phone, Send } from 'lucide-react';
import {
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import { HeroBanner, KpiCard, PALETTE, RiskPill } from '../../components/ThemeComponents';
import { ACADALERT_ASSETS } from '../../components/AcadAlertBrand';
import { Cohort3DLandscape } from '../../components/three/Cohort3DLandscape';
import {
  fetchParentAlerts,
  sendParentAlert,
  updateStudentContacts,
} from '../../lib/api';
import {
  downloadPdfFromBase64,
  generateStudentPdfBase64,
} from '../../lib/pdfBuilder';
import type {
  AuthSession,
  ParentAlertLog,
  StudentOverallSummary,
  StudentSubjectSummary,
} from '../../types';

const TIER_COLORS: Record<string, string> = {
  High: PALETTE.coral,
  Medium: PALETTE.amber,
  Low: PALETTE.cyan,
};

function digitsOnly(phone: string): string {
  return phone.replace(/[^0-9]/g, '');
}

export function FacultyOverview({
  auth,
  overallData,
  subjectData,
  onDataUpdated,
}: {
  auth: AuthSession;
  overallData: StudentOverallSummary[];
  subjectData: StudentSubjectSummary[];
  onDataUpdated: () => Promise<void>;
}) {
  const [selDept, setSelDept] = useState('All Departments');
  const [selTier, setSelTier] = useState('All Risk Tiers');
  const [attCutoff, setAttCutoff] = useState(75);
  const [passCutoff, setPassCutoff] = useState(40);

  const [alerts, setAlerts] = useState<ParentAlertLog[]>([]);
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [lastSentAlert, setLastSentAlert] = useState<ParentAlertLog | null>(null);
  const [alertError, setAlertError] = useState<string | null>(null);

  const [editingStudent, setEditingStudent] = useState<StudentOverallSummary | null>(null);
  const [editStudentPhone, setEditStudentPhone] = useState('');
  const [editParentPhone, setEditParentPhone] = useState('');
  const [savingContact, setSavingContact] = useState(false);

  useEffect(() => {
    fetchParentAlerts()
      .then(setAlerts)
      .catch(() => {});
  }, []);

  const departments = useMemo(() => {
    const unique = Array.from(new Set(overallData.map((d) => d.department))).sort();
    return ['All Departments', ...unique];
  }, [overallData]);

  const filtered = useMemo(() => {
    return overallData
      .filter((d) => selDept === 'All Departments' || d.department === selDept)
      .filter((d) => selTier === 'All Risk Tiers' || d.risk_tier === selTier)
      .map((d) => {
        const simLowAtt = d.overall_attendance_pct < attCutoff;
        const simLowMarks = d.overall_marks_avg_pct < passCutoff;
        const needsAttention = simLowAtt || simLowMarks || d.risk_tier === 'High';
        return { ...d, simLowAtt, simLowMarks, needsAttention };
      });
  }, [overallData, selDept, selTier, attCutoff, passCutoff]);

  const avgAtt = filtered.length
    ? filtered.reduce((acc, r) => acc + r.overall_attendance_pct, 0) / filtered.length
    : 0;
  const belowAttCnt = filtered.filter((r) => r.simLowAtt).length;
  const avgMk = filtered.length
    ? filtered.reduce((acc, r) => acc + r.overall_marks_avg_pct, 0) / filtered.length
    : 0;
  const belowMkCnt = filtered.filter((r) => r.simLowMarks).length;
  const highRiskCnt = filtered.filter((r) => r.risk_tier === 'High').length;

  const pieData = useMemo(() => {
    const counts = { High: 0, Medium: 0, Low: 0 };
    for (const r of filtered) {
      counts[r.risk_tier] = (counts[r.risk_tier] || 0) + 1;
    }
    return [
      { name: 'High', value: counts.High },
      { name: 'Medium', value: counts.Medium },
      { name: 'Low', value: counts.Low },
    ];
  }, [filtered]);

  const flagged = useMemo(() => {
    return filtered
      .filter((r) => r.needsAttention)
      .sort(
        (a, b) =>
          b.risk_probability - a.risk_probability ||
          a.overall_attendance_pct - b.overall_attendance_pct,
      );
  }, [filtered]);

  const latestAlertByStudent = useMemo(() => {
    const map = new Map<string, ParentAlertLog>();
    for (const a of alerts) {
      if (!map.has(a.student_id)) map.set(a.student_id, a);
    }
    return map;
  }, [alerts]);

  async function handleSendParentAlert(studentRow: StudentOverallSummary) {
    setSendingId(studentRow.student_id);
    setAlertError(null);
    try {
      const studentSubjs = subjectData.filter(
        (s) => s.student_id === studentRow.student_id,
      );
      const { filename, base64 } = generateStudentPdfBase64(studentRow, studentSubjs);
      const sent = await sendParentAlert({
        student_id: studentRow.student_id,
        att_cutoff: attCutoff,
        pass_cutoff: passCutoff,
        pdf_base64: base64,
        pdf_filename: filename,
      });
      setAlerts((prev) => [sent, ...prev]);
      setLastSentAlert(sent);
    } catch (err) {
      setAlertError(
        err instanceof Error ? err.message : 'Failed to dispatch parent alert.',
      );
    } finally {
      setSendingId(null);
    }
  }

  function openContactEditor(row: StudentOverallSummary) {
    setEditingStudent(row);
    setEditStudentPhone(row.student_phone || '');
    setEditParentPhone(row.parent_phone || '');
  }

  async function handleSaveContacts(e: React.FormEvent) {
    e.preventDefault();
    if (!editingStudent) return;
    setSavingContact(true);
    setAlertError(null);
    try {
      await updateStudentContacts(
        editingStudent.student_id,
        editStudentPhone,
        editParentPhone,
      );
      setEditingStudent(null);
      await onDataUpdated();
    } catch (err) {
      setAlertError(
        err instanceof Error ? err.message : 'Failed to update contact numbers.',
      );
    } finally {
      setSavingContact(false);
    }
  }

  if (overallData.length === 0) {
    return (
      <div>
        <HeroBanner
          eyebrow={`FACULTY COMMAND CENTER • ${auth.profile.full_name.toUpperCase()}`}
          title="Cohort Attendance & Performance Pulse"
          subtitle="Real-time KPIs hydrated from role-protected academic views. Adjust sliders below to simulate intervention thresholds."
        />
        <div className="glass-panel text-slate-300">
          No student records found yet. Upload a CSV/Excel file in Upload &amp; Sheets Sync.
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <HeroBanner
        eyebrow={`FACULTY COMMAND CENTER • ${auth.profile.full_name.toUpperCase()}`}
        title="Cohort Attendance & Performance Pulse"
        subtitle="Real-time KPIs hydrated from role-protected academic views. Adjust sliders below to simulate intervention thresholds and send parent alerts."
      />

      {/* Interactive Filters + What-If Thresholds */}
      <div className="glass-panel grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
            Department
          </label>
          <select
            value={selDept}
            onChange={(e) => setSelDept(e.target.value)}
            className="w-full rounded-lg bg-[#080D1A] border border-white/12 px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-[#22D3EE]"
          >
            {departments.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
            ML Risk Tier
          </label>
          <select
            value={selTier}
            onChange={(e) => setSelTier(e.target.value)}
            className="w-full rounded-lg bg-[#080D1A] border border-white/12 px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-[#22D3EE]"
          >
            {['All Risk Tiers', 'High', 'Medium', 'Low'].map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>

        <div>
          <div className="flex justify-between text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
            <span>Attendance Flag Cutoff</span>
            <span className="font-mono-code text-[#22D3EE]">{attCutoff}%</span>
          </div>
          <input
            type="range"
            min={50}
            max={90}
            step={1}
            value={attCutoff}
            onChange={(e) => setAttCutoff(Number(e.target.value))}
            className="w-full cursor-pointer"
          />
        </div>

        <div>
          <div className="flex justify-between text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
            <span>Pass Mark Cutoff</span>
            <span className="font-mono-code text-[#F59E0B]">{passCutoff}%</span>
          </div>
          <input
            type="range"
            min={25}
            max={65}
            step={1}
            value={passCutoff}
            onChange={(e) => setPassCutoff(Number(e.target.value))}
            className="w-full cursor-pointer"
          />
        </div>
      </div>

      {/* KPI Bento Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          label="Active Students"
          value={String(filtered.length)}
          subtext={selDept}
          accent={PALETTE.cyan}
        />
        <KpiCard
          label="Cohort Attendance"
          value={`${avgAtt.toFixed(1)}%`}
          subtext={`${belowAttCnt} below ${attCutoff}% cutoff`}
          accent={PALETTE.blue}
        />
        <KpiCard
          label="Average Marks"
          value={`${avgMk.toFixed(1)}%`}
          subtext={`${belowMkCnt} below ${passCutoff}% pass`}
          accent={PALETTE.violet}
        />
        <KpiCard
          label="High ML Risk"
          value={String(highRiskCnt)}
          subtext="Priority intervention roster"
          accent={PALETTE.coral}
        />
      </div>

      {/* Interactive 3D Cohort Risk & Threshold Observatory */}
      <Cohort3DLandscape
        students={filtered}
        attCutoff={attCutoff}
        passCutoff={passCutoff}
        sendingId={sendingId}
        onSendParentAlert={handleSendParentAlert}
      />

      {/* Quadrant Scatter + Risk Tier Donut */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-8 glass-panel">
          <h3 className="text-base font-bold text-slate-50 mb-3">
            Attendance vs. Marks Risk Matrix
          </h3>
          <div className="h-[390px]">
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 18, right: 24, bottom: 18, left: 4 }}>
                <CartesianGrid stroke="rgba(148,163,184,0.12)" strokeDasharray="3 3" />
                <XAxis
                  type="number"
                  dataKey="overall_attendance_pct"
                  name="Overall Attendance"
                  domain={[35, 102]}
                  unit="%"
                  stroke="#94A3B8"
                  tick={{ fill: '#94A3B8', fontSize: 12 }}
                />
                <YAxis
                  type="number"
                  dataKey="overall_marks_avg_pct"
                  name="Average Marks"
                  domain={[0, 102]}
                  unit="%"
                  stroke="#94A3B8"
                  tick={{ fill: '#94A3B8', fontSize: 12 }}
                />
                <ZAxis type="number" dataKey="enrolled_subjects" range={[60, 140]} />
                <Tooltip
                  cursor={{ strokeDasharray: '3 3', stroke: '#475569' }}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const item = payload[0].payload as StudentOverallSummary;
                    return (
                      <div className="rounded-xl bg-slate-950/95 border border-slate-700 px-3 py-2 text-xs shadow-xl">
                        <div className="font-bold text-slate-100">
                          {item.full_name} ({item.institutional_id})
                        </div>
                        <div className="text-slate-400">{item.department}</div>
                        <div className="mt-1 text-[#22D3EE]">
                          Attendance: {item.overall_attendance_pct.toFixed(1)}%
                        </div>
                        <div className="text-[#A78BFA]">
                          Marks: {item.overall_marks_avg_pct.toFixed(1)}%
                        </div>
                        <div className="text-slate-200">
                          ML Risk: {(item.risk_probability * 100).toFixed(1)}% ({item.risk_tier})
                        </div>
                      </div>
                    );
                  }}
                />
                <Legend verticalAlign="top" height={32} />
                <ReferenceLine
                  x={attCutoff}
                  stroke={PALETTE.coral}
                  strokeDasharray="5 5"
                  label={{ value: `${attCutoff}% Att`, fill: PALETTE.coral, fontSize: 11, position: 'insideTopRight' }}
                />
                <ReferenceLine
                  y={passCutoff}
                  stroke={PALETTE.amber}
                  strokeDasharray="5 5"
                  label={{ value: `${passCutoff}% Pass`, fill: PALETTE.amber, fontSize: 11, position: 'insideBottomRight' }}
                />
                {(['High', 'Medium', 'Low'] as const).map((tier) => (
                  <Scatter
                    key={tier}
                    name={`${tier} Risk`}
                    data={filtered.filter((d) => d.risk_tier === tier)}
                    fill={TIER_COLORS[tier]}
                    fillOpacity={0.85}
                  />
                ))}
              </ScatterChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="xl:col-span-4 glass-panel">
          <h3 className="text-base font-bold text-slate-50 mb-3">Risk Distribution</h3>
          <div className="h-[390px]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={pieData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="52%"
                  innerRadius={72}
                  outerRadius={112}
                  paddingAngle={3}
                  label={({ name, percent }) =>
                    `${name} ${(percent * 100).toFixed(0)}%`
                  }
                >
                  {pieData.map((entry) => (
                    <Cell key={entry.name} fill={TIER_COLORS[entry.name]} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#090E1C',
                    borderColor: '#334155',
                    borderRadius: '10px',
                    color: '#F8FAFC',
                  }}
                />
                <Legend verticalAlign="top" height={32} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Alert Confirmation / Error Banner */}
      {alertError && (
        <div className="rounded-xl bg-rose-500/15 border border-rose-500/40 px-4 py-3 text-sm text-rose-300">
          {alertError}
        </div>
      )}

      {lastSentAlert && (
        <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/40 p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold text-emerald-300">
              <CheckCircle2 size={17} />
              <span>
                PDF Report &amp; Warning Dispatched to Parent ({lastSentAlert.parent_phone})
              </span>
            </div>
            <span className="text-xs font-mono-code text-slate-400">
              Channel: {lastSentAlert.delivery_channel} • {new Date(lastSentAlert.sent_at).toLocaleTimeString()}
            </span>
          </div>
          <p className="text-xs text-slate-200 bg-slate-950/60 border border-slate-800 rounded-xl p-3 font-mono-code">
            {lastSentAlert.message}
          </p>
          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={() =>
                downloadPdfFromBase64(lastSentAlert.pdf_base64, lastSentAlert.pdf_filename)
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-100 cursor-pointer"
            >
              <Download size={13} />
              <span>Download Attached PDF ({lastSentAlert.pdf_filename})</span>
            </button>
            <a
              href={`https://wa.me/${digitsOnly(lastSentAlert.parent_phone)}?text=${encodeURIComponent(lastSentAlert.message)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600/25 border border-emerald-500/40 hover:bg-emerald-600/40 text-xs font-semibold text-emerald-200"
            >
              <Send size={13} />
              <span>Send via WhatsApp Web</span>
            </a>
            <a
              href={`sms:${lastSentAlert.parent_phone.replace(/\s+/g, '')}?body=${encodeURIComponent(lastSentAlert.message)}`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600/25 border border-sky-500/40 hover:bg-sky-600/40 text-xs font-semibold text-sky-200"
            >
              <Phone size={13} />
              <span>Open SMS App</span>
            </a>
          </div>
        </div>
      )}

      {/* Flagged Students Action Roster */}
      <div className="glass-panel">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
          <div className="flex items-center gap-3.5">
            <div
              className="w-14 h-14 rounded-xl p-[1.5px] shrink-0 hidden sm:block"
              style={{
                background: 'linear-gradient(135deg, #F59E0B, #F43F5E, #22D3EE)',
              }}
            >
              <img
                src={ACADALERT_ASSETS.alertCharacters}
                alt="AcadAlert Parent Warning Mascot"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover rounded-[10px] bg-[#0F172A]"
              />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-50">
                Students Requiring Immediate Attention
              </h3>
              <p className="text-xs text-slate-400">
                Students below {attCutoff}% attendance or {passCutoff}% marks get a direct button to send a warning &amp; PDF report to parents.
              </p>
            </div>
          </div>
          <span className="text-xs font-mono-code text-[#FBBF24]">
            {flagged.length} flagged students
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-800 text-xs uppercase tracking-wider text-slate-400">
                <th className="py-3 px-3">Roll No</th>
                <th className="py-3 px-3">Student Name</th>
                <th className="py-3 px-3">Contacts (Student / Parent)</th>
                <th className="py-3 px-3 w-36">Attendance %</th>
                <th className="py-3 px-3 w-36">Marks %</th>
                <th className="py-3 px-3">ML Tier</th>
                <th className="py-3 px-3 text-right">Parent Alert &amp; PDF</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {flagged.map((row) => {
                const belowThreshold = row.simLowAtt || row.simLowMarks;
                const sentInfo = latestAlertByStudent.get(row.student_id);
                const isSending = sendingId === row.student_id;

                return (
                  <tr key={row.student_id} className="hover:bg-[#16223B]/70">
                    <td className="py-2.5 px-3 font-mono-code text-xs text-[#22D3EE]">
                      {row.institutional_id}
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-medium text-slate-100">{row.full_name}</div>
                      <div className="text-[11px] text-slate-400">{row.department}</div>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="flex items-start gap-2">
                        <div className="text-xs font-mono-code space-y-0.5">
                          <div className="text-slate-300">
                            <span className="text-slate-500">Stu:</span> {row.student_phone || '-'}
                          </div>
                          <div className="text-[#22D3EE]">
                            <span className="text-slate-500">Par:</span> {row.parent_phone || '-'}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => openContactEditor(row)}
                          title="Edit student & parent phone numbers"
                          className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
                        >
                          <Pencil size={13} />
                        </button>
                      </div>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-2 rounded-full bg-slate-800 overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-300 ease-out"
                            style={{
                              width: `${Math.min(100, row.overall_attendance_pct)}%`,
                              backgroundColor: row.simLowAtt ? PALETTE.coral : PALETTE.emerald,
                            }}
                          />
                        </div>
                        <span className="font-mono-code text-xs w-12 text-right">
                          {row.overall_attendance_pct.toFixed(1)}%
                        </span>
                      </div>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-2 rounded-full bg-slate-800 overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-300 ease-out"
                            style={{
                              width: `${Math.min(100, row.overall_marks_avg_pct)}%`,
                              backgroundColor: row.simLowMarks ? PALETTE.amber : PALETTE.violet,
                            }}
                          />
                        </div>
                        <span className="font-mono-code text-xs w-12 text-right">
                          {row.overall_marks_avg_pct.toFixed(1)}%
                        </span>
                      </div>
                    </td>
                    <td className="py-2.5 px-3">
                      <RiskPill tier={row.risk_tier} />
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      {belowThreshold ? (
                        <div className="inline-flex flex-col items-end gap-1">
                          <button
                            type="button"
                            disabled={isSending}
                            onClick={() => handleSendParentAlert(row)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-rose-500 to-amber-500 hover:from-rose-400 hover:to-amber-400 text-slate-950 font-bold text-xs shadow-md transition-all cursor-pointer disabled:opacity-60"
                          >
                            <MessageSquareWarning size={14} />
                            <span>
                              {isSending
                                ? 'Sending...'
                                : sentInfo
                                ? 'Resend PDF & Warning'
                                : 'Send PDF & Warning'}
                            </span>
                          </button>
                          {sentInfo && (
                            <span className="text-[10px] font-mono-code text-emerald-400">
                              Sent {new Date(sentInfo.sent_at).toLocaleTimeString()} ✓
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-xs text-slate-500">Above cutoffs</span>
                      )}
                    </td>
                  </tr>
                );
              })}
              {flagged.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-slate-400">
                    No students flagged under current thresholds.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Sent Parent Alerts Audit Log */}
      {alerts.length > 0 && (
        <div className="glass-panel space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-slate-50">
              Recent Parent Warnings &amp; PDF Reports Sent
            </h3>
            <span className="text-xs font-mono-code text-slate-400">
              {alerts.length} dispatched
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400 uppercase">
                  <th className="py-2 px-3">Time</th>
                  <th className="py-2 px-3">Student</th>
                  <th className="py-2 px-3">Parent Phone</th>
                  <th className="py-2 px-3">Warning Message</th>
                  <th className="py-2 px-3 text-right">PDF Report</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {alerts.slice(0, 15).map((a) => (
                  <tr key={a.id} className="hover:bg-slate-800/30">
                    <td className="py-2 px-3 font-mono-code text-slate-400 whitespace-nowrap">
                      {new Date(a.sent_at).toLocaleTimeString()}
                    </td>
                    <td className="py-2 px-3 text-slate-100 whitespace-nowrap">
                      {a.institutional_id} — {a.student_name}
                    </td>
                    <td className="py-2 px-3 font-mono-code text-[#22D3EE] whitespace-nowrap">
                      {a.parent_phone}
                    </td>
                    <td className="py-2 px-3 text-slate-300 max-w-md">{a.message}</td>
                    <td className="py-2 px-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => downloadPdfFromBase64(a.pdf_base64, a.pdf_filename)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#16223B] hover:bg-slate-800 text-slate-200 cursor-pointer"
                      >
                        <Download size={12} />
                        <span>PDF</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Edit Student & Parent Phone Modal */}
      {editingStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 px-4">
          <form
            onSubmit={handleSaveContacts}
            className="glass-panel max-w-md w-full space-y-4 border border-[#22D3EE]/35 shadow-2xl"
          >
            <h3 className="text-lg font-bold text-slate-50">
              Update Contact Numbers — {editingStudent.institutional_id}
            </h3>
            <p className="text-xs text-slate-400">{editingStudent.full_name}</p>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                Student Phone Number
              </label>
              <input
                type="tel"
                value={editStudentPhone}
                onChange={(e) => setEditStudentPhone(e.target.value)}
                placeholder="+91 98100..."
                className="w-full rounded-lg bg-[#080D1A] border border-white/12 px-3.5 py-2 text-sm text-slate-100 focus:outline-none focus:border-[#22D3EE]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                Parent Phone Number
              </label>
              <input
                type="tel"
                required
                value={editParentPhone}
                onChange={(e) => setEditParentPhone(e.target.value)}
                placeholder="+91 98200..."
                className="w-full rounded-lg bg-[#080D1A] border border-white/12 px-3.5 py-2 text-sm text-slate-100 focus:outline-none focus:border-[#22D3EE]"
              />
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setEditingStudent(null)}
                className="px-4 py-2 rounded-xl border border-slate-700 bg-slate-900 text-sm font-semibold text-slate-300 hover:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingContact}
                className="btn-primary-glow text-sm"
              >
                {savingContact ? 'Saving...' : 'Save Numbers'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
