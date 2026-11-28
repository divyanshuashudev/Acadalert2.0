import type {
  AttendanceRecord,
  AssessmentMark,
  AuthSession,
  GoogleSheetSyncResult,
  IngestionCommitResult,
  IngestionLog,
  IngestionPreviewResult,
  LinkedGoogleSheet,
  MentorChatMessage,
  MlSimulationResult,
  ParentAlertLog,
  StudentOverallSummary,
  StudentSubjectSummary,
  Subject,
  UserProfile,
} from '../types';
import { getGoogleAccessToken } from './googleWorkspaceAuth';

const TOKEN_STORAGE_KEY = 'sw12_auth_token';

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setStoredToken(token: string | null): void {
  if (token) localStorage.setItem(TOKEN_STORAGE_KEY, token);
  else localStorage.removeItem(TOKEN_STORAGE_KEY);
}

async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
    headers['X-App-Session'] = token;
  }

  const resp = await fetch(url, { ...options, headers, credentials: 'include' });
  if (!resp.ok) {
    const body = await resp.json().catch(() => ({}));
    throw new Error(body.error || `Request failed (${resp.status})`);
  }
  return resp.json() as Promise<T>;
}

async function googleSheetsFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const appToken = getStoredToken();
  const googleToken = getGoogleAccessToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (appToken) {
    headers['X-App-Session'] = appToken;
  }
  if (googleToken) {
    headers.Authorization = `Bearer ${googleToken}`;
    headers['X-Google-Authorization'] = `Bearer ${googleToken}`;
  } else if (appToken) {
    headers.Authorization = `Bearer ${appToken}`;
  }

  const resp = await fetch(url, { ...options, headers, credentials: 'include' });
  if (!resp.ok) {
    const body = await resp.json().catch(() => ({}));
    throw new Error(body.error || `Request failed (${resp.status})`);
  }
  return resp.json() as Promise<T>;
}

export async function login(email: string, password: string): Promise<AuthSession> {
  const session = await apiFetch<AuthSession>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
  setStoredToken(session.token);
  return session;
}

export async function logout(): Promise<void> {
  try {
    await apiFetch('/api/auth/logout', { method: 'POST' });
  } finally {
    setStoredToken(null);
  }
}

export async function fetchMe(): Promise<AuthSession | null> {
  const token = getStoredToken();
  if (!token) return null;
  try {
    return await apiFetch<AuthSession>('/api/auth/me');
  } catch {
    setStoredToken(null);
    return null;
  }
}

export function fetchOverallSummary(): Promise<StudentOverallSummary[]> {
  return apiFetch<StudentOverallSummary[]>('/api/data/overall');
}

export function fetchSubjectSummary(): Promise<StudentSubjectSummary[]> {
  return apiFetch<StudentSubjectSummary[]>('/api/data/subjects-summary');
}

export function fetchAttendanceHistory(): Promise<AttendanceRecord[]> {
  return apiFetch<AttendanceRecord[]>('/api/data/attendance');
}

export function fetchMarksHistory(): Promise<AssessmentMark[]> {
  return apiFetch<AssessmentMark[]>('/api/data/marks');
}

export function fetchSubjects(): Promise<Subject[]> {
  return apiFetch<Subject[]>('/api/data/subjects');
}

export function fetchIngestionLogs(): Promise<IngestionLog[]> {
  return apiFetch<IngestionLog[]>('/api/data/ingestion-logs');
}

export function rescoreCohort(): Promise<{ ok: boolean; count: number }> {
  return apiFetch<{ ok: boolean; count: number }>('/api/ml/rescore', {
    method: 'POST',
  });
}

export function simulateMlRisk(features: Record<string, number>): Promise<MlSimulationResult> {
  return apiFetch<MlSimulationResult>('/api/ml/simulate', {
    method: 'POST',
    body: JSON.stringify(features),
  });
}

export function previewSpreadsheet(params: {
  fileBase64: string;
  filename: string;
  datasetType: 'attendance' | 'marks';
}): Promise<IngestionPreviewResult> {
  return apiFetch<IngestionPreviewResult>('/api/ingestion/preview', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export function commitSpreadsheet(params: {
  cleanRows: Record<string, unknown>[];
  quarantinedRows: Record<string, unknown>[];
  datasetType: 'attendance' | 'marks';
  sourceKind: string;
  filename: string;
}): Promise<IngestionCommitResult> {
  return apiFetch<IngestionCommitResult>('/api/ingestion/commit', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export async function downloadSampleFile(filename: string): Promise<void> {
  const token = getStoredToken();
  const resp = await fetch(`/api/sample/${encodeURIComponent(filename)}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!resp.ok) throw new Error('Failed to download sample file');
  const blob = await resp.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function fetchGoogleSheetStatus(): Promise<{
  linkedSheet: LinkedGoogleSheet | null;
  supabaseConfigured: boolean;
}> {
  return apiFetch('/api/google-sheets/status');
}

export function createPrepopulatedGoogleSheet(title?: string): Promise<{
  sheet: LinkedGoogleSheet;
  attendanceRowsWritten: number;
  marksRowsWritten: number;
}> {
  return googleSheetsFetch('/api/google-sheets/create', {
    method: 'POST',
    body: JSON.stringify({ title }),
  });
}

export function linkExistingGoogleSheet(spreadsheetIdOrUrl: string): Promise<{
  sheet: LinkedGoogleSheet;
}> {
  return googleSheetsFetch('/api/google-sheets/link', {
    method: 'POST',
    body: JSON.stringify({ spreadsheetIdOrUrl }),
  });
}

export function syncFromLinkedGoogleSheet(params?: {
  spreadsheetId?: string;
  attendanceTab?: string;
  marksTab?: string;
}): Promise<GoogleSheetSyncResult> {
  return googleSheetsFetch('/api/google-sheets/sync', {
    method: 'POST',
    body: JSON.stringify(params ?? {}),
  });
}

export function pushToLinkedGoogleSheet(params?: {
  spreadsheetId?: string;
  attendanceTab?: string;
  marksTab?: string;
}): Promise<{ attendanceRowsWritten: number; marksRowsWritten: number; syncedAt: string }> {
  return googleSheetsFetch('/api/google-sheets/push', {
    method: 'POST',
    body: JSON.stringify(params ?? {}),
  });
}

export function updateStudentContacts(
  studentId: string,
  studentPhone: string,
  parentPhone: string,
): Promise<UserProfile> {
  return apiFetch(`/api/students/${encodeURIComponent(studentId)}/contacts`, {
    method: 'PATCH',
    body: JSON.stringify({
      student_phone: studentPhone,
      parent_phone: parentPhone,
    }),
  });
}

export function fetchParentAlerts(): Promise<ParentAlertLog[]> {
  return apiFetch('/api/notifications/parent-alerts');
}

export function sendParentAlert(params: {
  student_id: string;
  att_cutoff: number;
  pass_cutoff: number;
  pdf_base64: string;
  pdf_filename: string;
  custom_message?: string;
}): Promise<ParentAlertLog> {
  return apiFetch('/api/notifications/parent-alert', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export async function streamMentorChat(params: {
  message: string;
  history: Array<Pick<MentorChatMessage, 'role' | 'text'>>;
  onDelta: (delta: string) => void;
  signal?: AbortSignal;
}): Promise<void> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
    headers['X-App-Session'] = token;
  }

  const resp = await fetch('/api/mentor/chat', {
    method: 'POST',
    headers,
    credentials: 'include',
    signal: params.signal,
    body: JSON.stringify({
      message: params.message,
      history: params.history,
    }),
  });

  const contentType = resp.headers.get('content-type') || '';
  if (!resp.ok || !contentType.includes('text/event-stream')) {
    const body = await resp.json().catch(() => ({}));
    throw new Error(body.error || `Mentor request failed (${resp.status})`);
  }

  const reader = resp.body?.getReader();
  if (!reader) {
    throw new Error('Streaming response body unavailable.');
  }

  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('data:')) continue;
      const jsonStr = trimmed.slice(5).trim();
      if (!jsonStr) continue;
      let payload: { delta?: string; done?: boolean; error?: string };
      try {
        payload = JSON.parse(jsonStr);
      } catch {
        continue;
      }
      if (payload.error) {
        throw new Error(payload.error);
      }
      if (payload.delta) {
        params.onDelta(payload.delta);
      }
    }
  }
}

