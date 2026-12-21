import { before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Databases } from "node-appwrite";

process.env.RECHLY_DESKTOP = "1";
process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT ??= "http://127.0.0.1/desktop";
process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID ??= "desktop-local";
process.env.MCP_FILE_SIGNING_SECRET ??= "test-signing-secret";
process.env.RECHLY_DATA_DIR = mkdtempSync(join(tmpdir(), "rechly-mcp-hardening-"));

let db: Databases;
type Result = { isError?: boolean; content: Array<{ type?: string; text?: string }> };

async function callTool(name: string, args: Record<string, unknown> = {}, userId = "user-a", scopes = ["read", "write"]): Promise<Result> {
    const { createMcpServer } = await import("../src/lib/mcp/server");
    const { Client } = await import("@modelcontextprotocol/sdk/client/index.js");
    const { InMemoryTransport } = await import("@modelcontextprotocol/sdk/inMemory.js");
    const server = createMcpServer(db, { issuer: "https://rechly.test" });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    const authInfo = {
        token: "t", clientId: "c", scopes,
        extra: { userId, email: "a@example.invalid", name: "A", tokenKind: "oauth_access", clientId: "c", isGuest: false },
    };
    const send = clientTransport.send.bind(clientTransport);
    clientTransport.send = (message, options) => send(message, { ...options, authInfo } as never);
    const client = new Client({ name: "test", version: "0.0.0" });
    await server.connect(serverTransport);
    await client.connect(clientTransport);
    try {
        return await client.callTool({ name, arguments: args }) as Result;
    } finally {
        await client.close();
        await server.close();
    }
}

const text = (result: Result) => result.content.map((part) => part.text ?? "").join("\n");
const ok = (result: Result) => {
    assert.ok(!result.isError, text(result));
    return JSON.parse(result.content[0]?.text ?? "null");
};


const ITEM = { description: "Beratung", quantity: 1, price: 100, tax_rate_percent: 19 };
const count = async (collection: string, userId = "user-a") => {
    const { Query } = await import("node-appwrite");
    return (await db.listDocuments("rechly-db", collection, [Query.equal("userId", userId), Query.limit(500)])).total;
};
const invalidFields = (result: Result) => {
    assert.equal(result.isError, true, text(result));
    const body = JSON.parse(text(result));
    assert.equal(body.status, "invalid_input");
    assert.equal(body.saved, false);
    return (body.invalid as Array<{ field: string; problem: string }>).map((entry) => entry.field);
};
const missingFields = (result: Result) => {
    const body = ok(result);
    assert.equal(body.status, "needs_input", text(result));
    assert.equal(body.saved, false);
    return (body.missing as Array<{ field: string }>).map((entry) => entry.field);
};
const confirmStatus = async (invoiceId: string, status: string) => {
    const preview = ok(await callTool("set_invoice_status", { invoice_id: invoiceId, status }));
    return ok(await callTool("set_invoice_status", {
        invoice_id: invoiceId, status, confirm: true, confirmation_code: preview.confirmation_code,
    }));
};

describe("MCP hardening: flaws found by the Claude and ChatGPT tests", () => {
    before(async () => {
        const { getDesktopClients } = await import("../src/lib/desktop/appwrite-compat");
        db = getDesktopClients().databases as unknown as Databases;
        for (const userId of ["user-a", "user-stats", "user-many"]) {
            await db.createDocument("rechly-db", "user_company", `${userId}-company`, {
                userId, name: "Musterfirma GmbH", addressLine1: "Teststraße 1", postalCode: "10115", city: "Berlin",
                country: "DE", email: "info@example.invalid", vatId: "DE123456789", bankIban: "DE89370400440532013000",
            });
            await db.createDocument("rechly-db", "clients", `c-${userId}`, {
                userId, name: "Bäckerei Sonnenschein OHG", addressLine1: "Weg 2", postalCode: "20095", city: "Hamburg", country: "DE",
            });
        }
    });

    describe("dates", () => {
        it("create_invoice refuses a date that does not exist instead of moving it", async () => {
            const before = await count("invoices");
            for (const field of ["issue_date", "due_date"]) {
                const result = await callTool("create_invoice", { client_id: "c-user-a", items: [ITEM], [field]: "2026-02-30" });
                assert.deepEqual(invalidFields(result), [field]);
                assert.match(text(result), /is not a date that exists/);
            }
            assert.equal(await count("invoices"), before);
        });

        it("list_invoices and get_stats answer an impossible month with invalid_input, not a server error", async () => {
            for (const tool of ["list_invoices", "get_stats"]) {
                const result = await callTool(tool, { from: "2026-13-45" });
                assert.deepEqual(invalidFields(result), ["from"]);
                assert.doesNotMatch(text(result), /unexpected|server error/i);
            }
            assert.deepEqual(invalidFields(await callTool("get_stats", { from: "2026-01-01", to: "2026-02-31" })), ["to"]);
        });

        it("accepts 29 February only in a leap year", async () => {
            assert.deepEqual(invalidFields(await callTool("get_stats", { from: "2027-02-29" })), ["from"]);
            ok(await callTool("get_stats", { from: "2028-02-29", to: "2028-02-29" }));
        });

        it("create_expense and update_invoice_draft refuse impossible dates the same way", async () => {
            const expenses = await count("expenses");
            assert.deepEqual(invalidFields(await callTool("create_expense", { vendor_name: "Hetzner", amount_gross: 5, date: "2026-02-30" })), ["date"]);
            assert.deepEqual(invalidFields(await callTool("create_expense", { vendor_name: "Hetzner", amount_gross: 5, date: "15.01.2026" })), ["date"]);
            assert.equal(await count("expenses"), expenses);
            const draft = ok(await callTool("create_invoice", { client_id: "c-user-a", items: [ITEM], allow_duplicate: true }));
            assert.deepEqual(invalidFields(await callTool("update_invoice_draft", { invoice_id: draft.id, due_date: "2026-06-31" })), ["due_date"]);
            assert.equal(ok(await callTool("get_invoice", { invoice_id: draft.id })).due_date, draft.due_date);
        });

        it("warns about a due date before the invoice date and about a future invoice date", async () => {
            const early = ok(await callTool("create_invoice", {
                client_id: "c-user-a", items: [{ ...ITEM, description: "Früh fällig" }], issue_date: "2026-12-10", due_date: "2026-12-01",
            }));
            assert.equal(early.status, "draft");
            assert.match(early.warnings.join(" "), /Fälligkeitsdatum 2026-12-01 liegt vor dem Rechnungsdatum 2026-12-10/);
            const future = ok(await callTool("create_invoice", {
                client_id: "c-user-a", items: [{ ...ITEM, description: "Zukunft" }], issue_date: "2099-01-01",
            }));
            assert.match(future.warnings.join(" "), /Rechnungsdatum 2099-01-01 liegt in der Zukunft/);
            const normal = ok(await callTool("create_invoice", { client_id: "c-user-a", items: [{ ...ITEM, description: "Normal" }] }));
            assert.deepEqual(normal.warnings ?? [], []);
        });

        it("update_invoice_draft warns when the new due date is before the invoice date", async () => {
            const draft = ok(await callTool("create_invoice", {
                client_id: "c-user-a", items: [{ ...ITEM, description: "Datum ändern" }], issue_date: "2026-12-10",
            }));
            const updated = ok(await callTool("update_invoice_draft", { invoice_id: draft.id, due_date: "2026-12-01" }));
            assert.match(updated.warnings.join(" "), /liegt vor dem Rechnungsdatum/);
        });
    });

    describe("safe repeats", () => {
        const CLIENT = { name: "Lumen Atelier", address_line1: "Domstraße 1", postal_code: "50667", city: "Köln" };

        it("create_client: the same call twice makes one client, allow_duplicate makes a second", async () => {
            const before = await count("clients");
            const first = ok(await callTool("create_client", CLIENT));
            assert.ok(first.id);
            assert.equal(first.repeated, undefined);
            const again = ok(await callTool("create_client", CLIENT));
            assert.equal(again.id, first.id);
            assert.equal(again.repeated, true);
            assert.equal(await count("clients"), before + 1);
            const forced = ok(await callTool("create_client", { ...CLIENT, allow_duplicate: true }));
            assert.notEqual(forced.id, first.id);
            assert.equal(await count("clients"), before + 2);
        });

        it("create_client asks before a second client with the same name and postal code", async () => {
            const before = await count("clients");
            const result = await callTool("create_client", { ...CLIENT, email: "atelier@example.invalid" });
            assert.deepEqual(missingFields(result), ["allow_duplicate"]);
            assert.match(text(result), /Lumen Atelier/);
            assert.equal(await count("clients"), before);
        });

        it("create_client creates a namesake at another address, with a warning", async () => {
            const other = ok(await callTool("create_client", { ...CLIENT, address_line1: "Hauptstraße 5", postal_code: "10115", city: "Berlin" }));
            assert.ok(other.id);
            assert.match(other.warnings.join(" "), /Lumen Atelier/);
        });

        it("create_product: the same call twice makes one product", async () => {
            const before = await count("products");
            const first = ok(await callTool("create_product", { name: "Workshop", price: 500 }));
            const again = ok(await callTool("create_product", { name: "Workshop", price: 500 }));
            assert.equal(again.id, first.id);
            assert.equal(again.repeated, true);
            assert.equal(await count("products"), before + 1);
            const other = ok(await callTool("create_product", { name: "Workshop", price: 600 }));
            assert.notEqual(other.id, first.id);
            const forced = ok(await callTool("create_product", { name: "Workshop", price: 500, allow_duplicate: true }));
            assert.notEqual(forced.id, first.id);
            assert.equal(await count("products"), before + 3);
        });

        it("create_expense: the same call twice makes one expense", async () => {
            const before = await count("expenses");
            const args = { vendor_name: "Hetzner", amount_gross: 119, date: "2026-12-01" };
            const first = ok(await callTool("create_expense", args));
            const again = ok(await callTool("create_expense", args));
            assert.equal(again.id, first.id);
            assert.equal(again.repeated, true);
            assert.equal(await count("expenses"), before + 1);
            const forced = ok(await callTool("create_expense", { ...args, allow_duplicate: true }));
            assert.notEqual(forced.id, first.id);
            assert.equal(await count("expenses"), before + 2);
        });

        it("a repeat of another user never returns this user's record", async () => {
            const mine = ok(await callTool("create_product", { name: "Nur meins", price: 10 }));
            const theirs = ok(await callTool("create_product", { name: "Nur meins", price: 10 }, "user-stats"));
            assert.notEqual(theirs.id, mine.id);
            assert.equal(theirs.repeated, undefined);
        });
    });

    describe("create_expense", () => {
        it("refuses an amount of 0", async () => {
            const before = await count("expenses");
            assert.deepEqual(invalidFields(await callTool("create_expense", { vendor_name: "Null", amount_gross: 0 })), ["amount_gross"]);
            assert.equal(await count("expenses"), before);
        });

        it("warns about a date in the future", async () => {
            const expense = ok(await callTool("create_expense", { vendor_name: "Zukunft", amount_gross: 5, date: "2099-01-01" }));
            assert.match(expense.warnings.join(" "), /liegt in der Zukunft/);
        });
    });

    describe("update_invoice_draft", () => {
        it("adds a line from description and price alone and says what it assumed", async () => {
            const draft = ok(await callTool("create_invoice", { client_id: "c-user-a", items: [{ ...ITEM, description: "Grundlage" }] }));
            const updated = ok(await callTool("update_invoice_draft", { invoice_id: draft.id, add_items: [{ description: "Anfahrt", price: 50 }] }));
            assert.equal(updated.lines, 2);
            assert.equal(updated.total_gross, 178.5);
            assert.match(updated.assumptions.join(" "), /Menge 1/);
            assert.match(updated.assumptions.join(" "), /Umsatzsteuer 19 %/);
        });

        it("asks for the price of a new line instead of failing", async () => {
            const draft = ok(await callTool("create_invoice", { client_id: "c-user-a", items: [{ ...ITEM, description: "Ohne Preis" }] }));
            const result = await callTool("update_invoice_draft", { invoice_id: draft.id, add_items: [{ description: "Anfahrt" }] });
            assert.deepEqual(missingFields(result), ["add_items[0].price"]);
            assert.equal(ok(await callTool("get_invoice", { invoice_id: draft.id })).items.length, 1);
        });

        it("takes a gross price for a new line and stores the net price", async () => {
            const draft = ok(await callTool("create_invoice", { client_id: "c-user-a", items: [{ ...ITEM, description: "Brutto" }] }));
            const updated = ok(await callTool("update_invoice_draft", {
                invoice_id: draft.id, price_mode: "gross", add_items: [{ description: "Ticket", price: 119 }],
            }));
            assert.equal(updated.total_gross, 238);
            assert.equal(updated.subtotal, 200);
        });

        it("names the line that does not exist and how many lines there are", async () => {
            const draft = ok(await callTool("create_invoice", { client_id: "c-user-a", items: [{ ...ITEM, description: "Zeile" }] }));
            const result = await callTool("update_invoice_draft", { invoice_id: draft.id, update_items: [{ line: 9, price: 1 }] });
            assert.deepEqual(invalidFields(result), ["update_items[0].line"]);
            assert.match(text(result), /line 9 does not exist: the draft has 1 line/);
        });

        it("asks what to change when no change is named", async () => {
            const draft = ok(await callTool("create_invoice", { client_id: "c-user-a", items: [{ ...ITEM, description: "Nichts" }] }));
            assert.deepEqual(missingFields(await callTool("update_invoice_draft", { invoice_id: draft.id })), ["changes"]);
        });
    });

    describe("update_client", () => {
        it("asks what to change when no field is given", async () => {
            assert.deepEqual(missingFields(await callTool("update_client", { client_id: "c-user-a" })), ["fields"]);
        });

        it("an empty phone on a client without a phone is no change", async () => {
            const result = ok(await callTool("update_client", { client_id: "c-user-a", phone: "" }));
            assert.deepEqual(result.changed ?? [], []);
            assert.match(result.note, /Nichts geändert/);
            assert.doesNotMatch(JSON.stringify(result), /from '' to null/);
        });

        it("lists only the fields that really changed", async () => {
            const result = ok(await callTool("update_client", { client_id: "c-user-a", phone: "040 123456", city: "Hamburg" }));
            assert.equal(result.changed.length, 1);
            assert.match(JSON.stringify(result.changed), /phone/);
            const listed = ok(await callTool("list_clients", { search: "Sonnenschein" }));
            assert.equal(listed[0].phone, "040 123456");
            assert.equal("contact_person" in listed[0], true);
        });
    });

    describe("client lists", () => {
        before(async () => {
            for (let i = 0; i < 11; i++) {
                await db.createDocument("rechly-db", "clients", `c-many-${i}`, {
                    userId: "user-many", name: `Müller Betrieb ${i}`, postalCode: `101${10 + i}`, city: "Berlin", country: "DE",
                });
            }
        });

        it("says how many clients are not shown and how to find them", async () => {
            const ambiguous = ok(await callTool("create_invoice", { client_name: "Müller", items: [ITEM] }, "user-many"));
            assert.equal(ambiguous.status, "needs_input");
            assert.equal(ambiguous.missing[0].options.length, 8);
            assert.match(ambiguous.missing[0].options_note, /8 von 11 Kunden/);
            assert.match(ambiguous.missing[0].options_note, /and 3 more/);
            assert.match(ambiguous.missing[0].options_note, /list_clients/);
            const none = ok(await callTool("create_invoice", { items: [ITEM] }, "user-many"));
            assert.match(none.missing[0].options_note, /8 von 12 Kunden/);
        });

        it("adds no note when every client is shown", async () => {
            const result = ok(await callTool("create_invoice", { items: [ITEM] }, "user-stats"));
            assert.equal(result.missing[0].options_note, undefined);
        });

        it("the not-found message of a wrong client_id says how many more there are", async () => {
            const result = await callTool("update_client", { client_id: "does-not-exist", phone: "030 1" }, "user-many");
            assert.equal(result.isError, true);
            assert.match(text(result), /weitere \(and \d+ more\)/);
            assert.match(text(result), /list_clients/);
        });
    });

    describe("offers", () => {
        it("a second convert returns the existing invoice with its number and real status", async () => {
            const offer = ok(await callTool("create_offer", { client_id: "c-user-a", items: [{ ...ITEM, description: "Angebot A" }] }));
            const first = ok(await callTool("convert_offer_to_invoice", { offer_id: offer.id }));
            assert.equal(first.already_converted, false);
            assert.ok(first.invoice_number);
            const second = ok(await callTool("convert_offer_to_invoice", { offer_id: offer.id }));
            assert.equal(second.already_converted, true);
            assert.equal(second.invoice_id, first.invoice_id);
            assert.equal(second.invoice_number, first.invoice_number);
            assert.equal(second.status, "draft");
            await confirmStatus(first.invoice_id, "sent");
            const third = ok(await callTool("convert_offer_to_invoice", { offer_id: offer.id }));
            assert.equal(third.invoice_number, first.invoice_number);
            assert.equal(third.status, "sent");
            const shown = ok(await callTool("get_offer", { offer_id: offer.id }));
            assert.equal(shown.converted_invoice_id, first.invoice_id);
            assert.equal(shown.converted_invoice_number, first.invoice_number);
        });

        it("get_offer drops the link to a deleted draft and convert explains the way forward", async () => {
            const offer = ok(await callTool("create_offer", { client_id: "c-user-a", items: [{ ...ITEM, description: "Angebot B" }] }));
            const converted = ok(await callTool("convert_offer_to_invoice", { offer_id: offer.id }));
            const preview = ok(await callTool("delete_invoice_draft", { invoice_id: converted.invoice_id }));
            ok(await callTool("delete_invoice_draft", { invoice_id: converted.invoice_id, confirm: true, confirmation_code: preview.confirmation_code }));
            const shown = ok(await callTool("get_offer", { offer_id: offer.id }));
            assert.equal(shown.converted_invoice_id, null);
            assert.equal(shown.converted_invoice_deleted, true);
            const invoices = await count("invoices");
            const again = await callTool("convert_offer_to_invoice", { offer_id: offer.id });
            assert.equal(again.isError, true);
            assert.match(text(again), /gelöscht/);
            assert.match(text(again), /create_invoice/);
            assert.equal(await count("invoices"), invoices);
        });
    });

    describe("status, reminders and statistics", () => {
        it("the confirmed status change reports the new status and the old one", async () => {
            const draft = ok(await callTool("create_invoice", { client_id: "c-user-a", items: [{ ...ITEM, description: "Status" }] }));
            const applied = await confirmStatus(draft.id, "sent");
            assert.equal(applied.applied, true);
            assert.equal(applied.current_status, "sent");
            assert.equal(applied.previous_status, "draft");
        });

        it("asks before a payment reminder for an invoice that is not due yet", async () => {
            const draft = ok(await callTool("create_invoice", { client_id: "c-user-a", items: [{ ...ITEM, description: "Mahnung" }], due_date: "2099-01-01" }));
            await confirmStatus(draft.id, "sent");
            const { Query } = await import("node-appwrite");
            const reminders = async () => (await db.listDocuments("rechly-db", "dunning_notices", [Query.equal("invoiceId", draft.id)])).total;
            const before = await reminders();
            const asked = await callTool("create_payment_reminder", { invoice_id: draft.id });
            assert.deepEqual(missingFields(asked), ["allow_before_due"]);
            assert.match(text(asked), /erst am 2099-01-01 fällig/);
            assert.equal(await reminders(), before);
            const made = ok(await callTool("create_payment_reminder", { invoice_id: draft.id, allow_before_due: true }));
            assert.ok(made.id);
            assert.equal(await reminders(), before + 1);
        });

        it("makes a reminder for an overdue invoice without asking", async () => {
            const draft = ok(await callTool("create_invoice", {
                client_id: "c-user-a", items: [{ ...ITEM, description: "Überfällig" }], issue_date: "2026-01-02", due_date: "2026-01-16",
            }));
            await confirmStatus(draft.id, "sent");
            const made = ok(await callTool("create_payment_reminder", { invoice_id: draft.id }));
            assert.ok(made.id);
        });

        it("get_stats counts only sent invoices as unpaid and shows drafts and overdue apart", async () => {
            const make = async (description: string, price: number, extra: Record<string, unknown> = {}) => ok(await callTool("create_invoice", {
                client_id: "c-user-stats", items: [{ description, quantity: 1, price, tax_rate_percent: 19 }], ...extra,
            }, "user-stats"));
            const confirm = async (invoiceId: string, status: string) => {
                const preview = ok(await callTool("set_invoice_status", { invoice_id: invoiceId, status }, "user-stats"));
                ok(await callTool("set_invoice_status", { invoice_id: invoiceId, status, confirm: true, confirmation_code: preview.confirmation_code }, "user-stats"));
            };
            await make("Entwurf", 1000);
            const open = await make("Offen", 200, { due_date: "2099-01-01" });
            await confirm(open.id, "sent");
            const late = await make("Überfällig", 300, { issue_date: "2026-01-02", due_date: "2026-01-16" });
            await confirm(late.id, "sent");
            const paid = await make("Bezahlt", 400);
            await confirm(paid.id, "sent");
            await confirm(paid.id, "paid");
            const stats = ok(await callTool("get_stats", {}, "user-stats"));
            assert.equal(stats.draft, 1);
            assert.equal(stats.draft_amount, 1190);
            assert.equal(stats.unpaid_amount, 595);
            assert.equal(stats.overdue, 1);
            assert.equal(stats.overdue_amount, 357);
            assert.equal(stats.paid_amount, 476);
        });
    });

    describe("update_company", () => {
        it("asks what to change when no field is given", async () => {
            assert.deepEqual(missingFields(await callTool("update_company", {})), ["fields"]);
        });

        it("shows the payment days in effect, not null", async () => {
            const preview = ok(await callTool("update_company", { payment_days: 30 }));
            const change = preview.changes.find((entry: { field: string }) => entry.field === "payment_days");
            assert.equal(change.from, 14);
            assert.equal(change.to, 30);
            assert.ok(change.from_note);
            assert.equal(preview.applied, false);
        });

        it("warns when the payment text names other days than the new payment days", async () => {
            await db.updateDocument("rechly-db", "user_company", "user-many-company", { paymentTermsDefault: "Zahlbar innerhalb von 14 Tagen ohne Abzug." });
            const preview = ok(await callTool("update_company", { payment_days: 30 }, "user-many"));
            assert.match((preview.warnings ?? []).join(" "), /14/);
        });
    });

    describe("reply format", () => {
        it("replies are compact JSON with snake_case keys", async () => {
            const draft = await callTool("create_invoice", { client_id: "c-user-a", items: [{ ...ITEM, description: "Format" }] });
            const offer = await callTool("create_offer", { client_id: "c-user-a", items: [{ ...ITEM, description: "Format" }] });
            const who = await callTool("whoami");
            const stats = await callTool("get_stats");
            for (const result of [draft, offer, who, stats]) {
                const raw = result.content[0]?.text ?? "";
                assert.doesNotMatch(raw, /\n/);
                const keys: string[] = [];
                JSON.parse(raw, (key, value) => { if (key && !/^\d+$/.test(key)) keys.push(key); return value; });
                assert.deepEqual(keys.filter((key) => /[A-Z]/.test(key)), [], raw);
            }
        });
    });
});
