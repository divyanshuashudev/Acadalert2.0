export type UserRole = 'faculty' | 'admin' | 'student';

export interface UserProfile {
  id: string;
  institutional_id: string;
  full_name: string;
  email: string;
  department: string;
  semester: number;
  student_phone?: string;
  parent_phone?: string;
}

export interface AuthSession {
  token: string;
  user_id: string;
  email: string;
  role: UserRole;
  profile: UserProfile;
}

export interface Subject {
  subject_id: string;
  subject_code: string;
  subject_name: string;
  academic_term: string;
  department: string;
  min_attendance_pct: number;
  pass_mark_pct: number;
}

export interface AttendanceRecord {
  id: string;
  student_id: string;
  institutional_id: string;
  subject_id: string;
  subject_code: string;
  academic_term: string;
  period_key: string;
  period_date: string;
  classes_held: number;
  classes_attended: number;
  source_system: string;
  source_updated_at: string;
}

export interface AssessmentMark {
  id: string;
  student_id: string;
  institutional_id: string;
  subject_id: string;
  subject_code: string;
  academic_term: string;
  assessment_type: string;
  marks_obtained: number | null;
  max_marks: number;
  source_system: string;
  source_updated_at: string;
}

export interface RiskDriver {
  feature: string;
  label: string;
  value: number | null;
  contribution: number;
  direction: 'Increases Risk' | 'Reduces Risk';
}

export interface StudentOverallSummary {
  student_id: string;
  institutional_id: string;
  full_name: string;
  email: string;
  department: string;
  semester: number;
  student_phone: string;
  parent_phone: string;
  academic_term: string;
  enrolled_subjects: number;
  overall_attendance_pct: number;
  min_subject_attendance_pct: number;
  overall_marks_avg_pct: number;
  marks_std_dev: number;
  total_missing_assessments: number;
  low_attendance_subjects: number;
  below_pass_subjects: number;
  risk_probability: number;
  risk_tier: 'High' | 'Medium' | 'Low';
  top_factors: RiskDriver[];
  attendance_trend_delta?: number;
  marks_trend_delta?: number;
}

export interface StudentSubjectSummary {
  student_id: string;
  institutional_id: string;
  full_name: string;
  department: string;
  subject_id: string;
  subject_code: string;
  subject_name: string;
  academic_term: string;
  min_attendance_pct: number;
  pass_mark_pct: number;
  total_attended: number;
  total_held: number;
  attendance_pct: number;
  avg_marks_pct: number | null;
  missing_assessments: number;
  flag_low_attendance: boolean;
  flag_below_pass: boolean;
}

export interface IngestionLog {
  id: string;
  created_at: string;
  source: string;
  triggered_by: string | null;
  file_storage_path: string | null;
  rows_received: number;
  rows_upserted: number;
  rows_rejected: number;
  error_summary: Array<Record<string, unknown>>;
}

export interface IngestionPreviewResult {
  dataset_type: 'attendance' | 'marks';
  source_kind: string;
  total_rows: number;
  clean_rows: Record<string, unknown>[];
  quarantined_rows: Record<string, unknown>[];
}

export interface IngestionCommitResult {
  rows_received: number;
  rows_upserted: number;
  rows_rejected: number;
  db_rejected: Array<Record<string, unknown>>;
  storage_path: string | null;
}

export interface MlSimulationResult {
  probability: number;
  tier: 'High' | 'Medium' | 'Low';
  drivers: RiskDriver[];
}

export interface LinkedGoogleSheet {
  spreadsheetId: string;
  spreadsheetUrl: string;
  title: string;
  attendanceTab: string;
  marksTab: string;
  availableTabs: string[];
  lastSyncedAt: string | null;
}

export interface GoogleSheetSyncResult {
  spreadsheetId: string;
  title: string;
  attendance: {
    rows_received: number;
    rows_upserted: number;
    rows_rejected: number;
    quarantined: Record<string, unknown>[];
  };
  marks: {
    rows_received: number;
    rows_upserted: number;
    rows_rejected: number;
    quarantined: Record<string, unknown>[];
  };
  supabaseMirrored: boolean;
  supabaseError?: string;
  syncedAt: string;
}

export interface ParentAlertLog {
  id: string;
  sent_at: string;
  student_id: string;
  institutional_id: string;
  student_name: string;
  student_phone: string;
  parent_phone: string;
  attendance_pct: number;
  marks_pct: number;
  att_cutoff: number;
  pass_cutoff: number;
  message: string;
  pdf_filename: string;
  pdf_base64: string;
  delivery_channel: 'twilio_sms' | 'webhook' | 'portal_dispatch';
  status: 'sent' | 'failed';
  sent_by: string;
}

export interface MentorChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  createdAt: string;
}
