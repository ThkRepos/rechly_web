import { before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, readdirSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { strFromU8, unzipSync } from "fflate";
import type { AdvisorDirectory, AdvisorMembership } from "../src/lib/server/advisorAccess";
import type { AdvisorReadDeps } from "../src/lib/server/advisorHandlers";

const dataDir = mkdtempSync(join(tmpdir(), "rechly-advisor-"));
process.env.RECHLY_DESKTOP = "1";
process.env.RECHLY_DATA_DIR = dataDir;
process.env.NEXT_PUBLIC_RECHLY_INBOX_ENABLED = "1";
process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT ??= "http://127.0.0.1/desktop";
process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID ??= "desktop-local";

type Access = typeof import("../src/lib/server/advisorAccess");
type Handlers = typeof import("../src/lib/server/advisorHandlers");
type Package = typeof import("../src/lib/server/advisorPackage");
type Inbox = typeof import("../src/lib/server/inbox");

let access: Access;
let handlers: Handlers;
let pkg: Package;
let inbox: Inbox;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let databases: any;
let storage: MemoryStorage;

const DB = "rechly-db";
const DAY = 24 * 60 * 60 * 1000;
const T0 = new Date("2026-11-02T09:00:00.000Z");
const later = (days: number) => new Date(T0.getTime() + days * DAY);
const sha256 = (data: Uint8Array) => createHash("sha256").update(data).digest("hex");
const bytes = (text: string) => new TextEncoder().encode(text);

/** The session user of every route in desktop mode: in these tests, the adviser. */
const ADVISER = "desktop-local-user";
const OWNER = "owner-1";
const OTHER_OWNER = "owner-2";
const STRANGER = "stranger-1";

const PLAIN_PDF = bytes("%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n");
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 9, 9, 9, 9]);

/** Storage with per-file permissions, like Appwrite; the desktop layer does not keep them. */
class MemoryStorage {
    files = new Map<string, { bytes: Uint8Array; permissions: string[] }>();
    writes = 0;
    async createFile(bucket: string, id: string, file: { arrayBuffer?: () => Promise<ArrayBuffer> }, permissions: string[] = []) {
        this.writes += 1;
        const data = new Uint8Array(await (file as File).arrayBuffer());
        this.files.set(`${bucket}/${id}`, { bytes: data, permissions });
        return { $id: id };
    }
    put(bucket: string, id: string, data: Uint8Array, permissions: string[]) {
        this.files.set(`${bucket}/${id}`, { bytes: data, permissions });
    }
    async getFile(bucket: string, id: string) {
        const file = this.files.get(`${bucket}/${id}`);
        if (!file) throw Object.assign(new Error("File not found"), { code: 404 });
        return { $id: id, sizeOriginal: file.bytes.length, $permissions: file.permissions };
    }
    async getFileDownload(bucket: string, id: string) {
        const file = this.files.get(`${bucket}/${id}`);
        if (!file) throw Object.assign(new Error("File not found"), { code: 404 });
        return file.bytes.buffer.slice(file.bytes.byteOffset, file.bytes.byteOffset + file.bytes.byteLength) as ArrayBuffer;
    }
    async deleteFile(bucket: string, id: string) {
        this.writes += 1;
        this.files.delete(`${bucket}/${id}`);
        return {};
    }
    snapshot() {
        return [...this.files.entries()].map(([key, file]) => `${key}:${sha256(file.bytes)}:${file.permissions.join(",")}`).sort().join("\n");
    }
}

/** Appwrite Teams in memory, with the rules the access code relies on. */
class FakeDirectory implements AdvisorDirectory {
    now = T0;
    /** Who is signed in when a team is created or somebody is invited. */
    sessionUser = OWNER;
    teams = new Map<string, string>();
    memberships: Array<AdvisorMembership & { secret: string }> = [];
    mails: Array<{ email: string; url: string; teamId: string; membershipId: string; userId: string; secret: string }> = [];
    users = new Map<string, string>();
    private counter = 0;

    userIdFor(email: string) {
        if (!this.users.has(email)) this.users.set(email, `user-${this.users.size + 1}`);
        return this.users.get(email)!;
    }
    async createTeam(teamId: string, name: string) {
        if (this.teams.has(teamId)) throw new Error("team exists");
        this.teams.set(teamId, name);
        this.add(teamId, this.sessionUser, "", ["owner"], true);
    }
    add(teamId: string, userId: string, email: string, roles: string[], confirmed: boolean) {
        const membership = {
            id: `m${++this.counter}`, teamId, userId, email, name: "", roles,
            invitedAt: this.now.toISOString(), joinedAt: confirmed ? this.now.toISOString() : null, confirmed, secret: `secret-${this.counter}`,
        };
        this.memberships.push(membership);
        return membership;
    }
    async invite(teamId: string, email: string, url: string) {
        const isOwner = this.memberships.some((m) => m.teamId === teamId && m.userId === this.sessionUser && m.roles.includes("owner"));
        if (!isOwner) throw Object.assign(new Error("unauthorized"), { code: 401 });
        const membership = this.add(teamId, this.userIdFor(email), email, ["steuerberater"], false);
        this.mails.push({ email, url, teamId, membershipId: membership.id, userId: membership.userId, secret: membership.secret });
        return membership;
    }
    async listTeamMemberships(teamId: string) {
        return this.memberships.filter((m) => m.teamId === teamId).map((m) => ({ ...m }));
    }
    async listUserMemberships(userId: string) {
        return this.memberships.filter((m) => m.userId === userId).map((m) => ({ ...m }));
    }
    async removeMembership(teamId: string, membershipId: string) {
        this.memberships = this.memberships.filter((m) => !(m.teamId === teamId && m.id === membershipId));
    }
    async confirm(teamId: string, membershipId: string, userId: string, secret: string) {
        const membership = this.memberships.find((m) => m.teamId === teamId && m.id === membershipId && m.userId === userId);
        if (!membership || membership.secret !== secret) throw Object.assign(new Error("invalid secret"), { code: 401 });
        membership.confirmed = true;
        membership.joinedAt = this.now.toISOString();
    }
}

let directory: FakeDirectory;
const ownerOf = (id: string) => ({ id, email: `${id}@example.test`, teamName: `Firma ${id}` });
const INVITE_URL = "https://rechly.test/steuerberater/einladung";

async function rejected(run: () => Promise<unknown>): Promise<{ code: string; status: number }> {
    try {
        await run();
    } catch (error) {
        if (error instanceof access.AdvisorError || error instanceof pkg.PackageError) return { code: error.code, status: error.status };
        throw error;
    }
    throw new Error("expected a rejection");
}

const deps = () => ({ databases, directory });

/** Invite `email` as adviser of `ownerId` and accept in time. Returns the adviser's user id. */
async function activeAdviser(ownerId: string, email: string, userId?: string): Promise<string> {
    if (userId) directory.users.set(email, userId);
    directory.sessionUser = ownerId;
    directory.now = T0;
    await access.inviteAdvisor(deps(), ownerOf(ownerId), email, INVITE_URL, T0);
    const mail = directory.mails.at(-1)!;
    const result = await access.acceptInvitation(deps(), mail, T0);
    assert.equal(result.status, "accepted");
    return mail.userId;
}

const create = (collection: string, id: string, data: Record<string, unknown>) => databases.createDocument(DB, collection, id, data, []);

/** One account with a company, two clients, invoices, an offer, expenses, receipts and an archived incoming invoice. */
async function seedAccount(userId: string, tag: string) {
    await create("user_company", `${tag}-company`, {
        userId, name: `Firma ${tag}`, addressLine1: "Hauptstr. 1", postalCode: "10115", city: "Berlin", country: "DE",
        vatId: "DE123456789", taxNumber: `TAXNO-${tag}`, email: `${tag}@example.test`, phone: "+49 30 1234",
        bankIban: `IBAN-SECRET-${tag}`, bankBic: "BICSECRET", datevChartOfAccounts: "SKR03", datevConsultantNumber: "12345", datevClientNumber: "678",
        aiApiKey: `AI-KEY-SECRET-${tag}`,
    });
    await create("mcp_tokens", `${tag}-token`, { userId, tokenHash: `TOKEN-SECRET-${tag}`, name: "ChatGPT" });
    await create("clients", `${tag}-client-a`, { userId, name: `Kunde A ${tag}`, addressLine1: "Weg 2", postalCode: "20095", city: "Hamburg", country: "DE", email: "a@example.test" });
    await create("clients", `${tag}-client-b`, { userId, name: `Kunde B ${tag}`, country: "DE" });

    const invoice = async (suffix: string, number: string, issueDate: string, status: string, clientId = `${tag}-client-a`) => {
        const id = `${tag}-inv-${suffix}`;
        await create("invoices", id, { userId, clientId, invoiceNumber: number, issueDate, dueDate: "2026-12-15", subtotal: 100, totalVat: 19, totalGross: 119, status, priceMode: "net" });
        await create("invoice_items", `${id}-item`, { invoiceId: id, description: "Beratung", quantity: 1, unitOfMeasure: "HUR", price: 100, taxRatePercent: 19, subtotal: 100, taxAmount: 19, total: 119 });
        return id;
    };
    await invoice("sent", `RE-${tag}-001`, "2026-11-03", "sent");
    await invoice("paid", `RE-${tag}-002`, "2026-11-20", "paid");
    await invoice("cancelled", `RE-${tag}-003`, "2026-11-21", "cancelled");
    await invoice("draft", `RE-${tag}-004`, "2026-11-22", "draft");
    await invoice("october", `RE-${tag}-000`, "2026-10-30", "sent");
    // Client without an address: PDF and XML cannot be generated.
    await invoice("broken", `RE-${tag}-005`, "2026-11-25", "sent", `${tag}-client-b`);

    await create("offers", `${tag}-offer`, { userId, clientId: `${tag}-client-a`, offerNumber: `AN-${tag}-1`, issueDate: "2026-11-05", validUntil: "2026-12-05", totalGross: 238, status: "sent" });

    const receipt = (id: string, data: Uint8Array, owner = userId) => storage.put("receipts", id, data, [`read("user:${owner}")`, `delete("user:${owner}")`]);
    receipt(`${tag}-receipt-pdf`, PLAIN_PDF);
    // The uploader called this a PDF; by content it is a PNG.
    receipt(`${tag}-receipt-png`, PNG);
    await create("expenses", `${tag}-exp-pdf`, { userId, date: "2026-11-04", vendorName: "Hetzner", amountNet: 10, vatAmount: 1.9, amountGross: 11.9, category: "hosting", status: "approved", receiptFileId: `${tag}-receipt-pdf` });
    await create("expenses", `${tag}-exp-png`, { userId, date: "2026-11-06", vendorName: "=HYPERLINK(\"http://evil\")", amountNet: 20, vatAmount: 3.8, amountGross: 23.8, category: "other", status: "pending", receiptFileId: `${tag}-receipt-png` });
    await create("expenses", `${tag}-exp-none`, { userId, date: "2026-11-07", vendorName: "Bäckerei", amountNet: 5, vatAmount: 0.35, amountGross: 5.35, category: "other", status: "pending" });
    await create("expenses", `${tag}-exp-october`, { userId, date: "2026-10-07", vendorName: "Alt", amountNet: 5, vatAmount: 0, amountGross: 5, category: "other", status: "pending" });

    const archived = await inbox.archiveIncomingFile(
        { databases, storage } as unknown as import("../src/lib/server/inbox").InboxBackend,
        userId,
        { bytes: bytes(`%PDF-1.4\n% incoming ${tag}\n%%EOF\n`), fileName: `eingang-${tag}.pdf`, source: "upload", send: null, now: new Date("2026-11-10T08:00:00.000Z") },
    );
    return { inboxId: archived.item.id, inboxSha: archived.item.sha256 };
}

const COLLECTIONS = ["user_company", "mcp_tokens", "clients", "invoices", "invoice_items", "offers", "expenses", "incoming_invoices", "products", "advisor_teams"];

/** Everything an account owns, as one string: documents of every collection plus all stored files. */
async function snapshot(userId: string): Promise<string> {
    const parts: string[] = [];
    for (const collection of COLLECTIONS) {
        const result = await databases.listDocuments(DB, collection, []).catch(() => ({ documents: [] }));
        const own = result.documents.filter((doc: Record<string, unknown>) =>
            doc.userId === userId || (collection === "invoice_items" && String(doc.invoiceId).startsWith(userId === OWNER ? "o1-" : "o2-")));
        parts.push(`${collection}:${JSON.stringify(own.sort((a: { $id: string }, b: { $id: string }) => a.$id.localeCompare(b.$id)))}`);
    }
    parts.push(storage.snapshot());
    return sha256(bytes(parts.join("\n")));
}

const readDeps = (advisorUserId: string, overrides: Partial<AdvisorReadDeps> = {}): AdvisorReadDeps => ({
    advisorUserId, databases, storage: storage as unknown as AdvisorReadDeps["storage"], directory, now: T0, inboxEnabled: true, ...overrides,
});

const url = (query: string) => `http://localhost/api/advisor/x?${query}`;
const NOVEMBER = "from=2026-11-01&to=2026-11-30";
let ownerSeed: { inboxId: string; inboxSha: string };
let otherSeed: { inboxId: string; inboxSha: string };

describe("read-only tax adviser access and Steuerberater-Paket", () => {
    before(async () => {
        access = await import("../src/lib/server/advisorAccess");
        handlers = await import("../src/lib/server/advisorHandlers");
        pkg = await import("../src/lib/server/advisorPackage");
        inbox = await import("../src/lib/server/inbox");
        const { getDesktopClients } = await import("../src/lib/desktop/appwrite-compat");
        databases = getDesktopClients().databases;
        storage = new MemoryStorage();
        directory = new FakeDirectory();
        ownerSeed = await seedAccount(OWNER, "o1");
        otherSeed = await seedAccount(OTHER_OWNER, "o2");
    });

    describe("invitations", () => {
        it("invites by e-mail with the steuerberater role; nothing is readable before acceptance", async () => {
            directory.sessionUser = OWNER;
            const view = await access.inviteAdvisor(deps(), ownerOf(OWNER), "  Kanzlei@Example.test ", INVITE_URL, T0);
            assert.equal(view.status, "pending");
            assert.equal(view.email, "kanzlei@example.test");
            assert.equal(view.expiresAt, later(access.ADVISOR_INVITE_TTL_DAYS).toISOString());

            const mail = directory.mails.at(-1)!;
            assert.equal(mail.email, "kanzlei@example.test");
            assert.equal(mail.url, INVITE_URL);
            const membership = directory.memberships.find((m) => m.id === mail.membershipId)!;
            assert.deepEqual(membership.roles, ["steuerberater"]);

            // The team is registered for exactly this owner, by the server.
            const records = (await databases.listDocuments(DB, access.ADVISOR_COLLECTION, [])).documents;
            assert.equal(records.length, 1);
            assert.equal(records[0].userId, OWNER);
            assert.equal(records[0].teamId, mail.teamId);

            assert.deepEqual(await rejected(() => access.requireAdvisorAccess(deps(), mail.userId, OWNER, T0)), { code: "not_found", status: 404 });
            assert.deepEqual(await access.listClientsOfAdvisor(deps(), mail.userId, T0), []);
        });

        it("rejects a wrong secret and signs nobody in", async () => {
            const mail = directory.mails.at(-1)!;
            let signedIn = "";
            const response = await handlers.handleAdvisorAccept({ ...mail, secret: "guess" }, "10.0.0.1", {
                ...deps(), now: T0, currentUserId: null, signIn: async (userId) => { signedIn = userId; },
            });
            assert.equal(response.status, 400);
            assert.equal(signedIn, "");
            assert.equal(directory.memberships.find((m) => m.id === mail.membershipId)!.confirmed, false);
        });

        it("accepts with the secret from the e-mail, signs the invited person in and grants read access", async () => {
            const mail = directory.mails.at(-1)!;
            let signedIn = "";
            const response = await handlers.handleAdvisorAccept(mail, "10.0.0.1", {
                ...deps(), now: later(1), currentUserId: null, signIn: async (userId) => { signedIn = userId; },
            });
            assert.equal(response.status, 200);
            assert.deepEqual(await response.json(), { status: "accepted", signedIn: true });
            assert.equal(signedIn, mail.userId);

            await access.requireAdvisorAccess(deps(), mail.userId, OWNER, later(30));
            assert.deepEqual(await access.listClientsOfAdvisor(deps(), mail.userId, later(30)), [{ ownerId: OWNER, name: "Firma o1" }]);
            const [view] = await access.listAdvisors(deps(), OWNER, later(30));
            assert.equal(view.status, "active");
            assert.equal(view.expiresAt, null);
        });

        it("a link that was already used signs nobody in", async () => {
            const mail = directory.mails.at(-1)!;
            let signedIn = "";
            const response = await handlers.handleAdvisorAccept({ ...mail, secret: "anything" }, "10.0.0.2", {
                ...deps(), now: later(2), currentUserId: null, signIn: async (userId) => { signedIn = userId; },
            });
            assert.deepEqual(await response.json(), { status: "already_accepted", signedIn: false });
            assert.equal(signedIn, "");
        });

        it("still accepts when the sign-in fails; the person then logs in the usual way", async () => {
            directory.sessionUser = OWNER;
            directory.now = T0;
            await access.inviteAdvisor(deps(), ownerOf(OWNER), "zweite@example.test", INVITE_URL, T0);
            const mail = directory.mails.at(-1)!;
            const response = await handlers.handleAdvisorAccept(mail, "10.0.0.3", {
                ...deps(), now: T0, currentUserId: null, signIn: async () => { throw new Error("missing scope"); },
            });
            assert.deepEqual(await response.json(), { status: "accepted", signedIn: false });
            await access.requireAdvisorAccess(deps(), mail.userId, OWNER, T0);
        });

        it("invitations expire: no acceptance and no access after the time limit", async () => {
            directory.sessionUser = OWNER;
            directory.now = T0;
            await access.inviteAdvisor(deps(), ownerOf(OWNER), "spaet@example.test", INVITE_URL, T0);
            const mail = directory.mails.at(-1)!;
            const afterLimit = later(access.ADVISOR_INVITE_TTL_DAYS + 1);

            const view = (await access.listAdvisors(deps(), OWNER, afterLimit)).find((entry) => entry.email === "spaet@example.test")!;
            assert.equal(view.status, "expired");

            let signedIn = "";
            const response = await handlers.handleAdvisorAccept(mail, "10.0.0.4", {
                ...deps(), now: afterLimit, currentUserId: null, signIn: async (userId) => { signedIn = userId; },
            });
            assert.equal(response.status, 410);
            assert.equal(signedIn, "");
            assert.equal(directory.memberships.find((m) => m.id === mail.membershipId)!.confirmed, false);

            // Accepted late and directly against Appwrite, around this server: still no access.
            directory.now = afterLimit;
            await directory.confirm(mail.teamId, mail.membershipId, mail.userId, mail.secret);
            assert.deepEqual(await rejected(() => access.requireAdvisorAccess(deps(), mail.userId, OWNER, afterLimit)), { code: "not_found", status: 404 });
            assert.deepEqual(await access.listClientsOfAdvisor(deps(), mail.userId, afterLimit), []);

            // A new invitation to the same address replaces the expired one.
            directory.now = afterLimit;
            const again = await access.inviteAdvisor(deps(), ownerOf(OWNER), "spaet@example.test", INVITE_URL, afterLimit);
            assert.equal(again.status, "pending");
            assert.equal(directory.memberships.filter((m) => m.email === "spaet@example.test").length, 1);
            await access.revokeAdvisor(deps(), OWNER, again.membershipId);
            directory.now = T0;
        });

        it("validates the address, refuses duplicates and the owner's own address", async () => {
            directory.sessionUser = OWNER;
            for (const email of ["", "kein-at-zeichen", "a@b", "x y@example.test", 42, null, `${"a".repeat(250)}@example.test`]) {
                assert.equal((await rejected(() => access.inviteAdvisor(deps(), ownerOf(OWNER), email, INVITE_URL, T0))).code, "invalid_email");
            }
            assert.equal((await rejected(() => access.inviteAdvisor(deps(), ownerOf(OWNER), "OWNER-1@example.test", INVITE_URL, T0))).code, "own_email");
            assert.deepEqual(await rejected(() => access.inviteAdvisor(deps(), ownerOf(OWNER), "kanzlei@example.test", INVITE_URL, T0)), { code: "already_active", status: 409 });
            await access.inviteAdvisor(deps(), ownerOf(OWNER), "offen@example.test", INVITE_URL, T0);
            assert.deepEqual(await rejected(() => access.inviteAdvisor(deps(), ownerOf(OWNER), "offen@example.test", INVITE_URL, T0)), { code: "already_invited", status: 409 });
        });

        it("limits the number of advisers per account", async () => {
            directory.sessionUser = OWNER;
            const current = (await access.listAdvisors(deps(), OWNER, T0)).filter((view) => view.status !== "expired").length;
            for (let i = current; i < access.ADVISOR_MAX_PER_OWNER; i += 1) {
                await access.inviteAdvisor(deps(), ownerOf(OWNER), `extra${i}@example.test`, INVITE_URL, T0);
            }
            assert.deepEqual(await rejected(() => access.inviteAdvisor(deps(), ownerOf(OWNER), "zuviel@example.test", INVITE_URL, T0)), { code: "limit", status: 409 });
            for (const view of await access.listAdvisors(deps(), OWNER, T0)) {
                if (view.email.startsWith("extra") || view.email === "offen@example.test") await access.revokeAdvisor(deps(), OWNER, view.membershipId);
            }
        });

        it("the owner sees every adviser and can revoke access at once", async () => {
            const userId = await activeAdviser(OWNER, "kurz@example.test");
            await access.requireAdvisorAccess(deps(), userId, OWNER, T0);
            const view = (await access.listAdvisors(deps(), OWNER, T0)).find((entry) => entry.email === "kurz@example.test")!;
            assert.equal(view.status, "active");

            await access.revokeAdvisor(deps(), OWNER, view.membershipId);
            assert.deepEqual(await rejected(() => access.requireAdvisorAccess(deps(), userId, OWNER, T0)), { code: "not_found", status: 404 });
            assert.deepEqual(await access.listClientsOfAdvisor(deps(), userId, T0), []);
            assert.equal((await access.listAdvisors(deps(), OWNER, T0)).some((entry) => entry.email === "kurz@example.test"), false);
        });

        it("nobody can revoke another account's adviser or the owner's own membership", async () => {
            const adviser = (await access.listAdvisors(deps(), OWNER, T0)).find((view) => view.email === "kanzlei@example.test")!;
            // The other owner has no team at all, then one of their own.
            assert.equal((await rejected(() => access.revokeAdvisor(deps(), OTHER_OWNER, adviser.membershipId))).status, 404);
            await activeAdviser(OTHER_OWNER, "andere-kanzlei@example.test");
            assert.equal((await rejected(() => access.revokeAdvisor(deps(), OTHER_OWNER, adviser.membershipId))).status, 404);
            const ownMembership = directory.memberships.find((m) => m.userId === OWNER && m.roles.includes("owner"))!;
            assert.equal((await rejected(() => access.revokeAdvisor(deps(), OWNER, ownMembership.id))).status, 404);
            assert.equal((await rejected(() => access.revokeAdvisor(deps(), OWNER, "../../etc"))).status, 404);
            assert.equal((await access.listAdvisors(deps(), OWNER, T0)).find((view) => view.email === "kanzlei@example.test")!.status, "active");
        });
    });

    describe("access matrix", () => {
        it("only a confirmed steuerberater of exactly that account gets through", async () => {
            const adviser = directory.users.get("kanzlei@example.test")!;
            const otherAdviser = directory.users.get("andere-kanzlei@example.test")!;
            const teamOfOwner = [...directory.memberships].find((m) => m.userId === OWNER && m.roles.includes("owner"))!.teamId;

            await access.requireAdvisorAccess(deps(), adviser, OWNER, T0);
            await access.requireAdvisorAccess(deps(), otherAdviser, OTHER_OWNER, T0);

            const denied = async (userId: string, ownerId: string) =>
                assert.deepEqual(await rejected(() => access.requireAdvisorAccess(deps(), userId, ownerId, T0)), { code: "not_found", status: 404 });
            await denied(adviser, OTHER_OWNER);
            await denied(otherAdviser, OWNER);
            await denied(STRANGER, OWNER);
            await denied(OWNER, OWNER);
            await denied("", OWNER);
            await denied(adviser, "");
            await denied(adviser, "no-such-owner");
            await denied(adviser, "../owner-1");

            // A confirmed member of the owner's team with another role.
            directory.add(teamOfOwner, "member-1", "member@example.test", ["member"], true);
            await denied("member-1", OWNER);
            // The team owner role is not the adviser role either.
            directory.add(teamOfOwner, "co-owner", "co@example.test", ["owner", "steuerberater"], true);
            await denied("co-owner", OWNER);
        });

        it("a team somebody created on their own gives no access", async () => {
            // Any Appwrite user can create a team and name a role "steuerberater".
            directory.teams.set("attacker-team", "Firma o1");
            directory.add("attacker-team", STRANGER, "evil@example.test", ["owner"], true);
            const forged = directory.add("attacker-team", STRANGER, "evil@example.test", ["steuerberater"], true);
            assert.deepEqual(await rejected(() => access.requireAdvisorAccess(deps(), STRANGER, OWNER, T0)), { code: "not_found", status: 404 });
            assert.deepEqual(await access.listClientsOfAdvisor(deps(), STRANGER, T0), []);
            // Invitations of unregistered teams cannot be accepted here.
            const pending = directory.add("attacker-team", "victim", "victim@example.test", ["steuerberater"], false);
            assert.deepEqual(
                await rejected(() => access.acceptInvitation(deps(), { teamId: "attacker-team", membershipId: pending.id, userId: "victim", secret: pending.secret }, T0)),
                { code: "invalid", status: 400 },
            );
            assert.ok(forged.confirmed);
        });

        it("rejects malformed invitation links", async () => {
            for (const input of [
                {}, { teamId: "t", membershipId: "m", userId: "u" }, { teamId: 1, membershipId: 2, userId: 3, secret: 4 },
                { teamId: "../x", membershipId: "m1", userId: "user-1", secret: "s" }, { teamId: "t", membershipId: "m", userId: "u", secret: "x".repeat(600) },
            ]) {
                assert.deepEqual(await rejected(() => access.acceptInvitation(deps(), input as never, T0)), { code: "invalid", status: 400 });
            }
        });
    });

    describe("read-only views", () => {
        const adviser = () => directory.users.get("kanzlei@example.test")!;
        const json = async (response: Response) => ({ status: response.status, body: await response.json() });

        it("shows invoices, offers, expenses, inbox, clients and reports of the client account only", async () => {
            const get = async (query: string) => json((await handlers.handleAdvisorData(url(query), OWNER, readDeps(adviser())))!);

            const overview = await get("type=overview");
            assert.equal(overview.status, 200);
            assert.deepEqual(overview.body.owner, { id: OWNER, name: "Firma o1" });
            assert.equal(overview.body.stats.total, 6);

            const invoices = await get(`type=invoices&${NOVEMBER}`);
            assert.deepEqual(
                invoices.body.rows.map((row: { invoice_number: string }) => row.invoice_number).sort(),
                ["RE-o1-001", "RE-o1-002", "RE-o1-003", "RE-o1-004", "RE-o1-005"],
            );
            assert.equal((await get("type=invoices")).body.rows.length, 6);

            const offers = await get(`type=offers&${NOVEMBER}`);
            assert.deepEqual(offers.body.rows.map((row: { offer_number: string }) => row.offer_number), ["AN-o1-1"]);

            const expenses = await get(`type=expenses&${NOVEMBER}`);
            assert.equal(expenses.body.rows.length, 3);
            assert.deepEqual(expenses.body.rows.map((row: { has_receipt: boolean }) => row.has_receipt).sort(), [false, true, true]);

            const clients = await get("type=clients");
            assert.deepEqual(clients.body.rows.map((row: { name: string }) => row.name), ["Kunde A o1", "Kunde B o1"]);

            const incoming = await get(`type=inbox&${NOVEMBER}`);
            assert.equal(incoming.body.enabled, true);
            assert.deepEqual(incoming.body.rows.map((row: { id: string }) => row.id), [ownerSeed.inboxId]);

            const reports = await get("type=reports&year=2026&part=11");
            assert.equal(reports.status, 200);
            assert.ok(reports.body.tax.ustva);
            assert.ok(reports.body.tax.euer);
            assert.ok(reports.body.smallBusiness);

            assert.equal((await get("type=settings")).status, 400);
        });

        it("returns no credentials, tokens or settings", async () => {
            const types = ["overview", "invoices", "offers", "expenses", "inbox", "clients", "reports"];
            let all = "";
            for (const type of types) {
                const response = (await handlers.handleAdvisorData(url(`type=${type}`), OWNER, readDeps(adviser())))!;
                assert.equal(response.status, 200);
                all += await response.text();
            }
            all += await (await handlers.handleAdvisorClients(readDeps(adviser()))).text();
            for (const secret of ["IBAN-SECRET", "BICSECRET", "AI-KEY-SECRET", "TOKEN-SECRET", "TAXNO-", "datevConsultantNumber", "tokenHash", "aiApiKey"]) {
                assert.equal(all.includes(secret), false, `${secret} must not reach an adviser`);
            }
            // Nothing of the other tenant either.
            assert.equal(all.includes("o2"), false);
        });

        it("hands out single documents of the client account, unchanged", async () => {
            const file = (query: string, ownerId = OWNER, who = adviser()) => handlers.handleAdvisorFile(url(query), ownerId, readDeps(who));

            const invoice = await file("kind=invoice&id=o1-inv-sent");
            assert.equal(invoice.status, 200);
            assert.equal(invoice.headers.get("content-type"), "application/pdf");
            assert.match(invoice.headers.get("content-disposition") ?? "", /^attachment; filename="Rechnung-RE-o1-001\.pdf"/);
            assert.equal(strFromU8(new Uint8Array(await invoice.arrayBuffer()).subarray(0, 5)), "%PDF-");

            const original = await file(`kind=inbox&id=${ownerSeed.inboxId}`);
            assert.equal(original.status, 200);
            assert.equal(original.headers.get("x-content-sha256"), ownerSeed.inboxSha);
            assert.equal(sha256(new Uint8Array(await original.arrayBuffer())), ownerSeed.inboxSha);
            assert.equal(original.headers.get("x-content-type-options"), "nosniff");

            const receipt = await file("kind=receipt&id=o1-exp-png");
            assert.equal(receipt.status, 200);
            assert.equal(receipt.headers.get("content-type"), "image/png");
            assert.deepEqual(new Uint8Array(await receipt.arrayBuffer()), PNG);

            // Documents of another tenant, by id, through the adviser's valid access to OWNER.
            assert.equal((await file("kind=invoice&id=o2-inv-sent")).status, 404);
            assert.equal((await file(`kind=inbox&id=${otherSeed.inboxId}`)).status, 404);
            assert.equal((await file("kind=receipt&id=o2-exp-pdf")).status, 404);
            assert.equal((await file("kind=receipt&id=o1-exp-none")).status, 404);
            assert.equal((await file("kind=settings&id=o1-company")).status, 400);
            assert.equal((await file("kind=invoice&id=../../x")).status, 404);
        });

        it("answers 404 without data to everybody who has no access", async () => {
            const pendingUser = (() => {
                directory.sessionUser = OWNER;
                return access.inviteAdvisor(deps(), ownerOf(OWNER), "wartet@example.test", INVITE_URL, T0).then(() => directory.mails.at(-1)!.userId);
            })();
            const revokedUser = await activeAdviser(OWNER, "ehemalig@example.test");
            const revoked = (await access.listAdvisors(deps(), OWNER, T0)).find((view) => view.email === "ehemalig@example.test")!;
            await access.revokeAdvisor(deps(), OWNER, revoked.membershipId);
            const otherAdviser = directory.users.get("andere-kanzlei@example.test")!;

            for (const who of [STRANGER, await pendingUser, revokedUser, otherAdviser, OWNER, OTHER_OWNER]) {
                for (const type of ["overview", "invoices", "offers", "expenses", "inbox", "clients", "reports"]) {
                    const response = (await handlers.handleAdvisorData(url(`type=${type}`), OWNER, readDeps(who)))!;
                    assert.equal(response.status, 404, `${who} ${type}`);
                    assert.deepEqual(await response.json(), { error: "not_found", message: "Nicht gefunden." });
                }
                for (const query of ["kind=invoice&id=o1-inv-sent", `kind=inbox&id=${ownerSeed.inboxId}`, "kind=receipt&id=o1-exp-pdf"]) {
                    assert.equal((await handlers.handleAdvisorFile(url(query), OWNER, readDeps(who))).status, 404, `${who} ${query}`);
                }
                assert.equal((await handlers.handleAdvisorPackage(url(NOVEMBER), OWNER, readDeps(who))).status, 404, `${who} package`);
            }
            const pending = (await access.listAdvisors(deps(), OWNER, T0)).find((view) => view.email === "wartet@example.test")!;
            await access.revokeAdvisor(deps(), OWNER, pending.membershipId);
        });

        it("hides the inbox when the module is off", async () => {
            const off = readDeps(adviser(), { inboxEnabled: false });
            assert.deepEqual(await (await handlers.handleAdvisorData(url("type=inbox"), OWNER, off))!.json(), { rows: [], enabled: false });
            assert.equal((await handlers.handleAdvisorFile(url(`kind=inbox&id=${ownerSeed.inboxId}`), OWNER, off)).status, 404);
        });
    });

    describe("Steuerberater-Paket", () => {
        const range = { from: "2026-11-01", to: "2026-11-30" };
        const backend = () => ({ databases, storage }) as unknown as import("../src/lib/server/advisorPackage").PackageBackend;
        const build = (userId = OWNER, includeInbox = true) => pkg.buildAdvisorPackage(backend(), userId, range, { now: T0, includeInbox });

        it("contains DATEV, outgoing PDFs and XMLs, incoming originals, receipts and the index", async () => {
            const result = await build();
            const zip = unzipSync(result.zip);
            const incomingName = Object.keys(zip).find((name) => name.startsWith("eingangsrechnungen/") && name.endsWith(".pdf"))!;
            assert.deepEqual(Object.keys(zip).sort(), [
                "LIESMICH.txt",
                "ausgangsrechnungen/RE-o1-001.pdf", "ausgangsrechnungen/RE-o1-001.xml",
                "ausgangsrechnungen/RE-o1-002.pdf", "ausgangsrechnungen/RE-o1-002.xml",
                "ausgangsrechnungen/RE-o1-003.pdf", "ausgangsrechnungen/RE-o1-003.xml",
                "belege/2026-11-04_Hetzner_-exp-pdf.pdf",
                "belege/2026-11-06_HYPERLINK-http-evil_-exp-png.png",
                "datev/EXTF_Buchungsstapel_2026-11-01_2026-11-30.csv",
                "eingangsrechnungen/index.csv",
                incomingName,
                "index.csv",
            ].sort());
            assert.equal(result.fileName, "Steuerberater-Paket_2026-11-01_2026-11-30.zip");
            assert.deepEqual(result.counts, { outgoingInvoices: 4, outgoingFiles: 6, incoming: 1, expenses: 3, receipts: 2, datevPostings: 3, notes: 1 });

            // Originals are byte-identical.
            assert.equal(sha256(zip[incomingName]), ownerSeed.inboxSha);
            assert.deepEqual(zip["belege/2026-11-04_Hetzner_-exp-pdf.pdf"], PLAIN_PDF);
            // The file type comes from the content, not from the name the uploader chose.
            assert.deepEqual(zip["belege/2026-11-06_HYPERLINK-http-evil_-exp-png.png"], PNG);

            assert.equal(strFromU8(zip["ausgangsrechnungen/RE-o1-001.pdf"].subarray(0, 5)), "%PDF-");
            const xml = strFromU8(zip["ausgangsrechnungen/RE-o1-001.xml"]);
            assert.match(xml, /CrossIndustryInvoice/);
            assert.match(xml, /RE-o1-001/);
            assert.match(xml, /urn:cen\.eu:en16931:2017/);
        });

        it("uses the existing DATEV export unchanged", async () => {
            const { generateDATEVCSV } = await import("../src/lib/datevExport");
            const zip = unzipSync((await build()).zip);
            const fromPackage = strFromU8(zip["datev/EXTF_Buchungsstapel_2026-11-01_2026-11-30.csv"]);

            // What POST /api/invoices/datev-export returns for the same period and statuses.
            const route = await import("../src/app/api/invoices/datev-export/route");
            const asOwner = async () => {
                const { loadDatevExport } = await import("../src/lib/server/datevExportData");
                return (await loadDatevExport(databases, OWNER, { startDate: range.from, endDate: range.to, statuses: pkg.PACKAGE_DATEV_STATUSES })).csv;
            };
            assert.ok(route.POST);
            const maskCreated = (csv: string) => csv.replace(/^("EXTF";700;21;"Buchungsstapel";9;)\d{14}/, "$1<created>");
            assert.equal(maskCreated(fromPackage), maskCreated(await asOwner()));

            // And that is exactly the generator's output for these invoices.
            const lines = fromPackage.split("\n").filter(Boolean);
            const direct = generateDATEVCSV([], { chartOfAccounts: "SKR03", consultantNumber: "12345", clientNumber: "678", startDate: range.from, endDate: range.to });
            assert.equal(maskCreated(lines[0]), maskCreated(direct.split("\n")[0]));
            assert.equal(lines[1], direct.split("\n")[1]);
            const postings = lines.slice(2).join("\n");
            for (const number of ["RE-o1-001", "RE-o1-002", "RE-o1-005"]) assert.ok(postings.includes(number), number);
            // No drafts, no cancelled invoices, nothing outside the period, nothing of another tenant.
            for (const number of ["RE-o1-003", "RE-o1-004", "RE-o1-000", "o2"]) assert.equal(postings.includes(number), false, number);
            assert.equal(lines.length, 5);
        });

        it("lists every document in index.csv with matching checksums", async () => {
            const zip = unzipSync((await build()).zip);
            const raw = zip["index.csv"];
            assert.deepEqual([...raw.subarray(0, 3)], [0xef, 0xbb, 0xbf]);
            const rows = strFromU8(raw).replace(/^﻿/, "").trimEnd().split("\r\n").map((line) => line.slice(1, -1).split('";"'));
            assert.deepEqual(rows[0], [...pkg.PACKAGE_INDEX_COLUMNS]);
            const data = rows.slice(1);
            assert.equal(data.filter((row) => row[0] === "Ausgangsrechnung").length, 4);
            assert.equal(data.filter((row) => row[0] === "Eingangsrechnung").length, 1);
            assert.equal(data.filter((row) => row[0] === "Ausgabe").length, 3);

            const column = (name: (typeof pkg.PACKAGE_INDEX_COLUMNS)[number]) => pkg.PACKAGE_INDEX_COLUMNS.indexOf(name);
            let checked = 0;
            for (const row of data) {
                const files = row[column("Dateien")] ? row[column("Dateien")].split(" | ") : [];
                for (const file of files) assert.ok(zip[file], `${file} is in the ZIP`);
                const hashed = files.find((file) => !file.endsWith(".xml"));
                if (hashed) {
                    assert.equal(row[column("SHA-256")], sha256(zip[hashed]));
                    checked += 1;
                }
            }
            assert.equal(checked, 6);

            const first = data.find((row) => row[column("Nummer")] === "RE-o1-001")!;
            assert.deepEqual(first.slice(0, 9), ["Ausgangsrechnung", "2026-11-03", "RE-o1-001", "Kunde A o1", "100.00", "19.00", "119.00", "EUR", "Versendet"]);
            // Not generated: the invoice is listed with the reason, and the package still builds.
            const broken = data.find((row) => row[column("Nummer")] === "RE-o1-005")!;
            assert.equal(broken[column("Dateien")], "");
            assert.match(broken[column("Hinweis")], /konnten nicht erzeugt werden/);
            assert.match(data.find((row) => row[column("Geschäftspartner")] === "Bäckerei")![column("Hinweis")], /Kein Beleg hinterlegt/);
            // Spreadsheet formulas in user text are neutralised.
            assert.ok(data.some((row) => row[column("Geschäftspartner")].startsWith("'=HYPERLINK")));
            // Drafts and other periods are not listed.
            assert.equal(strFromU8(raw).includes("RE-o1-004"), false);
            assert.equal(strFromU8(raw).includes("RE-o1-000"), false);

            const readMe = strFromU8(zip["LIESMICH.txt"]);
            assert.match(readMe, /Zeitraum: 2026-11-01 bis 2026-11-30/);
            assert.match(readMe, /RE-o1-005/);
            assert.match(readMe, /Keine Steuer- oder Rechtsberatung/);
            assert.equal(/GoBD/i.test(readMe), false);
        });

        it("never includes a file of another account, even when an expense points to it", async () => {
            await create("expenses", "o1-exp-foreign", { userId: OWNER, date: "2026-11-08", vendorName: "Fremd", amountNet: 1, vatAmount: 0, amountGross: 1, status: "pending", receiptFileId: "o2-receipt-pdf" });
            storage.put("receipts", "o2-receipt-secret", bytes("%PDF-1.4 secret of owner 2"), [`read("user:${OTHER_OWNER}")`]);
            await create("expenses", "o1-exp-foreign2", { userId: OWNER, date: "2026-11-09", vendorName: "Fremd2", amountNet: 1, vatAmount: 0, amountGross: 1, status: "pending", receiptFileId: "o2-receipt-secret" });
            try {
                const result = await build();
                const zip = unzipSync(result.zip);
                assert.equal(Object.keys(zip).filter((name) => name.startsWith("belege/")).length, 2);
                assert.equal(Object.values(zip).some((data) => strFromU8(data).includes("secret of owner 2")), false);
                assert.equal(result.counts.notes, 3);
                assert.match(strFromU8(zip["index.csv"]), /Fremd.*Beleg nicht enthalten/);

                const adviser = directory.users.get("kanzlei@example.test")!;
                assert.equal((await handlers.handleAdvisorFile(url("kind=receipt&id=o1-exp-foreign2"), OWNER, readDeps(adviser))).status, 404);
            } finally {
                await databases.deleteDocument(DB, "expenses", "o1-exp-foreign");
                await databases.deleteDocument(DB, "expenses", "o1-exp-foreign2");
                storage.files.delete("receipts/o2-receipt-secret");
            }
        });

        it("leaves out an original whose checksum no longer matches, and says so", async () => {
            const key = [...storage.files.keys()].find((name) => name.startsWith("incoming_invoices/") && sha256(storage.files.get(name)!.bytes) === ownerSeed.inboxSha)!;
            const original = storage.files.get(key)!;
            storage.files.set(key, { ...original, bytes: bytes("%PDF-1.4 tampered") });
            try {
                const result = await build();
                const zip = unzipSync(result.zip);
                assert.equal(Object.keys(zip).some((name) => name.startsWith("eingangsrechnungen/")), true);
                assert.equal(Object.keys(zip).some((name) => name.startsWith("eingangsrechnungen/") && name.endsWith(".pdf")), false);
                assert.match(strFromU8(zip["LIESMICH.txt"]), /stimmt nicht mehr mit ihrer Prüfsumme überein/);
            } finally {
                storage.files.set(key, original);
            }
        });

        it("works without the inbox module", async () => {
            const result = await build(OWNER, false);
            assert.equal(result.entries.some((name) => name.startsWith("eingangsrechnungen/")), false);
            assert.equal(result.counts.incoming, 0);
            assert.match(strFromU8(unzipSync(result.zip)["LIESMICH.txt"]), /Rechnungseingang ist auf diesem Server nicht aktiviert/);
        });

        it("explains a period that cannot be used, in both languages", async () => {
            const shared = await import("../src/lib/advisorPackageRange");
            const { de } = await import("../src/i18n/de");
            const { en } = await import("../src/i18n/en");
            assert.equal(shared.PACKAGE_MAX_DAYS, pkg.PACKAGE_MAX_DAYS);
            assert.equal(shared.rangeProblem("2026-11-01", "2026-11-30"), null);
            assert.equal(shared.rangeProblem("2026-11-30", "2026-11-01"), "end_before_start");
            assert.equal(shared.rangeProblem("2025-01-01", "2026-01-02"), "too_long");
            assert.equal(shared.rangeProblem("2026-01-01", "2026-12-31"), null);
            assert.equal(shared.rangeProblem("", "2026-11-30"), "invalid");
            // Every reason and every error code of the package routes has its own text in German and English.
            const keys = [
                ...(["invalid", "end_before_start", "too_long"] as const).map(shared.rangeProblemKey),
                ...["invalid_range", "end_before_start", "range_too_long", "too_large", "too_many", "rate_limited", "unknown", undefined].map(shared.packageErrorKey),
            ];
            for (const key of keys) {
                for (const texts of [de, en] as Array<Record<string, string>>) assert.ok(texts[key], key);
                assert.notEqual((de as Record<string, string>)[key], (en as Record<string, string>)[key], key);
            }
            assert.equal(shared.packageErrorKey("end_before_start"), "advisor.package.endBeforeStart");
            assert.equal(shared.packageErrorKey("range_too_long"), "advisor.package.rangeTooLong");
            assert.equal(shared.packageErrorKey("something_else"), "advisor.package.error");
        });

        it("validates the period", async () => {
            for (const [from, to] of [["2026-11-01", ""], ["", "2026-11-30"], ["2026-13-01", "2026-13-31"], ["2026-02-30", "2026-03-01"], ["01.11.2026", "30.11.2026"], [null, undefined]]) {
                assert.deepEqual(await rejected(async () => pkg.parsePackageRange(from, to)), { code: "invalid_range", status: 400 });
            }
            assert.deepEqual(await rejected(async () => pkg.parsePackageRange("2026-11-30", "2026-11-01")), { code: "end_before_start", status: 400 });
            assert.deepEqual(await rejected(async () => pkg.parsePackageRange("2025-01-01", "2026-01-02")), { code: "range_too_long", status: 400 });
            assert.deepEqual(pkg.parsePackageRange("2026-01-01", "2026-12-31"), { from: "2026-01-01", to: "2026-12-31" });
            assert.deepEqual(pkg.parsePackageRange("2026-11-05", "2026-11-05"), { from: "2026-11-05", to: "2026-11-05" });

            assert.deepEqual(pkg.monthRange("2026-11"), { from: "2026-11-01", to: "2026-11-30" });
            assert.deepEqual(pkg.monthRange("2026-02"), { from: "2026-02-01", to: "2026-02-28" });
            assert.deepEqual(pkg.monthRange("2028-02"), { from: "2028-02-01", to: "2028-02-29" });
            assert.deepEqual(pkg.monthRange("2026-12"), { from: "2026-12-01", to: "2026-12-31" });
            for (const month of ["2026-13", "2026-00", "2026-1", "November"]) {
                assert.equal((await rejected(async () => pkg.monthRange(month))).code, "invalid_range");
            }
        });

        it("recognises receipt types by content", () => {
            assert.equal(pkg.receiptExtension(PLAIN_PDF), "pdf");
            assert.equal(pkg.receiptExtension(PNG), "png");
            assert.equal(pkg.receiptExtension(JPEG), "jpg");
            assert.equal(pkg.receiptExtension(bytes("RIFF\0\0\0\0WEBPVP8 ")), "webp");
            assert.equal(pkg.receiptExtension(new Uint8Array([0, 0, 0, 24, ...bytes("ftypheic")])), "heic");
            for (const other of [bytes("<html><script>alert(1)</script></html>"), bytes("MZ\x90\0"), bytes("PK\x03\x04"), new Uint8Array(0)]) {
                assert.equal(pkg.receiptExtension(other), null);
            }
        });

        it("refuses more invoices than the limit", async () => {
            const user = "bulk-owner";
            for (let i = 0; i <= pkg.PACKAGE_MAX_INVOICES; i += 1) {
                await create("invoices", `bulk-${i}`, { userId: user, clientId: "none", invoiceNumber: `B-${i}`, issueDate: "2026-11-15", subtotal: 1, totalVat: 0, totalGross: 1, status: "sent" });
            }
            assert.deepEqual(await rejected(() => build(user)), { code: "too_many", status: 413 });
        });

        it("the owner route and the adviser route deliver the same package", async () => {
            const adviser = directory.users.get("kanzlei@example.test")!;
            const own = await handlers.handleOwnerPackage(url(NOVEMBER), { userId: OWNER, databases, storage: storage as never, now: T0, inboxEnabled: true });
            assert.equal(own.status, 200);
            assert.equal(own.headers.get("content-type"), "application/zip");
            assert.match(own.headers.get("content-disposition") ?? "", /^attachment; filename="Steuerberater-Paket_2026-11-01_2026-11-30\.zip"/);
            assert.equal(own.headers.get("x-package-notes"), "1");
            assert.equal(own.headers.get("cache-control"), "private, no-store");

            const asAdviser = await handlers.handleAdvisorPackage(url(NOVEMBER), OWNER, readDeps(adviser));
            assert.equal(asAdviser.status, 200);
            const names = async (response: Response) => Object.keys(unzipSync(new Uint8Array(await response.arrayBuffer()))).sort();
            assert.deepEqual(await names(asAdviser), await names(own));

            assert.equal((await handlers.handleOwnerPackage(url("from=2026-11-30&to=2026-11-01"), { userId: OWNER, databases, storage: storage as never, now: T0, inboxEnabled: true })).status, 400);
            assert.equal((await handlers.handleAdvisorPackage(url("from=x&to=y"), OWNER, readDeps(adviser))).status, 400);
        });
    });

    describe("the role cannot write", () => {
        const ROOT = join(__dirname, "..");
        const walk = (dir: string): string[] =>
            readdirSync(dir).flatMap((name) => {
                const path = join(dir, name);
                return statSync(path).isDirectory() ? walk(path) : [path];
            });
        const WRITE_CALL = /\.(createDocument|updateDocument|upsertDocument|deleteDocument|deleteDocuments|createFile|updateFile|deleteFile|createMembership|updateMembership|updatePrefs|updateStatus)\s*\(/;

        it("adviser routes are GET only; accepting an invitation is the single POST", () => {
            const routes = walk(join(ROOT, "src/app/api/advisor")).filter((path) => path.endsWith("route.ts"));
            assert.equal(routes.length, 5);
            for (const path of routes) {
                const source = readFileSync(path, "utf8");
                const methods = [...source.matchAll(/export\s+(?:async\s+)?(?:function|const)\s+(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\b/g)].map((match) => match[1]);
                const name = relative(ROOT, path);
                assert.deepEqual(methods, name.endsWith("accept/route.ts") ? ["POST"] : ["GET"], name);
                assert.equal(WRITE_CALL.test(source), false, `${name} must not write`);
            }
        });

        it("the read handlers and the package builder contain no write call", () => {
            for (const file of ["src/lib/server/advisorHandlers.ts", "src/lib/server/advisorPackage.ts", "src/lib/server/datevExportData.ts", "src/lib/server/taxReportData.ts", "src/lib/server/invoicePdf.ts", "src/lib/mcp/queries.ts"]) {
                assert.equal(WRITE_CALL.test(readFileSync(join(ROOT, file), "utf8")), false, file);
            }
            // The MCP tools know nothing about the adviser role: a token only ever acts on its own account.
            for (const path of walk(join(ROOT, "src/lib/mcp"))) {
                assert.equal(/advisor/i.test(readFileSync(path, "utf8").replace(/Optional period[^\n]*adviser view\./, "")), false, relative(ROOT, path));
            }
        });

        it("adviser code only gets objects without write methods", () => {
            const backend = access.readOnlyBackend({ databases, storage: storage as never });
            assert.deepEqual(Object.keys(backend.databases).sort(), ["getDocument", "listDocuments"]);
            assert.deepEqual(Object.keys(backend.storage).sort(), ["getFile", "getFileDownload"]);
            assert.ok(Object.isFrozen(backend.databases) && Object.isFrozen(backend.storage) && Object.isFrozen(backend));
            for (const method of ["createDocument", "updateDocument", "deleteDocument"]) assert.equal((backend.databases as never)[method], undefined);
            for (const method of ["createFile", "deleteFile"]) assert.equal((backend.storage as never)[method], undefined);
        });

        it("every view, download and package leaves the client account untouched, even with a backend that throws on any write", async () => {
            const adviser = directory.users.get("kanzlei@example.test")!;
            const guard = <T extends object>(target: T, allowed: string[]): T =>
                new Proxy(target, {
                    get(object, property) {
                        if (typeof property === "string" && !allowed.includes(property) && typeof (object as Record<string, unknown>)[property] === "function") {
                            return () => { throw new Error(`write attempt: ${property}`); };
                        }
                        const value = (object as Record<string | symbol, unknown>)[property];
                        return typeof value === "function" ? value.bind(object) : value;
                    },
                });
            const guarded = readDeps(adviser, {
                databases: guard(databases, ["listDocuments", "getDocument"]),
                storage: guard(storage, ["getFile", "getFileDownload"]) as never,
            });

            const before = [await snapshot(OWNER), await snapshot(OTHER_OWNER)];
            const writesBefore = storage.writes;
            for (const type of ["overview", "invoices", "offers", "expenses", "inbox", "clients", "reports"]) {
                assert.equal((await handlers.handleAdvisorData(url(`type=${type}&${NOVEMBER}`), OWNER, guarded))!.status, 200, type);
            }
            for (const query of ["kind=invoice&id=o1-inv-sent", `kind=inbox&id=${ownerSeed.inboxId}`, "kind=receipt&id=o1-exp-pdf"]) {
                assert.equal((await handlers.handleAdvisorFile(url(query), OWNER, guarded)).status, 200, query);
            }
            assert.equal((await handlers.handleAdvisorPackage(url(NOVEMBER), OWNER, guarded)).status, 200);
            assert.equal((await handlers.handleAdvisorClients(guarded)).status, 200);
            assert.deepEqual([await snapshot(OWNER), await snapshot(OTHER_OWNER)], before);
            assert.equal(storage.writes, writesBefore);
        });

        it("the MCP write tools of the adviser cannot touch the client account", async () => {
            const writes = await import("../src/lib/mcp/writes");
            const before = await snapshot(OWNER);
            // "Not found", not a validation error: the calls below are well-formed (see the control at the end).
            const fails = async (run: () => Promise<unknown>, label: string) => {
                await assert.rejects(run, /not found|nicht gefunden/i, label);
            };
            await fails(() => writes.setInvoiceStatus(databases, ADVISER, "o1-inv-sent", "paid", true), "set status");
            await fails(() => writes.setInvoiceStatus(databases, ADVISER, "RE-o1-001", "cancelled", true), "set status by number");
            await fails(() => writes.updateInvoiceDraft(databases, ADVISER, { invoice_id: "o1-inv-draft", notes: "changed" } as never), "update draft");
            await fails(() => writes.createInvoiceDraft(databases, ADVISER, { client_id: "o1-client-a", items: [{ description: "x", quantity: 1, price: 1, tax_rate_percent: 19 }] } as never), "invoice for a foreign client");
            assert.equal(await snapshot(OWNER), before);

            // Control: the very same calls work on the adviser's own account.
            await create("user_company", "adv-company", { userId: ADVISER, name: "Kanzlei", addressLine1: "Allee 3", postalCode: "80331", city: "München", country: "DE", vatId: "DE999999999" });
            await create("clients", "adv-client", { userId: ADVISER, name: "Eigener Kunde", addressLine1: "Weg 1", postalCode: "80331", city: "München", country: "DE" });
            const own = await writes.createInvoiceDraft(databases, ADVISER, { client_id: "adv-client", items: [{ description: "x", quantity: 1, price: 1, tax_rate_percent: 19 }] } as never);
            const ownId = (own as { id: string }).id;
            await writes.updateInvoiceDraft(databases, ADVISER, { invoice_id: ownId, notes: "changed" } as never);
            assert.equal((await writes.setInvoiceStatus(databases, ADVISER, ownId, "sent", true)).applied, true);
            assert.equal(await snapshot(OWNER), before);
        });

        it("no mutating route of the app changes the client account when the adviser calls it with the client's ids", async () => {
            // Desktop mode: the session user of every route is ADVISER. Give that user a real, active access.
            await activeAdviser(OWNER, "session-adviser@example.test", ADVISER);
            await access.requireAdvisorAccess(deps(), ADVISER, OWNER, T0);

            const ownerIds = ["o1-inv-sent", "o1-inv-draft", "o1-client-a", "o1-exp-pdf", "o1-offer", "o1-company", "o1-token", ownerSeed.inboxId, OWNER];
            const body = {
                userId: OWNER, user_id: OWNER, ownerId: OWNER, id: "o1-inv-draft", invoice_id: "o1-inv-draft", invoiceId: "o1-inv-draft",
                client_id: "o1-client-a", clientId: "o1-client-a", expense_id: "o1-exp-pdf", status: "paid", name: "Changed by adviser", notes: "changed",
                email: "changed@example.test", confirm: true, receipt_file_id: "o1-receipt-pdf", amount_gross: 1, vendor_name: "Changed", date: "2026-11-01",
            };
            const before = [await snapshot(OWNER), await snapshot(OTHER_OWNER)];
            const routeFiles = walk(join(ROOT, "src/app/api")).filter((path) => path.endsWith("route.ts"));
            let calls = 0;
            const skipped: string[] = [];
            const statuses = new Map<string, number>();

            // Control: the harness runs real routes with a working session, and this very body is a
            // working write. The adviser changes their own expense and their own invoice with it.
            {
                const { NextRequest } = await import("next/server");
                const put = (path: string) => new NextRequest(`http://localhost${path}`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
                await create("expenses", "adv-exp", { userId: ADVISER, date: "2026-11-02", vendorName: "Eigene Ausgabe", amountNet: 1, vatAmount: 0, amountGross: 1, status: "pending" });
                await create("invoices", "adv-inv", { userId: ADVISER, clientId: "adv-client", invoiceNumber: "K-1", issueDate: "2026-11-02", subtotal: 1, totalVat: 0, totalGross: 1, status: "sent" });
                const expenses = await import("../src/app/api/expenses/[id]/route");
                assert.equal((await expenses.PUT(put("/api/expenses/adv-exp"), { params: Promise.resolve({ id: "adv-exp" }) })).status, 200);
                assert.equal((await databases.getDocument(DB, "expenses", "adv-exp")).vendorName, "Changed");
                const invoices = await import("../src/app/api/invoices/[id]/route");
                assert.equal((await invoices.PUT(put("/api/invoices/adv-inv"), { params: Promise.resolve({ id: "adv-inv" }) })).status, 200);
                assert.equal((await databases.getDocument(DB, "invoices", "adv-inv")).status, "paid");
            }
            for (const path of routeFiles) {
                const name = relative(ROOT, path);
                const source = readFileSync(path, "utf8");
                const methods = [...source.matchAll(/export\s+(?:async\s+)?(?:function|const)\s+(POST|PUT|PATCH|DELETE)\b/g)].map((match) => match[1]);
                if (methods.length === 0) continue;
                const segments = [...name.matchAll(/\[([^\]]+)\]/g)].map((match) => match[1].replace(/^\.\.\./, ""));
                // Account deletion, the adviser's own team management and sign-out act on the caller only;
                // they are covered by their own tests and would end this test's session user.
                if (/api\/auth\/(account|logout)\/|api\/advisors\/|api\/advisor\/accept\//.test(name)) {
                    skipped.push(name);
                    continue;
                }
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                let routeModule: any;
                try {
                    routeModule = await import(path);
                } catch {
                    skipped.push(name);
                    continue;
                }
                for (const method of methods) {
                    for (const id of segments.length > 0 ? ownerIds : [""]) {
                        const params = Promise.resolve(Object.fromEntries(segments.map((segment) => [segment, id])));
                        const { NextRequest } = await import("next/server");
                        const request = new NextRequest(`http://localhost/${name.replace(/^src\/app\//, "").replace(/\/route\.ts$/, "").replace(/\[[^\]]+\]/g, id)}`, {
                            method,
                            headers: { "content-type": "application/json" },
                            body: method === "DELETE" ? undefined : JSON.stringify(body),
                        });
                        calls += 1;
                        try {
                            const response = (await Promise.race([
                                routeModule[method](request, { params }),
                                new Promise((resolve) => setTimeout(resolve, 4000)),
                            ])) as Response | undefined;
                            if (segments.length > 0) statuses.set(`${method} ${name} ${id}`, response?.status ?? 0);
                        } catch {
                            // A route that throws has not written for the owner either; the snapshot below decides.
                        }
                    }
                }
            }
            assert.ok(calls > 100, `only ${calls} calls`);
            // No call that addressed one of the client's ids succeeded.
            for (const [key, status] of statuses) assert.ok(status >= 400, `${key} answered ${status}`);
            // Where the id exists in the route's own collection, the answer is "not found", as for any stranger.
            const expectNotFound: Array<[string, string]> = [
                ["PUT src/app/api/invoices/[id]/route.ts", "o1-inv-sent"],
                ["PUT src/app/api/invoices/[id]/route.ts", "o1-inv-draft"],
                ["DELETE src/app/api/invoices/[id]/route.ts", "o1-inv-draft"],
                ["POST src/app/api/invoices/[id]/share/route.ts", "o1-inv-sent"],
                ["POST src/app/api/invoices/[id]/dunning/route.ts", "o1-inv-sent"],
                ["PUT src/app/api/clients/[id]/route.ts", "o1-client-a"],
                ["DELETE src/app/api/clients/[id]/route.ts", "o1-client-a"],
                ["PUT src/app/api/expenses/[id]/route.ts", "o1-exp-pdf"],
                ["DELETE src/app/api/expenses/[id]/route.ts", "o1-exp-pdf"],
                ["POST src/app/api/expenses/[id]/receipt/route.ts", "o1-exp-pdf"],
                ["PUT src/app/api/offers/[id]/route.ts", "o1-offer"],
                ["DELETE src/app/api/offers/[id]/route.ts", "o1-offer"],
                ["POST src/app/api/offers/[id]/convert/route.ts", "o1-offer"],
                ["PATCH src/app/api/inbox/[id]/route.ts", ownerSeed.inboxId],
                ["DELETE src/app/api/inbox/[id]/route.ts", ownerSeed.inboxId],
                ["POST src/app/api/inbox/[id]/expense/route.ts", ownerSeed.inboxId],
                ["POST src/app/api/inbox/[id]/validate/route.ts", ownerSeed.inboxId],
                ["DELETE src/app/api/mcp/tokens/[id]/route.ts", "o1-token"],
            ];
            for (const [route, id] of expectNotFound) assert.equal(statuses.get(`${route} ${id}`), 404, `${route} with ${id}`);
            assert.deepEqual([await snapshot(OWNER), await snapshot(OTHER_OWNER)], before, "the client accounts must be unchanged");
            assert.ok(skipped.length < 25, `skipped too many routes: ${skipped.join(", ")}`);
        });
    });

    describe("account deletion", () => {
        it("removes the adviser team with the account", async () => {
            const { eraseAccountData } = await import("../src/lib/server/accountDeletion");
            const user = "leaving-owner";
            await create("user_company", "leaving-company", { userId: user, name: "Geht" });
            const adviser = await activeAdviser(user, "kanzlei-geht@example.test");
            await access.requireAdvisorAccess(deps(), adviser, user, T0);
            const teamId = directory.memberships.find((m) => m.userId === user && m.roles.includes("owner"))!.teamId;

            const deletedTeams: string[] = [];
            await eraseAccountData(
                {
                    databases,
                    storage: { listFiles: async () => ({ files: [] }), deleteFile: async () => ({}) } as never,
                    users: { get: async () => ({}), delete: async () => ({}) } as never,
                    teams: {
                        delete: async (id: string) => {
                            deletedTeams.push(id);
                            directory.memberships = directory.memberships.filter((m) => m.teamId !== id);
                            return {};
                        },
                    } as never,
                },
                user,
            );
            assert.deepEqual(deletedTeams, [teamId]);
            assert.equal((await databases.listDocuments(DB, access.ADVISOR_COLLECTION, [])).documents.some((doc: { userId: string }) => doc.userId === user), false);
            assert.deepEqual(await rejected(() => access.requireAdvisorAccess(deps(), adviser, user, T0)), { code: "not_found", status: 404 });
        });
    });
});
