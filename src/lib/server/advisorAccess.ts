import { ID, Query, type Databases, type Storage } from "node-appwrite";
import { COLLECTIONS, DATABASE_ID } from "@/lib/appwrite-server";
import { isCollectionNotFound } from "@/lib/appwrite-errors";

/**
 * Read-only access for a tax adviser ("Steuerberater").
 *
 * The adviser is an ordinary Rechly user who is a confirmed member, with the
 * role `steuerberater`, of an Appwrite team that belongs to the account
 * owner. Nothing in Appwrite gives that role any permission on the owner's
 * documents or files: every read goes through GET routes under
 * /api/advisor, and each of them calls requireAdvisorAccess() first. All
 * other routes and the MCP tools act on the signed-in user's own data only,
 * so the role has no write path.
 *
 * Any Appwrite user can create teams of their own, so a team id alone
 * proves nothing. The trust anchor is the advisor_teams collection, which
 * only this server writes (owner id → team id).
 */

export const ADVISOR_COLLECTION = "advisor_teams";
export const ADVISOR_ROLE = "steuerberater";
/** An invitation that is not accepted within this time is void. */
export const ADVISOR_INVITE_TTL_DAYS = 7;
export const ADVISOR_MAX_PER_OWNER = 5;

const TTL_MS = ADVISOR_INVITE_TTL_DAYS * 24 * 60 * 60 * 1000;
const ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,35}$/;
const EMAIL_PATTERN = /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]{2,}$/;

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

/** One Appwrite team membership, reduced to what the access rules need. */
export interface AdvisorMembership {
    id: string;
    teamId: string;
    userId: string;
    email: string;
    name: string;
    roles: string[];
    invitedAt: string;
    joinedAt: string | null;
    confirmed: boolean;
}

/**
 * The Appwrite Teams calls behind the adviser role. The real implementation
 * is in advisorDirectory.ts; tests use an in-memory one.
 */
export interface AdvisorDirectory {
    /** As the signed-in owner, who becomes the team owner. */
    createTeam(teamId: string, name: string): Promise<void>;
    /** As the signed-in owner. Appwrite sends the invitation e-mail. */
    invite(teamId: string, email: string, url: string): Promise<AdvisorMembership>;
    listTeamMemberships(teamId: string): Promise<AdvisorMembership[]>;
    listUserMemberships(userId: string): Promise<AdvisorMembership[]>;
    removeMembership(teamId: string, membershipId: string): Promise<void>;
    /** Accept an invitation with the secret from the e-mail. Throws when the secret is wrong. */
    confirm(teamId: string, membershipId: string, userId: string, secret: string): Promise<void>;
}

export type AdvisorDatabases = Pick<Databases, "listDocuments" | "createDocument">;
export interface AdvisorDeps {
    databases: AdvisorDatabases;
    directory: AdvisorDirectory;
}

export type AdvisorStatus = "pending" | "active" | "expired";

export interface AdvisorView {
    membershipId: string;
    email: string;
    name: string;
    status: AdvisorStatus;
    invitedAt: string;
    joinedAt: string | null;
    /** Only for pending invitations. */
    expiresAt: string | null;
}

const isAdvisor = (membership: AdvisorMembership) =>
    membership.roles.includes(ADVISOR_ROLE) && !membership.roles.includes("owner");

/**
 * - pending: invited, not accepted, still inside the time limit
 * - active: accepted inside the time limit
 * - expired: not accepted in time (an acceptance after the limit, made
 *   directly against Appwrite, counts as expired too)
 */
export function membershipStatus(membership: AdvisorMembership, now: Date): AdvisorStatus {
    const invited = Date.parse(membership.invitedAt);
    if (!Number.isFinite(invited)) return "expired";
    if (membership.confirmed) {
        const joined = membership.joinedAt ? Date.parse(membership.joinedAt) : Number.NaN;
        return Number.isFinite(joined) && joined - invited <= TTL_MS ? "active" : "expired";
    }
    return now.getTime() - invited <= TTL_MS ? "pending" : "expired";
}

const toView = (membership: AdvisorMembership, now: Date): AdvisorView => {
    const status = membershipStatus(membership, now);
    const invited = Date.parse(membership.invitedAt);
    return {
        membershipId: membership.id,
        email: membership.email,
        name: membership.name,
        status,
        invitedAt: membership.invitedAt,
        joinedAt: membership.confirmed ? membership.joinedAt : null,
        expiresAt: status === "pending" && Number.isFinite(invited) ? new Date(invited + TTL_MS).toISOString() : null,
    };
};

type TeamRecord = { $id: string; userId: string; teamId: string };

async function teamRecords(databases: AdvisorDatabases, queries: string[]): Promise<TeamRecord[]> {
    try {
        const result = await databases.listDocuments(DATABASE_ID, ADVISOR_COLLECTION, queries);
        return result.documents as unknown as TeamRecord[];
    } catch (error) {
        if (isCollectionNotFound(error)) {
            throw new AdvisorError("not_set_up", "Der Steuerberater-Zugriff ist auf diesem Server noch nicht eingerichtet.", 503);
        }
        throw error;
    }
}

async function teamOfOwner(databases: AdvisorDatabases, ownerId: string): Promise<string | null> {
    const records = await teamRecords(databases, [Query.equal("userId", ownerId), Query.limit(1)]);
    const record = records[0];
    // Defence in depth: never trust a row that does not carry the asked owner.
    return record && record.userId === ownerId && record.teamId ? record.teamId : null;
}

// ---------------------------------------------------------------------------
// Owner side
// ---------------------------------------------------------------------------

export interface AdvisorOwner {
    id: string;
    email: string;
    /** Shown to the adviser in Appwrite's invitation e-mail. */
    teamName: string;
}

export function normaliseEmail(raw: unknown): string {
    const email = typeof raw === "string" ? raw.trim().toLowerCase() : "";
    if (!email || email.length > 254 || !EMAIL_PATTERN.test(email)) {
        throw new AdvisorError("invalid_email", "Bitte eine gültige E-Mail-Adresse eingeben.", 400);
    }
    return email;
}

/** Invite one adviser by e-mail. The owner is always the signed-in user. */
export async function inviteAdvisor(deps: AdvisorDeps, owner: AdvisorOwner, rawEmail: unknown, inviteUrl: string, now: Date): Promise<AdvisorView> {
    const email = normaliseEmail(rawEmail);
    if (email === owner.email.trim().toLowerCase()) {
        throw new AdvisorError("own_email", "Die eigene E-Mail-Adresse kann nicht eingeladen werden.", 400);
    }

    let teamId = await teamOfOwner(deps.databases, owner.id);
    if (!teamId) {
        teamId = ID.unique();
        // Team first: a record must never point to a team id that does not exist yet.
        await deps.directory.createTeam(teamId, owner.teamName.slice(0, 120) || "Rechly");
        await deps.databases.createDocument(DATABASE_ID, ADVISOR_COLLECTION, ID.unique(), { userId: owner.id, teamId }, []);
    }

    const advisers = (await deps.directory.listTeamMemberships(teamId)).filter(isAdvisor);
    let live = 0;
    for (const membership of advisers) {
        const status = membershipStatus(membership, now);
        if (membership.email.toLowerCase() === email) {
            if (status === "active") throw new AdvisorError("already_active", "Diese Person hat bereits Zugriff.", 409);
            if (status === "pending") throw new AdvisorError("already_invited", "Diese Person wurde bereits eingeladen.", 409);
            // Expired: make room for a fresh invitation.
            await deps.directory.removeMembership(teamId, membership.id);
            continue;
        }
        if (status !== "expired") live += 1;
    }
    if (live >= ADVISOR_MAX_PER_OWNER) {
        throw new AdvisorError("limit", `Es sind höchstens ${ADVISOR_MAX_PER_OWNER} Zugänge möglich. Bitte zuerst einen Zugang entfernen.`, 409);
    }

    return toView(await deps.directory.invite(teamId, email, inviteUrl), now);
}

export async function listAdvisors(deps: AdvisorDeps, ownerId: string, now: Date): Promise<AdvisorView[]> {
    const teamId = await teamOfOwner(deps.databases, ownerId);
    if (!teamId) return [];
    return (await deps.directory.listTeamMemberships(teamId))
        .filter(isAdvisor)
        .map((membership) => toView(membership, now))
        .sort((a, b) => b.invitedAt.localeCompare(a.invitedAt));
}

/** Remove an adviser or an invitation. Only memberships of the owner's own team. */
export async function revokeAdvisor(deps: AdvisorDeps, ownerId: string, membershipId: string): Promise<void> {
    if (!ID_PATTERN.test(membershipId)) throw notFound();
    const teamId = await teamOfOwner(deps.databases, ownerId);
    if (!teamId) throw notFound();
    const membership = (await deps.directory.listTeamMemberships(teamId)).find((entry) => entry.id === membershipId);
    if (!membership || !isAdvisor(membership)) throw notFound();
    await deps.directory.removeMembership(teamId, membershipId);
}

// ---------------------------------------------------------------------------
// Adviser side
// ---------------------------------------------------------------------------

export interface AcceptInput {
    teamId: unknown;
    membershipId: unknown;
    userId: unknown;
    secret: unknown;
}

export type AcceptResult =
    | { status: "accepted"; userId: string; ownerId: string }
    /** Nothing was proven in this request, so the caller must not sign anyone in. */
    | { status: "already_accepted" };

/** Accept an invitation from the e-mail link. Checks the time limit before Appwrite is asked. */
export async function acceptInvitation(deps: AdvisorDeps, input: AcceptInput, now: Date): Promise<AcceptResult> {
    const invalid = () => new AdvisorError("invalid", "Diese Einladung ist ungültig.", 400);
    const { teamId, membershipId, userId, secret } = input;
    if (
        typeof teamId !== "string" || typeof membershipId !== "string" || typeof userId !== "string" || typeof secret !== "string" ||
        !ID_PATTERN.test(teamId) || !ID_PATTERN.test(membershipId) || !ID_PATTERN.test(userId) || !secret || secret.length > 512
    ) {
        throw invalid();
    }
    // Only teams this server registered for an owner.
    const record = (await teamRecords(deps.databases, [Query.equal("teamId", teamId), Query.limit(1)]))[0];
    if (!record || record.teamId !== teamId) throw invalid();

    const membership = (await deps.directory.listTeamMemberships(teamId)).find((entry) => entry.id === membershipId);
    if (!membership || membership.userId !== userId || !isAdvisor(membership) || userId === record.userId) throw invalid();
    if (membership.confirmed) return { status: "already_accepted" };
    if (membershipStatus(membership, now) === "expired") {
        throw new AdvisorError("expired", "Diese Einladung ist abgelaufen. Bitte um eine neue Einladung bitten.", 410);
    }
    try {
        await deps.directory.confirm(teamId, membershipId, userId, secret);
    } catch {
        throw invalid();
    }
    return { status: "accepted", userId, ownerId: record.userId };
}

export interface AdvisorClient {
    ownerId: string;
    name: string;
}

/** The accounts the signed-in user may read as an adviser. */
export async function listClientsOfAdvisor(
    deps: { databases: Pick<Databases, "listDocuments">; directory: Pick<AdvisorDirectory, "listUserMemberships"> },
    advisorUserId: string,
    now: Date,
): Promise<AdvisorClient[]> {
    const memberships = (await deps.directory.listUserMemberships(advisorUserId)).filter(
        (membership) => membership.userId === advisorUserId && isAdvisor(membership) && membershipStatus(membership, now) === "active",
    );
    if (memberships.length === 0) return [];
    const teamIds = [...new Set(memberships.map((membership) => membership.teamId))].slice(0, 100);
    let records: TeamRecord[];
    try {
        records = await teamRecords(deps.databases as AdvisorDatabases, [Query.equal("teamId", teamIds), Query.limit(100)]);
    } catch (error) {
        if (error instanceof AdvisorError && error.code === "not_set_up") return [];
        throw error;
    }
    const clients: AdvisorClient[] = [];
    for (const record of records) {
        if (!teamIds.includes(record.teamId) || record.userId === advisorUserId) continue;
        clients.push({ ownerId: record.userId, name: await ownerLabel(deps.databases, record.userId) });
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
 * learns nothing about accounts they cannot read) unless `advisorUserId` is
 * a confirmed adviser of `ownerId` whose invitation was accepted in time.
 */
export async function requireAdvisorAccess(
    deps: { databases: Pick<Databases, "listDocuments">; directory: Pick<AdvisorDirectory, "listTeamMemberships"> },
    advisorUserId: string,
    ownerId: string,
    now: Date,
): Promise<void> {
    if (!advisorUserId || !ID_PATTERN.test(ownerId) || ownerId === advisorUserId) throw notFound();
    let teamId: string | null;
    try {
        teamId = await teamOfOwner(deps.databases as AdvisorDatabases, ownerId);
    } catch (error) {
        if (error instanceof AdvisorError) throw notFound();
        throw error;
    }
    if (!teamId) throw notFound();
    const membership = (await deps.directory.listTeamMemberships(teamId)).find(
        (entry) => entry.userId === advisorUserId && entry.teamId === teamId && isAdvisor(entry),
    );
    if (!membership || membershipStatus(membership, now) !== "active") throw notFound();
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
