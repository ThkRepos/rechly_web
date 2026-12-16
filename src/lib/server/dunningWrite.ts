import { ID, Permission, Query, Role, type Databases } from "node-appwrite";
import { COLLECTIONS, DATABASE_ID } from "@/lib/appwrite-server";
import { berlinIsoDate } from "@/lib/localDate";

/**
 * Mahnwesen: dunning notices for one invoice, shared by the HTTP route and MCP.
 * Level 1 = Zahlungserinnerung, 2 = 1. Mahnung, 3 = 2. Mahnung.
 */
export class DunningError extends Error {
    constructor(message: string, public status = 400) {
        super(message);
        this.name = "DunningError";
    }
}

export const mapNotice = (doc: Record<string, unknown> & { $id: string; $createdAt: string; $updatedAt: string }) => ({
    id: doc.$id,
    invoice_id: doc.invoiceId,
    level: doc.level,
    notice_number: doc.noticeNumber,
    issue_date: doc.issueDate,
    fee: doc.fee ?? 0,
    days_overdue: doc.daysOverdue ?? 0,
    notes: doc.notes ?? undefined,
    created_at: new Date(doc.$createdAt).getTime(),
    updated_at: new Date(doc.$updatedAt).getTime(),
});

export async function createDunningNotice(
    databases: Databases,
    userId: string,
    invoiceId: string,
    body: { level?: unknown; fee?: unknown; notes?: unknown },
) {
    // Verify the invoice belongs to this user and is overdue-able
    const invoice = await databases.getDocument(
        DATABASE_ID,
        COLLECTIONS.INVOICES,
        invoiceId
    );
    if (invoice.userId !== userId) throw new DunningError("Rechnung nicht gefunden (invoice not found).", 404);

    // Next level = existing max + 1 (capped at 3), unless given
    const existing = await databases.listDocuments(
        DATABASE_ID,
        COLLECTIONS.DUNNING_NOTICES,
        [
            Query.equal("userId", userId),
            Query.equal("invoiceId", invoiceId),
            Query.orderDesc("level"),
            Query.limit(1),
        ]
    );
    const maxLevel = existing.documents[0]?.level ?? 0;
    const level = Math.min(3, Number(body.level) || maxLevel + 1);
    if (level <= maxLevel) throw new DunningError("level_already_exists", 409);

    // Sequential MA-YYYY-NNN per user
    const year = new Date().getFullYear();
    const lastNumber = await databases.listDocuments(
        DATABASE_ID,
        COLLECTIONS.DUNNING_NOTICES,
        [
            Query.equal("userId", userId),
            Query.startsWith("noticeNumber", `MA-${year}-`),
            Query.orderDesc("$createdAt"),
            Query.limit(1),
        ]
    );
    let next = 1;
    const lastValue = lastNumber.documents[0]?.noticeNumber as
        | string
        | undefined;
    if (lastValue) {
        const match = lastValue.match(/(\d+)$/);
        if (match) next = parseInt(match[1], 10) + 1;
    }
    const noticeNumber = `MA-${year}-${String(next).padStart(3, "0")}`;

    const today = berlinIsoDate();
    const daysOverdue = invoice.dueDate
        ? Math.max(
              0,
              Math.round(
                  (new Date(today).getTime() -
                      new Date(invoice.dueDate).getTime()) /
                      86_400_000
              )
          )
        : 0;

    const doc = await databases.createDocument(
        DATABASE_ID,
        COLLECTIONS.DUNNING_NOTICES,
        ID.unique(),
        {
            userId: userId,
            invoiceId,
            level,
            noticeNumber,
            issueDate: today,
            fee: Number(body.fee) || 0,
            daysOverdue,
            notes: body.notes || null,
        },
        [
            Permission.read(Role.user(userId)),
            Permission.update(Role.user(userId)),
            Permission.delete(Role.user(userId)),
        ]
    );

    return mapNotice(doc as never);
}
