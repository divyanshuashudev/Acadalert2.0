import type {
  AttendanceRecord,
  AssessmentMark,
  RiskDriver,
  StudentOverallSummary,
} from '../src/types.js';

export const FEATURE_COLS = [
  'overall_attendance_pct',
  'min_subject_attendance_pct',
  'attendance_trend_delta',
  'overall_marks_avg_pct',
  'marks_trend_delta',
  'marks_std_dev',
  'total_missing_assessments',
] as const;

export type FeatureKey = (typeof FEATURE_COLS)[number];

export const FEATURE_LABELS: Record<FeatureKey, string> = {
  overall_attendance_pct: 'Overall attendance %',
  min_subject_attendance_pct: 'Lowest subject attendance %',
  attendance_trend_delta: 'Recent 4-week attendance trend',
  overall_marks_avg_pct: 'Average internal marks %',
  marks_trend_delta: 'IA2 vs IA1 marks momentum',
  marks_std_dev: 'Cross-subject marks volatility',
  total_missing_assessments: 'Missed/ungraded assessments',
};

export interface FeatureRow {
  overall_attendance_pct: number;
  min_subject_attendance_pct: number;
  attendance_trend_delta: number;
  overall_marks_avg_pct: number;
  marks_trend_delta: number;
  marks_std_dev: number;
  total_missing_assessments: number;
}

function sigmoid(z: number): number {
  if (z >= 0) {
    const ez = Math.exp(-z);
    return 1 / (1 + ez);
  }
  const ez = Math.exp(z);
  return ez / (1 + ez);
}

function median(values: number[]): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

export class LogisticRiskModel {
  private medians: number[] = new Array(FEATURE_COLS.length).fill(0);
  private means: number[] = new Array(FEATURE_COLS.length).fill(0);
  private stds: number[] = new Array(FEATURE_COLS.length).fill(1);
  private weights: number[] = new Array(FEATURE_COLS.length).fill(0);
  private bias = 0;

  fit(rows: FeatureRow[], labels: number[]): void {
    const n = rows.length;
    const d = FEATURE_COLS.length;
    if (n === 0) return;

    // 1. Median imputation
    const rawCols: number[][] = Array.from({ length: d }, () => []);
    for (let i = 0; i < n; i++) {
      FEATURE_COLS.forEach((col, j) => {
        const val = rows[i][col];
        if (typeof val === 'number' && Number.isFinite(val)) {
          rawCols[j].push(val);
        }
      });
    }
    this.medians = rawCols.map((vals) => median(vals));

    const X: number[][] = rows.map((row) =>
      FEATURE_COLS.map((col, j) => {
        const v = row[col];
        return typeof v === 'number' && Number.isFinite(v) ? v : this.medians[j];
      }),
    );

    // 2. StandardScaler
    this.means = new Array(d).fill(0);
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < d; j++) {
        this.means[j] += X[i][j];
      }
    }
    for (let j = 0; j < d; j++) this.means[j] /= n;

    this.stds = new Array(d).fill(0);
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < d; j++) {
        const diff = X[i][j] - this.means[j];
        this.stds[j] += diff * diff;
      }
    }
    for (let j = 0; j < d; j++) {
      this.stds[j] = Math.sqrt(this.stds[j] / n) || 1;
    }

    const Xstd = X.map((row) => row.map((v, j) => (v - this.means[j]) / this.stds[j]));

    // 3. Balanced class weights (matching sklearn class_weight='balanced')
    const posCount = labels.filter((y) => y === 1).length || 1;
    const negCount = labels.length - posCount || 1;
    const wPos = n / (2 * posCount);
    const wNeg = n / (2 * negCount);
    const sampleWeights = labels.map((y) => (y === 1 ? wPos : wNeg));

    // 4. L2-regularized Logistic Regression (C=1.0 -> lambda=1/n)
    this.weights = new Array(d).fill(0);
    this.bias = 0;
    const lr = 0.15;
    const lambda = 1.0 / n;
    const epochs = 800;

    for (let epoch = 0; epoch < epochs; epoch++) {
      const gradW = new Array(d).fill(0);
      let gradB = 0;

      for (let i = 0; i < n; i++) {
        let z = this.bias;
        for (let j = 0; j < d; j++) z += this.weights[j] * Xstd[i][j];
        const p = sigmoid(z);
        const err = (p - labels[i]) * sampleWeights[i];
        gradB += err;
        for (let j = 0; j < d; j++) {
          gradW[j] += err * Xstd[i][j];
        }
      }

      this.bias -= lr * (gradB / n);
      for (let j = 0; j < d; j++) {
        this.weights[j] -= lr * (gradW[j] / n + lambda * this.weights[j]);
      }
    }
  }

  scoreAndExplain(featureRow: Partial<FeatureRow>): {
    probability: number;
    tier: 'High' | 'Medium' | 'Low';
    drivers: RiskDriver[];
  } {
    const xStd = FEATURE_COLS.map((col, j) => {
      const raw = featureRow[col];
      const imputed = typeof raw === 'number' && Number.isFinite(raw) ? raw : this.medians[j];
      return (imputed - this.means[j]) / (this.stds[j] || 1);
    });

    let z = this.bias;
    for (let j = 0; j < FEATURE_COLS.length; j++) {
      z += this.weights[j] * xStd[j];
    }

    const prob = sigmoid(z);
    const tier: 'High' | 'Medium' | 'Low' =
      prob >= 0.65 ? 'High' : prob >= 0.35 ? 'Medium' : 'Low';

    const drivers: RiskDriver[] = FEATURE_COLS.map((col, idx) => {
      const contrib = this.weights[idx] * xStd[idx];
      const raw = featureRow[col];
      return {
        feature: col,
        label: FEATURE_LABELS[col],
        value: typeof raw === 'number' && Number.isFinite(raw) ? Math.round(raw * 100) / 100 : null,
        contribution: Math.round(contrib * 1000) / 1000,
        direction: contrib > 0 ? 'Increases Risk' : 'Reduces Risk',
      };
    });

    drivers.sort((a, b) => b.contribution - a.contribution);

    return {
      probability: Math.round(prob * 10000) / 10000,
      tier,
      drivers: drivers.slice(0, 3),
    };
  }
}

export function computeAttendanceTrendMap(
  attendance: AttendanceRecord[],
): Map<string, number> {
  const byStudent = new Map<string, AttendanceRecord[]>();
  for (const r of attendance) {
    const arr = byStudent.get(r.student_id) ?? [];
    arr.push(r);
    byStudent.set(r.student_id, arr);
  }

  const out = new Map<string, number>();
  for (const [sid, rows] of byStudent.entries()) {
    const uniqueDates = Array.from(new Set(rows.map((r) => r.period_date).filter(Boolean))).sort();
    if (uniqueDates.length >= 4) {
      const cutoff = uniqueDates[uniqueDates.length - 4];
      let recentAtt = 0;
      let recentHeld = 0;
      let earlyAtt = 0;
      let earlyHeld = 0;
      for (const r of rows) {
        if (r.period_date >= cutoff) {
          recentAtt += r.classes_attended;
          recentHeld += r.classes_held;
        } else {
          earlyAtt += r.classes_attended;
          earlyHeld += r.classes_held;
        }
      }
      const rPct = (100 * recentAtt) / Math.max(1, recentHeld);
      const ePct = (100 * earlyAtt) / Math.max(1, earlyHeld);
      out.set(sid, Math.round((rPct - ePct) * 100) / 100);
    } else {
      out.set(sid, 0);
    }
  }
  return out;
}

export function computeMarksTrendMap(marks: AssessmentMark[]): Map<string, number> {
  const byStudent = new Map<string, { ia1: number[]; ia2: number[] }>();
  for (const m of marks) {
    if (m.marks_obtained === null || m.marks_obtained === undefined || m.max_marks <= 0) continue;
    const pct = (100 * m.marks_obtained) / m.max_marks;
    const entry = byStudent.get(m.student_id) ?? { ia1: [], ia2: [] };
    const t = m.assessment_type.toUpperCase();
    if (t === 'IA1') entry.ia1.push(pct);
    else if (t === 'IA2') entry.ia2.push(pct);
    byStudent.set(m.student_id, entry);
  }

  const out = new Map<string, number>();
  for (const [sid, { ia1, ia2 }] of byStudent.entries()) {
    if (ia1.length && ia2.length) {
      const avg1 = ia1.reduce((a, b) => a + b, 0) / ia1.length;
      const avg2 = ia2.reduce((a, b) => a + b, 0) / ia2.length;
      out.set(sid, Math.round((avg2 - avg1) * 100) / 100);
    } else {
      out.set(sid, 0);
    }
  }
  return out;
}

export function enrichSummaryWithFeatures(
  summaries: StudentOverallSummary[],
  attendance: AttendanceRecord[],
  marks: AssessmentMark[],
): StudentOverallSummary[] {
  const attTrends = computeAttendanceTrendMap(attendance);
  const mkTrends = computeMarksTrendMap(marks);
  return summaries.map((s) => ({
    ...s,
    attendance_trend_delta: attTrends.get(s.student_id) ?? 0,
    marks_trend_delta: mkTrends.get(s.student_id) ?? 0,
  }));
}
