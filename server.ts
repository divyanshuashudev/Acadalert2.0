import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import express, { type NextFunction, type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';
import type { AuthSession, ParentAlertLog } from './src/types.js';
import { dataStore } from './server/dataStore.js';
import {
  createPrepopulatedGoogleSheet,
  inspectGoogleSheet,
  pushDataToGoogleSheet,
  syncFromGoogleSheet,
} from './server/googleSheetsSync.js';
import { commitCleanBatch, parseAndValidateSpreadsheet } from './server/ingestion.js';
import { MentorServiceError, streamStudentMentorReply } from './server/mentorChat.js';
import { isSupabaseConfigured } from './server/supabaseMirror.js';

interface AuthedRequest extends Request {
  session?: AuthSession;
  rawBody?: string;
}

function getBearerToken(req: Request): string | undefined {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return undefined;
  return header.slice('Bearer '.length).trim();
}

function getCookie(req: Request, name: string): string | undefined {
  const raw = req.headers.cookie;
  if (!raw) return undefined;
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    if (k === name) return decodeURIComponent(part.slice(idx + 1).trim());
  }
  return undefined;
}

function setSessionCookie(req: Request, res: Response, token: string): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const flags = isHttps
    ? 'HttpOnly; Path=/; Max-Age=86400; SameSite=None; Secure'
    : 'HttpOnly; Path=/; Max-Age=86400; SameSite=Lax';
  res.setHeader('Set-Cookie', `sw12_session=${encodeURIComponent(token)}; ${flags}`);
}

function clearSessionCookie(req: Request, res: Response): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const flags = isHttps
    ? 'HttpOnly; Path=/; Max-Age=0; SameSite=None; Secure'
    : 'HttpOnly; Path=/; Max-Age=0; SameSite=Lax';
  res.setHeader('Set-Cookie', `sw12_session=; ${flags}`);
}

function getAppSessionToken(req: Request): string | undefined {
  const xApp = req.headers['x-app-session'];
  if (typeof xApp === 'string' && xApp.trim()) return xApp.trim();
  const cookieTok = getCookie(req, 'sw12_session');
  if (cookieTok) return cookieTok;
  const bearer = getBearerToken(req);
  if (bearer && dataStore.getSession(bearer)) return bearer;
  return undefined;
}

function requireAuth(allowedRoles?: string[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    const token = getAppSessionToken(req);
    const session = dataStore.getSession(token);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (allowedRoles && !allowedRoles.includes(session.role)) {
      res.status(403).json({ error: 'Access denied. Insufficient permissions.' });
      return;
    }
    req.session = session;
    next();
  };
}

function verifyWebhookHmac(rawBody: string, timestamp: string, signatureHex: string): boolean {
  const secret = process.env.SHEETS_WEBHOOK_SECRET || 'dev-sw12-webhook-secret';
  if (!secret || !timestamp || !signatureHex) return false;
  const tsNum = Number(timestamp);
  if (Number.isNaN(tsNum) || Math.abs(Date.now() / 1000 - tsNum) > 300) {
    return false;
  }
  const expectedHex = crypto
    .createHmac('sha256', secret)
    .update(`${timestamp}.${rawBody}`)
    .digest('hex');

  if (expectedHex.length !== signatureHex.length) return false;
  return crypto.timingSafeEqual(Buffer.from(expectedHex, 'utf8'), Buffer.from(signatureHex, 'utf8'));
}

function resolveDataFile(filename: string): string | null {
  const cwdPath = path.resolve(process.cwd(), 'data', filename);
  if (fs.existsSync(cwdPath)) return cwdPath;
  const relPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'data', filename);
  if (fs.existsSync(relPath)) return relPath;
  return null;
}

async function startServer() {
  const envPath = path.resolve(process.cwd(), '.env');
  if (fs.existsSync(envPath) && typeof process.loadEnvFile === 'function') {
    process.loadEnvFile(envPath);
  }
  const app = express();

  app.use(
    express.json({
      limit: '15mb',
      verify: (req: AuthedRequest, _res, buf) => {
        req.rawBody = buf.toString('utf8');
      },
    }),
  );

  // --- Auth Routes ---
  app.post('/api/auth/login', (req: Request, res: Response) => {
    try {
      const { email, password } = req.body ?? {};
      if (!email || !password) {
        res.status(400).json({ error: 'Enter both email and password.' });
        return;
      }
      const session = dataStore.authenticate(String(email), String(password));
      setSessionCookie(req, res, session.token);
      res.json(session);
    } catch (err) {
      res.status(401).json({ error: err instanceof Error ? err.message : 'Authentication failed.' });
    }
  });

  app.post('/api/auth/logout', (req: Request, res: Response) => {
    dataStore.logout(getAppSessionToken(req));
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  app.get('/api/auth/me', requireAuth(), (req: AuthedRequest, res: Response) => {
    if (req.session?.token) {
      setSessionCookie(req, res, req.session.token);
    }
    res.json(req.session);
  });

  // --- Data Routes (RBAC + RLS-equivalent student isolation) ---
  app.get('/api/data/overall', requireAuth(), (req: AuthedRequest, res: Response) => {
    const session = req.session!;
    const studentFilter = session.role === 'student' ? session.user_id : undefined;
    res.json(dataStore.getOverallSummary(studentFilter));
  });

  app.get('/api/data/subjects-summary', requireAuth(), (req: AuthedRequest, res: Response) => {
    const session = req.session!;
    const studentFilter = session.role === 'student' ? session.user_id : undefined;
    res.json(dataStore.getSubjectSummary(studentFilter));
  });

  app.get('/api/data/attendance', requireAuth(), (req: AuthedRequest, res: Response) => {
    const session = req.session!;
    const studentFilter = session.role === 'student' ? session.user_id : undefined;
    res.json(dataStore.getAttendanceRecords(studentFilter));
  });

  app.get('/api/data/marks', requireAuth(), (req: AuthedRequest, res: Response) => {
    const session = req.session!;
    const studentFilter = session.role === 'student' ? session.user_id : undefined;
    res.json(dataStore.getMarksRecords(studentFilter));
  });

  app.get('/api/data/subjects', requireAuth(), (_req: AuthedRequest, res: Response) => {
    res.json(dataStore.subjects);
  });

  app.get('/api/data/ingestion-logs', requireAuth(['faculty', 'admin']), (_req: AuthedRequest, res: Response) => {
    res.json(dataStore.ingestionLogs);
  });

  // --- ML Routes ---
  app.post('/api/ml/rescore', requireAuth(['faculty', 'admin']), (_req: AuthedRequest, res: Response) => {
    const count = dataStore.rescoreAllStudents();
    res.json({ ok: true, count });
  });

  app.post('/api/ml/simulate', requireAuth(['faculty', 'admin']), (req: AuthedRequest, res: Response) => {
    const body = req.body ?? {};
    const result = dataStore.riskModel.scoreAndExplain({
      overall_attendance_pct: Number(body.overall_attendance_pct),
      min_subject_attendance_pct: Number(body.min_subject_attendance_pct),
      attendance_trend_delta: Number(body.attendance_trend_delta),
      overall_marks_avg_pct: Number(body.overall_marks_avg_pct),
      marks_trend_delta: Number(body.marks_trend_delta),
      marks_std_dev: Number(body.marks_std_dev),
      total_missing_assessments: Number(body.total_missing_assessments),
    });
    res.json(result);
  });

  // --- Ingestion Routes ---
  app.post('/api/ingestion/preview', requireAuth(['faculty', 'admin']), (req: AuthedRequest, res: Response) => {
    try {
      const { fileBase64, filename, datasetType } = req.body ?? {};
      if (!fileBase64 || !filename || !['attendance', 'marks'].includes(datasetType)) {
        res.status(400).json({ error: 'Invalid upload preview payload.' });
        return;
      }
      const preview = parseAndValidateSpreadsheet(String(fileBase64), String(filename), datasetType);
      res.json(preview);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to parse spreadsheet.' });
    }
  });

  app.post('/api/ingestion/commit', requireAuth(['faculty', 'admin']), (req: AuthedRequest, res: Response) => {
    try {
      const { cleanRows, quarantinedRows, datasetType, sourceKind, filename } = req.body ?? {};
      if (!Array.isArray(cleanRows) || !['attendance', 'marks'].includes(datasetType)) {
        res.status(400).json({ error: 'Invalid commit payload.' });
        return;
      }
      const result = commitCleanBatch({
        cleanRows,
        quarantinedRows: Array.isArray(quarantinedRows) ? quarantinedRows : [],
        datasetType,
        sourceKind: String(sourceKind || 'csv_upload'),
        filename: String(filename || 'upload.csv'),
        userId: req.session!.user_id,
      });
      res.json(result);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Commit failed.' });
    }
  });

  // --- Google Sheets HMAC Webhook ---
  app.post('/api/sheets-sync', (req: AuthedRequest, res: Response) => {
    const rawBody = req.rawBody || JSON.stringify(req.body ?? {});
    const timestamp = String(req.headers['x-sw12-timestamp'] || '');
    const signature = String(req.headers['x-sw12-signature'] || '');
    if (!verifyWebhookHmac(rawBody, timestamp, signature)) {
      res.status(400).json({ error: 'Bad signature' });
      return;
    }

    const payload = req.body ?? {};
    const kind = payload.dataset_type;
    const rows = Array.isArray(payload.rows) ? payload.rows : [];
    if (!rows.length || !['attendance', 'marks'].includes(kind)) {
      res.status(422).json({ error: 'Invalid payload' });
      return;
    }

    const result =
      kind === 'attendance'
        ? dataStore.upsertAttendanceBatch(rows, 'google_sheets')
        : dataStore.upsertMarksBatch(rows, 'google_sheets');

    if (result.rows_upserted > 0) {
      dataStore.rescoreAllStudents();
    }

    dataStore.ingestionLogs.unshift({
      id: `log-gs-${Date.now()}`,
      created_at: new Date().toISOString(),
      source: 'google_sheets',
      triggered_by: null,
      file_storage_path: null,
      rows_received: rows.length,
      rows_upserted: result.rows_upserted,
      rows_rejected: result.rows_rejected,
      error_summary: result.rejected,
    });

    res.json({ ok: true, result });
  });

  // --- Live Google Sheets API v4 Routes (using client-side OAuth Bearer token) ---
  function getGoogleBearerToken(req: Request): string | undefined {
    const xHeader = req.headers['x-google-authorization'];
    if (typeof xHeader === 'string' && xHeader.startsWith('Bearer ')) {
      return xHeader.slice('Bearer '.length).trim();
    }
    const authHeader = getBearerToken(req);
    if (authHeader && !dataStore.getSession(authHeader)) {
      return authHeader;
    }
    return undefined;
  }

  app.get('/api/google-sheets/status', requireAuth(['faculty', 'admin']), (_req: AuthedRequest, res: Response) => {
    res.json({
      linkedSheet: dataStore.linkedSheet,
      supabaseConfigured: isSupabaseConfigured(),
    });
  });

  app.post('/api/google-sheets/create', requireAuth(['faculty', 'admin']), async (req: AuthedRequest, res: Response) => {
    const gToken = getGoogleBearerToken(req);
    if (!gToken) {
      res.status(401).json({ error: 'Google account authorization required.' });
      return;
    }
    try {
      const title = typeof req.body?.title === 'string' && req.body.title.trim()
        ? req.body.title.trim()
        : 'AcadAlert Live Attendance & Marks';
      const result = await createPrepopulatedGoogleSheet(gToken, title);
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create Google Sheet.' });
    }
  });

  app.post('/api/google-sheets/link', requireAuth(['faculty', 'admin']), async (req: AuthedRequest, res: Response) => {
    const gToken = getGoogleBearerToken(req);
    if (!gToken) {
      res.status(401).json({ error: 'Google account authorization required.' });
      return;
    }
    try {
      const spreadsheetIdOrUrl = String(req.body?.spreadsheetIdOrUrl || '').trim();
      if (!spreadsheetIdOrUrl) {
        res.status(400).json({ error: 'Provide a Google Sheet URL or ID.' });
        return;
      }
      const sheet = await inspectGoogleSheet(spreadsheetIdOrUrl, gToken);
      res.json({ sheet });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to access Google Sheet.' });
    }
  });

  app.post('/api/google-sheets/sync', requireAuth(['faculty', 'admin']), async (req: AuthedRequest, res: Response) => {
    const gToken = getGoogleBearerToken(req);
    if (!gToken) {
      res.status(401).json({ error: 'Google account authorization required.' });
      return;
    }
    try {
      const spreadsheetId = String(req.body?.spreadsheetId || dataStore.linkedSheet?.spreadsheetId || '').trim();
      if (!spreadsheetId) {
        res.status(400).json({ error: 'No Google Sheet is currently linked.' });
        return;
      }
      const result = await syncFromGoogleSheet({
        spreadsheetId,
        attendanceTab: req.body?.attendanceTab,
        marksTab: req.body?.marksTab,
        accessToken: gToken,
        userId: req.session!.user_id,
      });
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to sync from Google Sheet.' });
    }
  });

  app.post('/api/google-sheets/push', requireAuth(['faculty', 'admin']), async (req: AuthedRequest, res: Response) => {
    const gToken = getGoogleBearerToken(req);
    if (!gToken) {
      res.status(401).json({ error: 'Google account authorization required.' });
      return;
    }
    try {
      const spreadsheetId = String(req.body?.spreadsheetId || dataStore.linkedSheet?.spreadsheetId || '').trim();
      if (!spreadsheetId) {
        res.status(400).json({ error: 'No Google Sheet is currently linked.' });
        return;
      }
      const result = await pushDataToGoogleSheet({
        spreadsheetId,
        attendanceTab: req.body?.attendanceTab,
        marksTab: req.body?.marksTab,
        accessToken: gToken,
      });
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to push data to Google Sheet.' });
    }
  });

  // --- Student Contacts & Parent Alert Dispatch ---
  app.patch('/api/students/:studentId/contacts', requireAuth(['faculty', 'admin']), (req: AuthedRequest, res: Response) => {
    try {
      const studentId = String(req.params.studentId || '');
      const studentPhone = String(req.body?.student_phone ?? '');
      const parentPhone = String(req.body?.parent_phone ?? '');
      if (!parentPhone.trim()) {
        res.status(400).json({ error: 'Parent phone number is required.' });
        return;
      }
      const updated = dataStore.updateStudentPhones(studentId, studentPhone, parentPhone);
      res.json(updated);
    } catch (err) {
      res.status(404).json({ error: err instanceof Error ? err.message : 'Student not found.' });
    }
  });

  app.get('/api/notifications/parent-alerts', requireAuth(['faculty', 'admin']), (_req: AuthedRequest, res: Response) => {
    res.json(dataStore.parentAlerts);
  });

  app.post('/api/notifications/parent-alert', requireAuth(['faculty', 'admin']), async (req: AuthedRequest, res: Response) => {
    try {
      const {
        student_id,
        att_cutoff = 75,
        pass_cutoff = 40,
        custom_message,
        pdf_base64,
        pdf_filename,
      } = req.body ?? {};

      const summary = dataStore
        .getOverallSummary()
        .find((s) => s.student_id === String(student_id));
      if (!summary) {
        res.status(404).json({ error: 'Student record not found.' });
        return;
      }

      const parentPhone = summary.parent_phone;
      if (!parentPhone) {
        res.status(400).json({ error: 'No parent phone number is configured for this student.' });
        return;
      }

      const reasons: string[] = [];
      if (summary.overall_attendance_pct < Number(att_cutoff)) {
        reasons.push(
          `Attendance is ${summary.overall_attendance_pct.toFixed(1)}% (below ${att_cutoff}% threshold)`,
        );
      }
      if (summary.overall_marks_avg_pct < Number(pass_cutoff)) {
        reasons.push(
          `Internal marks average is ${summary.overall_marks_avg_pct.toFixed(1)}% (below ${pass_cutoff}% pass threshold)`,
        );
      }
      if (reasons.length === 0) {
        reasons.push(`ML Risk standing is ${summary.risk_tier} (${Math.round(summary.risk_probability * 100)}%)`);
      }

      const warningMessage =
        typeof custom_message === 'string' && custom_message.trim()
          ? custom_message.trim()
          : `ACADEMIC ALERT (${summary.institutional_id} - ${summary.full_name}): ${reasons.join('; ')}. Please review the attached academic performance PDF report and contact the department faculty (${req.session!.profile.full_name}).`;

      let deliveryChannel: ParentAlertLog['delivery_channel'] = 'portal_dispatch';
      let status: ParentAlertLog['status'] = 'sent';

      const webhookUrl = process.env.PARENT_ALERT_WEBHOOK_URL;
      const twilioSid = process.env.TWILIO_ACCOUNT_SID;
      const twilioToken = process.env.TWILIO_AUTH_TOKEN;
      const twilioFrom = process.env.TWILIO_FROM_NUMBER;

      if (webhookUrl) {
        const hookResp = await fetch(webhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            to_parent_phone: parentPhone,
            student_phone: summary.student_phone,
            institutional_id: summary.institutional_id,
            student_name: summary.full_name,
            message: warningMessage,
            pdf_filename: String(pdf_filename || `AcadAlert_Report_${summary.institutional_id}.pdf`),
            pdf_base64: String(pdf_base64 || ''),
          }),
        });
        if (!hookResp.ok) {
          status = 'failed';
        }
        deliveryChannel = 'webhook';
      } else if (twilioSid && twilioToken && twilioFrom) {
        const params = new URLSearchParams({
          To: parentPhone.replace(/\s+/g, ''),
          From: twilioFrom,
          Body: warningMessage,
        });
        const authBasic = Buffer.from(`${twilioSid}:${twilioToken}`).toString('base64');
        const twResp = await fetch(
          `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(twilioSid)}/Messages.json`,
          {
            method: 'POST',
            headers: {
              Authorization: `Basic ${authBasic}`,
              'Content-Type': 'application/x-www-form-urlencoded',
            },
            body: params.toString(),
          },
        );
        if (!twResp.ok) {
          status = 'failed';
        }
        deliveryChannel = 'twilio_sms';
      }

      const logEntry: ParentAlertLog = {
        id: `alert-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        sent_at: new Date().toISOString(),
        student_id: summary.student_id,
        institutional_id: summary.institutional_id,
        student_name: summary.full_name,
        student_phone: summary.student_phone,
        parent_phone: parentPhone,
        attendance_pct: summary.overall_attendance_pct,
        marks_pct: summary.overall_marks_avg_pct,
        att_cutoff: Number(att_cutoff),
        pass_cutoff: Number(pass_cutoff),
        message: warningMessage,
        pdf_filename: String(pdf_filename || `AcadAlert_Report_${summary.institutional_id}.pdf`),
        pdf_base64: String(pdf_base64 || ''),
        delivery_channel: deliveryChannel,
        status,
        sent_by: req.session!.profile.full_name,
      };

      dataStore.parentAlerts.unshift(logEntry);
      res.json(logEntry);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to send parent alert.' });
    }
  });

  // --- Student AI Mentor Chat (Server-Side Gemini API SSE) ---
  app.post('/api/mentor/chat', requireAuth(['student', 'faculty', 'admin']), async (req: AuthedRequest, res: Response) => {
    const rawMessage = req.body?.message;
    const rawHistory = req.body?.history;

    if (typeof rawMessage !== 'string' || !rawMessage.trim()) {
      res.status(400).json({ error: 'Please enter a message for your mentor.' });
      return;
    }
    if (rawMessage.length > 4000) {
      res.status(400).json({ error: 'Message exceeds the 4,000-character limit.' });
      return;
    }

    const history = Array.isArray(rawHistory)
      ? rawHistory
          .filter(
            (m): m is { role: 'user' | 'model'; text: string } =>
              Boolean(m) &&
              (m.role === 'user' || m.role === 'model') &&
              typeof m.text === 'string' &&
              m.text.trim().length > 0,
          )
          .slice(-16)
      : [];

    let sseStarted = false;
    const ensureSseHeaders = () => {
      if (!sseStarted) {
        sseStarted = true;
        res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache, no-transform');
        res.setHeader('Connection', 'keep-alive');
        res.setHeader('X-Accel-Buffering', 'no');
        res.flushHeaders();
      }
    };

    try {
      await streamStudentMentorReply({
        session: req.session!,
        history,
        message: rawMessage.trim(),
        onChunk: (delta) => {
          if (res.writableEnded) return;
          ensureSseHeaders();
          res.write(`data: ${JSON.stringify({ delta })}\n\n`);
        },
      });
      if (!res.writableEnded) {
        ensureSseHeaders();
        res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
        res.end();
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to generate mentor response.';
      const status = err instanceof MentorServiceError ? err.statusCode : 500;
      if (!sseStarted && !res.headersSent) {
        res.status(status).json({ error: msg });
        return;
      }
      if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify({ error: msg })}\n\n`);
        res.end();
      }
    }
  });

  // --- Sample File Downloads ---
  app.get('/api/sample/:filename', requireAuth(['faculty', 'admin']), (req: AuthedRequest, res: Response) => {
    const allowed = new Set(['sample_attendance.csv', 'sample_marks.csv', 'google_sheets_template.xlsx']);
    const fname = String(req.params.filename || '');
    if (!allowed.has(fname)) {
      res.status(404).json({ error: 'Sample file not found.' });
      return;
    }
    const fpath = resolveDataFile(fname);
    if (!fpath) {
      res.status(404).json({ error: 'Sample file missing on disk.' });
      return;
    }
    res.download(fpath, fname);
  });

  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // --- Vite / Static Frontend ---
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`AcadAlert server running on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
