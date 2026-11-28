import React, { useMemo, useState } from 'react';
import { HeroBanner } from '../../components/ThemeComponents';
import { downloadClassPdf, downloadStudentPdf } from '../../lib/pdfBuilder';
import type { StudentOverallSummary, StudentSubjectSummary } from '../../types';

export function FacultyReports({
  overallData,
  subjectData,
}: {
  overallData: StudentOverallSummary[];
  subjectData: StudentSubjectSummary[];
}) {
  const departments = useMemo(() => {
    const unique = Array.from(new Set(overallData.map((d) => d.department))).sort();
    return ['All Departments', ...unique];
  }, [overallData]);

  const [selDept, setSelDept] = useState('All Departments');

  const sortedStudents = useMemo(
    () =>
      [...overallData].sort((a, b) =>
        a.institutional_id.localeCompare(b.institutional_id),
      ),
    [overallData],
  );
  const [selectedRoll, setSelectedRoll] = useState<string>('');
  const activeRoll = selectedRoll || sortedStudents[0]?.institutional_id || '';

  if (overallData.length === 0) {
    return (
      <div>
        <HeroBanner
          eyebrow="HEADLESS PDF REPORT FACTORY • JSPDF + VECTOR CHARTS"
          title="Download Student & Class Executive Reports"
          subtitle="Generate browser-free, print-ready PDF summaries streamed directly from memory."
        />
        <div className="glass-panel text-slate-300">
          No data available to generate reports.
        </div>
      </div>
    );
  }

  const scopeRows =
    selDept === 'All Departments'
      ? overallData
      : overallData.filter((r) => r.department === selDept);

  const selectedStudent = sortedStudents.find((s) => s.institutional_id === activeRoll);
  const selectedStudentSubjects = subjectData.filter(
    (s) => s.institutional_id === activeRoll,
  );

  return (
    <div className="space-y-6">
      <HeroBanner
        eyebrow="HEADLESS PDF REPORT FACTORY • JSPDF + VECTOR CHARTS"
        title="Download Student & Class Executive Reports"
        subtitle="Generate print-ready PDF summaries with embedded high-DPI charts directly in memory."
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="glass-panel flex flex-col justify-between space-y-5">
          <div className="space-y-3">
            <h3 className="text-lg font-bold text-slate-50">
              Class / Department Report
            </h3>
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                Cohort Scope
              </label>
              <select
                value={selDept}
                onChange={(e) => setSelDept(e.target.value)}
                className="w-full rounded-xl bg-slate-900/90 border border-slate-700/80 px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-[#00F5D4]"
              >
                {departments.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <p className="text-xs text-slate-400">
              Includes KPI summary, risk quadrant plot, and top{' '}
              {Math.min(35, scopeRows.length)} priority students.
            </p>
          </div>

          <button
            type="button"
            onClick={() => downloadClassPdf(scopeRows, selDept)}
            className="btn-primary-glow w-full text-sm"
          >
            Generate &amp; Download Class Report PDF
          </button>
        </div>

        <div className="glass-panel flex flex-col justify-between space-y-5">
          <div className="space-y-3">
            <h3 className="text-lg font-bold text-slate-50">
              Individual Student Report Card
            </h3>
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                Select Student
              </label>
              <select
                value={activeRoll}
                onChange={(e) => setSelectedRoll(e.target.value)}
                className="w-full rounded-xl bg-slate-900/90 border border-slate-700/80 px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-[#00F5D4]"
              >
                {sortedStudents.map((s) => (
                  <option key={s.institutional_id} value={s.institutional_id}>
                    {s.institutional_id} — {s.full_name}
                  </option>
                ))}
              </select>
            </div>
            <p className="text-xs text-slate-400">
              Includes subject-wise table, 75% attendance reference chart, and ML risk drivers.
            </p>
          </div>

          <button
            type="button"
            disabled={!selectedStudent}
            onClick={() => {
              if (selectedStudent) {
                downloadStudentPdf(selectedStudent, selectedStudentSubjects);
              }
            }}
            className="btn-primary-glow w-full text-sm"
          >
            Generate &amp; Download {activeRoll} Report Card PDF
          </button>
        </div>
      </div>
    </div>
  );
}
