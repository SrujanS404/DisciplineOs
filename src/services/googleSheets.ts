import type { ActivityInstance, ActivityPriority, JournalEntry, Routine, RoutineActivity } from '../types/discipline';

export interface DriveSpreadsheetFile {
  id: string;
  name: string;
  modifiedTime?: string;
  webViewLink?: string;
}

export interface SheetTabMeta {
  sheetId: number;
  title: string;
  index: number;
  rowCount?: number;
  columnCount?: number;
}

export interface SpreadsheetMetadata {
  spreadsheetId: string;
  title: string;
  spreadsheetUrl: string;
  sheets: SheetTabMeta[];
}

export class WorkspaceAuthExpiredError extends Error {
  constructor(message = 'Google Workspace session expired. Please reconnect with Google.') {
    super(message);
    this.name = 'WorkspaceAuthExpiredError';
  }
}

async function googleApiJson<T>(url: string, accessToken: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init?.headers || {}),
    },
  });

  if (res.status === 401) {
    throw new WorkspaceAuthExpiredError();
  }

  if (!res.ok) {
    let errMsg = `Google API request failed (${res.status}).`;
    try {
      const payload = (await res.json()) as { error?: { message?: string } };
      if (payload?.error?.message) {
        errMsg = payload.error.message;
      }
    } catch {
      // keep default error message
    }
    throw new Error(errMsg);
  }

  if (res.status === 204) {
    return {} as T;
  }

  const text = await res.text();
  if (!text) return {} as T;
  return JSON.parse(text) as T;
}

function formatA1SheetRange(sheetTitle: string, cellRange: string): string {
  const escapedTitle = sheetTitle.replace(/'/g, "''");
  return `'${escapedTitle}'!${cellRange}`;
}

export async function listDriveSpreadsheets(
  accessToken: string,
  searchQuery = ''
): Promise<DriveSpreadsheetFile[]> {
  const filters = [
    "mimeType='application/vnd.google-apps.spreadsheet'",
    'trashed=false',
  ];
  const trimmed = searchQuery.trim();
  if (trimmed) {
    const safeQuery = trimmed.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    filters.push(`name contains '${safeQuery}'`);
  }

  const params = new URLSearchParams({
    q: filters.join(' and '),
    fields: 'files(id,name,modifiedTime,webViewLink)',
    orderBy: 'modifiedTime desc',
    pageSize: '30',
  });

  const data = await googleApiJson<{ files?: DriveSpreadsheetFile[] }>(
    `https://www.googleapis.com/drive/v3/files?${params.toString()}`,
    accessToken
  );

  return data.files || [];
}

export async function getSpreadsheetMetadata(
  accessToken: string,
  spreadsheetId: string
): Promise<SpreadsheetMetadata> {
  const params = new URLSearchParams({
    fields:
      'spreadsheetId,properties.title,spreadsheetUrl,sheets(properties(sheetId,title,index,gridProperties(rowCount,columnCount)))',
  });

  const data = await googleApiJson<{
    spreadsheetId: string;
    properties?: { title?: string };
    spreadsheetUrl?: string;
    sheets?: {
      properties?: {
        sheetId?: number;
        title?: string;
        index?: number;
        gridProperties?: { rowCount?: number; columnCount?: number };
      };
    }[];
  }>(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}?${params.toString()}`,
    accessToken
  );

  return {
    spreadsheetId: data.spreadsheetId,
    title: data.properties?.title || 'Untitled Spreadsheet',
    spreadsheetUrl:
      data.spreadsheetUrl ||
      `https://docs.google.com/spreadsheets/d/${encodeURIComponent(spreadsheetId)}`,
    sheets: (data.sheets || [])
      .map((s) => ({
        sheetId: s.properties?.sheetId ?? 0,
        title: s.properties?.title || 'Sheet',
        index: s.properties?.index ?? 0,
        rowCount: s.properties?.gridProperties?.rowCount,
        columnCount: s.properties?.gridProperties?.columnCount,
      }))
      .sort((a, b) => a.index - b.index),
  };
}

export async function readSheetValues(
  accessToken: string,
  spreadsheetId: string,
  sheetTitle: string,
  cellRange = 'A1:Z100'
): Promise<string[][]> {
  const range = encodeURIComponent(formatA1SheetRange(sheetTitle, cellRange));
  const data = await googleApiJson<{ values?: unknown[][] }>(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${range}`,
    accessToken
  );

  return (data.values || []).map((row) => row.map((cell) => String(cell ?? '')));
}

export function buildActivityLogRows(instances: ActivityInstance[]): string[][] {
  const header = [
    'Date',
    'Start Time',
    'End Time',
    'Duration (min)',
    'Routine',
    'Activity',
    'Category',
    'Priority',
    'Status',
    'Completed Late',
    'Reason / Notes',
  ];

  const sorted = [...instances].sort((a, b) =>
    `${b.date}_${a.startTime}`.localeCompare(`${a.date}_${b.startTime}`)
  );

  const rows = sorted.map((inst) => [
    inst.date,
    inst.startTime,
    inst.endTime,
    String(inst.durationMinutes),
    inst.routineTitle,
    inst.title,
    inst.category,
    inst.priority,
    inst.status,
    inst.completedLate ? 'Yes' : 'No',
    inst.missedReason || inst.skipReason || inst.notes || '',
  ]);

  return [header, ...rows];
}

export function buildRoutineRows(routines: Routine[]): string[][] {
  const header = [
    'Routine Title',
    'Category',
    'Active',
    'Weekdays (0=Sun..6=Sat)',
    'Activity Title',
    'Activity Category',
    'Start Time',
    'End Time',
    'Priority',
    'Notes',
  ];

  const rows: string[][] = [];
  for (const routine of routines) {
    const weekdayList = routine.weekdays.join(',');
    if (routine.activities.length === 0) {
      rows.push([
        routine.title,
        routine.category,
        routine.active ? 'Yes' : 'No',
        weekdayList,
        '',
        '',
        '',
        '',
        '',
        routine.description || '',
      ]);
      continue;
    }

    for (const act of routine.activities) {
      rows.push([
        routine.title,
        routine.category,
        routine.active ? 'Yes' : 'No',
        weekdayList,
        act.title,
        act.category,
        act.startTime,
        act.endTime,
        act.priority,
        act.notes || '',
      ]);
    }
  }

  return [header, ...rows];
}

export function buildJournalRows(entries: JournalEntry[]): string[][] {
  const header = [
    'Date',
    'What Went Well',
    'What Was Missed',
    'Why It Was Missed',
    'Improvement For Tomorrow',
  ];

  const sorted = [...entries].sort((a, b) => b.date.localeCompare(a.date));
  const rows = sorted.map((entry) => [
    entry.date,
    entry.wentWell,
    entry.missedWhat,
    entry.missedWhy,
    entry.improveTomorrow,
  ]);

  return [header, ...rows];
}

function calcDurationMinutes(startTime: string, endTime: string): number {
  const [sh, sm] = startTime.split(':').map(Number);
  const [eh, em] = endTime.split(':').map(Number);
  if ([sh, sm, eh, em].some((n) => Number.isNaN(n))) return 30;
  const diff = eh * 60 + em - (sh * 60 + sm);
  return diff > 0 ? diff : 30;
}

export function parseRoutinesFromSheetRows(rows: string[][], userId: string): Routine[] {
  if (rows.length < 2) return [];

  const headers = rows[0].map((h) => h.trim().toLowerCase());
  const findCol = (candidates: string[], fallbackIdx: number): number => {
    const idx = headers.findIndex((h) => candidates.some((c) => h.includes(c)));
    return idx >= 0 ? idx : fallbackIdx;
  };

  const colRoutine = findCol(['routine title', 'routine'], 0);
  const colRoutineCat = findCol(['category'], 1);
  const colActive = findCol(['active'], 2);
  const colWeekdays = findCol(['weekday'], 3);
  const colActTitle = findCol(['activity title', 'activity'], 4);
  const colActCat = findCol(['activity category'], 5);
  const colStart = findCol(['start'], 6);
  const colEnd = findCol(['end'], 7);
  const colPriority = findCol(['priority'], 8);
  const colNotes = findCol(['note'], 9);

  const timeRe = /^\d{2}:\d{2}$/;
  const routineMap = new Map<string, Routine>();

  rows.slice(1).forEach((row, idx) => {
    const routineTitle = (row[colRoutine] || '').trim();
    const actTitle = (row[colActTitle] || '').trim();
    if (!routineTitle || !actTitle) return;

    const key = routineTitle.toLowerCase();
    const rawWeekdays = (row[colWeekdays] || '1,2,3,4,5')
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isInteger(n) && n >= 0 && n <= 6);

    const activeVal = (row[colActive] || 'yes').trim().toLowerCase();
    const isActive = activeVal !== 'no' && activeVal !== 'false' && activeVal !== '0';

    let routine = routineMap.get(key);
    if (!routine) {
      routine = {
        id: `routine_sheet_${Date.now()}_${routineMap.size}`,
        userId,
        title: routineTitle,
        description: 'Imported from Google Sheets',
        category: (row[colRoutineCat] || 'Productivity').trim() || 'Productivity',
        weekdays: rawWeekdays.length > 0 ? Array.from(new Set(rawWeekdays)) : [1, 2, 3, 4, 5],
        active: isActive,
        activities: [],
      };
      routineMap.set(key, routine);
    }

    const startTime = timeRe.test((row[colStart] || '').trim())
      ? row[colStart].trim()
      : '09:00';
    const endTime = timeRe.test((row[colEnd] || '').trim())
      ? row[colEnd].trim()
      : '09:30';
    const rawPriority = (row[colPriority] || 'medium').trim().toLowerCase();
    const priority: ActivityPriority =
      rawPriority === 'low' ||
      rawPriority === 'medium' ||
      rawPriority === 'high' ||
      rawPriority === 'critical'
        ? rawPriority
        : 'medium';

    const activity: RoutineActivity = {
      id: `act_sheet_${Date.now()}_${idx}`,
      title: actTitle,
      category: (row[colActCat] || routine.category).trim() || routine.category,
      startTime,
      endTime,
      durationMinutes: calcDurationMinutes(startTime, endTime),
      reminderMinutesBefore: 5,
      priority,
      notes: (row[colNotes] || '').trim(),
      order: routine.activities.length,
    };

    routine.activities.push(activity);
  });

  return Array.from(routineMap.values()).filter((r) => r.activities.length > 0);
}

export async function createDisciplineSpreadsheet(
  accessToken: string,
  title: string,
  data: {
    routines: Routine[];
    instances: ActivityInstance[];
    journalEntries: JournalEntry[];
  }
): Promise<SpreadsheetMetadata> {
  const created = await googleApiJson<{
    spreadsheetId: string;
    properties?: { title?: string };
    spreadsheetUrl?: string;
    sheets?: {
      properties?: { sheetId?: number; title?: string; index?: number };
    }[];
  }>('https://sheets.googleapis.com/v4/spreadsheets', accessToken, {
    method: 'POST',
    body: JSON.stringify({
      properties: { title },
      sheets: [
        { properties: { title: 'Activity Log' } },
        { properties: { title: 'Routines' } },
        { properties: { title: 'Journal' } },
      ],
    }),
  });

  const spreadsheetId = created.spreadsheetId;
  await googleApiJson(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data: [
          {
            range: formatA1SheetRange('Activity Log', 'A1'),
            values: buildActivityLogRows(data.instances),
          },
          {
            range: formatA1SheetRange('Routines', 'A1'),
            values: buildRoutineRows(data.routines),
          },
          {
            range: formatA1SheetRange('Journal', 'A1'),
            values: buildJournalRows(data.journalEntries),
          },
        ],
      }),
    }
  );

  return {
    spreadsheetId,
    title: created.properties?.title || title,
    spreadsheetUrl:
      created.spreadsheetUrl ||
      `https://docs.google.com/spreadsheets/d/${encodeURIComponent(spreadsheetId)}`,
    sheets: (created.sheets || []).map((s, idx) => ({
      sheetId: s.properties?.sheetId ?? idx,
      title: s.properties?.title || `Tab ${idx + 1}`,
      index: s.properties?.index ?? idx,
    })),
  };
}

export async function overwriteSheetTab(
  accessToken: string,
  spreadsheetId: string,
  sheetTitle: string,
  rows: string[][]
): Promise<void> {
  const clearRange = encodeURIComponent(formatA1SheetRange(sheetTitle, 'A1:Z1000'));
  await googleApiJson(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${clearRange}:clear`,
    accessToken,
    { method: 'POST' }
  );

  const writeRange = encodeURIComponent(formatA1SheetRange(sheetTitle, 'A1'));
  await googleApiJson(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${writeRange}?valueInputOption=USER_ENTERED`,
    accessToken,
    {
      method: 'PUT',
      body: JSON.stringify({ values: rows }),
    }
  );
}

export async function appendSheetRows(
  accessToken: string,
  spreadsheetId: string,
  sheetTitle: string,
  rows: string[][]
): Promise<void> {
  const appendRange = encodeURIComponent(formatA1SheetRange(sheetTitle, 'A1'));
  await googleApiJson(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${appendRange}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({ values: rows }),
    }
  );
}

export async function deleteDriveSpreadsheet(
  accessToken: string,
  spreadsheetId: string
): Promise<void> {
  await googleApiJson(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(spreadsheetId)}`,
    accessToken,
    { method: 'DELETE' }
  );
}
