import { before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NextRequest } from "next/server";
import type { Databases } from "node-appwrite";

// The routes run against the local desktop database (no cookies needed). Its session
// user is fixed, so records of a second account are written straight into the database.
process.env.RECHLY_DESKTOP = "1";
process.env.RECHLY_DATA_DIR = mkdtempSync(join(tmpdir(), "rechly-client-ref-"));
process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT ??= "http://127.0.0.1/desktop";
process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID ??= "desktop-local";

const DB = "rechly-db";
const OTHER_USER = "other-account";
const OWN_CLIENT = "ref-own-client";
const FOREIGN_CLIENT = "ref-foreign-client";
const FOREIGN_NAME = "Fremdkunde GmbH";
const FOREIGN_STREET = "Nachbarweg 9";

let db: Databases;
let userId: string;

before(async () => {
    const { getDesktopClients } = await import("../src/lib/desktop/appwrite-compat");
    db = getDesktopClients().databases as never as Databases;
    userId = (await getDesktopClients().account.get()).$id;
    await db.createDocument(DB, "clients", OWN_CLIENT, {
        userId, name: "Eigener Kunde", addressLine1: "Hauptstraße 1", postalCode: "10115", city: "Berlin", country: "DE",
    });
    await db.createDocument(DB, "clients", FOREIGN_CLIENT, {
        userId: OTHER_USER, name: FOREIGN_NAME, addressLine1: FOREIGN_STREET, postalCode: "20095", city: "Hamburg", country: "DE",
        email: "kontakt@example.invalid",
    });
});

const jsonRequest = (url: string, body: unknown) =>
    new NextRequest(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
    });

const count = async (collection: string) => (await db.listDocuments(DB, collection, [])).total;

const items = [{ description: "Beratung", quantity: 1, price: 100, tax_rate_percent: 19 }];

describe("findOwnedClient", () => {
    const fake = (rows: Array<{ $id: string; userId: string }>, failure?: Error) =>
        ({
            async getDocument(_db: string, _collection: string, id: string) {
                if (failure) throw failure;
                const row = rows.find((r) => r.$id === id);
                if (!row) throw Object.assign(new Error("Document not found"), { code: 404 });
                return row;
            },
        }) as never as Databases;
    const rows = [
        { $id: "cli-a", userId: "user-a" },
        { $id: "cli-b", userId: "user-b" },
    ];

    it("returns the client of the given owner", async () => {
        const { findOwnedClient } = await import("../src/lib/server/clientOwnership");
        assert.equal((await findOwnedClient(fake(rows), "user-a", "cli-a"))?.$id, "cli-a");
    });

    it("returns null for another owner's client, an unknown id and a value that is no id", async () => {
        const { findOwnedClient } = await import("../src/lib/server/clientOwnership");
        assert.equal(await findOwnedClient(fake(rows), "user-a", "cli-b"), null);
        assert.equal(await findOwnedClient(fake(rows), "user-a", "cli-none"), null);
        for (const value of ["", undefined, null, 42, { $id: "cli-a" }]) {
            assert.equal(await findOwnedClient(fake(rows), "user-a", value), null, String(value));
        }
    });

    it("does not report a backend failure as a missing client", async () => {
        const { findOwnedClient } = await import("../src/lib/server/clientOwnership");
        const failure = Object.assign(new Error("Server Error"), { code: 500 });
        await assert.rejects(findOwnedClient(fake(rows, failure), "user-a", "cli-a"), /Server Error/);
    });
});

describe("POST /api/offers checks the client reference", () => {
    const post = async (clientId: unknown) => {
        const { POST } = await import("../src/app/api/offers/route");
        return POST(jsonRequest("http://localhost/api/offers", {
            client_id: clientId, offer_number: "AN-1", issue_date: "2026-12-01", items,
        }));
    };

    it("answers 404 for another account's client and stores nothing", async () => {
        const [offers, offerItems] = [await count("offers"), await count("offer_items")];
        const res = await post(FOREIGN_CLIENT);
        assert.equal(res.status, 404);
        assert.deepEqual(await res.json(), { error: "Not found" });
        assert.equal(await count("offers"), offers);
        assert.equal(await count("offer_items"), offerItems);
    });

    it("answers 404 for a client that does not exist and stores nothing", async () => {
        const offers = await count("offers");
        const res = await post("ref-no-such-client");
        assert.equal(res.status, 404);
        assert.equal(await count("offers"), offers);
    });

    it("stores an offer for the user's own client", async () => {
        const res = await post(OWN_CLIENT);
        assert.equal(res.status, 200);
        const { id } = await res.json();
        const stored = await db.getDocument(DB, "offers", id);
        assert.equal(stored.clientId, OWN_CLIENT);
        assert.equal(stored.userId, userId);
    });
});

describe("POST /api/recurring checks the client reference", () => {
    const post = async (clientId: unknown) => {
        const { POST } = await import("../src/app/api/recurring/route");
        return POST(jsonRequest("http://localhost/api/recurring", {
            client_id: clientId, template_name: "Wartung", interval: "monthly", next_due_date: "2027-01-01", items,
        }));
    };

    it("answers 404 for another account's client and stores nothing", async () => {
        const [templates, templateItems] = [await count("recurring_invoices"), await count("recurring_invoice_items")];
        const res = await post(FOREIGN_CLIENT);
        assert.equal(res.status, 404);
        assert.deepEqual(await res.json(), { error: "Not found" });
        assert.equal(await count("recurring_invoices"), templates);
        assert.equal(await count("recurring_invoice_items"), templateItems);
    });

    it("answers 404 for a client that does not exist and stores nothing", async () => {
        const templates = await count("recurring_invoices");
        const res = await post("ref-no-such-client");
        assert.equal(res.status, 404);
        assert.equal(await count("recurring_invoices"), templates);
    });

    it("stores a template for the user's own client", async () => {
        const res = await post(OWN_CLIENT);
        assert.equal(res.status, 200);
        const { id } = await res.json();
        const stored = await db.getDocument(DB, "recurring_invoices", id);
        assert.equal(stored.clientId, OWN_CLIENT);
        assert.equal(stored.userId, userId);
    });
});

// Records that already hold such a reference stay readable; the client reads as absent.
describe("existing records with another account's client", () => {
    before(async () => {
        const offer = { userId, offerNumber: "AN-7", issueDate: "2026-12-01", subtotal: 100, totalVat: 19, totalGross: 119, status: "draft" };
        await db.createDocument(DB, "offers", "ref-offer-foreign", { ...offer, clientId: FOREIGN_CLIENT });
        await db.createDocument(DB, "offers", "ref-offer-own", { ...offer, clientId: OWN_CLIENT });
        await db.createDocument(DB, "offers", "ref-offer-gone", { ...offer, clientId: "ref-no-such-client" });

        const template = { userId, templateName: "Wartung", interval: "monthly", nextDueDate: "2027-01-01", isActive: true, subtotal: 100, totalVat: 19, totalGross: 119 };
        await db.createDocument(DB, "recurring_invoices", "ref-tpl-foreign", { ...template, clientId: FOREIGN_CLIENT });
        await db.createDocument(DB, "recurring_invoices", "ref-tpl-own", { ...template, clientId: OWN_CLIENT });

        const invoice = { userId, issueDate: "2026-12-01", status: "sent", subtotal: 100, totalVat: 19, totalGross: 119 };
        await db.createDocument(DB, "invoices", "ref-inv-foreign", {
            ...invoice, invoiceNumber: "RE-1", clientId: FOREIGN_CLIENT, shareToken: "a".repeat(32),
        });
        await db.createDocument(DB, "invoices", "ref-inv-own", {
            ...invoice, invoiceNumber: "RE-2", clientId: OWN_CLIENT, shareToken: "b".repeat(32),
        });
    });

    const getOffer = async (id: string) => {
        const { GET } = await import("../src/app/api/offers/[id]/route");
        return GET(new NextRequest(`http://localhost/api/offers/${id}`), { params: Promise.resolve({ id }) });
    };
    const getTemplate = async (id: string) => {
        const { GET } = await import("../src/app/api/recurring/[id]/route");
        return GET(new NextRequest(`http://localhost/api/recurring/${id}`), { params: Promise.resolve({ id }) });
    };

    it("GET /api/offers/[id] returns the offer without that client", async () => {
        const res = await getOffer("ref-offer-foreign");
        assert.equal(res.status, 200);
        const text = await res.text();
        assert.ok(!text.includes(FOREIGN_NAME) && !text.includes(FOREIGN_STREET), text);
        const offer = JSON.parse(text);
        assert.equal(offer.offer_number, "AN-7");
        assert.equal(offer.client, undefined);
        // Same answer as for a client that no longer exists.
        const gone = await (await getOffer("ref-offer-gone")).json();
        assert.equal(gone.client, undefined);
    });

    it("GET /api/offers/[id] still returns the user's own client", async () => {
        const offer = await (await getOffer("ref-offer-own")).json();
        assert.equal(offer.client?.name, "Eigener Kunde");
    });

    it("GET /api/recurring/[id] returns the template without that client", async () => {
        const res = await getTemplate("ref-tpl-foreign");
        assert.equal(res.status, 200);
        const text = await res.text();
        assert.ok(!text.includes(FOREIGN_NAME) && !text.includes(FOREIGN_STREET), text);
        const template = JSON.parse(text);
        assert.equal(template.template_name, "Wartung");
        assert.equal(template.client, undefined);
    });

    it("GET /api/recurring/[id] still returns the user's own client", async () => {
        const template = await (await getTemplate("ref-tpl-own")).json();
        assert.equal(template.client?.name, "Eigener Kunde");
    });

    it("the public invoice page data leaves the buyer name out", async () => {
        const { getPublicInvoice } = await import("../src/lib/publicInvoice");
        const invoice = await getPublicInvoice("a".repeat(32));
        assert.equal(invoice?.invoiceNumber, "RE-1");
        assert.equal(invoice?.buyerName, undefined);
        assert.ok(!JSON.stringify(invoice).includes(FOREIGN_NAME));
    });

    it("the public invoice page data still names the owner's own client", async () => {
        const { getPublicInvoice } = await import("../src/lib/publicInvoice");
        assert.equal((await getPublicInvoice("b".repeat(32)))?.buyerName, "Eigener Kunde");
    });
});
