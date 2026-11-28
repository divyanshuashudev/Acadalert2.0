import React, { useCallback, useEffect, useState } from 'react';
import { ExternalLink, RefreshCw, Sheet, UploadCloud } from 'lucide-react';
import { HeroBanner } from '../../components/ThemeComponents';
import {
  commitSpreadsheet,
  createPrepopulatedGoogleSheet,
  downloadSampleFile,
  fetchGoogleSheetStatus,
  linkExistingGoogleSheet,
  previewSpreadsheet,
  pushToLinkedGoogleSheet,
  syncFromLinkedGoogleSheet,
} from '../../lib/api';
import {
  getGoogleAccessToken,
  getGoogleUser,
  googleLogout,
  googleSignIn,
  initGoogleAuth,
} from '../../lib/googleWorkspaceAuth';
import type {
  GoogleSheetSyncResult,
  IngestionLog,
  IngestionPreviewResult,
  LinkedGoogleSheet,
} from '../../types';

function toCsvBlob(rows: Record<string, unknown>[]): string {
  if (!rows.length) return '';
  const headers = Object.keys(rows[0]);
  const lines = [headers.join(',')];
  for (const r of rows) {
    lines.push(
      headers
        .map((h) => {
          const val = r[h] === null || r[h] === undefined ? '' : String(r[h]);
          return val.includes(',') || val.includes('"')
            ? `"${val.replace(/"/g, '""')}"`
            : val;
        })
        .join(','),
    );
  }
  return lines.join('\n');
}

function GoogleSignInButton({
  onClick,
  disabled,
}: {
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="gsi-material-button"
    >
      <div className="gsi-material-button-content-wrapper">
        <div className="gsi-material-button-icon">
          <svg
            version="1.1"
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 48 48"
            style={{ display: 'block', width: '18px', height: '18px' }}
          >
            <path
              fill="#EA4335"
              d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
            />
            <path
              fill="#4285F4"
              d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
            />
            <path
              fill="#FBBC05"
              d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
            />
            <path
              fill="#34A853"
              d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
            />
            <path fill="none" d="M0 0h48v48H0z" />
          </svg>
        </div>
        <span>Sign in with Google</span>
      </div>
    </button>
  );
}

export function UploadSync({
  ingestionLogs,
  onDataUpdated,
}: {
  ingestionLogs: IngestionLog[];
  onDataUpdated: () => Promise<void>;
}) {
  const [activeTab, setActiveTab] = useState<'sheets' | 'upload' | 'logs'>('sheets');

  // --- Google Sheets Live Integration State ---
  const [googleConnected, setGoogleConnected] = useState<boolean>(
    Boolean(getGoogleAccessToken()),
  );
  const [googleEmail, setGoogleEmail] = useState<string | null>(
    getGoogleUser()?.email ?? null,
  );
  const [googleBusy, setGoogleBusy] = useState(false);
  const [googleError, setGoogleError] = useState<string | null>(null);
  const [linkedSheet, setLinkedSheet] = useState<LinkedGoogleSheet | null>(null);
  const [supabaseConfigured, setSupabaseConfigured] = useState(false);
  const [newSheetTitle, setNewSheetTitle] = useState(
    'SW-12 Acadgrade Live Attendance & Marks',
  );
  const [linkInput, setLinkInput] = useState('');
  const [attTab, setAttTab] = useState('Attendance');
  const [mkTab, setMkTab] = useState('Marks');
  const [syncResult, setSyncResult] = useState<GoogleSheetSyncResult | null>(null);
  const [pushSuccess, setPushSuccess] = useState<string | null>(null);
  const [autoSync, setAutoSync] = useState(false);
  const [showPushConfirm, setShowPushConfirm] = useState(false);

  // --- CSV / XLSX Upload State ---
  const [datasetType, setDatasetType] = useState<'attendance' | 'marks'>('attendance');
  const [filename, setFilename] = useState<string>('');
  const [preview, setPreview] = useState<IngestionPreviewResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [commitSuccess, setCommitSuccess] = useState<string | null>(null);

  useEffect(() => {
    const unsub = initGoogleAuth(
      (user) => {
        setGoogleConnected(true);
        setGoogleEmail(user.email ?? null);
      },
      () => {
        setGoogleConnected(false);
        setGoogleEmail(null);
        setAutoSync(false);
      },
    );
    fetchGoogleSheetStatus()
      .then((res) => {
        setLinkedSheet(res.linkedSheet);
        setSupabaseConfigured(res.supabaseConfigured);
        if (res.linkedSheet) {
          setAttTab(res.linkedSheet.attendanceTab);
          setMkTab(res.linkedSheet.marksTab);
        }
      })
      .catch(() => {});
    return () => unsub();
  }, []);

  const ensureGoogleTokenOrReset = useCallback((): boolean => {
    if (!getGoogleAccessToken()) {
      setGoogleConnected(false);
      setAutoSync(false);
      setGoogleError('Google authorization expired or missing. Please click "Sign in with Google" to reconnect.');
      return false;
    }
    return true;
  }, []);

  const handleSyncFromSheet = useCallback(
    async (silent = false) => {
      if (!linkedSheet) return;
      if (!ensureGoogleTokenOrReset()) return;
      if (!silent) {
        setGoogleBusy(true);
        setGoogleError(null);
        setPushSuccess(null);
      }
      try {
        const res = await syncFromLinkedGoogleSheet({
          spreadsheetId: linkedSheet.spreadsheetId,
          attendanceTab: attTab,
          marksTab: mkTab,
        });
        setSyncResult(res);
        setLinkedSheet((prev) =>
          prev ? { ...prev, lastSyncedAt: res.syncedAt } : prev,
        );
        await onDataUpdated();
      } catch (err) {
        setGoogleError(
          err instanceof Error ? err.message : 'Failed to sync from Google Sheet.',
        );
        setAutoSync(false);
      } finally {
        if (!silent) setGoogleBusy(false);
      }
    },
    [linkedSheet, attTab, mkTab, onDataUpdated, ensureGoogleTokenOrReset],
  );

  // Optional 15-second auto-sync polling while enabled
  useEffect(() => {
    if (!autoSync || !googleConnected || !linkedSheet) return;
    const timer = setInterval(() => {
      handleSyncFromSheet(true);
    }, 15000);
    return () => clearInterval(timer);
  }, [autoSync, googleConnected, linkedSheet, handleSyncFromSheet]);

  async function handleGoogleSignIn() {
    setGoogleBusy(true);
    setGoogleError(null);
    try {
      const res = await googleSignIn();
      setGoogleConnected(true);
      setGoogleEmail(res.user.email ?? null);
    } catch (err) {
      setGoogleError(
        err instanceof Error ? err.message : 'Google sign-in failed.',
      );
    } finally {
      setGoogleBusy(false);
    }
  }

  async function handleGoogleSignOut() {
    await googleLogout();
    setGoogleConnected(false);
    setGoogleEmail(null);
    setAutoSync(false);
  }

  async function handleCreateSheet() {
    if (!ensureGoogleTokenOrReset()) return;
    setGoogleBusy(true);
    setGoogleError(null);
    setSyncResult(null);
    setPushSuccess(null);
    try {
      const res = await createPrepopulatedGoogleSheet(newSheetTitle);
      setLinkedSheet(res.sheet);
      setAttTab(res.sheet.attendanceTab);
      setMkTab(res.sheet.marksTab);
      setPushSuccess(
        `Created Google Sheet "${res.sheet.title}" with ${res.attendanceRowsWritten} attendance rows and ${res.marksRowsWritten} marks rows.`,
      );
      await onDataUpdated();
    } catch (err) {
      setGoogleError(
        err instanceof Error ? err.message : 'Failed to create Google Sheet.',
      );
    } finally {
      setGoogleBusy(false);
    }
  }

  async function handleLinkSheet(e: React.FormEvent) {
    e.preventDefault();
    if (!linkInput.trim()) return;
    if (!ensureGoogleTokenOrReset()) return;
    setGoogleBusy(true);
    setGoogleError(null);
    setSyncResult(null);
    setPushSuccess(null);
    try {
      const res = await linkExistingGoogleSheet(linkInput.trim());
      setLinkedSheet(res.sheet);
      setAttTab(res.sheet.attendanceTab);
      setMkTab(res.sheet.marksTab);
      setLinkInput('');
    } catch (err) {
      setGoogleError(
        err instanceof Error ? err.message : 'Failed to link Google Sheet.',
      );
    } finally {
      setGoogleBusy(false);
    }
  }

  async function handleConfirmedPushToSheet() {
    if (!linkedSheet) return;
    if (!ensureGoogleTokenOrReset()) return;
    setShowPushConfirm(false);
    setGoogleBusy(true);
    setGoogleError(null);
    setPushSuccess(null);
    try {
      const res = await pushToLinkedGoogleSheet({
        spreadsheetId: linkedSheet.spreadsheetId,
        attendanceTab: attTab,
        marksTab: mkTab,
      });
      setLinkedSheet((prev) =>
        prev ? { ...prev, lastSyncedAt: res.syncedAt } : prev,
      );
      setPushSuccess(
        `Pushed ${res.attendanceRowsWritten} attendance rows and ${res.marksRowsWritten} marks rows to "${linkedSheet.title}".`,
      );
    } catch (err) {
      setGoogleError(
        err instanceof Error ? err.message : 'Failed to push data to Google Sheet.',
      );
    } finally {
      setGoogleBusy(false);
    }
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setCommitSuccess(null);
    setBusy(true);
    setFilename(file.name);

    try {
      const arrayBuf = await file.arrayBuffer();
      const bytes = new Uint8Array(arrayBuf);
      let binary = '';
      for (let i = 0; i < bytes.length; i++) {
        binary += String.fromCharCode(bytes[i]);
      }
      const fileBase64 = btoa(binary);
      const res = await previewSpreadsheet({
        fileBase64,
        filename: file.name,
        datasetType,
      });
      setPreview(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to parse file.');
      setPreview(null);
    } finally {
      setBusy(false);
    }
  }

  async function handleCommit() {
    if (!preview || preview.clean_rows.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      const result = await commitSpreadsheet({
        cleanRows: preview.clean_rows,
        quarantinedRows: preview.quarantined_rows,
        datasetType: preview.dataset_type,
        sourceKind: preview.source_kind,
        filename,
      });
      await onDataUpdated();
      setCommitSuccess(
        `Batch committed! Upserted: ${result.rows_upserted} | Rejected: ${result.rows_rejected}` +
          (result.storage_path ? ` (Archived at ${result.storage_path})` : ''),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to commit batch.');
    } finally {
      setBusy(false);
    }
  }

  function handleDownloadRejected() {
    if (!preview || preview.quarantined_rows.length === 0) return;
    const csv = toCsvBlob(preview.quarantined_rows);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `quarantined_${preview.dataset_type}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const cleanCols = preview?.clean_rows.length ? Object.keys(preview.clean_rows[0]) : [];
  const quarCols = preview?.quarantined_rows.length
    ? Object.keys(preview.quarantined_rows[0])
    : [];

  return (
    <div className="space-y-6">
      <HeroBanner
        eyebrow="DUAL-PATH INGESTION • LIVE GOOGLE SHEETS + CSV/EXCEL"
        title="Live Google Sheets Sync & Spreadsheet Ingestion"
        subtitle="Create a pre-populated Google Sheet in one click, sync teacher edits directly to the dashboard and Supabase, or upload CSV/Excel files with automated validation."
      />

      {/* Sleek Tabs */}
      <div className="inline-flex flex-wrap gap-2 p-1.5 rounded-[14px] bg-slate-900/60 border border-slate-700/40">
        {[
          { id: 'sheets', label: 'Live Google Sheets Sync' },
          { id: 'upload', label: 'Upload CSV / Excel' },
          { id: 'logs', label: 'Sync & Upload Audit Logs' },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id as 'sheets' | 'upload' | 'logs')}
            className={`px-4 py-2 rounded-[10px] text-sm font-semibold transition-all cursor-pointer ${
              activeTab === tab.id
                ? 'bg-[#00F5D4]/15 text-[#00F5D4]'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'sheets' && (
        <div className="space-y-5">
          {/* Connection Status & Google Sign-In */}
          <div className="glass-panel flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-base font-bold text-slate-50">
                <Sheet size={18} className="text-[#00F5D4]" />
                <span>Google Workspace Connection</span>
              </div>
              <p className="text-xs text-slate-400">
                {googleConnected
                  ? `Connected as ${googleEmail ?? 'Google User'} — ready to create or sync Google Sheets.`
                  : 'Connect your Google account so this app can create a pre-populated Google Sheet and sync teacher edits.'}
              </p>
              <div className="text-[11px] text-slate-400 pt-0.5">
                Database Mirror:{' '}
                {supabaseConfigured ? (
                  <span className="text-emerald-400 font-semibold">
                    Supabase Connected (changes sync to website + Supabase)
                  </span>
                ) : (
                  <span className="text-slate-300">
                    Website Live Store Active (set SUPABASE_URL &amp; SUPABASE_SERVICE_ROLE_KEY in server env to also mirror to Supabase)
                  </span>
                )}
              </div>
            </div>

            <div>
              {!googleConnected ? (
                <GoogleSignInButton onClick={handleGoogleSignIn} disabled={googleBusy} />
              ) : (
                <button
                  type="button"
                  onClick={handleGoogleSignOut}
                  className="px-3.5 py-2 rounded-xl border border-slate-700 bg-slate-900/70 text-xs font-semibold text-slate-300 hover:text-white hover:border-slate-500 cursor-pointer"
                >
                  Disconnect Google Account
                </button>
              )}
            </div>
          </div>

          {googleError && (
            <div className="rounded-xl bg-rose-500/15 border border-rose-500/40 px-4 py-2.5 text-sm text-rose-300">
              {googleError}
            </div>
          )}

          {pushSuccess && (
            <div className="rounded-xl bg-emerald-500/15 border border-emerald-500/40 px-4 py-2.5 text-sm text-emerald-300">
              {pushSuccess}
            </div>
          )}

          {googleConnected && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Create New Sheet */}
              <div className="glass-panel space-y-4">
                <h3 className="text-base font-bold text-slate-50">
                  1. Auto-Create Linked Google Sheet
                </h3>
                <p className="text-xs text-slate-400">
                  Creates a brand-new Google Sheet in your Google Drive with{' '}
                  <strong className="text-slate-200">Attendance</strong> and{' '}
                  <strong className="text-slate-200">Marks</strong> tabs pre-populated with all 60 students.
                </p>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                    Spreadsheet Title
                  </label>
                  <input
                    type="text"
                    value={newSheetTitle}
                    onChange={(e) => setNewSheetTitle(e.target.value)}
                    className="w-full rounded-xl bg-slate-900/80 border border-slate-700/70 px-3.5 py-2 text-sm text-slate-100 focus:outline-none focus:border-[#00F5D4]"
                  />
                </div>
                <button
                  type="button"
                  disabled={googleBusy}
                  onClick={handleCreateSheet}
                  className="btn-primary-glow w-full text-sm"
                >
                  {googleBusy ? 'Creating Google Sheet...' : 'Create Pre-Populated Google Sheet'}
                </button>
              </div>

              {/* Link Existing Sheet */}
              <div className="glass-panel space-y-4">
                <h3 className="text-base font-bold text-slate-50">
                  2. Or Link an Existing Google Sheet
                </h3>
                <p className="text-xs text-slate-400">
                  Paste the URL or ID of an existing Google Sheet that contains attendance and marks tabs.
                </p>
                <form onSubmit={handleLinkSheet} className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                      Google Sheet URL or Spreadsheet ID
                    </label>
                    <input
                      type="text"
                      value={linkInput}
                      onChange={(e) => setLinkInput(e.target.value)}
                      placeholder="https://docs.google.com/spreadsheets/d/..."
                      className="w-full rounded-xl bg-slate-900/80 border border-slate-700/70 px-3.5 py-2 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-[#00F5D4]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={googleBusy || !linkInput.trim()}
                    className="w-full py-2.5 px-4 rounded-xl border border-[#00F5D4]/40 bg-[#00F5D4]/10 text-[#00F5D4] font-semibold text-sm hover:bg-[#00F5D4]/20 disabled:opacity-50 cursor-pointer"
                  >
                    Inspect &amp; Link Sheet
                  </button>
                </form>
              </div>
            </div>
          )}

          {/* Active Linked Sheet Panel */}
          {googleConnected && linkedSheet && (
            <div className="glass-panel space-y-5 border border-[#00F5D4]/25">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <div className="text-xs font-mono-code uppercase tracking-wider text-[#00F5D4]">
                    Active Linked Spreadsheet
                  </div>
                  <h3 className="text-lg font-bold text-slate-50 mt-0.5">
                    {linkedSheet.title}
                  </h3>
                  <div className="text-xs text-slate-400 mt-0.5">
                    Last synced:{' '}
                    {linkedSheet.lastSyncedAt
                      ? new Date(linkedSheet.lastSyncedAt).toLocaleString()
                      : 'Not synced yet'}
                  </div>
                </div>

                <a
                  href={linkedSheet.spreadsheetUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-sm font-semibold text-slate-100"
                >
                  <span>Open in Google Sheets</span>
                  <ExternalLink size={15} />
                </a>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                    Attendance Tab
                  </label>
                  <select
                    value={attTab}
                    onChange={(e) => setAttTab(e.target.value)}
                    className="w-full rounded-xl bg-slate-900/90 border border-slate-700/80 px-3 py-2 text-sm text-slate-100"
                  >
                    {linkedSheet.availableTabs.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                    Marks Tab
                  </label>
                  <select
                    value={mkTab}
                    onChange={(e) => setMkTab(e.target.value)}
                    className="w-full rounded-xl bg-slate-900/90 border border-slate-700/80 px-3 py-2 text-sm text-slate-100"
                  >
                    {linkedSheet.availableTabs.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  disabled={googleBusy}
                  onClick={() => handleSyncFromSheet(false)}
                  className="btn-primary-glow inline-flex items-center gap-2 text-sm"
                >
                  <RefreshCw size={15} className={googleBusy ? 'animate-spin' : ''} />
                  <span>
                    {googleBusy
                      ? 'Syncing Sheet...'
                      : 'Sync Sheet → Website & Supabase'}
                  </span>
                </button>

                <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-900/70 border border-slate-700 text-xs font-semibold text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoSync}
                    onChange={(e) => setAutoSync(e.target.checked)}
                  />
                  <span>Auto-Sync Every 15s</span>
                </label>

                <button
                  type="button"
                  disabled={googleBusy}
                  onClick={() => setShowPushConfirm(true)}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-amber-500/40 bg-amber-500/10 text-amber-300 text-xs font-semibold hover:bg-amber-500/20 cursor-pointer"
                >
                  <UploadCloud size={15} />
                  <span>Overwrite Sheet with Website Data</span>
                </button>
              </div>

              {syncResult && (
                <div className="rounded-xl bg-slate-900/75 border border-slate-800 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-bold text-slate-100">
                      Sync Summary ({new Date(syncResult.syncedAt).toLocaleTimeString()})
                    </span>
                    <span className="text-xs font-mono-code text-[#00F5D4]">
                      {syncResult.supabaseMirrored
                        ? 'Mirrored to Supabase ✓'
                        : 'Website Updated ✓'}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="rounded-lg bg-slate-950/60 border border-slate-800 p-3">
                      <div className="font-semibold text-slate-300 mb-1">
                        Attendance Tab ({attTab})
                      </div>
                      <div className="text-slate-400">
                        Parsed: <strong className="text-slate-100">{syncResult.attendance.rows_received}</strong> •{' '}
                        Upserted: <strong className="text-emerald-400">{syncResult.attendance.rows_upserted}</strong> •{' '}
                        Quarantined: <strong className="text-rose-400">{syncResult.attendance.rows_rejected}</strong>
                      </div>
                    </div>
                    <div className="rounded-lg bg-slate-950/60 border border-slate-800 p-3">
                      <div className="font-semibold text-slate-300 mb-1">
                        Marks Tab ({mkTab})
                      </div>
                      <div className="text-slate-400">
                        Parsed: <strong className="text-slate-100">{syncResult.marks.rows_received}</strong> •{' '}
                        Upserted: <strong className="text-emerald-400">{syncResult.marks.rows_upserted}</strong> •{' '}
                        Quarantined: <strong className="text-rose-400">{syncResult.marks.rows_rejected}</strong>
                      </div>
                    </div>
                  </div>
                  {syncResult.supabaseError && (
                    <div className="text-xs text-amber-300">
                      Supabase mirror notice: {syncResult.supabaseError}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Optional Apps Script Webhook Reference */}
          <details className="glass-panel text-sm text-slate-300">
            <summary className="cursor-pointer font-semibold text-slate-200">
              Optional: Background Google Apps Script Trigger Setup (for automatic edits when dashboard is closed)
            </summary>
            <ol className="list-decimal list-inside space-y-2 mt-3 text-xs text-slate-300 leading-relaxed">
              <li>
                Open your Google Sheet → <strong>Extensions → Apps Script</strong>, paste{' '}
                <code className="font-mono-code bg-slate-900 px-1.5 py-0.5 rounded">
                  data/apps_script_sync.gs
                </code>
                , and save.
              </li>
              <li>
                In <strong>Project Settings → Script Properties</strong>, set{' '}
                <code className="font-mono-code bg-slate-900 px-1.5 py-0.5 rounded">
                  EDGE_FUNCTION_URL
                </code>{' '}
                to <code className="font-mono-code">{window.location.origin}/api/sheets-sync</code> (or your Supabase Edge Function URL) and{' '}
                <code className="font-mono-code bg-slate-900 px-1.5 py-0.5 rounded">
                  SHEETS_WEBHOOK_SECRET
                </code>.
              </li>
              <li>
                Add installable triggers for{' '}
                <code className="font-mono-code">handleSheetEdit</code> (On edit) and{' '}
                <code className="font-mono-code">reconcileAllTabs</code> (Every 15 minutes).
              </li>
            </ol>
          </details>
        </div>
      )}

      {activeTab === 'upload' && (
        <div className="glass-panel space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5 items-start">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
                Dataset Type
              </div>
              <div className="space-y-2">
                {(['attendance', 'marks'] as const).map((dt) => (
                  <label
                    key={dt}
                    className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl border cursor-pointer text-sm ${
                      datasetType === dt
                        ? 'bg-[#00F5D4]/10 border-[#00F5D4]/40 text-[#00F5D4] font-semibold'
                        : 'bg-slate-900/60 border-slate-800 text-slate-300'
                    }`}
                  >
                    <input
                      type="radio"
                      name="datasetType"
                      checked={datasetType === dt}
                      onChange={() => {
                        setDatasetType(dt);
                        setPreview(null);
                        setCommitSuccess(null);
                      }}
                    />
                    <span className="capitalize">{dt}</span>
                  </label>
                ))}
              </div>

              <div className="mt-4 pt-3 border-t border-slate-800 space-y-1.5">
                <div className="text-[11px] uppercase tracking-wider text-slate-400">
                  Download Sample Templates
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => downloadSampleFile('sample_attendance.csv')}
                    className="text-xs px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                  >
                    sample_attendance.csv
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadSampleFile('sample_marks.csv')}
                    className="text-xs px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                  >
                    sample_marks.csv
                  </button>
                </div>
              </div>
            </div>

            <div className="md:col-span-2">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
                Upload .csv or .xlsx file
              </div>
              <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-700 hover:border-[#00F5D4]/60 rounded-2xl p-8 bg-slate-900/40 cursor-pointer transition-colors">
                <span className="text-sm font-medium text-slate-200">
                  {filename ? `Selected: ${filename}` : 'Choose a CSV or Excel (.xlsx) spreadsheet'}
                </span>
                <span className="text-xs text-slate-400 mt-1">
                  Headers are auto-normalized and invalid rows are quarantined safely
                </span>
                <input
                  type="file"
                  accept=".csv,.xlsx"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          {error && (
            <div className="rounded-xl bg-rose-500/15 border border-rose-500/40 px-4 py-2.5 text-sm text-rose-300">
              {error}
            </div>
          )}

          {commitSuccess && (
            <div className="rounded-xl bg-emerald-500/15 border border-emerald-500/40 px-4 py-2.5 text-sm text-emerald-300">
              {commitSuccess}
            </div>
          )}

          {preview && (
            <div className="space-y-5 pt-3 border-t border-slate-800">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="rounded-xl bg-slate-900/70 border border-slate-800 p-4">
                  <div className="text-xs text-slate-400 uppercase">Rows Parsed</div>
                  <div className="text-2xl font-bold font-mono-code text-slate-100 mt-1">
                    {preview.total_rows}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-900/70 border border-slate-800 p-4">
                  <div className="text-xs text-slate-400 uppercase">Valid Rows Ready</div>
                  <div className="text-2xl font-bold font-mono-code text-[#00F5D4] mt-1">
                    {preview.clean_rows.length}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-900/70 border border-slate-800 p-4">
                  <div className="text-xs text-slate-400 uppercase">Quarantined Rows</div>
                  <div className="text-2xl font-bold font-mono-code text-[#F43F5E] mt-1">
                    {preview.quarantined_rows.length}
                  </div>
                </div>
              </div>

              {preview.quarantined_rows.length > 0 && (
                <div className="space-y-3">
                  <div className="rounded-xl bg-amber-500/15 border border-amber-500/40 px-4 py-2.5 text-sm text-amber-300 flex flex-wrap items-center justify-between gap-3">
                    <span>
                      {preview.quarantined_rows.length} invalid rows were quarantined and will NOT block valid records.
                    </span>
                    <button
                      type="button"
                      onClick={handleDownloadRejected}
                      className="px-3 py-1.5 rounded-lg bg-amber-500/20 border border-amber-400/50 text-amber-200 text-xs font-semibold cursor-pointer"
                    >
                      Download Rejected Rows CSV
                    </button>
                  </div>
                  <div className="overflow-x-auto max-h-60 rounded-xl border border-slate-800">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-900/90 text-slate-400 uppercase">
                        <tr>
                          {quarCols.map((c) => (
                            <th key={c} className="py-2 px-3">
                              {c}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800">
                        {preview.quarantined_rows.slice(0, 50).map((r, idx) => (
                          <tr key={idx}>
                            {quarCols.map((c) => (
                              <td key={c} className="py-2 px-3 text-slate-200">
                                {String(r[c] ?? '')}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {preview.clean_rows.length > 0 && (
                <div className="space-y-3">
                  <h4 className="text-sm font-semibold text-slate-200">
                    Clean Preview (First 15 Rows)
                  </h4>
                  <div className="overflow-x-auto rounded-xl border border-slate-800">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-900/90 text-slate-400 uppercase">
                        <tr>
                          {cleanCols.map((c) => (
                            <th key={c} className="py-2 px-3">
                              {c}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800">
                        {preview.clean_rows.slice(0, 15).map((r, idx) => (
                          <tr key={idx}>
                            {cleanCols.map((c) => (
                              <td key={c} className="py-2 px-3 text-slate-200 font-mono-code">
                                {r[c] === null || r[c] === undefined ? '-' : String(r[c])}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleCommit}
                    className="btn-primary-glow text-sm"
                  >
                    {busy
                      ? 'Executing timestamp-guarded batch UPSERT...'
                      : `Commit ${preview.clean_rows.length} Valid Rows`}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {activeTab === 'logs' && (
        <div className="glass-panel">
          {ingestionLogs.length === 0 ? (
            <div className="text-slate-400 text-sm">
              No upload or Google Sheets sync events logged yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-800 text-xs uppercase tracking-wider text-slate-400">
                    <th className="py-2.5 px-3">Timestamp</th>
                    <th className="py-2.5 px-3">Source</th>
                    <th className="py-2.5 px-3">Received</th>
                    <th className="py-2.5 px-3">Upserted</th>
                    <th className="py-2.5 px-3">Rejected</th>
                    <th className="py-2.5 px-3">Archive / Sheet</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {ingestionLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-800/35">
                      <td className="py-2.5 px-3 font-mono-code text-xs text-slate-300">
                        {new Date(log.created_at).toLocaleString()}
                      </td>
                      <td className="py-2.5 px-3 font-mono-code text-xs text-[#00F5D4]">
                        {log.source}
                      </td>
                      <td className="py-2.5 px-3 font-mono-code">{log.rows_received}</td>
                      <td className="py-2.5 px-3 font-mono-code text-emerald-400">
                        {log.rows_upserted}
                      </td>
                      <td className="py-2.5 px-3 font-mono-code text-rose-400">
                        {log.rows_rejected}
                      </td>
                      <td className="py-2.5 px-3 text-xs text-slate-400 truncate max-w-xs">
                        {log.file_storage_path ?? '-'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Mandatory Explicit User Confirmation Modal before overwriting Google Sheet */}
      {showPushConfirm && linkedSheet && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm px-4">
          <div className="glass-panel max-w-md w-full space-y-4 border border-amber-500/40 shadow-2xl">
            <h3 className="text-lg font-bold text-slate-50">
              Overwrite Google Sheet Data?
            </h3>
            <p className="text-sm text-slate-300 leading-relaxed">
              This will clear and overwrite the contents of tabs{' '}
              <strong className="text-white">{attTab}</strong> and{' '}
              <strong className="text-white">{mkTab}</strong> in{' '}
              <strong className="text-[#00F5D4]">{linkedSheet.title}</strong> with the current
              website attendance and marks records. Any unsynced edits in those two tabs will be replaced.
            </p>
            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowPushConfirm(false)}
                className="px-4 py-2 rounded-xl border border-slate-700 bg-slate-900 text-sm font-semibold text-slate-300 hover:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmedPushToSheet}
                className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-sm font-bold cursor-pointer"
              >
                Confirm Overwrite
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
