import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { StudentOverallSummary, StudentSubjectSummary } from '../types';

function renderStudentChartDataUrl(subjs: StudentSubjectSummary[]): string {
  const canvas = document.createElement('canvas');
  canvas.width = 1440;
  canvas.height = 640;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const padL = 110;
  const padR = 50;
  const padT = 95;
  const padB = 90;
  const plotW = canvas.width - padL - padR;
  const plotH = canvas.height - padT - padB;

  // Title
  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 28px Helvetica, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Subject-Wise Attendance vs. Internal Performance', canvas.width / 2, 42);

  // Legend
  ctx.font = '20px Helvetica, Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#0EA5E9';
  ctx.fillRect(padL, 62, 22, 14);
  ctx.fillStyle = '#334155';
  ctx.fillText('Attendance %', padL + 30, 75);

  ctx.fillStyle = '#7C3AED';
  ctx.fillRect(padL + 210, 62, 22, 14);
  ctx.fillStyle = '#334155';
  ctx.fillText('Internal Marks %', padL + 240, 75);

  ctx.strokeStyle = '#E11D48';
  ctx.lineWidth = 3;
  ctx.setLineDash([10, 6]);
  ctx.beginPath();
  ctx.moveTo(padL + 455, 69);
  ctx.lineTo(padL + 490, 69);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#334155';
  ctx.fillText('75% Attendance Min', padL + 500, 75);

  // Grid + Y axis
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1.5;
  ctx.font = '18px Helvetica, Arial, sans-serif';
  ctx.textAlign = 'right';
  for (let pct = 0; pct <= 100; pct += 20) {
    const y = padT + plotH - (pct / 108) * plotH;
    ctx.beginPath();
    ctx.setLineDash([4, 6]);
    ctx.moveTo(padL, y);
    ctx.lineTo(padL + plotW, y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#475569';
    ctx.fillText(`${pct}%`, padL - 12, y + 6);
  }

  // Bars
  const count = Math.max(1, subjs.length);
  const groupW = plotW / count;
  const barW = Math.min(72, groupW * 0.34);

  subjs.forEach((s, i) => {
    const cx = padL + i * groupW + groupW / 2;
    const attH = (Math.min(108, s.attendance_pct) / 108) * plotH;
    const mkVal = s.avg_marks_pct ?? 0;
    const mkH = (Math.min(108, mkVal) / 108) * plotH;

    ctx.fillStyle = '#0EA5E9';
    ctx.fillRect(cx - barW - 3, padT + plotH - attH, barW, attH);

    ctx.fillStyle = '#7C3AED';
    ctx.fillRect(cx + 3, padT + plotH - mkH, barW, mkH);

    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 20px Helvetica, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(s.subject_code, cx, padT + plotH + 34);
  });

  // 75% line
  const y75 = padT + plotH - (75 / 108) * plotH;
  ctx.strokeStyle = '#E11D48';
  ctx.lineWidth = 3;
  ctx.setLineDash([12, 8]);
  ctx.beginPath();
  ctx.moveTo(padL, y75);
  ctx.lineTo(padL + plotW, y75);
  ctx.stroke();
  ctx.setLineDash([]);

  // Axes border
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(padL, padT);
  ctx.lineTo(padL, padT + plotH);
  ctx.lineTo(padL + plotW, padT + plotH);
  ctx.stroke();

  return canvas.toDataURL('image/png');
}

function renderClassQuadrantDataUrl(students: StudentOverallSummary[]): string {
  const canvas = document.createElement('canvas');
  canvas.width = 1440;
  canvas.height = 700;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const padL = 110;
  const padR = 50;
  const padT = 80;
  const padB = 95;
  const plotW = canvas.width - padL - padR;
  const plotH = canvas.height - padT - padB;

  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 28px Helvetica, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Cohort Attendance vs. Marks Risk Matrix', canvas.width / 2, 42);

  const mapX = (att: number) => padL + ((Math.max(25, Math.min(103, att)) - 25) / (103 - 25)) * plotW;
  const mapY = (mk: number) => padT + plotH - (Math.max(0, Math.min(105, mk)) / 105) * plotH;

  // Grid
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1.5;
  ctx.font = '18px Helvetica, Arial, sans-serif';
  for (let xVal = 30; xVal <= 100; xVal += 10) {
    const x = mapX(xVal);
    ctx.beginPath();
    ctx.setLineDash([4, 6]);
    ctx.moveTo(x, padT);
    ctx.lineTo(x, padT + plotH);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#475569';
    ctx.textAlign = 'center';
    ctx.fillText(`${xVal}%`, x, padT + plotH + 30);
  }
  for (let yVal = 0; yVal <= 100; yVal += 20) {
    const y = mapY(yVal);
    ctx.beginPath();
    ctx.setLineDash([4, 6]);
    ctx.moveTo(padL, y);
    ctx.lineTo(padL + plotW, y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#475569';
    ctx.textAlign = 'right';
    ctx.fillText(`${yVal}%`, padL - 12, y + 6);
  }

  // Reference lines (75% att, 40% marks)
  ctx.strokeStyle = '#E11D48';
  ctx.lineWidth = 2.5;
  ctx.setLineDash([10, 6]);
  ctx.beginPath();
  ctx.moveTo(mapX(75), padT);
  ctx.lineTo(mapX(75), padT + plotH);
  ctx.stroke();

  ctx.strokeStyle = '#D97706';
  ctx.beginPath();
  ctx.moveTo(padL, mapY(40));
  ctx.lineTo(padL + plotW, mapY(40));
  ctx.stroke();
  ctx.setLineDash([]);

  // Scatter dots
  const colorMap: Record<string, string> = {
    Low: '#059669',
    Medium: '#D97706',
    High: '#E11D48',
  };
  for (const tier of ['Low', 'Medium', 'High'] as const) {
    const sub = students.filter((s) => s.risk_tier === tier);
    for (const s of sub) {
      const cx = mapX(s.overall_attendance_pct);
      const cy = mapY(s.overall_marks_avg_pct);
      ctx.beginPath();
      ctx.arc(cx, cy, 9, 0, Math.PI * 2);
      ctx.fillStyle = colorMap[tier];
      ctx.globalAlpha = 0.84;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }

  // Axis labels
  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 20px Helvetica, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Overall Attendance (%)', padL + plotW / 2, canvas.height - 20);

  ctx.save();
  ctx.translate(30, padT + plotH / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.fillText('Average Internal Marks (%)', 0, 0);
  ctx.restore();

  // Axes border
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(padL, padT);
  ctx.lineTo(padL, padT + plotH);
  ctx.lineTo(padL + plotW, padT + plotH);
  ctx.stroke();

  return canvas.toDataURL('image/png');
}

function addHeaderBanner(doc: jsPDF, title: string): void {
  doc.setFillColor(10, 18, 42);
  doc.rect(0, 0, 210, 24, 'F');
  doc.setTextColor(0, 245, 212);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(title, 12, 11);
  doc.setTextColor(203, 213, 225);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  const stamp = new Date().toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
  doc.text(`SW-12 Student Attendance & Performance Insights | Generated ${stamp}`, 12, 18);
}

function buildStudentPdfDoc(
  studentRow: StudentOverallSummary,
  subjs: StudentSubjectSummary[],
): jsPDF {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  addHeaderBanner(doc, 'Individual Student Academic Performance Report');

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(`${studentRow.full_name}  (${studentRow.institutional_id})`, 12, 33);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Department: ${studentRow.department}  |  Semester: ${studentRow.semester}  |  Term: ${studentRow.academic_term}`,
    12,
    38.5,
  );
  if (studentRow.student_phone || studentRow.parent_phone) {
    doc.setFontSize(8.5);
    doc.text(
      `Student Phone: ${studentRow.student_phone || '-'}  |  Parent Phone: ${studentRow.parent_phone || '-'}`,
      12,
      43,
    );
  }

  // KPI Strip
  const kpis = [
    ['Overall Attendance', `${studentRow.overall_attendance_pct.toFixed(1)}%`],
    ['Average Marks', `${studentRow.overall_marks_avg_pct.toFixed(1)}%`],
    [
      'Flagged Subjects',
      String(studentRow.low_attendance_subjects + studentRow.below_pass_subjects),
    ],
    [
      'ML Risk Score',
      `${studentRow.risk_tier} (${(studentRow.risk_probability * 100).toFixed(1)}%)`,
    ],
  ];

  const startY = 47;
  const boxW = 45;
  kpis.forEach(([lbl, val], idx) => {
    const x = 12 + idx * (boxW + 2);
    doc.setFillColor(241, 245, 249);
    doc.setDrawColor(203, 213, 225);
    doc.rect(x, startY, boxW, 18, 'DF');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(lbl, x + 2.5, startY + 6);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text(val, x + 2.5, startY + 13.5);
  });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text('Subject-Wise Breakdown', 12, 74);

  autoTable(doc, {
    startY: 77,
    margin: { left: 12, right: 12 },
    head: [['Code', 'Subject', 'Attended', 'Att %', 'Marks %', 'Status']],
    body: subjs.map((r) => {
      const flags: string[] = [];
      if (r.flag_low_attendance) flags.push('Low Att');
      if (r.flag_below_pass) flags.push('Low Marks');
      return [
        r.subject_code,
        r.subject_name,
        `${r.total_attended}/${r.total_held}`,
        `${r.attendance_pct.toFixed(1)}%`,
        r.avg_marks_pct !== null ? `${r.avg_marks_pct.toFixed(1)}%` : '-',
        flags.length ? flags.join(', ') : 'On Track',
      ];
    }),
    headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: 'bold' },
    styles: { fontSize: 8.5, cellPadding: 2.2 },
  });

  const afterTableY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 125;

  if (subjs.length > 0) {
    const chartUrl = renderStudentChartDataUrl(subjs);
    if (chartUrl) {
      doc.addImage(chartUrl, 'PNG', 14, afterTableY + 6, 182, 81);
    }
  }

  const chartBottomY = afterTableY + 93;
  if (studentRow.top_factors && studentRow.top_factors.length > 0) {
    const yStart = chartBottomY < 260 ? chartBottomY : 20;
    if (chartBottomY >= 260) doc.addPage();
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text('Key Predictive Risk Drivers (Logistic Regression)', 12, yStart);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(51, 65, 85);
    studentRow.top_factors.slice(0, 3).forEach((f, idx) => {
      const sign = f.contribution >= 0 ? '+' : '';
      const line = `- ${f.label}: ${f.value ?? 'N/A'} (${f.direction}, impact ${sign}${f.contribution.toFixed(2)})`;
      doc.text(line, 12, yStart + 6 + idx * 5.5);
    });
  }

  return doc;
}

export function downloadStudentPdf(
  studentRow: StudentOverallSummary,
  subjs: StudentSubjectSummary[],
): void {
  const doc = buildStudentPdfDoc(studentRow, subjs);
  doc.save(`SW12_Report_${studentRow.institutional_id}.pdf`);
}

export function generateStudentPdfBase64(
  studentRow: StudentOverallSummary,
  subjs: StudentSubjectSummary[],
): { filename: string; base64: string } {
  const doc = buildStudentPdfDoc(studentRow, subjs);
  const dataUri = doc.output('datauristring');
  const base64 = dataUri.includes(',') ? dataUri.split(',')[1] : dataUri;
  return {
    filename: `SW12_Report_${studentRow.institutional_id}.pdf`,
    base64,
  };
}

export function downloadPdfFromBase64(base64: string, filename: string): void {
  const byteChars = atob(base64);
  const byteNums = new Array(byteChars.length);
  for (let i = 0; i < byteChars.length; i++) {
    byteNums[i] = byteChars.charCodeAt(i);
  }
  const blob = new Blob([new Uint8Array(byteNums)], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function downloadClassPdf(
  overallRows: StudentOverallSummary[],
  scopeLabel = 'All Departments',
): void {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  addHeaderBanner(doc, `Class Cohort Insights & Intervention Report - ${scopeLabel}`);

  const total = overallRows.length;
  const avgAtt = total ? overallRows.reduce((a, r) => a + r.overall_attendance_pct, 0) / total : 0;
  const avgMk = total ? overallRows.reduce((a, r) => a + r.overall_marks_avg_pct, 0) / total : 0;
  const lowAttCnt = overallRows.filter((r) => r.low_attendance_subjects > 0).length;
  const highRiskCnt = overallRows.filter((r) => r.risk_tier === 'High').length;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(`Executive Cohort Summary (${scopeLabel})`, 12, 33);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(51, 65, 85);
  doc.text(
    `Total Students: ${total}  |  Avg Attendance: ${avgAtt.toFixed(1)}%  |  Avg Marks: ${avgMk.toFixed(1)}%  |  <75% Att Flagged: ${lowAttCnt}  |  High ML Risk: ${highRiskCnt}`,
    12,
    39,
  );

  if (overallRows.length > 0) {
    const quadrantUrl = renderClassQuadrantDataUrl(overallRows);
    if (quadrantUrl) {
      doc.addImage(quadrantUrl, 'PNG', 14, 44, 182, 88);
    }
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text('Priority Intervention Roster (Ordered by ML Risk Probability)', 12, 139);

  const roster = [...overallRows]
    .sort(
      (a, b) =>
        b.risk_probability - a.risk_probability ||
        a.overall_attendance_pct - b.overall_attendance_pct,
    )
    .slice(0, 35);

  autoTable(doc, {
    startY: 142,
    margin: { left: 12, right: 12 },
    head: [['Roll No', 'Student Name', 'Dept', 'Att %', 'Marks %', 'Risk %', 'Tier']],
    body: roster.map((r) => [
      r.institutional_id,
      r.full_name,
      r.department,
      `${r.overall_attendance_pct.toFixed(1)}%`,
      `${r.overall_marks_avg_pct.toFixed(1)}%`,
      `${Math.round(r.risk_probability * 100)}%`,
      r.risk_tier,
    ]),
    headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: 'bold' },
    styles: { fontSize: 8.2, cellPadding: 2 },
  });

  doc.save(`SW12_Class_Report_${scopeLabel.replace(/\s+/g, '_')}.pdf`);
}
