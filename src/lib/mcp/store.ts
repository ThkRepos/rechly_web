import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { ID, Query, type Databases, type Models } from "node-appwrite";
import { isAppwriteId } from "../server/appwriteId";

/**
 * Persistence for MCP credentials: personal access tokens, OAuth
 * authorization codes, OAuth access/refresh tokens (all in `mcp_tokens`,
 * discriminated by `kind`), and dynamically registered OAuth clients
 * (`mcp_oauth_clients`).
 *
 * Both collections are server-only (no collection-level permissions);
 * every access goes through the admin client after the caller has been
 * identified. Secrets are stored exclusively as SHA-256 hashes — the
 * plaintext is returned exactly once, at creation.
 */

export const MCP_DATABASE_ID = "rechly-db";
export const MCP_TOKENS = "mcp_tokens";
export const MCP_CLIENTS = "mcp_oauth_clients";

// Scopes are only advertised/granted while tools exist for them: "write"
// joined together with the first write tools, never ahead of them, so an
// older token can never silently gain write power.
export const MCP_SCOPES = ["read", "write"] as const;
export type McpScope = (typeof MCP_SCOPES)[number];

export type McpTokenKind = "personal" | "code" | "oauth_access" | "oauth_refresh";

export interface McpTokenDoc extends Models.Document {
    userId: string;
    tokenHash: string;
    kind: McpTokenKind;
    clientId?: string | null;
    label?: string | null;
    scopes: string;
    expiresAt?: string | null;
    revoked?: boolean;
    redirectUri?: string | null;
    codeChallenge?: string | null;
}

export interface McpClientDoc extends Models.Document {
    clientName: string;
    redirectUris: string; // JSON array of exact redirect URIs
}

export type McpDatabase = Pick<
    Databases,
    "listDocuments" | "createDocument" | "updateDocument" | "getDocument"
>;

export function hashSecret(value: string): string {
    return createHash("sha256").update(value).digest("hex");
}

function hashEquals(a: string, b: string): boolean {
    const left = Buffer.from(a);
    const right = Buffer.from(b);
    return left.length === right.length && timingSafeEqual(left, right);
}

/** Opaque credential with a recognizable prefix, e.g. `rchly_mcp_pat_…`. */
export function generateSecret(prefix: string): string {
    return `${prefix}${randomBytes(32).toString("base64url")}`;
}

export function parseScopes(raw: string | null | undefined): McpScope[] {
    if (!raw) return ["read"];
    const wanted = raw.split(/\s+/).filter((s): s is McpScope =>
        (MCP_SCOPES as readonly string[]).includes(s),
    );
    return wanted.length > 0 ? [...new Set(wanted)] : ["read"];
}

export function hasScope(granted: McpScope[], needed: McpScope): boolean {
    return granted.includes(needed);
}

const nowIso = () => new Date().toISOString();
const inMs = (ms: number) => new Date(Date.now() + ms).toISOString();
const isExpired = (doc: McpTokenDoc) => Boolean(doc.expiresAt && doc.expiresAt <= nowIso());

const TOKEN_PAGE = 100;

/** Label written on OAuth rows that a sign-out or revocation ended. */
export const SIGNED_OUT_LABEL = "signed_out";

/** Every token row that matches the queries, page by page until none are left. */
async function* tokenPages(db: McpDatabase, queries: string[]): AsyncGenerator<McpTokenDoc> {
    let cursor: string | null = null;
    for (;;) {
        const res = await db.listDocuments(MCP_DATABASE_ID, MCP_TOKENS, [
            ...queries,
            Query.limit(TOKEN_PAGE),
            ...(cursor ? [Query.cursorAfter(cursor)] : []),
        ]);
        const docs = res.documents as unknown as McpTokenDoc[];
        for (const doc of docs) yield doc;
        if (docs.length < TOKEN_PAGE) return;
        cursor = docs[docs.length - 1].$id;
    }
}

/** Revoke one row. OAuth rows also get the sign-out label (personal tokens keep their name). */
async function markRevoked(db: McpDatabase, doc: McpTokenDoc): Promise<void> {
    const oauth = doc.kind !== "personal";
    await db.updateDocument(MCP_DATABASE_ID, MCP_TOKENS, doc.$id, oauth ? { revoked: true, label: SIGNED_OUT_LABEL } : { revoked: true });
}

/**
 * True when this user's grant for the client was signed out or revoked at or
 * after `sinceIso` (the presented code or refresh token's creation time, both
 * on Appwrite's clock). Called after new tokens were written, so a sign-out
 * that ran at the same time is seen either here or by its own sibling pass.
 */
async function grantSignedOutSince(db: McpDatabase, userId: string, clientId: string, sinceIso: string): Promise<boolean> {
    const res = await db.listDocuments(MCP_DATABASE_ID, MCP_TOKENS, [
        Query.equal("userId", userId),
        Query.equal("clientId", clientId),
        Query.equal("label", SIGNED_OUT_LABEL),
        Query.greaterThanEqual("$updatedAt", sinceIso),
        Query.limit(1),
    ]);
    return res.documents.length > 0;
}

async function findTokenByHash(
    db: McpDatabase,
    tokenHash: string,
    kinds: McpTokenKind[],
): Promise<McpTokenDoc | null> {
    const res = await db.listDocuments(MCP_DATABASE_ID, MCP_TOKENS, [
        Query.equal("tokenHash", tokenHash),
        Query.limit(1),
    ]);
    const doc = res.documents[0] as unknown as McpTokenDoc | undefined;
    if (!doc || !kinds.includes(doc.kind)) return null;
    // Defense in depth: the query matched the hash, but compare again in
    // constant time in case a future index/collation change loosens equality.
    return hashEquals(doc.tokenHash, tokenHash) ? doc : null;
}

export interface ResolvedToken {
    tokenId: string;
    userId: string;
    scopes: McpScope[];
    kind: "personal" | "oauth_access";
    clientId: string | null;
    expiresAt: string | null;
}

/** Resolve a bearer credential for the MCP endpoint (personal or OAuth access). */
export async function resolveBearerToken(
    db: McpDatabase,
    token: string,
): Promise<ResolvedToken | null> {
    if (!token || token.length > 256) return null;
    const doc = await findTokenByHash(db, hashSecret(token), ["personal", "oauth_access"]);
    if (!doc || doc.revoked || isExpired(doc)) return null;
    return {
        tokenId: doc.$id,
        userId: doc.userId,
        scopes: parseScopes(doc.scopes),
        kind: doc.kind as ResolvedToken["kind"],
        clientId: doc.clientId ?? null,
        expiresAt: doc.expiresAt ?? null,
    };
}

export const PERSONAL_TOKEN_EXPIRY_DAYS = [30, 90, 365] as const;
export type PersonalTokenExpiryDays = (typeof PERSONAL_TOKEN_EXPIRY_DAYS)[number];

export async function createPersonalToken(
    db: McpDatabase,
    userId: string,
    label: string,
    scopes: McpScope[],
    expiresInDays?: PersonalTokenExpiryDays | null,
): Promise<{ id: string; token: string; expiresAt: string | null }> {
    if (
        expiresInDays !== undefined
        && expiresInDays !== null
        && !PERSONAL_TOKEN_EXPIRY_DAYS.includes(expiresInDays)
    ) {
        throw new Error("Invalid personal token expiry.");
    }
    const expiresAt = expiresInDays ? inMs(expiresInDays * 24 * 60 * 60_000) : null;
    const token = generateSecret("rchly_mcp_pat_");
    const doc = await db.createDocument(MCP_DATABASE_ID, MCP_TOKENS, ID.unique(), {
        userId,
        tokenHash: hashSecret(token),
        kind: "personal",
        label: label.slice(0, 100) || "Personal token",
        scopes: scopes.join(" "),
        ...(expiresAt ? { expiresAt } : {}),
        revoked: false,
    });
    return { id: doc.$id, token, expiresAt };
}

/**
 * Revokes every usable personal and OAuth credential for a user. Used by
 * the dashboard danger zone after device loss or suspected compromise.
 * Authorization codes are short-lived and deliberately left to expire.
 */
export async function revokeAllUserTokens(db: McpDatabase, userId: string): Promise<number> {
    let revoked = 0;
    for await (const doc of tokenPages(db, [Query.equal("userId", userId)])) {
        if (doc.kind === "code" || doc.revoked || isExpired(doc)) continue;
        await markRevoked(db, doc);
        revoked += 1;
    }
    return revoked;
}

export interface TokenListItem {
    id: string;
    kind: McpTokenKind;
    label: string | null;
    clientId: string | null;
    scopes: string;
    createdAt: string;
    expiresAt: string | null;
    revoked: boolean;
}

/** Tokens/connections shown in settings; never exposes hashes or secrets. */
export async function listUserTokens(db: McpDatabase, userId: string): Promise<TokenListItem[]> {
    const res = await db.listDocuments(MCP_DATABASE_ID, MCP_TOKENS, [
        Query.equal("userId", userId),
        Query.orderDesc("$createdAt"),
        Query.limit(100),
    ]);
    return (res.documents as unknown as McpTokenDoc[])
        .filter((doc) => doc.kind !== "code")
        .map((doc) => ({
            id: doc.$id,
            kind: doc.kind,
            label: doc.label ?? null,
            clientId: doc.clientId ?? null,
            scopes: doc.scopes,
            createdAt: doc.$createdAt,
            expiresAt: doc.expiresAt ?? null,
            revoked: Boolean(doc.revoked),
        }));
}

/** Owner-checked revocation. Returns false when the token isn't the user's. */
export async function revokeToken(db: McpDatabase, userId: string, tokenId: string): Promise<boolean> {
    if (!isAppwriteId(tokenId)) return false;
    let doc: McpTokenDoc;
    try {
        doc = (await db.getDocument(MCP_DATABASE_ID, MCP_TOKENS, tokenId)) as unknown as McpTokenDoc;
    } catch {
        return false;
    }
    if (doc.userId !== userId) return false;
    const isGrant = (doc.kind === "oauth_access" || doc.kind === "oauth_refresh") && Boolean(doc.clientId);
    // An OAuth token is written with the sign-out mark first, even when it is
    // already revoked: a refresh or code exchange running at the same time
    // checks for this mark after it has issued tokens (see grantSignedOutSince).
    if (!doc.revoked || isGrant) await markRevoked(db, doc);
    // Revoking one side of an OAuth grant revokes every sibling token of that
    // user and client. Page through all rows: a grant that has refreshed many
    // times holds far more than one page, and the live refresh token is among
    // the newest rows.
    if (isGrant) {
        for await (const sibling of tokenPages(db, [
            Query.equal("userId", userId),
            Query.equal("clientId", doc.clientId as string),
        ])) {
            if (sibling.$id === doc.$id || sibling.kind === "personal" || sibling.revoked || isExpired(sibling)) continue;
            await markRevoked(db, sibling);
        }
    }
    return true;
}

/** RFC 7009 revocation by secret value (no error when unknown — handled by caller). */
export async function revokeBySecret(db: McpDatabase, token: string): Promise<void> {
    const doc = await findTokenByHash(db, hashSecret(token), ["personal", "oauth_access", "oauth_refresh"]);
    if (doc) await revokeToken(db, doc.userId, doc.$id);
}

// ---------------------------------------------------------------------------
// OAuth clients (RFC 7591 dynamic registration, public clients + PKCE)
// ---------------------------------------------------------------------------

export interface McpClient {
    clientId: string;
    clientName: string;
    redirectUris: string[];
}

export async function registerClient(
    db: McpDatabase,
    clientName: string,
    redirectUris: string[],
): Promise<McpClient> {
    const doc = await db.createDocument(MCP_DATABASE_ID, MCP_CLIENTS, ID.unique(), {
        clientName: clientName.slice(0, 200) || "AI app",
        redirectUris: JSON.stringify(redirectUris),
    });
    return { clientId: doc.$id, clientName: doc.clientName as string, redirectUris };
}

export async function getClient(db: McpDatabase, clientId: string): Promise<McpClient | null> {
    if (!isAppwriteId(clientId)) return null;
    try {
        const doc = (await db.getDocument(MCP_DATABASE_ID, MCP_CLIENTS, clientId)) as unknown as McpClientDoc;
        const redirectUris = JSON.parse(doc.redirectUris);
        if (!Array.isArray(redirectUris)) return null;
        return { clientId: doc.$id, clientName: doc.clientName, redirectUris };
    } catch {
        return null;
    }
}

// ---------------------------------------------------------------------------
// OAuth authorization codes (PKCE S256, single-use, 10 minutes)
// ---------------------------------------------------------------------------

const CODE_TTL_MS = 10 * 60_000;
export const ACCESS_TTL_MS = 60 * 60_000;
export const REFRESH_TTL_MS = 30 * 24 * 60 * 60_000;

export async function createAuthCode(
    db: McpDatabase,
    input: { userId: string; clientId: string; redirectUri: string; codeChallenge: string; scopes: McpScope[] },
): Promise<string> {
    const code = generateSecret("rchly_mcp_code_");
    await db.createDocument(MCP_DATABASE_ID, MCP_TOKENS, ID.unique(), {
        userId: input.userId,
        tokenHash: hashSecret(code),
        kind: "code",
        clientId: input.clientId,
        scopes: input.scopes.join(" "),
        expiresAt: inMs(CODE_TTL_MS),
        revoked: false,
        redirectUri: input.redirectUri,
        codeChallenge: input.codeChallenge,
    });
    return code;
}

export interface IssuedTokens {
    accessToken: string;
    refreshToken: string;
    scopes: McpScope[];
    expiresInSec: number;
    userId: string;
}

async function issueTokens(
    db: McpDatabase,
    userId: string,
    clientId: string,
    scopes: McpScope[],
): Promise<IssuedTokens & { rowIds: string[] }> {
    const accessToken = generateSecret("rchly_mcp_at_");
    const refreshToken = generateSecret("rchly_mcp_rt_");
    const access = await db.createDocument(MCP_DATABASE_ID, MCP_TOKENS, ID.unique(), {
        userId, tokenHash: hashSecret(accessToken), kind: "oauth_access", clientId,
        scopes: scopes.join(" "), expiresAt: inMs(ACCESS_TTL_MS), revoked: false,
    });
    const refresh = await db.createDocument(MCP_DATABASE_ID, MCP_TOKENS, ID.unique(), {
        userId, tokenHash: hashSecret(refreshToken), kind: "oauth_refresh", clientId,
        scopes: scopes.join(" "), expiresAt: inMs(REFRESH_TTL_MS), revoked: false,
    });
    return {
        accessToken, refreshToken, scopes, expiresInSec: ACCESS_TTL_MS / 1000, userId,
        rowIds: [access.$id, refresh.$id],
    };
}

/**
 * Issue a pair for a grant that was valid when `presented` was checked, then
 * make sure no sign-out of that grant happened in between. If one did, the
 * new pair is revoked again and nothing is handed out.
 */
async function issueUnlessSignedOut(
    db: McpDatabase,
    presented: McpTokenDoc,
    clientId: string,
): Promise<IssuedTokens | null> {
    const { rowIds, ...issued } = await issueTokens(db, presented.userId, clientId, parseScopes(presented.scopes));
    if (await grantSignedOutSince(db, presented.userId, clientId, presented.$createdAt)) {
        for (const id of rowIds) {
            await db.updateDocument(MCP_DATABASE_ID, MCP_TOKENS, id, { revoked: true, label: SIGNED_OUT_LABEL });
        }
        return null;
    }
    return issued;
}

/** Consume a code: verifies binding + PKCE first, then burns it before issuing. */
export async function consumeAuthCode(
    db: McpDatabase,
    code: string,
    input: { clientId: string; redirectUri: string; codeVerifier: string },
): Promise<IssuedTokens | null> {
    const doc = await findTokenByHash(db, hashSecret(code), ["code"]);
    if (!doc || doc.revoked || isExpired(doc)) return null;
    if (doc.clientId !== input.clientId || doc.redirectUri !== input.redirectUri) return null;
    const expectedChallenge = createHash("sha256").update(input.codeVerifier).digest("base64url");
    if (!doc.codeChallenge || !hashEquals(doc.codeChallenge, expectedChallenge)) return null;
    // Single-use: burn before issuing so a replayed code can never mint twice.
    await db.updateDocument(MCP_DATABASE_ID, MCP_TOKENS, doc.$id, { revoked: true });
    return issueUnlessSignedOut(db, doc, input.clientId);
}

/** Rotate a refresh token: the presented one is revoked, a fresh pair issued. */
export async function rotateRefreshToken(
    db: McpDatabase,
    refreshToken: string,
    clientId: string,
): Promise<IssuedTokens | null> {
    const doc = await findTokenByHash(db, hashSecret(refreshToken), ["oauth_refresh"]);
    if (!doc || doc.revoked || isExpired(doc) || doc.clientId !== clientId) return null;
    await db.updateDocument(MCP_DATABASE_ID, MCP_TOKENS, doc.$id, { revoked: true });
    return issueUnlessSignedOut(db, doc, clientId);
}
