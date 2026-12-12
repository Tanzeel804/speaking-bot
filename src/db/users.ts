import { and, desc, eq, ilike, or, sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  emailNotifications,
  idSequences,
  platformSettings,
  subscriptions,
  users,
} from './schema.ts';

export async function getOrCreateUser(params: {
  uid: string;
  email: string;
  emailVerified: boolean;
  fullName?: string;
}) {
  try {
    const existing = await db
      .select()
      .from(users)
      .where(eq(users.uid, params.uid))
      .limit(1);

    const ownerAdminEmail = process.env.OWNER_ADMIN_EMAIL?.trim().toLowerCase();
    const shouldBeOwnerAdmin =
      Boolean(ownerAdminEmail) &&
      params.email.trim().toLowerCase() === ownerAdminEmail &&
      params.emailVerified;

    if (existing.length > 0) {
      const user = existing[0];
      const nextRole = shouldBeOwnerAdmin ? 'owner_admin' : user.role;
      if (
        user.email !== params.email ||
        user.emailVerified !== params.emailVerified ||
        user.role !== nextRole ||
        (!user.fullName && params.fullName)
      ) {
        const [updated] = await db
          .update(users)
          .set({
            email: params.email,
            emailVerified: params.emailVerified,
            role: nextRole,
            fullName: user.fullName || params.fullName || '',
            updatedAt: new Date(),
          })
          .where(eq(users.id, user.id))
          .returning();
        return updated;
      }
      return user;
    }

    const createdUser = await db.transaction(async (tx) => {
      const [seq] = await tx
        .insert(idSequences)
        .values({ name: 'ielts_user', value: 1 })
        .onConflictDoUpdate({
          target: idSequences.name,
          set: { value: sql`${idSequences.value} + 1` },
        })
        .returning();

      const ieltsId = `IELTS-${String(seq.value).padStart(6, '0')}`;

      const [inserted] = await tx
        .insert(users)
        .values({
          uid: params.uid,
          ieltsId,
          email: params.email,
          fullName: params.fullName || params.email.split('@')[0] || 'Candidate',
          role: shouldBeOwnerAdmin ? 'owner_admin' : 'student',
          emailVerified: params.emailVerified,
        })
        .onConflictDoUpdate({
          target: users.uid,
          set: {
            email: params.email,
            emailVerified: params.emailVerified,
            updatedAt: new Date(),
          },
        })
        .returning();

      const existingSub = await tx
        .select()
        .from(subscriptions)
        .where(eq(subscriptions.userId, inserted.id))
        .limit(1);

      if (existingSub.length === 0) {
        await tx.insert(subscriptions).values({
          userId: inserted.id,
          plan: 'free',
          status: 'active',
        });

        await tx.insert(emailNotifications).values({
          userId: inserted.id,
          type: 'welcome_verification',
          subject: `Welcome to IELTS Speaking AI — Candidate ID ${inserted.ieltsId}`,
          bodyHtml: `<div style="font-family:sans-serif;padding:24px;"><h2>Welcome to IELTS Speaking AI</h2><p>Your permanent candidate ID is <strong>${inserted.ieltsId}</strong>.</p><p>${
            params.emailVerified
              ? 'Your email address is verified and your 10 free speaking tests are ready.'
              : 'Please verify your email via the link sent to your inbox to unlock speaking practice.'
          }</p></div>`,
          deliveryStatus: params.emailVerified ? 'verified' : 'sent_via_firebase',
        });
      }

      return inserted;
    });

    return createdUser;
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Failed to synchronize user account.', { cause: error });
  }
}

export async function getEffectiveSubscription(userId: number) {
  try {
    const subs = await db
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.userId, userId))
      .orderBy(desc(subscriptions.createdAt));

    const now = new Date();
    const activePremium = subs.find(
      (s) => s.plan !== 'free' && s.status === 'active',
    );

    if (activePremium && activePremium.expiresAt && activePremium.expiresAt <= now) {
      await db
        .update(subscriptions)
        .set({ status: 'expired' })
        .where(eq(subscriptions.id, activePremium.id));

      await db.insert(subscriptions).values({
        userId,
        plan: 'free',
        status: 'active',
      });

      return {
        plan: 'free' as const,
        status: 'active' as const,
        isPremium: false,
        expiresAt: null as Date | null,
      };
    }

    if (activePremium) {
      return {
        plan: activePremium.plan as 'premium_monthly' | 'premium_quarterly',
        status: 'active' as const,
        isPremium: true,
        expiresAt: activePremium.expiresAt,
      };
    }

    return {
      plan: 'free' as const,
      status: 'active' as const,
      isPremium: false,
      expiresAt: null as Date | null,
    };
  } catch (error) {
    console.error('Failed to resolve subscription status:', error);
    throw new Error('Failed to load subscription status.', { cause: error });
  }
}

export async function getPlatformSettingsMap(): Promise<Record<string, string>> {
  try {
    const rows = await db.select().from(platformSettings);
    const map: Record<string, string> = {};
    for (const row of rows) {
      map[row.key] = row.value;
    }
    return map;
  } catch (error) {
    console.error('Failed to read platform settings:', error);
    throw new Error('Failed to load platform configuration.', { cause: error });
  }
}

export async function hasAnyOwnerAdmin(): Promise<boolean> {
  const admins = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.role, 'owner_admin'))
    .limit(1);
  return admins.length > 0;
}

export async function searchUsersAdmin(queryText: string) {
  const q = queryText.trim();
  const baseQuery = db.select().from(users);
  if (!q) {
    return baseQuery.orderBy(desc(users.createdAt)).limit(50);
  }
  return baseQuery
    .where(
      or(
        ilike(users.ieltsId, `%${q}%`),
        ilike(users.email, `%${q}%`),
        ilike(users.fullName, `%${q}%`),
      ),
    )
    .orderBy(desc(users.createdAt))
    .limit(50);
}
