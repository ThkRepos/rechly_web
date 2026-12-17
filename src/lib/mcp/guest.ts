import { Query } from "node-appwrite";
import { COLLECTIONS, DATABASE_ID } from "@/lib/appwrite-server";
import { McpWriteError } from "./writes";
import type { McpDatabase } from "./store";

/**
 * Guest trial for AI connections. A guest is an Appwrite anonymous user
 * (no email). Guests can try everything that stays inside their own
 * account, up to small limits; nothing outward (sending to customers).
 * Free accounts have no limits. Wording here must never read like a paid
 * plan: the limits exist because guest data is temporary.
 */

export const GUEST_LIMITS = {
    invoices: 5,
    offers: 10,
    clients: 10,
    products: 10,
    expenses: 20,
} as const;

export type GuestQuotaKind = keyof typeof GUEST_LIMITS;

/** Days a guest that connected an AI app keeps its data (from first connection). */
export const GUEST_RETENTION_DAYS = 7;
/** Guests that never connected an AI app keep the old browser-guest lifetime. */
export const PLAIN_GUEST_RETENTION_HOURS = 24;

const DAY_MS = 24 * 60 * 60_000;

const COLLECTION_FOR: Record<GuestQuotaKind, string> = {
    invoices: COLLECTIONS.INVOICES,
    offers: COLLECTIONS.OFFERS,
    clients: COLLECTIONS.CLIENTS,
    products: COLLECTIONS.PRODUCTS,
    expenses: COLLECTIONS.EXPENSES,
};

const LABEL: Record<GuestQuotaKind, string> = {
    invoices: "Rechnungen",
    offers: "Angebote",
    clients: "Kunden",
    products: "Produkte",
    expenses: "Ausgaben",
};

export function guestLimitMessage(kind: GuestQuotaKind): string {
    return `Im Testkonto sind höchstens ${GUEST_LIMITS[kind]} ${LABEL[kind]} möglich, weil Testdaten nach ${GUEST_RETENTION_DAYS} Tagen gelöscht werden. ` +
        "Mit einem normalen Rechly-Konto bleiben die Daten erhalten und diese Testgrenze entfällt: " +
        "rufe get_signup_link auf und gib dem Nutzer den Link.";
}

export const GUEST_OUTWARD_MESSAGE =
    "Im Testkonto ist das nicht möglich: Testdaten sind nicht für echte Kunden gedacht (nichts wird versendet oder als versendet markiert). " +
    "Mit einem normalen Rechly-Konto geht es: rufe get_signup_link auf und gib dem Nutzer den Link.";

/** How many records of a kind the user has, counting at most up to the guest limit. */
export async function countUpTo(db: McpDatabase, userId: string, kind: GuestQuotaKind): Promise<number> {
    const result = await db.listDocuments(DATABASE_ID, COLLECTION_FOR[kind], [
        Query.equal("userId", userId),
        Query.limit(GUEST_LIMITS[kind]),
    ]);
    return result.documents.length;
}

/** Throws McpWriteError when a guest has reached the limit for this kind. */
export async function assertGuestQuota(db: McpDatabase, userId: string, kind: GuestQuotaKind): Promise<void> {
    if ((await countUpTo(db, userId, kind)) >= GUEST_LIMITS[kind]) {
        throw new McpWriteError(guestLimitMessage(kind));
    }
}

export async function guestUsage(db: McpDatabase, userId: string) {
    const usage: Record<string, { used: number; limit: number }> = {};
    for (const kind of Object.keys(GUEST_LIMITS) as GuestQuotaKind[]) {
        usage[kind] = { used: await countUpTo(db, userId, kind), limit: GUEST_LIMITS[kind] };
    }
    return usage;
}

/**
 * When an anonymous user's data is deleted: 7 days after the first AI
 * connection (prefs.mcpGuestSince), otherwise 24 h after creation.
 */
export function guestDeletionDate(prefs: Record<string, unknown> | null | undefined, createdAt: string): Date {
    const since = typeof prefs?.mcpGuestSince === "string" ? Date.parse(prefs.mcpGuestSince) : NaN;
    if (Number.isFinite(since)) return new Date(since + GUEST_RETENTION_DAYS * DAY_MS);
    return new Date(Date.parse(createdAt) + PLAIN_GUEST_RETENTION_HOURS * 60 * 60_000);
}

/** True for an anonymous (guest) user whose retention has passed. Users with an email are never guests. */
export function isGuestExpired(
    user: { email?: string | null; prefs?: Record<string, unknown> | null; $createdAt: string },
    now = Date.now(),
): boolean {
    if (user.email) return false;
    return guestDeletionDate(user.prefs, user.$createdAt).getTime() < now;
}
