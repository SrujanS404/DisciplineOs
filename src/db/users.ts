import { eq } from 'drizzle-orm';
import { db, withDbRetry } from '../db/index.ts';
import { users } from '../db/schema.ts';

function sanitizeText(val: string | undefined | null, maxLen: number): string {
  return (val || '').replace(/\0/g, '').trim().slice(0, maxLen);
}

export async function getOrCreateUser(uid: string, email: string, displayName?: string) {
  try {
    const safeUid = sanitizeText(uid, 128);
    const safeEmail = sanitizeText(email, 200);
    const safeName =
      sanitizeText(displayName, 100) ||
      sanitizeText(safeEmail.split('@')[0], 100) ||
      'Discipline User';

    return await withDbRetry(async () => {
      const existing = await db.select().from(users).where(eq(users.uid, safeUid));
      if (existing.length > 0 && existing[0].email === safeEmail) {
        return existing[0];
      }

      const result = await db
        .insert(users)
        .values({
          uid: safeUid,
          email: safeEmail,
          displayName: safeName,
        })
        .onConflictDoUpdate({
          target: users.uid,
          set: {
            email: safeEmail,
          },
        })
        .returning();

      return result[0];
    });
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Failed to synchronize authenticated user profile.', { cause: error });
  }
}
