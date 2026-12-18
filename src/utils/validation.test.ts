import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assertValidDateStr,
  assertValidId,
  assertValidTimeStr,
  clampNonNegInt,
  ForbiddenError,
  isValidAccountType,
  isValidDateStr,
  isValidId,
  isValidPriority,
  isValidRecType,
  isValidTimeStr,
  NotFoundError,
  validateActivitiesList,
  ValidationError,
} from './validation.ts';

test('ID validation rejects path traversal, empty, or oversized strings', () => {
  assert.equal(isValidId('routine_abc-123'), true);
  assert.equal(isValidId(''), false);
  assert.equal(isValidId('../etc/passwd'), false);
  assert.equal(isValidId('a'.repeat(129)), false);
  assert.throws(() => assertValidId('bad id with spaces', 'id'), ValidationError);
});

test('Date and Time validation enforce real calendar dates and 24h HH:mm format', () => {
  assert.equal(isValidDateStr('2026-12-18'), true);
  assert.equal(isValidDateStr('2026-02-30'), false);
  assert.equal(isValidDateStr('18-12-2026'), false);
  assert.throws(() => assertValidDateStr('2026-13-01'), ValidationError);

  assert.equal(isValidTimeStr('00:00'), true);
  assert.equal(isValidTimeStr('23:59'), true);
  assert.equal(isValidTimeStr('24:00'), false);
  assert.equal(isValidTimeStr('9:30'), false);
  assert.throws(() => assertValidTimeStr('99:99', 'startTime'), ValidationError);
});

test('Enum, numeric clamping, and error status mapping behave accurately', () => {
  assert.equal(isValidAccountType('personal'), true);
  assert.equal(isValidAccountType('admin'), false);
  assert.equal(isValidPriority('critical'), true);
  assert.equal(isValidPriority('urgent'), false);
  assert.equal(isValidRecType('reschedule_slot'), true);
  assert.equal(isValidRecType('hack'), false);

  assert.equal(clampNonNegInt(-5, 100), 0);
  assert.equal(clampNonNegInt(NaN, 100), 0);
  assert.equal(clampNonNegInt(500, 100), 100);

  assert.equal(new ForbiddenError('no').statusCode, 403);
  assert.equal(new NotFoundError('missing').statusCode, 404);
});

test('validateActivitiesList normalizes valid activities and rejects invalid times', () => {
  const valid = validateActivitiesList([
    {
      id: 'act_1',
      title: 'Deep Focus',
      category: 'Work',
      startTime: '07:30',
      endTime: '09:00',
      durationMinutes: 90,
      priority: 'critical',
    },
  ]);
  assert.equal(valid.length, 1);
  assert.equal(valid[0].title, 'Deep Focus');

  assert.throws(
    () =>
      validateActivitiesList([
        {
          id: 'act_2',
          title: 'Bad Time',
          startTime: '25:00',
          endTime: '09:00',
          priority: 'medium',
        },
      ]),
    ValidationError
  );
});

test('Transient database disconnect detection and retry helper recover cleanly', async () => {
  const { isTransientDbError, withDbRetry } = await import('../db/index.ts');
  const wrapped = Object.assign(new Error('Failed query'), {
    cause: new Error('Connection terminated unexpectedly'),
  });
  assert.equal(isTransientDbError(wrapped), true);
  assert.equal(isTransientDbError(new Error('duplicate key value violates unique constraint')), false);

  let attempts = 0;
  const value = await withDbRetry(async () => {
    attempts += 1;
    if (attempts === 1) throw wrapped;
    return 'recovered';
  });
  assert.equal(value, 'recovered');
  assert.equal(attempts, 2);
});
