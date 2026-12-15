import { db } from './index.ts';
import { users } from './schema.ts';

const hasPostgresConfig = () => Boolean(process.env.DATABASE_URL || process.env.SQL_HOST);

export async function getOrCreateUser(uid: string, email: string) {
  if (!hasPostgresConfig()) {
    return {
      uid,
      email,
      synced: false,
      storage: 'firestore-primary',
    };
  }

  // Use upsert to handle concurrent inserts of the same user ID safely.
  // Updates email if the user already exists, or inserts a new record.
  const result = await db.insert(users)
    .values({
      uid,
      email,
    })
    .onConflictDoUpdate({
      target: users.uid,
      set: {
        email,
      },
    })
    .returning();

  return result[0];
}
