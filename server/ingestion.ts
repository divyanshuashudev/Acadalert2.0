import * as XLSX from 'xlsx';
import type { IngestionCommitResult, IngestionPreviewResult } from '../src/types.js';
import { dataStore } from './dataStore.js';

const ATTENDANCE_REQUIRED = [
  'institutional_id',
  'subject_code',
  'period_key',
  'period_date',
  'classes_held',
  'classes_attended',
];

const MARKS_REQUIRED = [
  'institutional_id',
  'subject_code',
  'assessment_type',
  'marks_obtained',
  'max_marks',
];

function normalizeCell(val: unknown): unknown {
  if (val === null || val === undefined) return null;
  if (typeof val === 'string') {
    const trimmed = val.trim().replace(/%$/, '');
    if (trimmed === '' || ['nan', 'None', 'NULL', 'null'].includes(trimmed)) {
      return null;
    }
    return trimmed;
  }
  return val;
}

export function parseAndValidateSpreadsheet(
  fileBase64: string,
  filename: string,
  datasetType: 'attendance' | 'marks',
): IngestionPreviewResult {
  const buffer = Buffer.from(fileBase64, 'base64');
  const lower = filename.toLowerCase();
  const sourceKind = lower.endsWith('.csv') ? 'csv_upload' : 'excel_upload';

  const workbook = XLSX.read(buffer, { type: 'buffer', cellDates: true });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    return {
      dataset_type: datasetType,
      source_kind: sourceKind,
      total_rows: 0,
      clean_rows: [],
      quarantined_rows: [],
    };
  }

  const sheet = workbook.Sheets[firstSheetName];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: null });

  const normalizedRows: Record<string, unknown>[] = rawRows.map((row) => {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(row)) {
      const normKey = String(k).trim().toLowerCase().replace(/\s+/g, '_');
      if (v instanceof Date) {
        out[normKey] = v.toISOString().slice(0, 10);
      } else {
        out[normKey] = normalizeCell(v);
      }
    }
    if (!out.academic_term) {
      out.academic_term = '2026-FALL';
    }
    return out;
  });

  if (normalizedRows.length === 0) {
    return {
      dataset_type: datasetType,
      source_kind: sourceKind,
      total_rows: 0,
      clean_rows: [],
      quarantined_rows: [],
    };
  }

  const requiredCols = datasetType === 'attendance' ? ATTENDANCE_REQUIRED : MARKS_REQUIRED;
  const presentCols = new Set(Object.keys(normalizedRows[0]));
  const missingCols = requiredCols.filter((c) => !presentCols.has(c));

  if (missingCols.length > 0) {
    const quarantined = normalizedRows.map((r) => ({
      ...r,
      rejection_reason: `Missing required columns: ${missingCols.join(', ')}`,
    }));
    return {
      dataset_type: datasetType,
      source_kind: sourceKind,
      total_rows: normalizedRows.length,
      clean_rows: [],
      quarantined_rows: quarantined,
    };
  }

  const cleanRows: Record<string, unknown>[] = [];
  const quarantinedRows: Record<string, unknown>[] = [];

  for (const row of normalizedRows) {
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
      if (!Number.isInteger(held) || held < 0) {
        reasons.push('classes_held: must be integer >= 0');
      }
      if (!Number.isInteger(attended) || attended < 0) {
        reasons.push('classes_attended: must be integer >= 0');
      }
      if (Number.isInteger(held) && Number.isInteger(attended) && attended > held) {
        reasons.push('classes_attended cannot exceed classes_held');
      }

      if (reasons.length === 0) {
        cleanRows.push({
          institutional_id: instId,
          subject_code: subjCode,
          academic_term: String(row.academic_term || '2026-FALL'),
          period_key: periodKey,
          period_date: periodDate,
          classes_held: held,
          classes_attended: attended,
        });
      } else {
        quarantinedRows.push({
          ...row,
          rejection_reason: Array.from(new Set(reasons)).join('; '),
        });
      }
    } else {
      const assessmentType = String(row.assessment_type ?? '').trim();
      if (!assessmentType) reasons.push('assessment_type: required');

      const maxMarks = Number(row.max_marks);
      if (!Number.isFinite(maxMarks) || maxMarks <= 0) {
        reasons.push('max_marks: must be > 0');
      }

      const rawObt = row.marks_obtained;
      let marksObtained: number | null = null;
      if (rawObt !== null && rawObt !== undefined && rawObt !== '') {
        const parsed = Number(rawObt);
        if (!Number.isFinite(parsed) || parsed < 0) {
          reasons.push('marks_obtained: must be >= 0');
        } else {
          marksObtained = parsed;
        }
      }

      if (marksObtained !== null && Number.isFinite(maxMarks) && marksObtained > maxMarks) {
        reasons.push('marks_obtained cannot exceed max_marks');
      }

      if (reasons.length === 0) {
        cleanRows.push({
          institutional_id: instId,
          subject_code: subjCode,
          academic_term: String(row.academic_term || '2026-FALL'),
          assessment_type: assessmentType,
          marks_obtained: marksObtained,
          max_marks: maxMarks,
        });
      } else {
        quarantinedRows.push({
          ...row,
          rejection_reason: Array.from(new Set(reasons)).join('; '),
        });
      }
    }
  }

  return {
    dataset_type: datasetType,
    source_kind: sourceKind,
    total_rows: normalizedRows.length,
    clean_rows: cleanRows,
    quarantined_rows: quarantinedRows,
  };
}

export function commitCleanBatch(params: {
  cleanRows: Record<string, unknown>[];
  quarantinedRows: Record<string, unknown>[];
  datasetType: 'attendance' | 'marks';
  sourceKind: string;
  filename: string;
  userId: string;
}): IngestionCommitResult {
  const { cleanRows, quarantinedRows, datasetType, sourceKind, filename, userId } = params;
  const nowIso = new Date().toISOString();
  const payload = cleanRows.map((r) => ({ ...r, source_updated_at: nowIso }));

  const dbResult =
    datasetType === 'attendance'
      ? dataStore.upsertAttendanceBatch(payload, sourceKind)
      : dataStore.upsertMarksBatch(payload, sourceKind);

  if (dbResult.rows_upserted > 0) {
    dataStore.rescoreAllStudents();
  }

  const totalReceived = cleanRows.length + quarantinedRows.length;
  const totalRejected = quarantinedRows.length + dbResult.rows_rejected;
  const errSummary = [
    ...dbResult.rejected.slice(0, 20),
    ...quarantinedRows.slice(0, 20).map((q) => ({
      institutional_id: q.institutional_id ?? 'UNKNOWN',
      rejection_reason: q.rejection_reason ?? 'Validation failed',
    })),
  ];

  const storagePath = `in-memory://raw-uploads/${datasetType}/${nowIso.replace(/[:.]/g, '-')}_${filename}`;

  dataStore.ingestionLogs.unshift({
    id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    created_at: nowIso,
    source: sourceKind,
    triggered_by: userId,
    file_storage_path: storagePath,
    rows_received: totalReceived,
    rows_upserted: dbResult.rows_upserted,
    rows_rejected: totalRejected,
    error_summary: errSummary,
  });

  return {
    rows_received: totalReceived,
    rows_upserted: dbResult.rows_upserted,
    rows_rejected: totalRejected,
    db_rejected: dbResult.rejected,
    storage_path: storagePath,
  };
}
