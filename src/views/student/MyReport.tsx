import React from 'react';
import { HeroBanner } from '../../components/ThemeComponents';
import { downloadStudentPdf } from '../../lib/pdfBuilder';
import type { AuthSession, StudentOverallSummary, StudentSubjectSummary } from '../../types';

export function MyReport({
  auth,
  overallData,
  subjectData,
}: {
  auth: AuthSession;
  overallData: StudentOverallSummary[];
  subjectData: StudentSubjectSummary[];
}) {
  const studentRow = overallData[0];
  const roll = auth.profile.institutional_id;

  return (
    <div className="space-y-6">
      <HeroBanner
        eyebrow="PERSONAL ACADEMIC REPORT"
        title="Download Your Official Performance PDF"
        subtitle="Export a print-ready summary of your attendance percentages, internal marks, and AI risk indicators."
      />

      {!studentRow ? (
        <div className="glass-panel text-slate-300">
          No records available for export yet.
        </div>
      ) : (
        <div className="glass-panel space-y-4">
          <h3 className="text-lg font-bold text-slate-50">
            Report Ready for{' '}
            <code className="font-mono-code text-[#00F5D4] bg-slate-900 px-2 py-0.5 rounded">
              {roll}
            </code>{' '}
            — {studentRow.full_name}
          </h3>
          <p className="text-sm text-slate-300">
            Overall Attendance:{' '}
            <strong className="text-white">
              {studentRow.overall_attendance_pct.toFixed(1)}%
            </strong>{' '}
            • Average Marks:{' '}
            <strong className="text-white">
              {studentRow.overall_marks_avg_pct.toFixed(1)}%
            </strong>{' '}
            • ML Risk Tier:{' '}
            <strong className="text-white">{studentRow.risk_tier}</strong>
          </p>

          <button
            type="button"
            onClick={() => downloadStudentPdf(studentRow, subjectData)}
            className="btn-primary-glow text-sm"
          >
            Download My Academic Report (PDF)
          </button>
        </div>
      )}
    </div>
  );
}
