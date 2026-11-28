import type { GoogleSheetSyncResult, LinkedGoogleSheet } from '../src/types.js';
import { dataStore } from './dataStore.js';
import { mirrorBatchToSupabase } from './supabaseMirror.js';

const SHEETS_API_BASE = 'https://sheets.googleapis.com/v4/spreadsheets';

export function extractSpreadsheetId(input: string): string {
  const trimmed = input.trim();
  const match = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (match?.[1]) return match[1];
  return trimmed;
}

async function googleFetch<T>(url: string, accessToken: string, init: RequestInit = {}): Promise<T> {
  const resp = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(init.headers as Record<string, string> | undefined),
    },
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    const msg =
      (data as { error?: { message?: string } })?.error?.message ||
      `Google Sheets API error (${resp.status})`;
    throw new Error(msg);
  }
  return data as T;
}

interface SpreadsheetMetadata {
  spreadsheetId: string;
  spreadsheetUrl: string;
  properties?: { title?: string };
  sheets?: Array<{ properties?: { sheetId?: number; title?: string } }>;
}

export async function inspectGoogleSheet(
  spreadsheetIdOrUrl: string,
  accessToken: string,
): Promise<LinkedGoogleSheet> {
  const id = extractSpreadsheetId(spreadsheetIdOrUrl);
  const meta = await googleFetch<SpreadsheetMetadata>(
    `${SHEETS_API_BASE}/${encodeURIComponent(id)}?fields=spreadsheetId,spreadsheetUrl,properties.title,sheets.properties`,
    accessToken,
  );
  const tabs = (meta.sheets ?? [])
    .map((s) => s.properties?.title)
    .filter((t): t is string => Boolean(t));

  const attendanceTab =
    tabs.find((t) => t.toLowerCase() === 'attendance') ?? tabs[0] ?? 'Attendance';
  const marksTab =
    tabs.find((t) => t.toLowerCase() === 'marks') ?? tabs[1] ?? tabs[0] ?? 'Marks';

  const linked: LinkedGoogleSheet = {
    spreadsheetId: meta.spreadsheetId,
    spreadsheetUrl: meta.spreadsheetUrl,
    title: meta.properties?.title || 'Linked Google Sheet',
    attendanceTab,
    marksTab,
    availableTabs: tabs,
    lastSyncedAt: dataStore.linkedSheet?.spreadsheetId === meta.spreadsheetId
      ? dataStore.linkedSheet.lastSyncedAt
      : null,
  };
  dataStore.linkedSheet = linked;
  return linked;
}

function buildAttendanceValues(): Array<Array<string | number>> {
  const header = [
    'institutional_id',
    'subject_code',
    'academic_term',
    'period_key',
    'period_date',
    'classes_held',
    'classes_attended',
  ];
  const rows = dataStore
    .getAttendanceRecords()
    .sort(
      (a, b) =>
        a.institutional_id.localeCompare(b.institutional_id) ||
        a.subject_code.localeCompare(b.subject_code) ||
        a.period_key.localeCompare(b.period_key),
    )
    .map((r) => [
      r.institutional_id,
      r.subject_code,
      r.academic_term,
      r.period_key,
      r.period_date,
      r.classes_held,
      r.classes_attended,
    ]);
  return [header, ...rows];
}

function buildMarksValues(): Array<Array<string | number>> {
  const header = [
    'institutional_id',
    'subject_code',
    'academic_term',
    'assessment_type',
    'marks_obtained',
    'max_marks',
  ];
  const rows = dataStore
    .getMarksRecords()
    .sort(
      (a, b) =>
        a.institutional_id.localeCompare(b.institutional_id) ||
        a.subject_code.localeCompare(b.subject_code) ||
        a.assessment_type.localeCompare(b.assessment_type),
    )
    .map((m) => [
      m.institutional_id,
      m.subject_code,
      m.academic_term,
      m.assessment_type,
      m.marks_obtained === null ? '' : m.marks_obtained,
      m.max_marks,
    ]);
  return [header, ...rows];
}

export async function createPrepopulatedGoogleSheet(
  accessToken: string,
  title = 'SW-12 Acadgrade Live Attendance & Marks',
): Promise<{
  sheet: LinkedGoogleSheet;
  attendanceRowsWritten: number;
  marksRowsWritten: number;
}> {
  const created = await googleFetch<SpreadsheetMetadata>(SHEETS_API_BASE, accessToken, {
    method: 'POST',
    body: JSON.stringify({
      properties: { title },
      sheets: [
        {
          properties: {
            sheetId: 0,
            title: 'Attendance',
            gridProperties: { frozenRowCount: 1 },
          },
        },
        {
          properties: {
            sheetId: 1,
            title: 'Marks',
            gridProperties: { frozenRowCount: 1 },
          },
        },
      ],
    }),
  });

  const attValues = buildAttendanceValues();
  const mkValues = buildMarksValues();

  await googleFetch(
    `${SHEETS_API_BASE}/${encodeURIComponent(created.spreadsheetId)}/values:batchUpdate`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data: [
          { range: 'Attendance!A1', values: attValues },
          { range: 'Marks!A1', values: mkValues },
        ],
      }),
    },
  );

  // Format header rows nicely with SW-12 dark navy + cyan text
  await googleFetch(
    `${SHEETS_API_BASE}/${encodeURIComponent(created.spreadsheetId)}:batchUpdate`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        requests: [0, 1].map((sheetId) => ({
          repeatCell: {
            range: { sheetId, startRowIndex: 0, endRowIndex: 1 },
            cell: {
              userEnteredFormat: {
                backgroundColor: { red: 0.06, green: 0.09, blue: 0.16 },
                textFormat: {
                  foregroundColor: { red: 0.0, green: 0.96, blue: 0.83 },
                  bold: true,
                },
              },
            },
            fields: 'userEnteredFormat(backgroundColor,textFormat)',
          },
        })),
      }),
    },
  );

  const nowIso = new Date().toISOString();
  const linked: LinkedGoogleSheet = {
    spreadsheetId: created.spreadsheetId,
    spreadsheetUrl: created.spreadsheetUrl,
    title: created.properties?.title || title,
    attendanceTab: 'Attendance',
    marksTab: 'Marks',
    availableTabs: ['Attendance', 'Marks'],
    lastSyncedAt: nowIso,
  };
  dataStore.linkedSheet = linked;

  dataStore.ingestionLogs.unshift({
    id: `log-gs-create-${Date.now()}`,
    created_at: nowIso,
    source: 'google_sheets_created',
    triggered_by: null,
    file_storage_path: created.spreadsheetUrl,
    rows_received: (attValues.length - 1) + (mkValues.length - 1),
    rows_upserted: (attValues.length - 1) + (mkValues.length - 1),
    rows_rejected: 0,
    error_summary: [],
  });

  return {
    sheet: linked,
    attendanceRowsWritten: attValues.length - 1,
    marksRowsWritten: mkValues.length - 1,
  };
}

function valuesToObjects(values: unknown[][]): Record<string, unknown>[] {
  if (!values || values.length < 2) return [];
  const headers = values[0].map((h) =>
    String(h ?? '').trim().toLowerCase().replace(/\s+/g, '_'),
  );
  const out: Record<string, unknown>[] = [];
  for (let r = 1; r < values.length; r++) {
    const row = values[r];
    if (!row || row.every((c) => c === undefined || c === null || String(c).trim() === '')) {
      continue;
    }
    const obj: Record<string, unknown> = {};
    for (let c = 0; c < headers.length; c++) {
      const h = headers[c];
      if (!h) continue;
      const raw = row[c];
      if (raw === undefined || raw === null) {
        obj[h] = null;
      } else {
        const cleaned = String(raw).trim().replace(/%$/, '');
        obj[h] = cleaned === '' || ['nan', 'None', 'NULL', 'null'].includes(cleaned) ? null : cleaned;
      }
    }
    if (!obj.academic_term) obj.academic_term = '2026-FALL';
    out.push(obj);
  }
  return out;
}

function validateAndPartitionSheetRows(
  rows: Record<string, unknown>[],
  datasetType: 'attendance' | 'marks',
): { clean: Record<string, unknown>[]; quarantined: Record<string, unknown>[] } {
  const clean: Record<string, unknown>[] = [];
  const quarantined: Record<string, unknown>[] = [];

  for (const row of rows) {
    const reasons: string[] = [];
    const instId = String(row.institutional_id ?? '').trim();
    const subjCode = String(row.subject_code ?? '').trim();
    if (instId.length < 2) reasons.push('institutional_id: length must be >= 2');
    if (subjCode.length < 2) reasons.push('subject_code: length must be >= 2');

    if (datasetType === 'attendance') {
      const periodKey = String(row.period_key ?? '').trim();
      const periodDate = String(row.period_date ?? '').trim();
      if (!periodKey) reasons.push('period_key: required');
      if (!periodDate) reasons.push('period_date: required');
      const held = Number(row.classes_held);
      const attended = Number(row.classes_attended);
      if (!Number.isInteger(held) || held < 0) reasons.push('classes_held: must be integer >= 0');
      if (!Number.isInteger(attended) || attended < 0) reasons.push('classes_attended: must be integer >= 0');
      if (Number.isInteger(held) && Number.isInteger(attended) && attended > held) {
        reasons.push('classes_attended cannot exceed classes_held');
      }

      if (reasons.length === 0) {
        clean.push({
          institutional_id: instId,
          subject_code: subjCode,
          academic_term: String(row.academic_term || '2026-FALL'),
          period_key: periodKey,
          period_date: periodDate,
          classes_held: held,
          classes_attended: attended,
        });
      } else {
        quarantined.push({ ...row, rejection_reason: reasons.join('; ') });
      }
    } else {
      const assessmentType = String(row.assessment_type ?? '').trim();
      if (!assessmentType) reasons.push('assessment_type: required');
      const maxMarks = Number(row.max_marks);
      if (!Number.isFinite(maxMarks) || maxMarks <= 0) reasons.push('max_marks: must be > 0');

      let marksObtained: number | null = null;
      if (row.marks_obtained !== null && row.marks_obtained !== undefined && row.marks_obtained !== '') {
        const parsed = Number(row.marks_obtained);
        if (!Number.isFinite(parsed) || parsed < 0) reasons.push('marks_obtained: must be >= 0');
        else marksObtained = parsed;
      }
      if (marksObtained !== null && Number.isFinite(maxMarks) && marksObtained > maxMarks) {
        reasons.push('marks_obtained cannot exceed max_marks');
      }

      if (reasons.length === 0) {
        clean.push({
          institutional_id: instId,
          subject_code: subjCode,
          academic_term: String(row.academic_term || '2026-FALL'),
          assessment_type: assessmentType,
          marks_obtained: marksObtained,
          max_marks: maxMarks,
        });
      } else {
        quarantined.push({ ...row, rejection_reason: reasons.join('; ') });
      }
    }
  }

  return { clean, quarantined };
}

export async function syncFromGoogleSheet(params: {
  spreadsheetId: string;
  attendanceTab?: string;
  marksTab?: string;
  accessToken: string;
  userId: string;
}): Promise<GoogleSheetSyncResult> {
  const { accessToken, userId } = params;
  const linked = await inspectGoogleSheet(params.spreadsheetId, accessToken);
  const attTab = params.attendanceTab || linked.attendanceTab;
  const mkTab = params.marksTab || linked.marksTab;

  linked.attendanceTab = attTab;
  linked.marksTab = mkTab;

  const ranges: string[] = [];
  if (linked.availableTabs.includes(attTab)) ranges.push(`ranges=${encodeURIComponent(attTab)}`);
  if (linked.availableTabs.includes(mkTab) && mkTab !== attTab) {
    ranges.push(`ranges=${encodeURIComponent(mkTab)}`);
  }

  let attRawRows: Record<string, unknown>[] = [];
  let mkRawRows: Record<string, unknown>[] = [];

  if (ranges.length > 0) {
    const batchRes = await googleFetch<{
      valueRanges?: Array<{ range?: string; values?: unknown[][] }>;
    }>(
      `${SHEETS_API_BASE}/${encodeURIComponent(linked.spreadsheetId)}/values:batchGet?${ranges.join('&')}`,
      accessToken,
    );

    for (const vr of batchRes.valueRanges ?? []) {
      const rangeName = (vr.range ?? '').split('!')[0].replace(/^'|'$/g, '');
      const objs = valuesToObjects(vr.values ?? []);
      if (rangeName === attTab) attRawRows = objs;
      if (rangeName === mkTab) mkRawRows = objs;
    }
  }

  const nowIso = new Date().toISOString();
  const attPart = validateAndPartitionSheetRows(attRawRows, 'attendance');
  const mkPart = validateAndPartitionSheetRows(mkRawRows, 'marks');

  const attPayload = attPart.clean.map((r) => ({ ...r, source_updated_at: nowIso }));
  const mkPayload = mkPart.clean.map((r) => ({ ...r, source_updated_at: nowIso }));

  const attDb = attPayload.length
    ? dataStore.upsertAttendanceBatch(attPayload, 'google_sheets')
    : { rows_upserted: 0, rows_rejected: 0, rejected: [] };
  const mkDb = mkPayload.length
    ? dataStore.upsertMarksBatch(mkPayload, 'google_sheets')
    : { rows_upserted: 0, rows_rejected: 0, rejected: [] };

  if (attDb.rows_upserted > 0 || mkDb.rows_upserted > 0) {
    dataStore.rescoreAllStudents();
  }

  // Mirror to external Supabase if SUPABASE_URL & SUPABASE_SERVICE_ROLE_KEY are configured
  const supaRes = await mirrorBatchToSupabase({
    attendanceRows: attPayload,
    marksRows: mkPayload,
    sourceSystem: 'google_sheets',
  });

  linked.lastSyncedAt = nowIso;
  dataStore.linkedSheet = linked;

  const totalReceived = attRawRows.length + mkRawRows.length;
  const totalUpserted = attDb.rows_upserted + mkDb.rows_upserted;
  const totalRejected =
    attPart.quarantined.length +
    attDb.rows_rejected +
    mkPart.quarantined.length +
    mkDb.rows_rejected;

  dataStore.ingestionLogs.unshift({
    id: `log-gs-sync-${Date.now()}`,
    created_at: nowIso,
    source: supaRes.mirrored ? 'google_sheets+supabase' : 'google_sheets',
    triggered_by: userId,
    file_storage_path: linked.spreadsheetUrl,
    rows_received: totalReceived,
    rows_upserted: totalUpserted,
    rows_rejected: totalRejected,
    error_summary: [
      ...attPart.quarantined.slice(0, 10),
      ...mkPart.quarantined.slice(0, 10),
      ...attDb.rejected.slice(0, 10),
      ...mkDb.rejected.slice(0, 10),
    ],
  });

  return {
    spreadsheetId: linked.spreadsheetId,
    title: linked.title,
    attendance: {
      rows_received: attRawRows.length,
      rows_upserted: attDb.rows_upserted,
      rows_rejected: attPart.quarantined.length + attDb.rows_rejected,
      quarantined: [...attPart.quarantined, ...attDb.rejected],
    },
    marks: {
      rows_received: mkRawRows.length,
      rows_upserted: mkDb.rows_upserted,
      rows_rejected: mkPart.quarantined.length + mkDb.rows_rejected,
      quarantined: [...mkPart.quarantined, ...mkDb.rejected],
    },
    supabaseMirrored: supaRes.mirrored,
    supabaseError: supaRes.error,
    syncedAt: nowIso,
  };
}

export async function pushDataToGoogleSheet(params: {
  spreadsheetId: string;
  attendanceTab?: string;
  marksTab?: string;
  accessToken: string;
}): Promise<{ attendanceRowsWritten: number; marksRowsWritten: number; syncedAt: string }> {
  const { accessToken } = params;
  const linked = await inspectGoogleSheet(params.spreadsheetId, accessToken);
  const attTab = params.attendanceTab || linked.attendanceTab;
  const mkTab = params.marksTab || linked.marksTab;

  const attValues = buildAttendanceValues();
  const mkValues = buildMarksValues();

  await googleFetch(
    `${SHEETS_API_BASE}/${encodeURIComponent(linked.spreadsheetId)}/values:batchClear`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        ranges: [`${attTab}!A:Z`, `${mkTab}!A:Z`],
      }),
    },
  );

  await googleFetch(
    `${SHEETS_API_BASE}/${encodeURIComponent(linked.spreadsheetId)}/values:batchUpdate`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data: [
          { range: `${attTab}!A1`, values: attValues },
          { range: `${mkTab}!A1`, values: mkValues },
        ],
      }),
    },
  );

  const nowIso = new Date().toISOString();
  linked.lastSyncedAt = nowIso;
  dataStore.linkedSheet = linked;

  return {
    attendanceRowsWritten: attValues.length - 1,
    marksRowsWritten: mkValues.length - 1,
    syncedAt: nowIso,
  };
}
