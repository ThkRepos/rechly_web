import { createHash, randomBytes } from "node:crypto";
import { ID, Query, type Databases, type Storage } from "node-appwrite";
import { COLLECTIONS, DATABASE_ID } from "@/lib/appwrite-server";
import { isCollectionNotFound } from "@/lib/appwrite-errors";
import { isAppwriteId } from "@/lib/server/appwriteId";

/**
 * Read-only access for a tax adviser ("Steuerberater").
 *
 * Every access is one row in the server-only collection `advisor_access`
 * (no permissions on the collection or its documents). A row starts in one
 * of two ways and only grants anything once it is "active":
 *
 * - invited: the account owner enters an e-mail address. Rechly stores the
 *   invitation and e-mails a link with a one-time token. No account is
 *   created. The adviser accepts on /steuerberater/einladung: with an
 *   existing account (signed in, same e-mail address) or by creating one,
 *   which needs the consent to the terms and privacy policy.
 * - requested: a signed-in adviser asks the owner of an e-mail address for
 *   access. The answer never says whether that address has an account; the
 *   owner approves or declines in their dashboard.
 *
 * The owner can set an end date and remove the access at any time.
 * requireAdvisorAccess() checks the row on every adviser request, so a
 * removed or expired access ends with the next request. Accounts that were
 * created by an invitation and never got a password are deleted once no
 * access is left (cleanupInviteAccount).
 *
 * The adviser reads through GET routes under /api/advisor only, with a
 * backend that has no write methods (readOnlyBackend). Every other route
 * and the MCP tools act on the signed-in user's own data.
 */

export const ADVISOR_COLLECTION = "advisor_access";
/** Earlier version (Appwrite Teams); still removed on account deletion. */
export const LEGACY_ADVISOR_COLLECTION = "advisor_teams";
/** An invitation that is not accepted within this time is void. */
export const ADVISOR_INVITE_TTL_DAYS = 7;
/** A request the owner does not answer within this time is void. */
export const ADVISOR_REQUEST_TTL_DAYS = 14;
/** Open invitations plus active accesses per owner. */
export const ADVISOR_MAX_PER_OWNER = 5;
/** Open requests per adviser. */
export const ADVISOR_MAX_OPEN_REQUESTS = 20;
/** Sign-in from the invitation without a password lasts this long. */
export const ADVISOR_ONE_VISIT_HOURS = 8;
/** Furthest end date an owner can choose. */
const MAX_ACCESS_YEARS = 5;

const DAY_MS = 24 * 60 * 60 * 1000;
const EMAIL_PATTERN = /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]{2,}$/;
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;
const PASSWORD_MIN = 8;
const PASSWORD_MAX = 256;

export class AdvisorError extends Error {
    constructor(
        readonly code: string,
        message: string,
        readonly status: number,
    ) {
        super(message);
        this.name = "AdvisorError";
    }
}

const notFound = () => new AdvisorError("not_found", "Nicht gefunden.", 404);
const invalidInvitation = () => new AdvisorError("invalid", "Diese Einladung ist ungültig oder wurde bereits verwendet.", 400);

// ---------------------------------------------------------------------------
// Dependencies
// ---------------------------------------------------------------------------

export interface AdvisorAccount {
    id: string;
    email: string;
    name: string;
    /** False only when the account certainly has no password; unknown counts as true. */
    hasPassword: boolean;
    /** Created by an invitation and not (yet) used for the own bookkeeping: the dashboard shows the adviser menu. */
    advisorOnly: boolean;
}

/** The Appwrite Users calls behind the adviser access. Tests use an in-memory version. */
export interface AdvisorAccounts {
    findByEmail(email: string): Promise<AdvisorAccount | null>;
    get(userId: string): Promise<AdvisorAccount | null>;
    /** New account with a verified e-mail address (the invitation link proved it) and the adviser menu. */
    create(email: string, password: string | null, name: string): Promise<AdvisorAccount>;
    setPassword(userId: string, password: string): Promise<void>;
    setAdvisorOnly(userId: string, advisorOnly: boolean): Promise<void>;
    remove(userId: string): Promise<void>;
}

export interface AdvisorMail {
    to: string;
    subject: string;
    text: string;
    html: string;
}
export interface AdvisorMailer {
    send(message: AdvisorMail): Promise<void>;
}

export type AdvisorDatabases = Pick<Databases, "listDocuments" | "getDocument" | "createDocument" | "updateDocument" | "deleteDocument">;

export interface AdvisorDeps {
    databases: AdvisorDatabases;
    accounts: AdvisorAccounts;
    mailer: AdvisorMailer;
    /** e.g. https://rechly.de, without a trailing slash */
    siteUrl: string;
}

// ---------------------------------------------------------------------------
// Rows
// ---------------------------------------------------------------------------

type GrantStatus = "invited" | "requested" | "active";

/** One row of advisor_access. `userId` is the account owner, as in every other collection. */
interface GrantRow {
    $id: string;
    $createdAt: string;
    userId: string;
    advisorUserId?: string | null;
    /** invited: the invited address; requested and active: the adviser's address. */
    email: string;
    status: GrantStatus;
    tokenHash?: string | null;
    /** End of an open invitation or request (ISO time). */
    pendingUntil?: string | null;
    /** Last day of the access (YYYY-MM-DD, German calendar day); empty: until removed. */
    accessUntil?: string | null;
    acceptedAt?: string | null;
    createdAccount?: boolean;
    firmName?: string | null;
}

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

function setUpError(error: unknown): never {
    if (isCollectionNotFound(error)) {
        throw new AdvisorError("not_set_up", "Der Steuerberater-Zugriff ist auf diesem Server noch nicht eingerichtet.", 503);
    }
    throw error;
}

async function rows(databases: Pick<Databases, "listDocuments">, queries: string[]): Promise<GrantRow[]> {
    try {
        const result = await databases.listDocuments(DATABASE_ID, ADVISOR_COLLECTION, [...queries, Query.limit(100)]);
        return result.documents as unknown as GrantRow[];
    } catch (error) {
        setUpError(error);
    }
}

async function ownedRow(databases: AdvisorDatabases, ownerId: string, grantId: unknown): Promise<GrantRow> {
    if (!isAppwriteId(grantId)) throw notFound();
    let row: GrantRow;
    try {
        row = (await databases.getDocument(DATABASE_ID, ADVISOR_COLLECTION, grantId)) as unknown as GrantRow;
    } catch (error) {
        if (isCollectionNotFound(error)) setUpError(error);
        throw notFound();
    }
    // Another owner's row reads as not found.
    if (row.userId !== ownerId) throw notFound();
    return row;
}

/** Calendar day in Germany, YYYY-MM-DD: end dates are German calendar days. */
export function germanDay(now: Date): string {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(now);
}

const pendingOpen = (row: GrantRow, now: Date) => Boolean(row.pendingUntil) && Date.parse(String(row.pendingUntil)) > now.getTime();

/** Whether this row grants access right now. */
export function grantIsActive(row: Pick<GrantRow, "status" | "accessUntil" | "advisorUserId">, now: Date): boolean {
    if (row.status !== "active" || !row.advisorUserId) return false;
    return !row.accessUntil || germanDay(now) <= row.accessUntil;
}

export type AdvisorGrantState = "pending" | "requested" | "active" | "expired";

function stateOf(row: GrantRow, now: Date): AdvisorGrantState {
    if (row.status === "active") return grantIsActive(row, now) ? "active" : "expired";
    if (!pendingOpen(row, now)) return "expired";
    return row.status === "requested" ? "requested" : "pending";
}

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------

export function normaliseEmail(raw: unknown): string {
    const email = typeof raw === "string" ? raw.trim().toLowerCase() : "";
    if (!email || email.length > 254 || !EMAIL_PATTERN.test(email)) {
        throw new AdvisorError("invalid_email", "Bitte eine gültige E-Mail-Adresse eingeben.", 400);
    }
    return email;
}

/** null (until removed) or a German calendar day from today up to MAX_ACCESS_YEARS ahead. */
export function parseAccessUntil(raw: unknown, now: Date): string | null {
    if (raw === undefined || raw === null || raw === "") return null;
    const value = typeof raw === "string" ? raw.trim() : "";
    const date = new Date(`${value}T00:00:00Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
        throw new AdvisorError("invalid_date", "Bitte ein gültiges Enddatum wählen.", 400);
    }
    const today = germanDay(now);
    const latest = `${Number(today.slice(0, 4)) + MAX_ACCESS_YEARS}${today.slice(4)}`;
    if (value < today) throw new AdvisorError("invalid_date", "Das Enddatum liegt in der Vergangenheit.", 400);
    if (value > latest) throw new AdvisorError("invalid_date", `Das Enddatum darf höchstens ${MAX_ACCESS_YEARS} Jahre in der Zukunft liegen.`, 400);
    return value;
}

function parseFirmName(raw: unknown): string | null {
    if (raw === undefined || raw === null) return null;
    const value = typeof raw === "string" ? raw.replace(/\s+/g, " ").trim() : "";
    if (value.length > 120) throw new AdvisorError("invalid_firm", "Der Name der Kanzlei darf höchstens 120 Zeichen lang sein.", 400);
    return value || null;
}

function parsePassword(raw: unknown): string | null {
    if (raw === undefined || raw === null || raw === "") return null;
    if (typeof raw !== "string" || raw.length < PASSWORD_MIN || raw.length > PASSWORD_MAX) {
        throw new AdvisorError("invalid_password", `Das Passwort muss mindestens ${PASSWORD_MIN} Zeichen lang sein.`, 400);
    }
    return raw;
}

// ---------------------------------------------------------------------------
// E-mails
// ---------------------------------------------------------------------------

const escapeHtml = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const germanDate = (iso: string) => new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", dateStyle: "long" }).format(new Date(iso));
const dayLabel = (day: string) => day.split("-").reverse().join(".");

function mail(to: string, subject: string, paragraphs: string[], link: { href: string; label: string }): AdvisorMail {
    const text = ["Hallo,", ...paragraphs.slice(0, 2), `${link.label}: ${link.href}`, ...paragraphs.slice(2), "Rechly"].join("\n\n");
    const html = [
        "<p>Hallo,</p>",
        ...paragraphs.slice(0, 2).map((paragraph) => `<p>${escapeHtml(paragraph)}</p>`),
        `<p><a href="${escapeHtml(link.href)}">${escapeHtml(link.label)}</a></p>`,
        ...paragraphs.slice(2).map((paragraph) => `<p>${escapeHtml(paragraph)}</p>`),
        "<p>Rechly</p>",
    ].join("\n");
    return { to, subject, text, html };
}

export function invitationMail(input: { to: string; ownerLabel: string; link: string; pendingUntil: string; accessUntil: string | null }): AdvisorMail {
    return mail(
        input.to,
        `Einladung: Lesezugriff auf die Buchhaltung von ${input.ownerLabel}`,
        [
            `${input.ownerLabel} lädt dich ein, die Buchhaltung in Rechly als Steuerberatung einzusehen.`,
            `Du erhältst nur Lesezugriff: Rechnungen, Angebote, Ausgaben, Belege, Rechnungseingang, Kunden, Berichte und das Steuerberater-Paket mit DATEV-Export. Du kannst nichts anlegen, ändern oder löschen.${input.accessUntil ? ` Der Zugriff endet am ${dayLabel(input.accessUntil)}.` : ""}`,
            `Ein Rechly-Konto wird erst angelegt, wenn du die Einladung annimmst. Die Einladung gilt bis ${germanDate(input.pendingUntil)}. Wenn du sie nicht erwartest, kannst du diese E-Mail ignorieren.`,
        ],
        { href: input.link, label: "Einladung ansehen" },
    );
}

export function requestMail(input: { to: string; adviser: string; link: string; pendingUntil: string }): AdvisorMail {
    return mail(
        input.to,
        `${input.adviser} bittet um Lesezugriff auf deine Buchhaltung`,
        [
            `${input.adviser} bittet in Rechly um Lesezugriff auf deine Buchhaltung als Steuerberatung.`,
            "Mit Lesezugriff kann die Person deine Rechnungen, Angebote, Ausgaben, Belege, deinen Rechnungseingang, deine Kunden und Berichte sehen und das Steuerberater-Paket herunterladen. Ändern kann sie nichts. Du kannst ein Enddatum wählen und den Zugriff jederzeit beenden.",
            `Die Anfrage gilt bis ${germanDate(input.pendingUntil)}. Wenn du die Person nicht kennst, lehne die Anfrage ab.`,
        ],
        { href: input.link, label: "Anfrage prüfen" },
    );
}

// ---------------------------------------------------------------------------
// Owner side
// ---------------------------------------------------------------------------

export interface AdvisorOwner {
    id: string;
    email: string;
    /** Company name, else the account name: shown to the adviser. */
    label: string;
}

export interface AdvisorView {
    id: string;
    kind: "invitation" | "request" | "access";
    state: AdvisorGrantState;
    email: string;
    firmName: string | null;
    createdAt: string;
    acceptedAt: string | null;
    /** Open invitations and requests: when they lapse. */
    pendingUntil: string | null;
    /** Accesses: last day, or null for "until removed". */
    accessUntil: string | null;
}

function toView(row: GrantRow, now: Date): AdvisorView {
    return {
        id: row.$id,
        kind: row.status === "active" ? "access" : row.status === "requested" ? "request" : "invitation",
        state: stateOf(row, now),
        email: row.email,
        firmName: row.firmName ?? null,
        createdAt: row.$createdAt,
        acceptedAt: row.acceptedAt ?? null,
        pendingUntil: row.status === "active" ? null : (row.pendingUntil ?? null),
        accessUntil: row.accessUntil ?? null,
    };
}

const liveCount = (list: GrantRow[], now: Date) =>
    list.filter((row) => {
        const state = stateOf(row, now);
        return state === "active" || state === "pending";
    }).length;

const limitError = () =>
    new AdvisorError("limit", `Es sind höchstens ${ADVISOR_MAX_PER_OWNER} Zugänge möglich. Bitte zuerst einen Zugang entfernen.`, 409);

/** Invite an adviser by e-mail. Stores the invitation and sends the link; creates no account. */
export async function inviteAdvisor(deps: AdvisorDeps, owner: AdvisorOwner, input: { email: unknown; accessUntil?: unknown }, now: Date): Promise<AdvisorView> {
    const email = normaliseEmail(input.email);
    const accessUntil = parseAccessUntil(input.accessUntil, now);
    if (email === owner.email.trim().toLowerCase()) {
        throw new AdvisorError("own_email", "Die eigene E-Mail-Adresse kann nicht eingeladen werden.", 400);
    }

    const kept: GrantRow[] = [];
    for (const row of await rows(deps.databases, [Query.equal("userId", owner.id)])) {
        const state = stateOf(row, now);
        if (row.email.toLowerCase() === email && row.status !== "requested") {
            if (state === "active") throw new AdvisorError("already_active", "Diese Person hat bereits Zugriff.", 409);
            if (state === "pending") throw new AdvisorError("already_invited", "Diese Person wurde bereits eingeladen.", 409);
            // Lapsed: make room for a fresh invitation.
            await removeRow(deps, row);
            continue;
        }
        kept.push(row);
    }
    if (liveCount(kept, now) >= ADVISOR_MAX_PER_OWNER) throw limitError();

    const token = randomBytes(32).toString("base64url");
    const pendingUntil = new Date(now.getTime() + ADVISOR_INVITE_TTL_DAYS * DAY_MS).toISOString();
    let row: GrantRow;
    try {
        row = (await deps.databases.createDocument(
            DATABASE_ID,
            ADVISOR_COLLECTION,
            ID.unique(),
            { userId: owner.id, email, status: "invited", tokenHash: hashToken(token), pendingUntil, accessUntil, createdAccount: false },
            [],
        )) as unknown as GrantRow;
    } catch (error) {
        setUpError(error);
    }
    try {
        await deps.mailer.send(
            invitationMail({ to: email, ownerLabel: owner.label, link: `${deps.siteUrl}/steuerberater/einladung?token=${token}`, pendingUntil, accessUntil }),
        );
    } catch {
        // Without the e-mail nobody can use the invitation; do not keep it.
        await deps.databases.deleteDocument(DATABASE_ID, ADVISOR_COLLECTION, row.$id).catch(() => undefined);
        throw new AdvisorError("mail_failed", "Die Einladung konnte nicht per E-Mail versendet werden. Bitte später erneut versuchen.", 503);
    }
    return toView(row, now);
}

export async function listAdvisors(deps: { databases: Pick<Databases, "listDocuments"> }, ownerId: string, now: Date): Promise<AdvisorView[]> {
    return (await rows(deps.databases, [Query.equal("userId", ownerId)]))
        .filter((row) => row.userId === ownerId)
        .map((row) => toView(row, now))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Remove an access, withdraw an invitation or decline a request. */
export async function revokeAdvisor(deps: AdvisorDeps, ownerId: string, grantId: unknown): Promise<void> {
    await removeRow(deps, await ownedRow(deps.databases, ownerId, grantId));
}

/** Approve an open request, with an optional end date. */
export async function approveRequest(deps: AdvisorDeps, ownerId: string, grantId: unknown, accessUntilRaw: unknown, now: Date): Promise<AdvisorView> {
    const row = await ownedRow(deps.databases, ownerId, grantId);
    if (row.status !== "requested") throw notFound();
    if (!pendingOpen(row, now)) throw new AdvisorError("expired", "Diese Anfrage ist abgelaufen.", 410);
    const accessUntil = parseAccessUntil(accessUntilRaw, now);
    if (liveCount(await rows(deps.databases, [Query.equal("userId", ownerId)]), now) >= ADVISOR_MAX_PER_OWNER) throw limitError();
    const updated = (await deps.databases.updateDocument(DATABASE_ID, ADVISOR_COLLECTION, row.$id, {
        status: "active",
        accessUntil,
        acceptedAt: now.toISOString(),
        pendingUntil: null,
    })) as unknown as GrantRow;
    return toView(updated, now);
}

/** Change the end date of an access or an open invitation (null: until removed). */
export async function setAccessUntil(deps: AdvisorDeps, ownerId: string, grantId: unknown, accessUntilRaw: unknown, now: Date): Promise<AdvisorView> {
    const row = await ownedRow(deps.databases, ownerId, grantId);
    if (row.status === "requested") throw notFound();
    const accessUntil = parseAccessUntil(accessUntilRaw, now);
    const updated = (await deps.databases.updateDocument(DATABASE_ID, ADVISOR_COLLECTION, row.$id, { accessUntil })) as unknown as GrantRow;
    return toView(updated, now);
}

async function removeRow(deps: Pick<AdvisorDeps, "databases" | "accounts">, row: GrantRow): Promise<void> {
    await deps.databases.deleteDocument(DATABASE_ID, ADVISOR_COLLECTION, row.$id);
    if (row.createdAccount && isAppwriteId(row.advisorUserId)) await cleanupInviteAccount(deps, row.advisorUserId);
}

// ---------------------------------------------------------------------------
// Invitation (adviser side, before and while accepting)
// ---------------------------------------------------------------------------

async function invitationRow(databases: AdvisorDatabases, token: unknown, now: Date): Promise<GrantRow> {
    if (typeof token !== "string" || !TOKEN_PATTERN.test(token)) throw invalidInvitation();
    const hash = hashToken(token);
    const row = (await rows(databases, [Query.equal("tokenHash", hash)]))[0];
    if (!row || row.tokenHash !== hash || row.status !== "invited") throw invalidInvitation();
    if (!pendingOpen(row, now)) throw new AdvisorError("expired", "Diese Einladung ist abgelaufen. Bitte um eine neue Einladung bitten.", 410);
    return row;
}

export interface SignedInAdviser {
    id: string;
    email: string;
    name: string;
}

export interface InvitationInfo {
    owner: string;
    email: string;
    pendingUntil: string;
    accessUntil: string | null;
    /** What the page offers: create an account, sign in first, accept as the signed-in user, or switch accounts. */
    next: "create_account" | "sign_in" | "accept" | "wrong_account";
    signedInEmail: string | null;
}

/** What the invitation page shows. Only the holder of the link (sent to the invited address) can ask. */
export async function invitationInfo(deps: AdvisorDeps, token: unknown, signedIn: SignedInAdviser | null, now: Date): Promise<InvitationInfo> {
    const row = await invitationRow(deps.databases, token, now);
    const base = {
        owner: await ownerLabel(deps.databases, row.userId),
        email: row.email,
        pendingUntil: String(row.pendingUntil),
        accessUntil: row.accessUntil ?? null,
        signedInEmail: signedIn?.email ?? null,
    };
    if (signedIn) {
        return { ...base, next: signedIn.email.trim().toLowerCase() === row.email && signedIn.id !== row.userId ? "accept" : "wrong_account" };
    }
    return { ...base, next: (await deps.accounts.findByEmail(row.email)) ? "sign_in" : "create_account" };
}

export type AcceptResult =
    /** Signed-in user accepted: nothing to sign in. */
    | { status: "accepted"; userId: string; ownerId: string; created: false }
    /** A new account was created; the route signs it in (one visit when it has no password). */
    | { status: "accepted"; userId: string; ownerId: string; created: true; hasPassword: boolean };

/**
 * Accept an invitation. With a signed-in account the e-mail address must be
 * the invited one. Without one, an account is created for the invited
 * address, but only with the consent to the terms and the privacy policy,
 * and never when that address already has an account (that person signs in
 * first). The token works once.
 */
export async function acceptInvitation(
    deps: AdvisorDeps,
    input: { token: unknown; acceptTerms?: unknown; password?: unknown; firmName?: unknown },
    signedIn: SignedInAdviser | null,
    now: Date,
): Promise<AcceptResult> {
    const row = await invitationRow(deps.databases, input.token, now);
    const firmName = parseFirmName(input.firmName);

    if (signedIn) {
        if (signedIn.email.trim().toLowerCase() !== row.email || signedIn.id === row.userId) {
            throw new AdvisorError("wrong_account", "Diese Einladung gilt für eine andere E-Mail-Adresse. Bitte melde dich mit dieser Adresse an.", 409);
        }
        await activate(deps, row, signedIn.id, signedIn.email, firmName, false, now);
        return { status: "accepted", userId: signedIn.id, ownerId: row.userId, created: false };
    }

    if (await deps.accounts.findByEmail(row.email)) {
        throw new AdvisorError("sign_in_required", "Für diese E-Mail-Adresse gibt es bereits ein Rechly-Konto. Bitte melde dich an und öffne den Link noch einmal.", 409);
    }
    if (input.acceptTerms !== true) {
        throw new AdvisorError("terms_required", "Bitte stimme den Nutzungsbedingungen und der Datenschutzerklärung zu.", 400);
    }
    const password = parsePassword(input.password);
    const account = await deps.accounts.create(row.email, password, firmName ?? "");
    try {
        await activate(deps, row, account.id, account.email, firmName, true, now);
    } catch (error) {
        // An account without access would be exactly what this design avoids.
        await deps.accounts.remove(account.id).catch(() => undefined);
        throw error;
    }
    return { status: "accepted", userId: account.id, ownerId: row.userId, created: true, hasPassword: password !== null };
}

async function activate(deps: AdvisorDeps, row: GrantRow, advisorUserId: string, email: string, firmName: string | null, createdAccount: boolean, now: Date) {
    // Re-read: two clicks on the same link must not both succeed.
    const current = (await deps.databases.getDocument(DATABASE_ID, ADVISOR_COLLECTION, row.$id)) as unknown as GrantRow;
    if (current.status !== "invited" || current.tokenHash !== row.tokenHash) throw invalidInvitation();
    await deps.databases.updateDocument(DATABASE_ID, ADVISOR_COLLECTION, row.$id, {
        status: "active",
        advisorUserId,
        email: email.trim().toLowerCase(),
        tokenHash: null,
        pendingUntil: null,
        acceptedAt: now.toISOString(),
        createdAccount,
        firmName,
    });
}

// ---------------------------------------------------------------------------
// Request (adviser asks the owner)
// ---------------------------------------------------------------------------

/**
 * A signed-in adviser asks the owner of `email` for read access. The result
 * is the same whether that address has an account or not, so the form
 * cannot be used to find out who uses Rechly. The owner is told by e-mail
 * and sees the request in the dashboard.
 */
export async function requestAccess(
    deps: AdvisorDeps,
    adviser: SignedInAdviser,
    input: { email: unknown; firmName?: unknown },
    now: Date,
): Promise<{ notification: Promise<void> | null }> {
    const email = normaliseEmail(input.email);
    const firmName = parseFirmName(input.firmName);
    if (email === adviser.email.trim().toLowerCase()) {
        throw new AdvisorError("own_email", "Die eigene E-Mail-Adresse kann nicht angefragt werden.", 400);
    }
    const mine = await rows(deps.databases, [Query.equal("advisorUserId", adviser.id)]);
    const open = mine.filter((row) => row.status === "requested" && pendingOpen(row, now)).length;
    if (open >= ADVISOR_MAX_OPEN_REQUESTS) {
        throw new AdvisorError("too_many_requests", `Du hast bereits ${ADVISOR_MAX_OPEN_REQUESTS} offene Anfragen. Bitte warte auf Antworten.`, 409);
    }

    const owner = await deps.accounts.findByEmail(email);
    if (!owner || owner.id === adviser.id) return { notification: null };
    const existing = mine.find((row) => row.userId === owner.id);
    if (existing && (grantIsActive(existing, now) || (existing.status === "requested" && pendingOpen(existing, now)))) {
        return { notification: null };
    }
    if (existing) await removeRow(deps, existing);

    const pendingUntil = new Date(now.getTime() + ADVISOR_REQUEST_TTL_DAYS * DAY_MS).toISOString();
    await deps.databases.createDocument(
        DATABASE_ID,
        ADVISOR_COLLECTION,
        ID.unique(),
        { userId: owner.id, advisorUserId: adviser.id, email: adviser.email.trim().toLowerCase(), status: "requested", pendingUntil, firmName, createdAccount: false },
        [],
    );
    const name = [firmName, adviser.name.trim()].filter(Boolean).join(", ");
    const who = name ? `${name} (${adviser.email})` : adviser.email;
    // Not awaited by the route, so the answer takes the same time either way. A failed
    // e-mail is not fatal: the request is visible in the owner's dashboard.
    const notification = deps.mailer
        .send(requestMail({ to: owner.email, adviser: who, link: `${deps.siteUrl}/dashboard/steuerberater`, pendingUntil }))
        .catch(() => undefined);
    return { notification };
}

// ---------------------------------------------------------------------------
// Adviser side
// ---------------------------------------------------------------------------

export interface AdvisorClient {
    ownerId: string;
    name: string;
    accessUntil: string | null;
}

/** The accounts the signed-in user may read as an adviser. */
export async function listClientsOfAdvisor(deps: { databases: Pick<Databases, "listDocuments"> }, advisorUserId: string, now: Date): Promise<AdvisorClient[]> {
    if (!isAppwriteId(advisorUserId)) return [];
    let grants: GrantRow[];
    try {
        grants = await rows(deps.databases, [Query.equal("advisorUserId", advisorUserId), Query.equal("status", "active")]);
    } catch (error) {
        if (error instanceof AdvisorError && error.code === "not_set_up") return [];
        throw error;
    }
    const clients: AdvisorClient[] = [];
    for (const row of grants) {
        if (row.advisorUserId !== advisorUserId || row.userId === advisorUserId || !grantIsActive(row, now)) continue;
        clients.push({ ownerId: row.userId, name: await ownerLabel(deps.databases, row.userId), accessUntil: row.accessUntil ?? null });
    }
    return clients.sort((a, b) => a.name.localeCompare(b.name, "de"));
}

/** Company name of the owner; the only field of the company record an adviser route returns. */
export async function ownerLabel(databases: Pick<Databases, "listDocuments">, ownerId: string): Promise<string> {
    try {
        const result = await databases.listDocuments(DATABASE_ID, COLLECTIONS.COMPANY_INFO, [Query.equal("userId", ownerId), Query.limit(1)]);
        const name = result.documents[0]?.name;
        return typeof name === "string" && name.trim() ? name.trim() : "Ohne Firmennamen";
    } catch {
        return "Ohne Firmennamen";
    }
}

/**
 * The one gate for every adviser route. Throws 404 (never 403: the caller
 * learns nothing about accounts they cannot read) unless `advisorUserId`
 * has an active access to `ownerId` today.
 */
export async function requireAdvisorAccess(
    deps: { databases: Pick<Databases, "listDocuments"> },
    advisorUserId: string,
    ownerId: string,
    now: Date,
): Promise<void> {
    if (!isAppwriteId(advisorUserId) || !isAppwriteId(ownerId) || ownerId === advisorUserId) throw notFound();
    let grants: GrantRow[];
    try {
        grants = await rows(deps.databases, [Query.equal("userId", ownerId), Query.equal("advisorUserId", advisorUserId)]);
    } catch (error) {
        if (error instanceof AdvisorError) throw notFound();
        throw error;
    }
    // Defence in depth: never trust a row that does not carry both ids.
    if (!grants.some((row) => row.userId === ownerId && row.advisorUserId === advisorUserId && grantIsActive(row, now))) throw notFound();
}

/** The signed-in user's own account: for the adviser menu and the password offer. */
export async function adviserAccount(deps: Pick<AdvisorDeps, "accounts">, userId: string): Promise<{ advisorOnly: boolean; hasPassword: boolean }> {
    const account = await deps.accounts.get(userId).catch(() => null);
    return { advisorOnly: account?.advisorOnly ?? false, hasPassword: account?.hasPassword ?? true };
}

/** Set the first password of an account created by an invitation. Changing a password goes through the normal settings. */
export async function setFirstPassword(deps: Pick<AdvisorDeps, "accounts">, userId: string, raw: unknown): Promise<void> {
    const password = parsePassword(raw);
    if (!password) throw new AdvisorError("invalid_password", `Das Passwort muss mindestens ${PASSWORD_MIN} Zeichen lang sein.`, 400);
    const account = await deps.accounts.get(userId);
    if (!account) throw notFound();
    if (account.hasPassword) throw new AdvisorError("has_password", "Dieses Konto hat bereits ein Passwort. Ändern kannst du es in den Einstellungen.", 409);
    await deps.accounts.setPassword(userId, password);
}

// ---------------------------------------------------------------------------
// Clean-up
// ---------------------------------------------------------------------------

/** Collections whose rows mean that an account is used for its own bookkeeping. */
const OWN_DATA = [COLLECTIONS.COMPANY_INFO, COLLECTIONS.INVOICES, COLLECTIONS.CLIENTS, COLLECTIONS.EXPENSES, COLLECTIONS.OFFERS, COLLECTIONS.PRODUCTS];

/**
 * Delete an account that an invitation created, once nothing justifies it:
 * no password (so its owner never chose to keep it), no access left as an
 * adviser, and no data of its own. When in doubt the account stays.
 */
export async function cleanupInviteAccount(deps: Pick<AdvisorDeps, "databases" | "accounts">, userId: string): Promise<boolean> {
    if (!isAppwriteId(userId)) return false;
    const account = await deps.accounts.get(userId).catch(() => null);
    if (!account || account.hasPassword) return false;
    try {
        if ((await rows(deps.databases, [Query.equal("advisorUserId", userId)])).length > 0) return false;
        if ((await rows(deps.databases, [Query.equal("userId", userId)])).length > 0) return false;
    } catch {
        return false;
    }
    for (const collection of OWN_DATA) {
        try {
            const result = await deps.databases.listDocuments(DATABASE_ID, collection, [Query.equal("userId", userId), Query.limit(1)]);
            if (result.documents.length > 0) return false;
        } catch (error) {
            if (!isCollectionNotFound(error)) return false;
        }
    }
    await deps.accounts.remove(userId);
    return true;
}

/**
 * Daily housekeeping (cron): delete lapsed invitations and requests and
 * expired accesses, then the accounts that only existed for them.
 */
export async function sweepAdvisorAccess(deps: Pick<AdvisorDeps, "databases" | "accounts">, now: Date): Promise<{ removed: number; accountsDeleted: number }> {
    let removed = 0;
    let accountsDeleted = 0;
    const candidates = new Set<string>();
    let cursor: string | undefined;
    for (let page = 0; page < 50; page++) {
        const batch = await rows(deps.databases, cursor ? [Query.cursorAfter(cursor)] : []);
        for (const row of batch) {
            if (stateOf(row, now) !== "expired") continue;
            await deps.databases.deleteDocument(DATABASE_ID, ADVISOR_COLLECTION, row.$id);
            removed += 1;
            if (row.createdAccount && isAppwriteId(row.advisorUserId)) candidates.add(row.advisorUserId);
        }
        if (batch.length < 100) break;
        cursor = batch[batch.length - 1].$id;
    }
    for (const userId of candidates) {
        if (await cleanupInviteAccount(deps, userId)) accountsDeleted += 1;
    }
    return { removed, accountsDeleted };
}

// ---------------------------------------------------------------------------
// Read-only data access
// ---------------------------------------------------------------------------

export type ReadOnlyDatabases = Pick<Databases, "listDocuments" | "getDocument">;
export type ReadOnlyStorage = Pick<Storage, "getFileDownload" | "getFile">;
export interface ReadOnlyBackend {
    databases: ReadOnlyDatabases;
    storage: ReadOnlyStorage;
}

/**
 * Hand adviser code objects that have no write methods at all. Even a bug
 * further down cannot create, change or delete anything through them.
 */
export function readOnlyBackend(backend: { databases: ReadOnlyDatabases; storage: ReadOnlyStorage }): ReadOnlyBackend {
    const { databases, storage } = backend;
    return Object.freeze({
        databases: Object.freeze({
            listDocuments: ((...args: unknown[]) => (databases.listDocuments as (...a: unknown[]) => unknown)(...args)) as ReadOnlyDatabases["listDocuments"],
            getDocument: ((...args: unknown[]) => (databases.getDocument as (...a: unknown[]) => unknown)(...args)) as ReadOnlyDatabases["getDocument"],
        }),
        storage: Object.freeze({
            getFileDownload: ((...args: unknown[]) => (storage.getFileDownload as (...a: unknown[]) => unknown)(...args)) as ReadOnlyStorage["getFileDownload"],
            getFile: ((...args: unknown[]) => (storage.getFile as (...a: unknown[]) => unknown)(...args)) as ReadOnlyStorage["getFile"],
        }),
    });
}
