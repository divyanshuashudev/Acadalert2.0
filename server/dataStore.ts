import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type {
  AssessmentMark,
  AttendanceRecord,
  AuthSession,
  IngestionLog,
  LinkedGoogleSheet,
  ParentAlertLog,
  RiskDriver,
  StudentOverallSummary,
  StudentSubjectSummary,
  Subject,
  UserProfile,
  UserRole,
} from '../src/types.js';
import {
  computeAttendanceTrendMap,
  computeMarksTrendMap,
  LogisticRiskModel,
  type FeatureRow,
} from './mlPipeline.js';

const FIRST_NAMES = [
  'Aarav', 'Ananya', 'Rohan', 'Diya', 'Kabir', 'Meera', 'Vihaan', 'Ishita',
  'Arjun', 'Kavya', 'Aditya', 'Sanya', 'Reyansh', 'Nisha', 'Siddharth', 'Tanvi',
  'Pranav', 'Riya', 'Dev', 'Aisha', 'Yash', 'Neha', 'Harsh', 'Pooja',
];

const LAST_NAMES = [
  'Sharma', 'Verma', 'Patel', 'Iyer', 'Nair', 'Kulkarni', 'Gupta', 'Reddy',
  'Singh', 'Mehta', 'Joshi', 'Rao', 'Das', 'Bhatia', 'Chauhan', 'Malhotra',
];

const SUBJECT_DEFS: Array<[string, string, string]> = [
  ['CS301', 'Data Structures & Algorithms', 'Computer Science'],
  ['CS302', 'Database Management Systems', 'Computer Science'],
  ['CS303', 'Operating Systems', 'Computer Science'],
  ['CS304', 'Machine Learning Foundations', 'Computer Science'],
  ['EC301', 'Digital Signal Processing', 'Electronics'],
  ['EC302', 'Embedded Microcontrollers', 'Electronics'],
];

interface UserAccount {
  user_id: string;
  email: string;
  password: string;
  role: UserRole;
  profile: UserProfile;
}

interface MlPredictionRecord {
  student_id: string;
  academic_term: string;
  model_version: string;
  risk_probability: number;
  risk_tier: 'High' | 'Medium' | 'Low';
  top_factors: RiskDriver[];
}

function parseSimpleCsv(filePath: string): Record<string, string>[] {
  const raw = fs.readFileSync(filePath, 'utf-8');
  const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];
  const headers = lines[0].split(',').map((h) => h.trim());
  const out: Record<string, string>[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(',');
    const row: Record<string, string> = {};
    for (let j = 0; j < headers.length; j++) {
      row[headers[j]] = (cols[j] ?? '').trim();
    }
    out.push(row);
  }
  return out;
}

function stdDev(values: number[]): number {
  if (values.length <= 1) return 0;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const variance = values.reduce((acc, v) => acc + (v - mean) ** 2, 0) / values.length;
  return Math.sqrt(variance);
}

class AcadgradeStore {
  usersByEmail = new Map<string, UserAccount>();
  studentsByRoll = new Map<string, UserAccount>();
  studentsById = new Map<string, UserAccount>();
  sessions = new Map<string, AuthSession>();

  subjects: Subject[] = [];
  subjectsByCode = new Map<string, Subject>();

  attendanceMap = new Map<string, AttendanceRecord>();
  marksMap = new Map<string, AssessmentMark>();
  mlPredictions = new Map<string, MlPredictionRecord>();
  ingestionLogs: IngestionLog[] = [];
  parentAlerts: ParentAlertLog[] = [];
  linkedSheet: LinkedGoogleSheet | null = null;

  riskModel = new LogisticRiskModel();

  constructor() {
    this.seedInitialData();
  }

  private seedInitialData(): void {
    // 1. Faculty account
    const facultyId = 'fac-001';
    const facultyAccount: UserAccount = {
      user_id: facultyId,
      email: 'faculty@sw12.edu',
      password: 'Faculty@1234',
      role: 'faculty',
      profile: {
        id: facultyId,
        institutional_id: 'FAC001',
        full_name: 'Dr. Vikram Deshmukh',
        email: 'faculty@sw12.edu',
        department: 'Computer Science',
        semester: 1,
      },
    };
    this.usersByEmail.set(facultyAccount.email, facultyAccount);

    // 2. Subjects
    this.subjects = SUBJECT_DEFS.map(([code, name, dept], idx) => ({
      subject_id: `subj-${idx + 1}`,
      subject_code: code,
      subject_name: name,
      academic_term: '2026-FALL',
      department: dept,
      min_attendance_pct: 75.0,
      pass_mark_pct: 40.0,
    }));
    for (const s of this.subjects) {
      this.subjectsByCode.set(s.subject_code, s);
    }

    // 3. 60 Synthetic Student accounts (matching scripts/generate_synthetic_data.py)
    const nStudents = 60;
    for (let i = 1; i <= nStudents; i++) {
      const roll = `STU${String(i).padStart(3, '0')}`;
      const name = `${FIRST_NAMES[i % FIRST_NAMES.length]} ${LAST_NAMES[(i * 3) % LAST_NAMES.length]}`;
      const dept = i <= Math.floor(nStudents * 0.68) ? 'Computer Science' : 'Electronics';
      const email = `stu${String(i).padStart(3, '0')}@sw12.edu`;
      const uid = `stu-${String(i).padStart(3, '0')}`;
      const stuPhone = `+91 98100${String(10000 + i * 137).slice(-5)}`;
      const parPhone = `+91 98200${String(20000 + i * 241).slice(-5)}`;
      const acc: UserAccount = {
        user_id: uid,
        email,
        password: 'Student@1234',
        role: 'student',
        profile: {
          id: uid,
          institutional_id: roll,
          full_name: name,
          email,
          department: dept,
          semester: 5,
          student_phone: stuPhone,
          parent_phone: parPhone,
        },
      };
      this.usersByEmail.set(email, acc);
      this.studentsByRoll.set(roll, acc);
      this.studentsById.set(uid, acc);
    }

    // 4. Load sample CSVs from data/
    const cwdDataDir = path.resolve(process.cwd(), 'data');
    const relDataDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'data');
    const dataDir = fs.existsSync(cwdDataDir) ? cwdDataDir : relDataDir;
    const attCsvPath = path.join(dataDir, 'sample_attendance.csv');
    const mkCsvPath = path.join(dataDir, 'sample_marks.csv');

    const nowIso = new Date().toISOString();
    let attRowsCount = 0;
    let mkRowsCount = 0;

    if (fs.existsSync(attCsvPath)) {
      const rows = parseSimpleCsv(attCsvPath);
      for (const r of rows) {
        const student = this.studentsByRoll.get(r.institutional_id);
        const subject = this.subjectsByCode.get(r.subject_code);
        if (!student || !subject) continue;
        const term = r.academic_term || '2026-FALL';
        const key = `${r.institutional_id}|${r.subject_code}|${term}|${r.period_key}`;
        this.attendanceMap.set(key, {
          id: `att-${key}`,
          student_id: student.user_id,
          institutional_id: r.institutional_id,
          subject_id: subject.subject_id,
          subject_code: r.subject_code,
          academic_term: term,
          period_key: r.period_key,
          period_date: r.period_date,
          classes_held: Number(r.classes_held) || 0,
          classes_attended: Number(r.classes_attended) || 0,
          source_system: 'seed_script',
          source_updated_at: nowIso,
        });
        attRowsCount++;
      }
    }

    if (fs.existsSync(mkCsvPath)) {
      const rows = parseSimpleCsv(mkCsvPath);
      for (const r of rows) {
        const student = this.studentsByRoll.get(r.institutional_id);
        const subject = this.subjectsByCode.get(r.subject_code);
        if (!student || !subject) continue;
        const term = r.academic_term || '2026-FALL';
        const key = `${r.institutional_id}|${r.subject_code}|${term}|${r.assessment_type}`;
        const obt = r.marks_obtained === '' || r.marks_obtained === undefined ? null : Number(r.marks_obtained);
        this.marksMap.set(key, {
          id: `mk-${key}`,
          student_id: student.user_id,
          institutional_id: r.institutional_id,
          subject_id: subject.subject_id,
          subject_code: r.subject_code,
          academic_term: term,
          assessment_type: r.assessment_type,
          marks_obtained: obt !== null && Number.isFinite(obt) ? obt : null,
          max_marks: Number(r.max_marks) || 50,
          source_system: 'seed_script',
          source_updated_at: nowIso,
        });
        mkRowsCount++;
      }
    }

    // 5. Train LogisticRiskModel on the synthetic cohort & persist initial predictions
    this.trainModelAndScoreCohort();

    // 6. Seed initial ingestion audit log
    this.ingestionLogs.push({
      id: 'log-seed-1',
      created_at: nowIso,
      source: 'seed_script',
      triggered_by: facultyId,
      file_storage_path: 'data/sample_attendance.csv + data/sample_marks.csv',
      rows_received: attRowsCount + mkRowsCount,
      rows_upserted: attRowsCount + mkRowsCount,
      rows_rejected: 0,
      error_summary: [],
    });
  }

  private trainModelAndScoreCohort(): void {
    const rawOverall = this.computeBaseOverallSummary();
    const attList = Array.from(this.attendanceMap.values());
    const mkList = Array.from(this.marksMap.values());
    const attTrends = computeAttendanceTrendMap(attList);
    const mkTrends = computeMarksTrendMap(mkList);

    const featureRows: FeatureRow[] = [];
    const labels: number[] = [];

    for (const s of rawOverall) {
      const attDelta = attTrends.get(s.student_id) ?? 0;
      const mkDelta = mkTrends.get(s.student_id) ?? 0;
      const feat: FeatureRow = {
        overall_attendance_pct: s.overall_attendance_pct,
        min_subject_attendance_pct: s.min_subject_attendance_pct,
        attendance_trend_delta: attDelta,
        overall_marks_avg_pct: s.overall_marks_avg_pct,
        marks_trend_delta: mkDelta,
        marks_std_dev: s.marks_std_dev,
        total_missing_assessments: s.total_missing_assessments,
      };
      featureRows.push(feat);

      // Synthetic end-term latent risk signal (matching scripts/generate_synthetic_data.py)
      const latentRisk =
        -0.08 * (feat.overall_attendance_pct - 75.0) -
        0.07 * (feat.overall_marks_avg_pct - 50.0) -
        0.06 * feat.attendance_trend_delta -
        0.05 * feat.marks_trend_delta +
        0.45 * feat.total_missing_assessments;
      labels.push(1 / (1 + Math.exp(-latentRisk)) > 0.5 ? 1 : 0);
    }

    this.riskModel.fit(featureRows, labels);
    this.rescoreAllStudents();
  }

  rescoreAllStudents(): number {
    const rawOverall = this.computeBaseOverallSummary();
    const attList = Array.from(this.attendanceMap.values());
    const mkList = Array.from(this.marksMap.values());
    const attTrends = computeAttendanceTrendMap(attList);
    const mkTrends = computeMarksTrendMap(mkList);

    for (const s of rawOverall) {
      const feat: FeatureRow = {
        overall_attendance_pct: s.overall_attendance_pct,
        min_subject_attendance_pct: s.min_subject_attendance_pct,
        attendance_trend_delta: attTrends.get(s.student_id) ?? 0,
        overall_marks_avg_pct: s.overall_marks_avg_pct,
        marks_trend_delta: mkTrends.get(s.student_id) ?? 0,
        marks_std_dev: s.marks_std_dev,
        total_missing_assessments: s.total_missing_assessments,
      };
      const { probability, tier, drivers } = this.riskModel.scoreAndExplain(feat);
      this.mlPredictions.set(s.student_id, {
        student_id: s.student_id,
        academic_term: '2026-FALL',
        model_version: 'logreg-v1.0',
        risk_probability: probability,
        risk_tier: tier,
        top_factors: drivers,
      });
    }
    return rawOverall.length;
  }

  private signSessionPayload(email: string): string {
    const secret = process.env.SESSION_SECRET || 'dev-sw12-session-secret';
    const exp = Date.now() + 86400 * 1000;
    const payloadB64 = Buffer.from(JSON.stringify({ email, exp }), 'utf8').toString('base64url');
    const sig = crypto.createHmac('sha256', secret).update(payloadB64).digest('base64url');
    return `${payloadB64}.${sig}`;
  }

  private verifySessionToken(token: string): string | null {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [payloadB64, sig] = parts;
    const secret = process.env.SESSION_SECRET || 'dev-sw12-session-secret';
    const expectedSig = crypto.createHmac('sha256', secret).update(payloadB64).digest('base64url');
    if (sig.length !== expectedSig.length) return null;
    if (!crypto.timingSafeEqual(Buffer.from(sig, 'utf8'), Buffer.from(expectedSig, 'utf8'))) {
      return null;
    }
    try {
      const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
        email?: string;
        exp?: number;
      };
      if (!parsed.email || typeof parsed.exp !== 'number' || Date.now() > parsed.exp) {
        return null;
      }
      return parsed.email;
    } catch {
      return null;
    }
  }

  private revokedTokens = new Set<string>();

  authenticate(email: string, password: string): AuthSession {
    const user = this.usersByEmail.get(email.trim().toLowerCase());
    if (!user || user.password !== password) {
      throw new Error('Invalid login credentials.');
    }
    const token = this.signSessionPayload(user.email);
    const session: AuthSession = {
      token,
      user_id: user.user_id,
      email: user.email,
      role: user.role,
      profile: user.profile,
    };
    this.sessions.set(token, session);
    return session;
  }

  getSession(token: string | undefined): AuthSession | null {
    if (!token || this.revokedTokens.has(token)) return null;
    const cached = this.sessions.get(token);
    if (cached) return cached;

    const email = this.verifySessionToken(token);
    if (!email) return null;
    const user = this.usersByEmail.get(email.toLowerCase());
    if (!user) return null;

    const session: AuthSession = {
      token,
      user_id: user.user_id,
      email: user.email,
      role: user.role,
      profile: user.profile,
    };
    this.sessions.set(token, session);
    return session;
  }

  logout(token: string | undefined): void {
    if (token) {
      this.sessions.delete(token);
      this.revokedTokens.add(token);
    }
  }

  getAttendanceRecords(studentIdFilter?: string): AttendanceRecord[] {
    const all = Array.from(this.attendanceMap.values());
    return studentIdFilter ? all.filter((r) => r.student_id === studentIdFilter) : all;
  }

  getMarksRecords(studentIdFilter?: string): AssessmentMark[] {
    const all = Array.from(this.marksMap.values());
    return studentIdFilter ? all.filter((r) => r.student_id === studentIdFilter) : all;
  }

  getSubjectSummary(studentIdFilter?: string): StudentSubjectSummary[] {
    const aggMap = new Map<
      string,
      {
        student_id: string;
        subject_id: string;
        academic_term: string;
        total_attended: number;
        total_held: number;
        marks_pcts: number[];
        missing_assessments: number;
      }
    >();

    for (const r of this.attendanceMap.values()) {
      if (studentIdFilter && r.student_id !== studentIdFilter) continue;
      const k = `${r.student_id}|${r.subject_id}`;
      const curr = aggMap.get(k) ?? {
        student_id: r.student_id,
        subject_id: r.subject_id,
        academic_term: r.academic_term,
        total_attended: 0,
        total_held: 0,
        marks_pcts: [],
        missing_assessments: 0,
      };
      curr.total_attended += r.classes_attended;
      curr.total_held += r.classes_held;
      aggMap.set(k, curr);
    }

    for (const m of this.marksMap.values()) {
      if (studentIdFilter && m.student_id !== studentIdFilter) continue;
      const k = `${m.student_id}|${m.subject_id}`;
      const curr = aggMap.get(k) ?? {
        student_id: m.student_id,
        subject_id: m.subject_id,
        academic_term: m.academic_term,
        total_attended: 0,
        total_held: 0,
        marks_pcts: [],
        missing_assessments: 0,
      };
      if (m.marks_obtained === null || m.marks_obtained === undefined) {
        curr.missing_assessments += 1;
      } else if (m.max_marks > 0) {
        curr.marks_pcts.push((100 * m.marks_obtained) / m.max_marks);
      }
      aggMap.set(k, curr);
    }

    const out: StudentSubjectSummary[] = [];
    for (const entry of aggMap.values()) {
      const student = this.studentsById.get(entry.student_id);
      const subject = this.subjects.find((s) => s.subject_id === entry.subject_id);
      if (!student || !subject) continue;
      const attPct =
        entry.total_held > 0
          ? Math.round((1000 * entry.total_attended) / entry.total_held) / 10
          : 0;
      const avgMarks =
        entry.marks_pcts.length > 0
          ? Math.round(
              (10 * entry.marks_pcts.reduce((a, b) => a + b, 0)) /
                entry.marks_pcts.length,
            ) / 10
          : null;
      out.push({
        student_id: student.user_id,
        institutional_id: student.profile.institutional_id,
        full_name: student.profile.full_name,
        department: student.profile.department,
        subject_id: subject.subject_id,
        subject_code: subject.subject_code,
        subject_name: subject.subject_name,
        academic_term: entry.academic_term,
        min_attendance_pct: subject.min_attendance_pct,
        pass_mark_pct: subject.pass_mark_pct,
        total_attended: entry.total_attended,
        total_held: entry.total_held,
        attendance_pct: attPct,
        avg_marks_pct: avgMarks,
        missing_assessments: entry.missing_assessments,
        flag_low_attendance: attPct < subject.min_attendance_pct,
        flag_below_pass: avgMarks !== null && avgMarks < subject.pass_mark_pct,
      });
    }

    return out.sort(
      (a, b) =>
        a.institutional_id.localeCompare(b.institutional_id) ||
        a.subject_code.localeCompare(b.subject_code),
    );
  }

  private computeBaseOverallSummary(studentIdFilter?: string): StudentOverallSummary[] {
    const subjRows = this.getSubjectSummary(studentIdFilter);
    const byStudent = new Map<string, StudentSubjectSummary[]>();
    for (const r of subjRows) {
      const list = byStudent.get(r.student_id) ?? [];
      list.push(r);
      byStudent.set(r.student_id, list);
    }

    const out: StudentOverallSummary[] = [];
    for (const [sid, rows] of byStudent.entries()) {
      const student = this.studentsById.get(sid);
      if (!student) continue;
      const attPcts = rows.map((r) => r.attendance_pct);
      const mkPcts = rows.map((r) => r.avg_marks_pct).filter((v): v is number => v !== null);
      const overallAtt =
        attPcts.length > 0
          ? Math.round((10 * attPcts.reduce((a, b) => a + b, 0)) / attPcts.length) / 10
          : 0;
      const minAtt = attPcts.length > 0 ? Math.min(...attPcts) : 0;
      const overallMk =
        mkPcts.length > 0
          ? Math.round((10 * mkPcts.reduce((a, b) => a + b, 0)) / mkPcts.length) / 10
          : 35.0;
      const mkStd = Math.round(stdDev(mkPcts) * 100) / 100;
      const totalMissing = rows.reduce((acc, r) => acc + r.missing_assessments, 0);
      const lowAttCount = rows.filter((r) => r.flag_low_attendance).length;
      const belowPassCount = rows.filter((r) => r.flag_below_pass).length;

      const pred = this.mlPredictions.get(sid);
      out.push({
        student_id: sid,
        institutional_id: student.profile.institutional_id,
        full_name: student.profile.full_name,
        email: student.profile.email,
        department: student.profile.department,
        semester: student.profile.semester,
        student_phone: student.profile.student_phone ?? '',
        parent_phone: student.profile.parent_phone ?? '',
        academic_term: '2026-FALL',
        enrolled_subjects: rows.length,
        overall_attendance_pct: overallAtt,
        min_subject_attendance_pct: minAtt,
        overall_marks_avg_pct: overallMk,
        marks_std_dev: mkStd,
        total_missing_assessments: totalMissing,
        low_attendance_subjects: lowAttCount,
        below_pass_subjects: belowPassCount,
        risk_probability: pred?.risk_probability ?? 0,
        risk_tier: pred?.risk_tier ?? 'Low',
        top_factors: pred?.top_factors ?? [],
      });
    }

    return out.sort((a, b) => a.institutional_id.localeCompare(b.institutional_id));
  }

  getOverallSummary(studentIdFilter?: string): StudentOverallSummary[] {
    const base = this.computeBaseOverallSummary(studentIdFilter);
    const attList = this.getAttendanceRecords(studentIdFilter);
    const mkList = this.getMarksRecords(studentIdFilter);
    const attTrends = computeAttendanceTrendMap(attList);
    const mkTrends = computeMarksTrendMap(mkList);
    return base.map((s) => ({
      ...s,
      attendance_trend_delta: attTrends.get(s.student_id) ?? 0,
      marks_trend_delta: mkTrends.get(s.student_id) ?? 0,
    }));
  }

  upsertAttendanceBatch(
    rows: Array<Record<string, unknown>>,
    sourceSystem: string,
  ): { rows_upserted: number; rows_rejected: number; rejected: Array<Record<string, unknown>> } {
    let upserted = 0;
    const rejected: Array<Record<string, unknown>> = [];
    const nowIso = new Date().toISOString();

    for (const raw of rows) {
      const instId = String(raw.institutional_id ?? '').trim().toUpperCase();
      const subjCode = String(raw.subject_code ?? '').trim().toUpperCase();
      const term = String(raw.academic_term || '2026-FALL').trim();
      const periodKey = String(raw.period_key ?? '').trim();
      const periodDate = String(raw.period_date ?? '').trim();
      const held = Number(raw.classes_held);
      const attended = Number(raw.classes_attended);

      const student = this.studentsByRoll.get(instId);
      const subject = this.subjectsByCode.get(subjCode);
      if (!student) {
        rejected.push({ institutional_id: instId || 'UNKNOWN', rejection_reason: `Unknown student roll: ${instId}` });
        continue;
      }
      if (!subject) {
        rejected.push({ institutional_id: instId, rejection_reason: `Unknown subject code: ${subjCode}` });
        continue;
      }
      if (!periodKey || !periodDate || !Number.isInteger(held) || !Number.isInteger(attended) || held < 0 || attended < 0 || attended > held) {
        rejected.push({ institutional_id: instId, rejection_reason: 'Invalid attendance bounds or period fields' });
        continue;
      }

      const key = `${instId}|${subjCode}|${term}|${periodKey}`;
      const incomingTs = String(raw.source_updated_at || nowIso);
      const existing = this.attendanceMap.get(key);
      if (existing && existing.source_updated_at > incomingTs) {
        continue;
      }

      this.attendanceMap.set(key, {
        id: `att-${key}`,
        student_id: student.user_id,
        institutional_id: instId,
        subject_id: subject.subject_id,
        subject_code: subjCode,
        academic_term: term,
        period_key: periodKey,
        period_date: periodDate,
        classes_held: held,
        classes_attended: attended,
        source_system: sourceSystem,
        source_updated_at: incomingTs,
      });
      upserted++;
    }

    return { rows_upserted: upserted, rows_rejected: rejected.length, rejected };
  }

  upsertMarksBatch(
    rows: Array<Record<string, unknown>>,
    sourceSystem: string,
  ): { rows_upserted: number; rows_rejected: number; rejected: Array<Record<string, unknown>> } {
    let upserted = 0;
    const rejected: Array<Record<string, unknown>> = [];
    const nowIso = new Date().toISOString();

    for (const raw of rows) {
      const instId = String(raw.institutional_id ?? '').trim().toUpperCase();
      const subjCode = String(raw.subject_code ?? '').trim().toUpperCase();
      const term = String(raw.academic_term || '2026-FALL').trim();
      const assessmentType = String(raw.assessment_type ?? '').trim();
      const maxMarks = Number(raw.max_marks);
      const marksObtained =
        raw.marks_obtained === null || raw.marks_obtained === undefined || raw.marks_obtained === ''
          ? null
          : Number(raw.marks_obtained);

      const student = this.studentsByRoll.get(instId);
      const subject = this.subjectsByCode.get(subjCode);
      if (!student) {
        rejected.push({ institutional_id: instId || 'UNKNOWN', rejection_reason: `Unknown student roll: ${instId}` });
        continue;
      }
      if (!subject) {
        rejected.push({ institutional_id: instId, rejection_reason: `Unknown subject code: ${subjCode}` });
        continue;
      }
      if (
        !assessmentType ||
        !Number.isFinite(maxMarks) ||
        maxMarks <= 0 ||
        (marksObtained !== null && (!Number.isFinite(marksObtained) || marksObtained < 0 || marksObtained > maxMarks))
      ) {
        rejected.push({ institutional_id: instId, rejection_reason: 'Invalid marks bounds or assessment type' });
        continue;
      }

      const key = `${instId}|${subjCode}|${term}|${assessmentType}`;
      const incomingTs = String(raw.source_updated_at || nowIso);
      const existing = this.marksMap.get(key);
      if (existing && existing.source_updated_at > incomingTs) {
        continue;
      }

      this.marksMap.set(key, {
        id: `mk-${key}`,
        student_id: student.user_id,
        institutional_id: instId,
        subject_id: subject.subject_id,
        subject_code: subjCode,
        academic_term: term,
        assessment_type: assessmentType,
        marks_obtained: marksObtained,
        max_marks: maxMarks,
        source_system: sourceSystem,
        source_updated_at: incomingTs,
      });
      upserted++;
    }

    return { rows_upserted: upserted, rows_rejected: rejected.length, rejected };
  }

  updateStudentPhones(
    studentId: string,
    studentPhone: string,
    parentPhone: string,
  ): UserProfile {
    const acc = this.studentsById.get(studentId);
    if (!acc) {
      throw new Error('Student not found.');
    }
    acc.profile.student_phone = studentPhone.trim();
    acc.profile.parent_phone = parentPhone.trim();
    return acc.profile;
  }
}

export const dataStore = new AcadgradeStore();
