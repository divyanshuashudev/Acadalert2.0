import React, { useMemo } from 'react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { HeroBanner, PALETTE } from '../../components/ThemeComponents';
import type {
  AssessmentMark,
  AttendanceRecord,
  StudentSubjectSummary,
} from '../../types';

const LINE_COLORS = [
  PALETTE.cyan,
  PALETTE.violet,
  PALETTE.blue,
  PALETTE.amber,
  PALETTE.emerald,
  PALETTE.coral,
];

export function MySubjects({
  subjectData,
  attendanceData,
  marksData,
}: {
  subjectData: StudentSubjectSummary[];
  attendanceData: AttendanceRecord[];
  marksData: AssessmentMark[];
}) {
  const subjectCodes = useMemo(
    () => Array.from(new Set(subjectData.map((s) => s.subject_code))).sort(),
    [subjectData],
  );

  const weeklyTrend = useMemo(() => {
    const byDate = new Map<string, Record<string, string | number>>();
    for (const r of attendanceData) {
      const pct =
        r.classes_held > 0
          ? Math.round((1000 * r.classes_attended) / r.classes_held) / 10
          : 0;
      const entry = byDate.get(r.period_date) ?? { period_date: r.period_date };
      entry[r.subject_code] = pct;
      byDate.set(r.period_date, entry);
    }
    return Array.from(byDate.values()).sort((a, b) =>
      String(a.period_date).localeCompare(String(b.period_date)),
    );
  }, [attendanceData]);

  if (subjectData.length === 0) {
    return (
      <div>
        <HeroBanner
          eyebrow="MY COURSES & TRENDS"
          title="Detailed Subject Attendance & Assessment Marks"
          subtitle="Track weekly attendance momentum and internal assessment scores for every enrolled subject."
        />
        <div className="glass-panel text-slate-300">No enrolled subjects found.</div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <HeroBanner
        eyebrow="MY COURSES & TRENDS"
        title="Detailed Subject Attendance & Assessment Marks"
        subtitle="Track weekly attendance momentum and internal assessment scores for every enrolled subject."
      />

      <div className="glass-panel overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-slate-800 text-xs uppercase tracking-wider text-slate-400">
              <th className="py-2.5 px-3">Code</th>
              <th className="py-2.5 px-3">Subject</th>
              <th className="py-2.5 px-3">Attended</th>
              <th className="py-2.5 px-3">Held</th>
              <th className="py-2.5 px-3">Attendance %</th>
              <th className="py-2.5 px-3">Avg Marks %</th>
              <th className="py-2.5 px-3">Low Att</th>
              <th className="py-2.5 px-3">Below Pass</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {subjectData.map((r) => (
              <tr key={r.subject_id} className="hover:bg-slate-800/35">
                <td className="py-2.5 px-3 font-mono-code text-xs text-[#00F5D4]">
                  {r.subject_code}
                </td>
                <td className="py-2.5 px-3 text-slate-100">{r.subject_name}</td>
                <td className="py-2.5 px-3 font-mono-code">{r.total_attended}</td>
                <td className="py-2.5 px-3 font-mono-code">{r.total_held}</td>
                <td className="py-2.5 px-3 font-mono-code">{r.attendance_pct.toFixed(1)}%</td>
                <td className="py-2.5 px-3 font-mono-code">
                  {r.avg_marks_pct !== null ? `${r.avg_marks_pct.toFixed(1)}%` : '-'}
                </td>
                <td className="py-2.5 px-3">
                  {r.flag_low_attendance ? (
                    <span className="pill pill-high">Yes</span>
                  ) : (
                    <span className="text-slate-500 text-xs">No</span>
                  )}
                </td>
                <td className="py-2.5 px-3">
                  {r.flag_below_pass ? (
                    <span className="pill pill-medium">Yes</span>
                  ) : (
                    <span className="text-slate-500 text-xs">No</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {weeklyTrend.length > 0 && (
        <div className="glass-panel">
          <h3 className="text-base font-bold text-slate-50 mb-3">
            Weekly Attendance Trajectory
          </h3>
          <div className="h-[340px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={weeklyTrend} margin={{ top: 18, right: 24, bottom: 8, left: 0 }}>
                <CartesianGrid stroke="rgba(148,163,184,0.12)" strokeDasharray="3 3" />
                <XAxis dataKey="period_date" stroke="#94A3B8" tick={{ fill: '#94A3B8', fontSize: 11 }} />
                <YAxis domain={[0, 105]} stroke="#94A3B8" tick={{ fill: '#94A3B8', fontSize: 12 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#090E1C',
                    borderColor: '#334155',
                    borderRadius: '10px',
                    color: '#F8FAFC',
                  }}
                />
                <Legend verticalAlign="top" height={34} />
                <ReferenceLine y={75} stroke={PALETTE.coral} strokeDasharray="5 5" />
                {subjectCodes.map((code, idx) => (
                  <Line
                    key={code}
                    type="monotone"
                    dataKey={code}
                    name={code}
                    stroke={LINE_COLORS[idx % LINE_COLORS.length]}
                    strokeWidth={2.2}
                    dot={{ r: 3 }}
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {marksData.length > 0 && (
        <div className="glass-panel">
          <h3 className="text-base font-bold text-slate-50 mb-3">
            Internal Assessment Breakdown
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-800 text-xs uppercase tracking-wider text-slate-400">
                  <th className="py-2.5 px-3">Subject</th>
                  <th className="py-2.5 px-3">Assessment</th>
                  <th className="py-2.5 px-3">Marks Obtained</th>
                  <th className="py-2.5 px-3">Max Marks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {marksData.map((m) => (
                  <tr key={m.id} className="hover:bg-slate-800/35">
                    <td className="py-2 px-3 font-mono-code text-xs text-[#00F5D4]">
                      {m.subject_code}
                    </td>
                    <td className="py-2 px-3 text-slate-200">{m.assessment_type}</td>
                    <td className="py-2 px-3 font-mono-code">
                      {m.marks_obtained !== null ? m.marks_obtained : 'Missing'}
                    </td>
                    <td className="py-2 px-3 font-mono-code text-slate-400">{m.max_marks}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
