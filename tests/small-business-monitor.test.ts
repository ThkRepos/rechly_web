import { before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Databases } from "node-appwrite";

process.env.RECHLY_DESKTOP = "1";
process.env.RECHLY_DATA_DIR = mkdtempSync(join(tmpdir(), "rechly-ku-"));
process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT ??= "http://127.0.0.1/desktop";
process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID ??= "desktop-local";

let db: Databases;
let seq = 0;
async function invoice(userId: string, issueDate: string, subtotal: number, status = "sent") {
    const id = `inv-${++seq}`;
    await db.createDocument("rechly-db", "invoices", id, {
        userId, clientId: "c", invoiceNumber: `RE-${seq}`, issueDate, subtotal, totalVat: 0, totalGross: subtotal, status,
    });
    return id;
}

describe("Kleinunternehmer monitor on the server", () => {
    before(async () => {
        const { getDesktopClients } = await import("../src/lib/desktop/appwrite-compat");
        db = getDesktopClients().databases as unknown as Databases;
        await db.createDocument("rechly-db", "user_company", "co-ku", { userId: "ku", name: "Klein", isSmallBusiness: true });
        await db.createDocument("rechly-db", "user_company", "co-std", { userId: "std", name: "Regel", isSmallBusiness: false });
        await invoice("ku", "2025-06-01", 24_000, "paid");
        await invoice("ku", "2026-02-01", 60_000, "paid");
        await invoice("ku", "2026-03-01", 39_000, "sent");
        await invoice("ku", "2026-04-01", 5_000, "cancelled");
        await invoice("other", "2026-04-01", 500_000, "paid");
    });

    it("is off for companies without § 19", async () => {
        const { loadSmallBusinessReport } = await import("../src/lib/server/smallBusinessMonitor");
        assert.deepEqual(await loadSmallBusinessReport(db, "std", { today: "2026-12-12" }), { enabled: false });
        assert.deepEqual(await loadSmallBusinessReport(db, "nobody", { today: "2026-12-12" }), { enabled: false });
    });

    it("sums only the user's own issued invoices", async () => {
        const { loadSmallBusinessReport } = await import("../src/lib/server/smallBusinessMonitor");
        const report = await loadSmallBusinessReport(db, "ku", { today: "2026-12-12" });
        assert.equal(report.enabled, true);
        assert.equal(report.monitor!.priorYear.amount, 24_000);
        assert.equal(report.monitor!.currentYear.amount, 99_000);
        assert.equal(report.monitor!.currentYear.level, "warn90");
        assert.equal(report.monitor!.eligible, true);
    });

    it("warns for the draft that crosses 100.000 €, not for one that reaches it exactly", async () => {
        const { loadSmallBusinessReport } = await import("../src/lib/server/smallBusinessMonitor");
        const exact = await invoice("ku", "2026-12-10", 1_000, "draft");
        const over = await invoice("ku", "2026-12-11", 1_000.01, "draft");
        const a = await loadSmallBusinessReport(db, "ku", { today: "2026-12-12", invoiceId: exact });
        assert.deepEqual(a.crossing, { after: 100_000, alreadyExceeded: false, crosses: false, year: 2026 });
        const b = await loadSmallBusinessReport(db, "ku", { today: "2026-12-12", invoiceId: over });
        assert.equal(b.crossing!.crosses, true);
        assert.equal(b.crossing!.after, 100_000.01);
        // Drafts never count towards the turnover themselves.
        assert.equal(b.monitor!.currentYear.amount, 99_000);
    });

    it("gives no crossing answer for another user's invoice", async () => {
        const { loadSmallBusinessReport } = await import("../src/lib/server/smallBusinessMonitor");
        const foreign = await invoice("other", "2026-12-11", 50_000, "draft");
        const report = await loadSmallBusinessReport(db, "ku", { today: "2026-12-12", invoiceId: foreign });
        assert.equal(report.crossing, undefined);
    });

    it("MCP status preview carries the warning before the change is applied", async () => {
        const { setInvoiceStatus } = await import("../src/lib/mcp/writes");
        const over = await invoice("ku", "2026-12-12", 2_000, "draft");
        const preview = await setInvoiceStatus(db, "ku", over, "sent", false);
        assert.equal(preview.applied, false);
        assert.match(preview.warning ?? "", /100\.000-€-Grenze/);
        const small = await invoice("std", "2026-12-12", 2_000, "draft");
        assert.equal((await setInvoiceStatus(db, "std", small, "sent", false)).warning, undefined);
    });
});
