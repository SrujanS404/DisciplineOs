import {
  FIELD_LIMITS,
  type AccountType,
  type ActivityPriority,
  type ActivityStatus,
  type RecommendationStatus,
  type RecommendationType,
  type RoutineActivity,
} from '../types/discipline.ts';

export class HttpError extends Error {
  statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.name = 'HttpError';
    this.statusCode = statusCode;
  }
}

export class ValidationError extends HttpError {
  constructor(message: string) {
    super(400, message);
    this.name = 'ValidationError';
  }
}

export class ForbiddenError extends HttpError {
  constructor(message: string) {
    super(403, message);
    this.name = 'ForbiddenError';
  }
}

export class NotFoundError extends HttpError {
  constructor(message: string) {
    super(404, message);
    this.name = 'NotFoundError';
  }
}

const ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

const ACCOUNT_TYPES: ReadonlySet<AccountType> = new Set([
  'personal',
  'creator',
  'coach',
  'business',
]);
const THEME_PREFS: ReadonlySet<'light' | 'dark' | 'system'> = new Set([
  'light',
  'dark',
  'system',
]);
const PRIORITIES: ReadonlySet<ActivityPriority> = new Set([
  'low',
  'medium',
  'high',
  'critical',
]);
const STATUSES: ReadonlySet<ActivityStatus> = new Set([
  'pending',
  'completed',
  'missed',
  'skipped',
]);
const REC_TYPES: ReadonlySet<RecommendationType> = new Set([
  'reschedule_slot',
  'trim_duration',
  'reduce_load',
  'weekday_adjust',
  'recovery_plan',
]);
const REC_STATUSES: ReadonlySet<RecommendationStatus> = new Set([
  'pending',
  'accepted',
  'rejected',
]);

export function isValidId(value: unknown): value is string {
  return typeof value === 'string' && ID_RE.test(value);
}

export function assertValidId(value: unknown, fieldName: string): string {
  if (!isValidId(value)) {
    throw new ValidationError(
      `Invalid ${fieldName}. Use 1-128 alphanumeric, underscore, or hyphen characters.`
    );
  }
  return value;
}

export function isValidDateStr(value: unknown): value is string {
  if (typeof value !== 'string' || !DATE_RE.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export function assertValidDateStr(value: unknown, fieldName = 'date'): string {
  if (!isValidDateStr(value)) {
    throw new ValidationError(`Valid YYYY-MM-DD ${fieldName} is required.`);
  }
  return value;
}

export function isValidTimeStr(value: unknown): value is string {
  return typeof value === 'string' && TIME_RE.test(value);
}

export function assertValidTimeStr(value: unknown, fieldName: string): string {
  if (!isValidTimeStr(value)) {
    throw new ValidationError(`Valid HH:mm ${fieldName} is required.`);
  }
  return value;
}

export function isValidAccountType(value: unknown): value is AccountType {
  return typeof value === 'string' && ACCOUNT_TYPES.has(value as AccountType);
}

export function isValidThemePreference(
  value: unknown
): value is 'light' | 'dark' | 'system' {
  return (
    typeof value === 'string' &&
    THEME_PREFS.has(value as 'light' | 'dark' | 'system')
  );
}

export function isValidPriority(value: unknown): value is ActivityPriority {
  return (
    typeof value === 'string' && PRIORITIES.has(value as ActivityPriority)
  );
}

export function isValidStatus(value: unknown): value is ActivityStatus {
  return typeof value === 'string' && STATUSES.has(value as ActivityStatus);
}

export function isValidRecType(value: unknown): value is RecommendationType {
  return (
    typeof value === 'string' && REC_TYPES.has(value as RecommendationType)
  );
}

export function isValidRecStatus(value: unknown): value is RecommendationStatus {
  return (
    typeof value === 'string' &&
    REC_STATUSES.has(value as RecommendationStatus)
  );
}

export function clampNonNegInt(value: unknown, max = 100000): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.max(0, Math.min(max, Math.round(num)));
}

export function validateActivitiesList(activities: unknown): RoutineActivity[] {
  if (!Array.isArray(activities)) {
    throw new ValidationError('Activities must be an array.');
  }
  if (activities.length > FIELD_LIMITS.MAX_ACTIVITIES_PER_ROUTINE) {
    throw new ValidationError(
      `A maximum of ${FIELD_LIMITS.MAX_ACTIVITIES_PER_ROUTINE} activities is allowed.`
    );
  }
  return activities.map((raw, idx) => {
    const a = (raw || {}) as Partial<RoutineActivity>;
    const id = a.id ? assertValidId(a.id, `activities[${idx}].id`) : `act_${idx}`;
    const title = typeof a.title === 'string' ? a.title.trim() : '';
    if (!title) {
      throw new ValidationError(`activities[${idx}].title is required.`);
    }
    const startTime = assertValidTimeStr(a.startTime, `activities[${idx}].startTime`);
    const endTime = assertValidTimeStr(a.endTime, `activities[${idx}].endTime`);
    const priority = a.priority ?? 'medium';
    if (!isValidPriority(priority)) {
      throw new ValidationError(`Invalid priority in activities[${idx}].`);
    }
    return {
      id,
      title: title.slice(0, FIELD_LIMITS.ACTIVITY_TITLE_MAX),
      category: String(a.category || 'General')
        .trim()
        .slice(0, FIELD_LIMITS.CATEGORY_MAX),
      startTime,
      endTime,
      durationMinutes: Math.max(
        1,
        Math.min(1440, Math.round(Number(a.durationMinutes) || 30))
      ),
      reminderMinutesBefore: Math.max(
        0,
        Math.min(120, Math.round(Number(a.reminderMinutesBefore ?? 5)))
      ),
      priority,
      notes: String(a.notes || '').trim().slice(0, FIELD_LIMITS.NOTES_MAX),
      order: typeof a.order === 'number' && Number.isInteger(a.order) ? a.order : idx,
    };
  });
}
