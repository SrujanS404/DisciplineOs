import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Download,
  ExternalLink,
  FileSpreadsheet,
  FolderPlus,
  RefreshCw,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { useDiscipline } from '../context/DisciplineContext';
import {
  appendSheetRows,
  buildActivityLogRows,
  buildJournalRows,
  buildRoutineRows,
  createDisciplineSpreadsheet,
  deleteDriveSpreadsheet,
  getSpreadsheetMetadata,
  listDriveSpreadsheets,
  overwriteSheetTab,
  parseRoutinesFromSheetRows,
  readSheetValues,
  WorkspaceAuthExpiredError,
  type DriveSpreadsheetFile,
  type SpreadsheetMetadata,
} from '../services/googleSheets';

type DatasetType = 'instances' | 'routines' | 'journals';

type PendingConfirmAction =
  | {
      kind: 'overwrite';
      spreadsheetId: string;
      spreadsheetTitle: string;
      sheetTitle: string;
      dataset: DatasetType;
      rows: string[][];
    }
  | {
      kind: 'append';
      spreadsheetId: string;
      spreadsheetTitle: string;
      sheetTitle: string;
      dataset: DatasetType;
      rows: string[][];
    }
  | {
      kind: 'import';
      spreadsheetTitle: string;
      sheetTitle: string;
      parsedCount: number;
    }
  | {
      kind: 'delete';
      spreadsheetId: string;
      spreadsheetTitle: string;
    };

const DATASET_LABELS: Record<DatasetType, string> = {
  instances: 'Activity Logs',
  routines: 'Routines Schedule',
  journals: 'Journal Reflections',
};

export function GoogleSheetsView() {
  const {
    user,
    isSandbox,
    workspaceToken,
    connectGoogleWorkspace,
    disconnectGoogleWorkspace,
    routines,
    instances,
    journalEntries,
    upsertRoutine,
  } = useDiscipline();

  const [files, setFiles] = useState<DriveSpreadsheetFile[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loadingFiles, setLoadingFiles] = useState(false);

  const [selectedMeta, setSelectedMeta] = useState<SpreadsheetMetadata | null>(null);
  const [activeSheetTitle, setActiveSheetTitle] = useState<string>('');
  const [sheetRows, setSheetRows] = useState<string[][]>([]);
  const [loadingSheet, setLoadingSheet] = useState(false);

  const [newSheetTitle, setNewSheetTitle] = useState(
    () => `DisciplineOS Sync - ${new Date().toISOString().slice(0, 10)}`
  );
  const [creatingSheet, setCreatingSheet] = useState(false);
  const [selectedDataset, setSelectedDataset] = useState<DatasetType>('instances');

  const [connecting, setConnecting] = useState(false);
  const [syncingAction, setSyncingAction] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirmAction | null>(null);

  const handleApiError = useCallback(
    (err: unknown, fallback: string) => {
      if (err instanceof WorkspaceAuthExpiredError) {
        disconnectGoogleWorkspace();
        setErrorMessage(err.message);
        return;
      }
      setErrorMessage(err instanceof Error ? err.message : fallback);
    },
    [disconnectGoogleWorkspace]
  );

  const loadFiles = useCallback(
    async (token: string, query = '') => {
      setLoadingFiles(true);
      setErrorMessage(null);
      try {
        const list = await listDriveSpreadsheets(token, query);
        setFiles(list);
      } catch (err) {
        handleApiError(err, 'Unable to load Google Sheets files from Google Drive.');
      } finally {
        setLoadingFiles(false);
      }
    },
    [handleApiError]
  );

  const openSpreadsheet = useCallback(
    async (token: string, spreadsheetId: string, preferredTab?: string) => {
      setLoadingSheet(true);
      setErrorMessage(null);
      try {
        const meta = await getSpreadsheetMetadata(token, spreadsheetId);
        setSelectedMeta(meta);
        const targetTab =
          (preferredTab && meta.sheets.find((s) => s.title === preferredTab)?.title) ||
          meta.sheets[0]?.title ||
          '';
        setActiveSheetTitle(targetTab);
        if (targetTab) {
          const values = await readSheetValues(token, spreadsheetId, targetTab);
          setSheetRows(values);
        } else {
          setSheetRows([]);
        }
      } catch (err) {
        handleApiError(err, 'Unable to read spreadsheet metadata or cells.');
      } finally {
        setLoadingSheet(false);
      }
    },
    [handleApiError]
  );

  const switchSheetTab = useCallback(
    async (sheetTitle: string) => {
      if (!workspaceToken || !selectedMeta) return;
      setActiveSheetTitle(sheetTitle);
      setLoadingSheet(true);
      setErrorMessage(null);
      try {
        const values = await readSheetValues(workspaceToken, selectedMeta.spreadsheetId, sheetTitle);
        setSheetRows(values);
      } catch (err) {
        handleApiError(err, 'Unable to read selected worksheet tab.');
      } finally {
        setLoadingSheet(false);
      }
    },
    [workspaceToken, selectedMeta, handleApiError]
  );

  useEffect(() => {
    if (workspaceToken) {
      loadFiles(workspaceToken, '');
    } else {
      setFiles([]);
      setSelectedMeta(null);
      setActiveSheetTitle('');
      setSheetRows([]);
    }
  }, [workspaceToken, loadFiles]);

  const handleConnect = async () => {
    setConnecting(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await connectGoogleWorkspace();
    } finally {
      setConnecting(false);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspaceToken) return;
    loadFiles(workspaceToken, searchQuery);
  };

  const handleCreateDisciplineSheet = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspaceToken || !newSheetTitle.trim()) return;
    setCreatingSheet(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const created = await createDisciplineSpreadsheet(workspaceToken, newSheetTitle.trim(), {
        routines,
        instances,
        journalEntries,
      });
      setStatusMessage(`Created "${created.title}" with Activity Log, Routines, and Journal tabs.`);
      await loadFiles(workspaceToken, searchQuery);
      await openSpreadsheet(workspaceToken, created.spreadsheetId, 'Activity Log');
    } catch (err) {
      handleApiError(err, 'Unable to create Google Sheet.');
    } finally {
      setCreatingSheet(false);
    }
  };

  const buildRowsForDataset = useCallback(
    (dataset: DatasetType, includeHeader: boolean): string[][] => {
      const full =
        dataset === 'instances'
          ? buildActivityLogRows(instances)
          : dataset === 'routines'
            ? buildRoutineRows(routines)
            : buildJournalRows(journalEntries);
      return includeHeader ? full : full.slice(1);
    },
    [instances, routines, journalEntries]
  );

  const parsedImportRoutines = useMemo(() => {
    const uid = isSandbox ? 'sandbox-user' : user?.uid || 'user';
    return parseRoutinesFromSheetRows(sheetRows, uid);
  }, [sheetRows, isSandbox, user?.uid]);

  const executeConfirmedAction = async () => {
    if (!pendingConfirm || !workspaceToken) return;
    setSyncingAction(true);
    setErrorMessage(null);
    setStatusMessage(null);

    try {
      if (pendingConfirm.kind === 'overwrite') {
        await overwriteSheetTab(
          workspaceToken,
          pendingConfirm.spreadsheetId,
          pendingConfirm.sheetTitle,
          pendingConfirm.rows
        );
        setStatusMessage(
          `Updated "${pendingConfirm.sheetTitle}" in "${pendingConfirm.spreadsheetTitle}" with ${pendingConfirm.rows.length - 1} ${DATASET_LABELS[pendingConfirm.dataset].toLowerCase()} row(s).`
        );
        await openSpreadsheet(
          workspaceToken,
          pendingConfirm.spreadsheetId,
          pendingConfirm.sheetTitle
        );
      } else if (pendingConfirm.kind === 'append') {
        await appendSheetRows(
          workspaceToken,
          pendingConfirm.spreadsheetId,
          pendingConfirm.sheetTitle,
          pendingConfirm.rows
        );
        setStatusMessage(
          `Appended ${pendingConfirm.rows.length} ${DATASET_LABELS[pendingConfirm.dataset].toLowerCase()} row(s) to "${pendingConfirm.sheetTitle}".`
        );
        await openSpreadsheet(
          workspaceToken,
          pendingConfirm.spreadsheetId,
          pendingConfirm.sheetTitle
        );
      } else if (pendingConfirm.kind === 'import') {
        for (const routine of parsedImportRoutines) {
          await upsertRoutine(routine, true);
        }
        setStatusMessage(
          `Imported ${parsedImportRoutines.length} routine(s) from "${pendingConfirm.sheetTitle}" into your DisciplineOS workspace.`
        );
      } else if (pendingConfirm.kind === 'delete') {
        await deleteDriveSpreadsheet(workspaceToken, pendingConfirm.spreadsheetId);
        setStatusMessage(`Deleted "${pendingConfirm.spreadsheetTitle}" from Google Drive.`);
        setSelectedMeta(null);
        setActiveSheetTitle('');
        setSheetRows([]);
        await loadFiles(workspaceToken, searchQuery);
      }
      setPendingConfirm(null);
    } catch (err) {
      handleApiError(err, 'Google Sheets operation failed.');
      setPendingConfirm(null);
    } finally {
      setSyncingAction(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">
            Google Sheets Sync
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Browse your Google Drive spreadsheets, export DisciplineOS history, or import routines from sheets.
          </p>
        </div>

        {workspaceToken ? (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => loadFiles(workspaceToken, searchQuery)}
              disabled={loadingFiles}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingFiles ? 'animate-spin' : ''}`} />
              Refresh Drive
            </button>
            <button
              type="button"
              onClick={disconnectGoogleWorkspace}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              Disconnect Sheets
            </button>
          </div>
        ) : null}
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 flex items-center justify-between gap-3"
        >
          <span>{errorMessage}</span>
          <button type="button" onClick={() => setErrorMessage(null)} className="underline shrink-0">
            Dismiss
          </button>
        </div>
      )}

      {statusMessage && (
        <div
          role="status"
          className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-700 dark:text-emerald-300 flex items-center justify-between gap-3"
        >
          <span>{statusMessage}</span>
          <button type="button" onClick={() => setStatusMessage(null)} className="underline shrink-0">
            Dismiss
          </button>
        </div>
      )}

      {!workspaceToken ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 max-w-2xl space-y-5">
          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900 flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Connect Google Sheets &amp; Drive
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Authorize your Google account for this session to browse spreadsheets, export your DisciplineOS activity logs, routines, and journal entries, or import schedules from an existing sheet.
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Access tokens stay strictly in memory for your active tab and are cleared automatically on sign-out.
              </p>
            </div>
          </div>

          <div>
            <button
              type="button"
              onClick={handleConnect}
              disabled={connecting}
              className="inline-flex items-center gap-3 px-4 py-2.5 rounded-md border border-[#747775] bg-white hover:bg-slate-50 text-[#1F1F1F] text-sm font-medium transition-colors disabled:opacity-60 shadow-xs"
            >
              <svg
                version="1.1"
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 48 48"
                className="w-5 h-5 shrink-0"
                aria-hidden="true"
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
              <span>{connecting ? 'Connecting...' : 'Sign in with Google'}</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Left Panel: Create New + Drive Browser */}
          <div className="xl:col-span-4 space-y-5">
            <form
              onSubmit={handleCreateDisciplineSheet}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
            >
              <div className="space-y-1">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Create DisciplineOS Spreadsheet
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Creates a new Google Sheet populated with Activity Log ({instances.length}), Routines ({routines.length}), and Journal ({journalEntries.length}) tabs.
                </p>
              </div>
              <input
                type="text"
                required
                maxLength={120}
                value={newSheetTitle}
                onChange={(e) => setNewSheetTitle(e.target.value)}
                placeholder="Spreadsheet title"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
              />
              <button
                type="submit"
                disabled={creatingSheet || !newSheetTitle.trim()}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-medium hover:bg-blue-700 disabled:opacity-50"
              >
                <FolderPlus className="w-3.5 h-3.5" />
                {creatingSheet ? 'Creating Spreadsheet...' : 'Create & Export Now'}
              </button>
            </form>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Your Drive Spreadsheets
                </h2>
                <span className="text-xs text-slate-500 font-mono-tabular">
                  {files.length}
                </span>
              </div>

              <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filter by title..."
                    className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                  />
                </div>
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  Find
                </button>
              </form>

              {loadingFiles ? (
                <p className="text-xs text-slate-500 py-4">Loading spreadsheets from Google Drive...</p>
              ) : files.length === 0 ? (
                <p className="text-xs text-slate-500 py-4">
                  No matching Google Sheets found in Drive. Create one above to get started.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[420px] overflow-y-auto -mx-2 px-2">
                  {files.map((file) => {
                    const active = selectedMeta?.spreadsheetId === file.id;
                    return (
                      <button
                        key={file.id}
                        type="button"
                        onClick={() => openSpreadsheet(workspaceToken, file.id)}
                        className={`w-full text-left py-2.5 px-2.5 rounded-lg transition-colors flex items-start justify-between gap-2 ${
                          active
                            ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/50 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-medium truncate">{file.name}</p>
                          <p className="text-[11px] text-slate-500 font-mono-tabular mt-0.5">
                            {file.modifiedTime ? file.modifiedTime.slice(0, 10) : 'Google Sheet'}
                          </p>
                        </div>
                        <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Right Panel: Selected Spreadsheet Inspector & Actions */}
          <div className="xl:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-5">
            {!selectedMeta ? (
              <div className="py-16 text-center space-y-2">
                <FileSpreadsheet className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
                <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                  Select a spreadsheet to inspect or sync
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                  Pick any spreadsheet on the left to inspect its worksheet tabs, export DisciplineOS logs, or import routines directly into PostgreSQL.
                </p>
              </div>
            ) : (
              <>
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
                  <div className="min-w-0">
                    <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {selectedMeta.title}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
                      {selectedMeta.sheets.length} tab(s) · Active: {activeSheetTitle || 'None'}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <a
                      href={selectedMeta.spreadsheetUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Open in Sheets
                    </a>
                    <button
                      type="button"
                      onClick={() =>
                        setPendingConfirm({
                          kind: 'delete',
                          spreadsheetId: selectedMeta.spreadsheetId,
                          spreadsheetTitle: selectedMeta.title,
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-200 dark:border-red-900 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 whitespace-nowrap"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete
                    </button>
                  </div>
                </div>

                {/* Sheet Tab Switcher (discovered dynamically from spreadsheet metadata) */}
                {selectedMeta.sheets.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {selectedMeta.sheets.map((tab) => {
                      const active = tab.title === activeSheetTitle;
                      return (
                        <button
                          key={tab.sheetId}
                          type="button"
                          onClick={() => switchSheetTab(tab.title)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                            active
                              ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          {tab.title}
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Sync / Import Controls */}
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <label htmlFor="sheet-dataset" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      Sync Dataset:
                    </label>
                    <select
                      id="sheet-dataset"
                      value={selectedDataset}
                      onChange={(e) => setSelectedDataset(e.target.value as DatasetType)}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    >
                      <option value="instances">Activity Logs ({instances.length} rows)</option>
                      <option value="routines">Routines Schedule ({routines.length} routines)</option>
                      <option value="journals">Journal Reflections ({journalEntries.length} rows)</option>
                    </select>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={!activeSheetTitle}
                      onClick={() =>
                        setPendingConfirm({
                          kind: 'overwrite',
                          spreadsheetId: selectedMeta.spreadsheetId,
                          spreadsheetTitle: selectedMeta.title,
                          sheetTitle: activeSheetTitle,
                          dataset: selectedDataset,
                          rows: buildRowsForDataset(selectedDataset, true),
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-medium hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      Replace Tab Data
                    </button>
                    <button
                      type="button"
                      disabled={!activeSheetTitle}
                      onClick={() =>
                        setPendingConfirm({
                          kind: 'append',
                          spreadsheetId: selectedMeta.spreadsheetId,
                          spreadsheetTitle: selectedMeta.title,
                          sheetTitle: activeSheetTitle,
                          dataset: selectedDataset,
                          rows: buildRowsForDataset(selectedDataset, false),
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
                    >
                      Append Rows
                    </button>
                    <button
                      type="button"
                      disabled={parsedImportRoutines.length === 0}
                      onClick={() =>
                        setPendingConfirm({
                          kind: 'import',
                          spreadsheetTitle: selectedMeta.title,
                          sheetTitle: activeSheetTitle,
                          parsedCount: parsedImportRoutines.length,
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Import Routines ({parsedImportRoutines.length})
                    </button>
                  </div>
                </div>

                {/* Live Sheet Data Preview */}
                {loadingSheet ? (
                  <p className="text-xs text-slate-500 py-8 text-center">Reading worksheet cells...</p>
                ) : sheetRows.length === 0 ? (
                  <p className="text-xs text-slate-500 py-8 text-center">
                    This worksheet tab has no cell data yet. Use "Replace Tab Data" above to populate it from DisciplineOS.
                  </p>
                ) : (
                  <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                    <div className="overflow-x-auto max-h-[420px]">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 sticky top-0">
                          <tr>
                            {sheetRows[0].map((col, idx) => (
                              <th
                                key={idx}
                                className="px-3 py-2 font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap"
                              >
                                {col || `Col ${idx + 1}`}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {sheetRows.slice(1).map((row, rIdx) => (
                            <tr key={rIdx} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                              {sheetRows[0].map((_, cIdx) => (
                                <td
                                  key={cIdx}
                                  className="px-3 py-2 text-slate-700 dark:text-slate-300 max-w-[240px] truncate font-mono-tabular"
                                  title={row[cIdx] || ''}
                                >
                                  {row[cIdx] || ''}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* Mandatory Confirmation Modal for Mutating / Destructive Operations */}
      {pendingConfirm && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="sheets-confirm-title"
            className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4 shadow-xl"
          >
            <h3 id="sheets-confirm-title" className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {pendingConfirm.kind === 'delete'
                ? `Delete "${pendingConfirm.spreadsheetTitle}"?`
                : pendingConfirm.kind === 'overwrite'
                  ? `Replace data in "${pendingConfirm.sheetTitle}"?`
                  : pendingConfirm.kind === 'append'
                    ? `Append rows to "${pendingConfirm.sheetTitle}"?`
                    : `Import ${pendingConfirm.parsedCount} routine(s)?`}
            </h3>

            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {pendingConfirm.kind === 'delete' && (
                <>
                  This will permanently delete <strong>{pendingConfirm.spreadsheetTitle}</strong> from your Google Drive. This action cannot be undone.
                </>
              )}
              {pendingConfirm.kind === 'overwrite' && (
                <>
                  This will clear existing cells in tab <strong>{pendingConfirm.sheetTitle}</strong> of{' '}
                  <strong>{pendingConfirm.spreadsheetTitle}</strong> and write{' '}
                  <strong>{Math.max(0, pendingConfirm.rows.length - 1)}</strong>{' '}
                  {DATASET_LABELS[pendingConfirm.dataset].toLowerCase()} record(s).
                </>
              )}
              {pendingConfirm.kind === 'append' && (
                <>
                  This will append <strong>{pendingConfirm.rows.length}</strong>{' '}
                  {DATASET_LABELS[pendingConfirm.dataset].toLowerCase()} row(s) to tab{' '}
                  <strong>{pendingConfirm.sheetTitle}</strong> in{' '}
                  <strong>{pendingConfirm.spreadsheetTitle}</strong>.
                </>
              )}
              {pendingConfirm.kind === 'import' && (
                <>
                  This will import <strong>{pendingConfirm.parsedCount}</strong> routine schedule(s) from tab{' '}
                  <strong>{pendingConfirm.sheetTitle}</strong> in{' '}
                  <strong>{pendingConfirm.spreadsheetTitle}</strong> into your DisciplineOS workspace without deleting existing routines.
                </>
              )}
            </p>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={syncingAction}
                onClick={() => setPendingConfirm(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={syncingAction}
                onClick={executeConfirmedAction}
                className={`px-4 py-2 rounded-lg text-xs font-medium text-white disabled:opacity-50 ${
                  pendingConfirm.kind === 'delete'
                    ? 'bg-red-600 hover:bg-red-700'
                    : 'bg-blue-600 hover:bg-blue-700'
                }`}
              >
                {syncingAction
                  ? 'Working...'
                  : pendingConfirm.kind === 'delete'
                    ? 'Confirm Delete'
                    : 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
