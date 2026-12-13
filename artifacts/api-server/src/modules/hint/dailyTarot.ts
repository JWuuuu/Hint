import { randomInt } from "node:crypto";
import { and, eq, inArray, sql } from "drizzle-orm";
import { db, dailyReceiptsTable, dailyPullsTable, historyClearsTable } from "@workspace/db";
import { dailyPullDeck } from "./dailyPullDeck.js";

export type DailyTarotFeature = "daily-card" | "daily-tarot";
export function isDailyTarotFeature(feature: string): feature is DailyTarotFeature {
  return feature === "daily-card" || feature === "daily-tarot";
}

export class DailyTarotError extends Error {
  constructor(public status: 400 | 404 | 409, public code: string, message: string) { super(message); }
}

function calendarDay(day: string) {
  const start = new Date(`${day}T00:00:00.000Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isFinite(start.getTime()) || start.toISOString().slice(0, 10) !== day) {
    throw new DailyTarotError(400, "INVALID_DAILY_DATE", "Invalid calendar date");
  }
  return start.getTime();
}

export function dailyTarotWindow(now: Date, requestedDay?: string) {
  const utcDay = now.toISOString().slice(0, 10);
  const day = requestedDay ?? utcDay;
  const start = calendarDay(day);
  if (Math.abs(start - calendarDay(utcDay)) > 86_400_000) {
    throw new DailyTarotError(409, "DAILY_READING_NOT_AVAILABLE", "Check the date on your device");
  }
  // Last instant of eligibility is the end of the following UTC day.
  // The phone independently rolls the displayed letter at local midnight.
  return { day, expiresAt: new Date(start + 2 * 86_400_000) };
}

/** The receipt is the immutable assignment; daily_pulls is its history/note projection.
 * Use the same owner lock as history deletion, and one transaction for both rows.
 * Only a validated local day can create an assignment. History never draws.
 */
export async function dailyTarot(input: {
  owner: string;
  feature: DailyTarotFeature;
  dailyKey?: string;
  historyDate?: string;
  receiptOnly?: boolean;
  open?: boolean;
  sync?: { assignedCardId: string | null; orientation?: string | null };
  note?: string;
  editedAt?: string;
  clock?: () => Date;
}) {
  return db.transaction(async tx => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${input.owner}, 0))`);
    // Read time after waiting for the lock, including requests queued across midnight.
    const now = input.clock?.() ?? new Date();
    const { day: today, expiresAt } = dailyTarotWindow(now, input.dailyKey);
    const day = input.historyDate ?? today;
    if (input.historyDate !== undefined && (calendarDay(day) >= calendarDay(today) ||
        input.receiptOnly || input.open || input.sync || input.feature !== "daily-card")) {
      throw new DailyTarotError(409, "DAILY_READING_NOT_AVAILABLE", "History can only restore earlier readings");
    }
    // Both API names refer to one letter. Prefer an already opened legacy
    // receipt over a sealed assignment without rewriting either record.
    const where = and(eq(dailyReceiptsTable.anonymousDeviceId, input.owner),
      eq(dailyReceiptsTable.dailyKey, day), inArray(dailyReceiptsTable.featureType, ["daily-card", "daily-tarot"]));
    const rows = await tx.select().from(dailyReceiptsTable).where(where).limit(2);
    let receipt = rows.find(row => row.openedAt && row.featureType === "daily-card")
      ?? rows.find(row => row.openedAt) ?? rows.find(row => row.featureType === "daily-card") ?? rows[0];
    const [cleared] = await tx.select().from(historyClearsTable).where(eq(historyClearsTable.ownerId, input.owner));
    const pullWhere = and(eq(dailyPullsTable.anonId, input.owner), eq(dailyPullsTable.pullDate, day));
    const noteColumns = { note: dailyPullsTable.note, createdAt: dailyPullsTable.createdAt };
    const [savedPull] = await tx.select({ ...noteColumns, cardId: dailyPullsTable.cardId, isFlipped: dailyPullsTable.isFlipped })
      .from(dailyPullsTable).where(pullWhere).limit(1);
    if (!receipt) {
      if (day !== today || input.sync) throw new DailyTarotError(404, "DAILY_READING_NOT_FOUND", "No saved daily reading for this date");
      // Older opened pulls can predate receipts. Keep the card and the only
      // recorded timestamp instead of issuing another letter on rollback.
      const opened = savedPull?.isFlipped ? savedPull : null;
      const cardId = opened?.cardId ?? dailyPullDeck[randomInt(dailyPullDeck.length)]!.id;
      await tx.insert(dailyReceiptsTable).values({
        anonymousDeviceId: input.owner, userId: input.owner, dailyKey: day, featureType: "daily-card",
        assignedCardId: cardId, orientation: "upright",
        assignedAt: opened?.createdAt ?? now, openedAt: opened?.createdAt ?? null, expiresAt, lastSeenAt: now,
        historyExcluded: Boolean(cleared && day <= cleared.throughDay),
      }).onConflictDoNothing({ target: [dailyReceiptsTable.anonymousDeviceId, dailyReceiptsTable.dailyKey, dailyReceiptsTable.featureType] });
      [receipt] = await tx.select().from(dailyReceiptsTable).where(where).limit(1);
    }
    if (!receipt) throw new Error("Daily assignment unavailable");
    const expired = day !== today && !receipt.openedAt;
    if (expired && savedPull?.note == null) {
      throw new DailyTarotError(409, "DAILY_READING_EXPIRED", "This reading was not opened before its day ended");
    }
    const excluded = receipt.historyExcluded || Boolean(cleared && day <= cleared.throughDay);
    const edited = input.editedAt ? new Date(input.editedAt) : null;
    const deliberateNote = input.note !== undefined && edited && cleared && edited > cleared.clearedAt && edited <= now;
    if (input.note !== undefined && excluded && !deliberateNote) {
      throw new DailyTarotError(404, "DAILY_HISTORY_CLEARED", "This daily history was cleared");
    }
    // A sealed card expires, but an existing note (including a deliberate empty string) survives.
    // Never create a pull, touch the receipt or look up the card on this path.
    if (expired) {
      let saved: Pick<typeof dailyPullsTable.$inferSelect, "note" | "createdAt"> | undefined = savedPull;
      if (input.note !== undefined) {
        [saved] = await tx.update(dailyPullsTable).set({ note: input.note }).where(pullWhere).returning(noteColumns);
      }
      if (saved?.note == null) throw new Error("Saved note unavailable");
      const pull = { noteOnly: true as const, anonId: input.owner, pullDate: day, createdAt: saved.createdAt,
        isFlipped: false as const, note: saved.note };
      return { receipt: { ...receipt, assignedCardId: null, orientation: null }, pull, serverTime: now };
    }
    if (input.sync && (input.sync.assignedCardId !== receipt.assignedCardId ||
      (input.sync.orientation != null && input.sync.orientation !== receipt.orientation))) {
      throw new DailyTarotError(409, "DAILY_READING_CONFLICT", "Restore the server's saved daily reading");
    }
    const card = dailyPullDeck.find(candidate => candidate.id === receipt.assignedCardId);
    if (!card) throw new Error("Stored daily card is invalid"); // Never reroll a corrupt record.
    const openedAt = receipt.openedAt ?? (input.open || input.sync ? now : null);
    [receipt] = await tx.update(dailyReceiptsTable).set({ openedAt, lastSeenAt: now })
      .where(eq(dailyReceiptsTable.id, receipt.id)).returning();
    if (!receipt) throw new Error("Daily assignment unavailable");

    let pull: typeof dailyPullsTable.$inferSelect | null = null;
    if (!excluded || deliberateNote || savedPull) {
      [pull] = await tx.insert(dailyPullsTable).values({
        anonId: input.owner, pullDate: day, cardId: card.id, cardName: card.name, whisper: card.whisper,
        isFlipped: Boolean(openedAt), note: input.note ?? null,
      }).onConflictDoUpdate({ target: [dailyPullsTable.anonId, dailyPullsTable.pullDate], set: {
        cardId: card.id, cardName: card.name, whisper: card.whisper, isFlipped: Boolean(openedAt),
        ...(input.note !== undefined ? { note: input.note } : {}),
      } }).returning();
    }
    pull ??= { id: receipt.id, anonId: input.owner, pullDate: day, cardId: card.id, cardName: card.name,
      whisper: card.whisper, isFlipped: Boolean(openedAt), note: null, createdAt: receipt.assignedAt };
    return { receipt: { ...receipt, featureType: input.feature }, pull, serverTime: now };
  });
}
