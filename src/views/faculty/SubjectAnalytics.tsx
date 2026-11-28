import React, { useMemo, useState } from 'react';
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
import { HeroBanner, KpiCard, PALETTE } from '../../components/ThemeComponents';
import type { StudentSubjectSummary } from '../../types';

export function SubjectAnalytics({
  subjectData,
}: {
  subjectData: StudentSubjectSummary[];
}) {
  const subjAgg = useMemo(() => {
    const map = new Map<
      string,
      {
        subject_code: string;
        subject_name: string;
        students: number;
        attSum: number;
        mkSum: number;
        mkCnt: number;
        flaggedAtt: number;
        flaggedMarks: number;
      }
    >();

    for (const r of subjectData) {
      const curr = map.get(r.subject_code) ?? {
        subject_code: r.subject_code,
        subject_name: r.subject_name,
        students: 0,
        attSum: 0,
        mkSum: 0,
        mkCnt: 0,
        flaggedAtt: 0,
        flaggedMarks: 0,
      };
      curr.students += 1;
      curr.attSum += r.attendance_pct;
      if (r.avg_marks_pct !== null) {
        curr.mkSum += r.avg_marks_pct;
        curr.mkCnt += 1;
      }
      if (r.flag_low_attendance) curr.flaggedAtt += 1;
      if (r.flag_below_pass) curr.flaggedMarks += 1;
      map.set(r.subject_code, curr);
    }

    return Array.from(map.values())
      .map((s) => ({
        subject_code: s.subject_code,
        subject_name: s.subject_name,
        students: s.students,
        avg_att: Math.round((10 * s.attSum) / Math.max(1, s.students)) / 10,
        avg_marks: s.mkCnt ? Math.round((10 * s.mkSum) / s.mkCnt) / 10 : 0,
        flagged_att: s.flaggedAtt,
        flagged_marks: s.flaggedMarks,
      }))
      .sort((a, b) => a.avg_att - b.avg_att);
  }, [subjectData]);

  const [selectedCode, setSelectedCode] = useState<string>('');
  const activeCode = selectedCode || subjAgg[0]?.subject_code || '';

  const subRows = useMemo(
    () =>
      subjectData
        .filter((r) => r.subject_code === activeCode)
        .sort((a, b) => a.attendance_pct - b.attendance_pct),
    [subjectData, activeCode],
  );

  const histBins = useMemo(() => {
    const bins: Array<{ range: string; belowAtt: number; onTrackAtt: number }> = [];
    for (let start = 0; start < 100; start += 10) {
      const end = start + 10;
      const inBin = subRows.filter(
        (r) =>
          r.avg_marks_pct !== null &&
          r.avg_marks_pct >= start &&
          (end === 100 ? r.avg_marks_pct <= 100 : r.avg_marks_pct < end),
      );
      bins.push({
        range: `${start}-${end}%`,
        belowAtt: inBin.filter((r) => r.flag_low_attendance).length,
        onTrackAtt: inBin.filter((r) => !r.flag_low_attendance).length,
      });
    }
    return bins;
  }, [subRows]);

  if (subjectData.length === 0) {
    return (
      <div>
        <HeroBanner
          eyebrow="SUBJECT-WISE DEEP DIVE"
          title="Course Attendance & Internal Marks Breakdown"
          subtitle="Compare subject performance across departments and drill into individual student standing per course."
        />
        <div className="glass-panel text-slate-300">No subject enrollment records available.</div>
      </div>
    );
  }

  const avgSubAtt = subRows.length
    ? subRows.reduce((a, r) => a + r.attendance_pct, 0) / subRows.length
    : 0;
  const below75Count = subRows.filter((r) => r.flag_low_attendance).length;
  const belowPassCount = subRows.filter((r) => r.flag_below_pass).length;

  return (
    <div className="space-y-6">
      <HeroBanner
        eyebrow="SUBJECT-WISE DEEP DIVE"
        title="Course Attendance & Internal Marks Breakdown"
        subtitle="Compare subject performance across departments and drill into individual student standing per course."
      />

      <div className="glass-panel">
        <h3 className="text-base font-bold text-slate-50 mb-3">
          Subject-Wise Average Attendance vs. Marks
        </h3>
        <div className="h-[370px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={subjAgg} margin={{ top: 18, right: 24, bottom: 8, left: 0 }}>
              <CartesianGrid stroke="rgba(148,163,184,0.12)" strokeDasharray="3 3" />
              <XAxis dataKey="subject_code" stroke="#94A3B8" tick={{ fill: '#E2E8F0', fontSize: 12 }} />
              <YAxis domain={[0, 110]} stroke="#94A3B8" tick={{ fill: '#94A3B8', fontSize: 12 }} />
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
                label={{ value: '75% Attendance Policy', fill: PALETTE.coral, fontSize: 11, position: 'insideTopRight' }}
              />
              <Bar dataKey="avg_att" name="Avg Attendance %" fill={PALETTE.cyan} radius={[6, 6, 0, 0]} />
              <Bar dataKey="avg_marks" name="Avg Internal Marks %" fill={PALETTE.violet} radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="glass-panel space-y-5">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <h3 className="text-lg font-bold text-slate-50">Inspect Single Subject Roster</h3>
          <div className="w-full md:w-96">
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
              Select Subject
            </label>
            <select
              value={activeCode}
              onChange={(e) => setSelectedCode(e.target.value)}
              className="w-full rounded-xl bg-slate-900/90 border border-slate-700/80 px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-[#00F5D4]"
            >
              {subjAgg.map((s) => (
                <option key={s.subject_code} value={s.subject_code}>
                  {s.subject_code} — {s.subject_name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <KpiCard label="Enrolled" value={String(subRows.length)} subtext={activeCode} accent={PALETTE.cyan} />
          <KpiCard
            label="Avg Attendance"
            value={`${avgSubAtt.toFixed(1)}%`}
            subtext="Policy floor: 75%"
            accent={PALETTE.blue}
          />
          <KpiCard
            label="Below 75% Att"
            value={String(below75Count)}
            subtext="Attendance alerts"
            accent={PALETTE.coral}
          />
          <KpiCard
            label="Below Pass Mark"
            value={String(belowPassCount)}
            subtext="Academic alerts"
            accent={PALETTE.amber}
          />
        </div>

        <div>
          <h4 className="text-sm font-semibold text-slate-200 mb-2">
            {activeCode} Marks Distribution (Highlighted by &lt;75% Attendance Flag)
          </h4>
          <div className="h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={histBins} margin={{ top: 12, right: 20, bottom: 8, left: 0 }}>
                <CartesianGrid stroke="rgba(148,163,184,0.12)" strokeDasharray="3 3" />
                <XAxis dataKey="range" stroke="#94A3B8" tick={{ fill: '#94A3B8', fontSize: 11 }} />
                <YAxis allowDecimals={false} stroke="#94A3B8" tick={{ fill: '#94A3B8', fontSize: 12 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#090E1C',
                    borderColor: '#334155',
                    borderRadius: '10px',
                    color: '#F8FAFC',
                  }}
                />
                <Legend verticalAlign="top" height={30} />
                <Bar dataKey="onTrackAtt" stackId="a" name=">= 75% Attendance" fill={PALETTE.cyan} />
                <Bar dataKey="belowAtt" stackId="a" name="Below 75% Att" fill={PALETTE.coral} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-800 text-xs uppercase tracking-wider text-slate-400">
                <th className="py-2.5 px-3">Roll No</th>
                <th className="py-2.5 px-3">Student Name</th>
                <th className="py-2.5 px-3">Attended</th>
                <th className="py-2.5 px-3">Held</th>
                <th className="py-2.5 px-3">Attendance %</th>
                <th className="py-2.5 px-3">Avg Marks %</th>
                <th className="py-2.5 px-3">Missing</th>
                <th className="py-2.5 px-3">Low Att</th>
                <th className="py-2.5 px-3">Below Pass</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {subRows.map((r) => (
                <tr key={`${r.student_id}-${r.subject_code}`} className="hover:bg-slate-800/35">
                  <td className="py-2 px-3 font-mono-code text-xs text-[#00F5D4]">{r.institutional_id}</td>
                  <td className="py-2 px-3 text-slate-100">{r.full_name}</td>
                  <td className="py-2 px-3 font-mono-code">{r.total_attended}</td>
                  <td className="py-2 px-3 font-mono-code">{r.total_held}</td>
                  <td className="py-2 px-3 font-mono-code">{r.attendance_pct.toFixed(1)}%</td>
                  <td className="py-2 px-3 font-mono-code">
                    {r.avg_marks_pct !== null ? `${r.avg_marks_pct.toFixed(1)}%` : '-'}
                  </td>
                  <td className="py-2 px-3 font-mono-code">{r.missing_assessments}</td>
                  <td className="py-2 px-3">
                    {r.flag_low_attendance ? (
                      <span className="pill pill-high">Yes</span>
                    ) : (
                      <span className="text-slate-500 text-xs">No</span>
                    )}
                  </td>
                  <td className="py-2 px-3">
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
      </div>
    </div>
  );
}
