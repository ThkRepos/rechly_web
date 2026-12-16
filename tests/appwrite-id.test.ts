import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { mkdtempSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { NextRequest } from "next/server";
import { ID } from "node-appwrite";

// Route handlers run against the local desktop database (no cookies needed).
process.env.RECHLY_DESKTOP = "1";
process.env.RECHLY_DATA_DIR = mkdtempSync(join(tmpdir(), "rechly-ids-"));
process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT ??= "http://127.0.0.1/desktop";
process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID ??= "desktop-local";

const helper = import("../src/lib/server/appwriteId");

/** Values that must never reach a backend call as an id. */
const BAD_IDS = [
    "../../clients/documents/x",
    "..",
    "a/b",
    "a?b",
    "a%2Fb",
    "a#b",
    "a\\b",
    "a b",
    "abc\n",
    ".hidden",
    "-abc",
    "_abc",
    "x".repeat(37),
    randomUUID() + "0",
];

/** Ids as Appwrite and the desktop compatibility layer produce them. */
const GOOD_IDS = [
    ID.unique(),
    randomUUID(),
    createHash("sha256").update("record").digest("hex").slice(0, 36),
    "desktop-local-user",
    "a",
    "A1.b_c-d",
];

type Call = { method: string; args: unknown[] };

/** A backend stand-in that records every call. Unanswered calls fail like a missing document. */
function recorder(answers: Record<string, (...args: never[]) => unknown> = {}) {
    const calls: Call[] = [];
    const backend = new Proxy(
        {},
        {
            get: (_target, method) => {
                if (typeof method !== "string" || method === "then") return undefined;
                return async (...args: unknown[]) => {
                    calls.push({ method, args });
                    const answer = answers[method] as ((...a: unknown[]) => unknown) | undefined;
                    if (answer) return answer(...args);
                    throw Object.assign(new Error("Document not found"), { code: 404 });
                };
            },
        },
    );
    return { backend: backend as never, calls };
}

const usesId = (calls: Call[], id: string) => calls.some((call) => call.args.includes(id));

describe("isAppwriteId", () => {
    it("rejects path segments, separators, encodings and over-long values", async () => {
        const { isAppwriteId } = await helper;
        for (const bad of [...BAD_IDS, "", " "]) assert.equal(isAppwriteId(bad), false, JSON.stringify(bad));
    });

    it("rejects values that are not strings", async () => {
        const { isAppwriteId } = await helper;
        for (const bad of [undefined, null, 42, {}, ["abc"], true]) assert.equal(isAppwriteId(bad), false, String(bad));
    });

    it("accepts Appwrite ids and the desktop layer's UUIDs", async () => {
        const { isAppwriteId } = await helper;
        for (const good of [...GOOD_IDS, "x".repeat(36)]) assert.equal(isAppwriteId(good), true, good);
        assert.equal(randomUUID().length, 36);
    });
});

describe("server helpers turn malformed ids away before the backend", () => {
    it("TermineStore.own", async () => {
        const { TermineStore, TermineError, T } = await import("../src/lib/termine/store");
        for (const bad of BAD_IDS) {
            const { backend, calls } = recorder();
            await assert.rejects(new TermineStore(backend, "user-a").own(T.SERVICES, bad), (error) => {
                assert.ok(error instanceof TermineError);
                assert.equal(error.status, 404);
                return true;
            });
            assert.equal(calls.length, 0, JSON.stringify(bad));
        }
        for (const good of GOOD_IDS) {
            const { backend, calls } = recorder({ getDocument: () => ({ $id: good, userId: "user-a" }) });
            assert.equal((await new TermineStore(backend, "user-a").own(T.SERVICES, good)).$id, good);
            assert.equal(calls[0].args[2], good);
        }
    });

    it("Termine customer lookup", async () => {
        const { findOrCreateCustomer } = await import("../src/lib/termine/customers");
        for (const bad of BAD_IDS) {
            const { backend, calls } = recorder({
                listDocuments: () => ({ documents: [{ $id: "known", userId: "user-a" }] }),
            });
            const found = await findOrCreateCustomer(backend, "user-a", { customerId: bad, name: "A", email: "a@example.com" });
            assert.equal(found.id, "known");
            assert.equal(calls.some((call) => call.method === "getDocument"), false, JSON.stringify(bad));
        }
        const { backend, calls } = recorder({ getDocument: () => ({ $id: "cust-1", userId: "user-a" }) });
        assert.deepEqual(await findOrCreateCustomer(backend, "user-a", { customerId: "cust-1", name: "A", email: "a@example.com" }), {
            id: "cust-1",
            created: false,
        });
        assert.equal(calls[0].args[2], "cust-1");
    });

    it("WorkspaceStore own, find, put and remove", async () => {
        const { WorkspaceStore } = await import("../src/lib/workspace/store");
        const { WorkspaceError } = await import("../src/lib/workspace/repository");
        const notFound = (error: unknown) => {
            assert.ok(error instanceof WorkspaceError);
            assert.equal(error.status, 404);
            return true;
        };
        for (const bad of BAD_IDS) {
            const { backend, calls } = recorder();
            const store = new WorkspaceStore(backend, "user-a");
            await assert.rejects(store.own("expenses", bad), notFound);
            assert.equal(await store.find("timers", bad), undefined);
            await assert.rejects(store.put("calendar", { id: bad }, true), notFound);
            await assert.rejects(store.put("calendar", { id: bad }, false), notFound);
            await assert.rejects(store.remove(bad), notFound);
            assert.equal(calls.length, 0, JSON.stringify(bad));
        }
        for (const good of GOOD_IDS) {
            const row = { $id: good, userId: "user-a", kind: "timers", payload: JSON.stringify({ id: good }) };
            const { backend, calls } = recorder({ getDocument: () => row, updateDocument: () => row, deleteDocument: () => ({}) });
            const store = new WorkspaceStore(backend, "user-a");
            assert.deepEqual(await store.find("timers", good), { id: good });
            await store.put("timers", { id: good }, true);
            await store.remove(good);
            assert.deepEqual(calls.map((call) => call.args[2]), [good, good, good]);
        }
    });

    it("MCP token revocation and OAuth client lookup", async () => {
        const { revokeToken, getClient, MCP_CLIENTS } = await import("../src/lib/mcp/store");
        for (const bad of BAD_IDS) {
            const { backend, calls } = recorder();
            assert.equal(await revokeToken(backend, "user-a", bad), false);
            assert.equal(await getClient(backend, bad), null);
            assert.equal(calls.length, 0, JSON.stringify(bad));
        }
        for (const good of GOOD_IDS) {
            const { backend, calls } = recorder({
                getDocument: (_db: string, collection: string) =>
                    collection === MCP_CLIENTS
                        ? { $id: good, clientName: "App", redirectUris: "[\"https://app.example/cb\"]" }
                        : { $id: good, userId: "user-a", revoked: true, kind: "personal" },
            });
            assert.equal(await revokeToken(backend, "user-a", good), true);
            assert.equal((await getClient(backend, good))?.clientId, good);
            assert.deepEqual(calls.map((call) => call.args[2]), [good, good]);
        }
    });

    it("MCP invoice tools", async () => {
        const { findInvoiceDoc } = await import("../src/lib/mcp/queries");
        const { setInvoiceStatus, McpWriteError } = await import("../src/lib/mcp/writes");
        for (const bad of BAD_IDS) {
            const lookup = recorder({ listDocuments: () => ({ documents: [] }) });
            assert.equal(await findInvoiceDoc(lookup.backend, "user-a", bad), null);
            // Surrounding whitespace is trimmed first; what is left is looked up as an id only if it is one.
            const looked = lookup.calls.filter((call) => call.method === "getDocument").map((call) => call.args[2]);
            assert.deepEqual(looked, /^[A-Za-z0-9]{1,36}$/.test(bad.trim()) ? [bad.trim()] : [], JSON.stringify(bad));

            // Status changes also take the invoice number, so the value is looked up
            // the same way: as an id only when well-formed, never written.
            const write = recorder({ listDocuments: () => ({ documents: [] }) });
            await assert.rejects(setInvoiceStatus(write.backend, "user-a", bad, "sent", true), McpWriteError);
            assert.deepEqual(write.calls.filter((call) => call.method === "getDocument").map((call) => call.args[2]), looked, JSON.stringify(bad));
            assert.ok(!write.calls.some((call) => call.method === "updateDocument"), JSON.stringify(bad));
        }
        // An invoice number is not an id, but is still found by its number.
        const byNumber = recorder({ listDocuments: () => ({ documents: [{ $id: "inv-1", userId: "user-a" }] }) });
        assert.equal((await findInvoiceDoc(byNumber.backend, "user-a", "RE 2026/0001"))?.$id, "inv-1");
        assert.deepEqual(byNumber.calls.map((call) => call.method), ["listDocuments"]);

        const byId = recorder({ getDocument: () => ({ $id: "inv-1", userId: "user-a", status: "draft", totalGross: 10 }) });
        assert.equal((await findInvoiceDoc(byId.backend, "user-a", "inv-1"))?.$id, "inv-1");
        assert.equal((await setInvoiceStatus(byId.backend, "user-a", "inv-1", "sent", false)).applied, false);
        // The preview also reads the owner's company and invoices for the § 19 warning; those calls carry no id.
        assert.deepEqual(byId.calls.filter((call) => call.method === "getDocument").map((call) => call.args[2]), ["inv-1", "inv-1"]);
    });

    it("invoice and offer PDFs", async () => {
        const { generateInvoicePdf, InvoicePdfError } = await import("../src/lib/server/invoicePdf");
        const { generateOfferPdf, OfferPdfError } = await import("../src/lib/server/offerPdf");
        for (const bad of BAD_IDS) {
            const { backend, calls } = recorder();
            await assert.rejects(generateInvoicePdf(backend, "user-a", bad), (error) => error instanceof InvoicePdfError && error.status === 404);
            await assert.rejects(generateOfferPdf(backend, "user-a", bad), (error) => error instanceof OfferPdfError && error.status === 404);
            assert.equal(calls.length, 0, JSON.stringify(bad));
        }
        const { backend, calls } = recorder();
        await assert.rejects(generateInvoicePdf(backend, "user-a", "inv-1"), InvoicePdfError);
        await assert.rejects(generateOfferPdf(backend, "user-a", "off-1"), OfferPdfError);
        assert.deepEqual(calls.map((call) => call.args[2]), ["inv-1", "off-1"]);
    });

    it("stored client references on invoices and offers", async () => {
        const { generateInvoicePdf } = await import("../src/lib/server/invoicePdf");
        const { generateOfferPdf } = await import("../src/lib/server/offerPdf");
        for (const bad of BAD_IDS) {
            const { backend, calls } = recorder({
                getDocument: (_db: string, collection: string, id: string) => ({ $id: id, userId: "user-a", clientId: bad, collection }),
                listDocuments: () => ({ documents: [] }),
            });
            await generateInvoicePdf(backend, "user-a", "inv-1").catch(() => undefined);
            await generateOfferPdf(backend, "user-a", "off-1").catch(() => undefined);
            assert.equal(usesId(calls, bad), false, JSON.stringify(bad));
            assert.equal(calls.filter((call) => call.method === "getDocument").length, 2);
        }
    });

    it("invoice source, identifier defaults and client update", async () => {
        const { resolveInvoiceSource, InvoiceWriteError } = await import("../src/lib/server/invoiceWrite");
        const { invoiceIdentifierDefaults } = await import("../src/lib/server/invoiceIdentifiers");
        const { updateClientRecord, ClientUpdateError } = await import("../src/lib/server/clientWrite");
        for (const bad of BAD_IDS) {
            const { backend, calls } = recorder();
            await assert.rejects(
                resolveInvoiceSource(backend, "user-a", { client_id: bad, items: [] } as never),
                (error) => error instanceof InvoiceWriteError && error.status === 404,
            );
            assert.equal(await invoiceIdentifierDefaults(backend, "user-a", bad), null);
            await assert.rejects(
                updateClientRecord(backend, "user-a", bad, {}),
                (error) => error instanceof ClientUpdateError && error.status === 404,
            );
            assert.equal(calls.length, 0, JSON.stringify(bad));
        }
        const { backend, calls } = recorder({
            getDocument: (_db: string, _collection: string, id: string) => ({ $id: id, userId: "user-a" }),
            listDocuments: () => ({ documents: [] }),
        });
        assert.deepEqual(await invoiceIdentifierDefaults(backend, "user-a", "client-1"), {});
        assert.equal(calls[0].args[2], "client-1");
    });

    it("inbox items, adviser access and receipts", async () => {
        const inbox = await import("../src/lib/server/inbox");
        const { requireAdvisorAccess, revokeAdvisor, approveRequest, setAccessUntil, acceptInvitation, invitationInfo, AdvisorError } = await import("../src/lib/server/advisorAccess");
        const { loadReceipt, PackageError } = await import("../src/lib/server/advisorPackage");
        const inboxNotFound = (error: unknown) => error instanceof inbox.InboxError && error.status === 404;
        const advisorStatus = (status: number) => (error: unknown) => error instanceof AdvisorError && error.status === status;
        const now = new Date("2026-12-01T00:00:00.000Z");
        for (const bad of BAD_IDS) {
            const { backend, calls } = recorder();
            const both = { databases: backend, storage: backend } as never;
            const deps = { databases: backend, accounts: backend, mailer: backend, siteUrl: "https://example.org" } as never;

            await assert.rejects(inbox.getInboxItem(backend, "user-a", bad), inboxNotFound);
            await assert.rejects(inbox.downloadOriginal(both, "user-a", bad), inboxNotFound);
            await assert.rejects(inbox.createExpenseFromInbox(backend, "user-a", bad), inboxNotFound);
            await assert.rejects(inbox.deleteInboxItem(both, "user-a", bad, "2026-12-01"), inboxNotFound);

            await assert.rejects(requireAdvisorAccess(deps, "adviser-1", bad, now), advisorStatus(404));
            await assert.rejects(requireAdvisorAccess(deps, bad, "owner-1", now), advisorStatus(404));
            await assert.rejects(revokeAdvisor(deps, "owner-1", bad), advisorStatus(404));
            await assert.rejects(approveRequest(deps, "owner-1", bad, null, now), advisorStatus(404));
            await assert.rejects(setAccessUntil(deps, "owner-1", bad, null, now), advisorStatus(404));
            // Invitation tokens have their own format; anything else is refused before a lookup.
            await assert.rejects(acceptInvitation(deps, { token: bad, acceptTerms: true }, null, now), advisorStatus(400));
            await assert.rejects(invitationInfo(deps, bad, null, now), advisorStatus(400));

            await assert.rejects(loadReceipt(both, "user-a", { userId: "user-a", receiptFileId: bad }), PackageError);
            assert.equal(calls.length, 0, JSON.stringify(bad));
        }

        // A file reference stored on an archived document is checked before the file is read.
        for (const bad of BAD_IDS) {
            const { backend, calls } = recorder({
                getDocument: (_db: string, _collection: string, id: string) => ({ $id: id, userId: "user-a", fileId: bad }),
            });
            await assert.rejects(inbox.downloadOriginal({ databases: backend, storage: backend } as never, "user-a", "doc-1"), inbox.InboxError);
            assert.equal(usesId(calls, bad), false, JSON.stringify(bad));
            assert.deepEqual(calls.map((call) => call.method), ["getDocument"]);
        }
    });
});

describe("route handlers turn malformed ids away before the backend", () => {
    const routesRoot = join(process.cwd(), "src/app/api");
    // Tokens and slugs are checked against their own formats; every other route parameter names a record.
    const notIds = new Set(["token", "slug"]);
    const idRoutes = (readdirSync(routesRoot, { recursive: true }) as string[])
        .map((file) => file.split("\\").join("/"))
        .filter((file) => file.endsWith("/route.ts"))
        .map((file) => ({ file, names: [...file.matchAll(/\[([^\]]+)\]/g)].map((match) => match[1]).filter((name) => !notIds.has(name)) }))
        .filter((route) => route.names.length > 0)
        .sort((a, b) => a.file.localeCompare(b.file));

    /** Counts every call that reaches the desktop database or file storage. */
    async function watchBackend() {
        const { getDesktopClients } = await import("../src/lib/desktop/appwrite-compat");
        const clients = getDesktopClients() as unknown as Record<string, Record<string, unknown>>;
        const calls: Call[] = [];
        const restore: Array<() => void> = [];
        for (const name of ["databases", "storage"]) {
            const client = clients[name];
            for (const method of Object.getOwnPropertyNames(Object.getPrototypeOf(client))) {
                const original = client[method];
                if (method === "constructor" || typeof original !== "function") continue;
                client[method] = function (this: unknown, ...args: unknown[]) {
                    calls.push({ method: `${name}.${method}`, args });
                    return (original as (...a: unknown[]) => unknown).apply(this, args);
                };
                restore.push(() => {
                    delete client[method];
                });
            }
        }
        return { calls, clients, stop: () => restore.forEach((undo) => undo()) };
    }

    const request = (method: string, body?: unknown) =>
        new NextRequest("http://localhost/api/resource", {
            method,
            ...(method === "GET" || method === "DELETE"
                ? {}
                : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body ?? {}) }),
        });

    type Handler = (request: NextRequest, context: { params: Promise<Record<string, string>> }) => Promise<Response>;
    const handlersOf = async (file: string) => {
        const routeModule = (await import(pathToFileURL(join(routesRoot, file)).href)) as Record<string, Handler | undefined>;
        return (["GET", "POST", "PUT", "PATCH", "DELETE"] as const).flatMap((method) =>
            routeModule[method] ? [{ method, handler: routeModule[method]! }] : [],
        );
    };

    it("finds the id routes", () => {
        assert.ok(idRoutes.length >= 20, String(idRoutes.length));
        const files = idRoutes.map((route) => route.file);
        for (const expected of ["expenses/[id]/route.ts", "invoices/[id]/route.ts", "termine/appointments/[id]/route.ts"]) {
            assert.ok(files.includes(expected), expected);
        }
    });

    for (const { file, names } of idRoutes) {
        it(`${file} answers 404 without a backend call`, async () => {
            const handlers = await handlersOf(file);
            assert.ok(handlers.length > 0);
            const watch = await watchBackend();
            try {
                for (const { method, handler } of handlers) {
                    for (const bad of BAD_IDS) {
                        const params = Object.fromEntries(names.map((name) => [name, bad]));
                        const response = await handler(request(method), { params: Promise.resolve(params) });
                        assert.equal(response.status, 404, `${method} ${JSON.stringify(bad)}`);
                        assert.deepEqual(watch.calls.map((call) => call.method), [], `${method} ${JSON.stringify(bad)}`);
                    }
                }
            } finally {
                watch.stop();
            }
        });
    }

    it("a transaction is not matched to a malformed invoice id", async () => {
        const { POST } = await import("../src/app/api/bank-transactions/[id]/match/route");
        const watch = await watchBackend();
        try {
            for (const bad of BAD_IDS) {
                const response = await POST(request("POST", { invoiceId: bad }), { params: Promise.resolve({ id: ID.unique() }) });
                assert.equal(response.status, 404, JSON.stringify(bad));
            }
            // Only the desktop session lookup (it reads the user's settings) may have run.
            assert.deepEqual(watch.calls.map((call) => call.method).filter((method) => method !== "databases.getSetting"), []);
        } finally {
            watch.stop();
        }
    });

    it("offers and recurring templates do not store a malformed client id", async () => {
        const offers = await import("../src/app/api/offers/route");
        const recurring = await import("../src/app/api/recurring/route");
        const item = { description: "Beratung", quantity: 1, price: 100, tax_rate_percent: 19 };
        const watch = await watchBackend();
        try {
            for (const bad of BAD_IDS) {
                for (const { POST } of [offers, recurring]) {
                    const response = await POST(request("POST", { client_id: bad, template_name: "Monat", items: [item] }));
                    assert.equal(response.status, 400, JSON.stringify(bad));
                }
            }
            assert.deepEqual(watch.calls.filter((call) => call.method === "databases.createDocument"), []);
        } finally {
            watch.stop();
        }
    });

    it("ordinary ids still reach their documents", async () => {
        const products = await import("../src/app/api/products/route");
        const product = await import("../src/app/api/products/[id]/route");
        const expense = await import("../src/app/api/expenses/[id]/route");
        const { isAppwriteId } = await helper;

        const created = await (await products.POST(request("POST", { name: "Beratung", price: 80, tax_rate_percent: 19 }))).json();
        assert.equal(isAppwriteId(created.id), true, created.id);
        const context = () => ({ params: Promise.resolve({ id: created.id as string }) });
        assert.equal((await product.GET(request("GET"), context())).status, 200);
        assert.equal((await product.PUT(request("PUT", { name: "Beratung", price: 90, tax_rate_percent: 19 }), context())).status, 200);
        assert.equal((await product.DELETE(request("DELETE"), context())).status, 200);
        assert.notEqual((await product.GET(request("GET"), context())).status, 200);

        // The desktop layer names new documents with randomUUID().
        const { getDesktopClients } = await import("../src/lib/desktop/appwrite-compat");
        const { databases, account } = getDesktopClients() as never as {
            databases: { createDocument: (...args: unknown[]) => Promise<{ $id: string }> };
            account: { get: () => Promise<{ $id: string }> };
        };
        const stored = await databases.createDocument("rechly-db", "expenses", "unique()", {
            userId: (await account.get()).$id,
            date: "2026-12-01",
            vendorName: "Bahn",
            amountGross: 11.9,
        });
        assert.match(stored.$id, /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
        const uuid = () => ({ params: Promise.resolve({ id: stored.$id }) });
        const read = await expense.GET(request("GET"), uuid());
        assert.equal(read.status, 200);
        assert.equal((await read.json()).vendor_name, "Bahn");
        assert.equal((await expense.PUT(request("PUT", { vendor_name: "DB" }), uuid())).status, 200);
        assert.equal((await expense.DELETE(request("DELETE"), uuid())).status, 200);
    });
});
