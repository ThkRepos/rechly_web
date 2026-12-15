import { NextRequest, NextResponse } from "next/server";
import { isAppwriteId } from "@/lib/server/appwriteId";
import { Query, ID, Permission, Role } from "node-appwrite";
import { invoiceIdentifierDefaults } from "@/lib/server/invoiceIdentifiers";
import {
    createSessionClient,
    createAdminClient,
    DATABASE_ID,
    COLLECTIONS,
} from "@/lib/appwrite-server";
import { berlinIsoDate } from "@/lib/localDate";
import { defaultPaymentTerms, takeNextInvoiceNumber } from "@/lib/server/invoiceWrite";

export async function POST(
    _req: NextRequest,
    { params }: { params: Promise<{ id: string }> },
) {
    try {
        const { id } = await params;
        if (!isAppwriteId(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
        let account;
        try {
            const sessionClient = await createSessionClient();
            account = sessionClient.account;
        } catch {
            return NextResponse.json(
                { error: "Not authenticated" },
                { status: 401 },
            );
        }

        const { databases } = await createAdminClient();
        const user = await account.get();

        // Fetch the offer
        const offerDoc = await databases.getDocument(
            DATABASE_ID,
            COLLECTIONS.OFFERS,
            id,
        );
        if (offerDoc.userId !== user.$id) {
            return NextResponse.json({ error: "Not found" }, { status: 404 });
        }

        // Prevent double conversion
        if (offerDoc.status === "converted" && offerDoc.convertedInvoiceId) {
            return NextResponse.json({ invoiceId: offerDoc.convertedInvoiceId });
        }

        const identifiers = await invoiceIdentifierDefaults(databases, user.$id, offerDoc.clientId);
        if (!identifiers) return NextResponse.json({ error: "Not found" }, { status: 404 });

        // Fetch offer items
        const itemsRes = await databases.listDocuments(
            DATABASE_ID,
            COLLECTIONS.OFFER_ITEMS,
            [Query.equal("offerId", id), Query.limit(200)],
        );

        const invoiceId = ID.unique();
        const permissions = [
            Permission.read(Role.user(user.$id)),
            Permission.update(Role.user(user.$id)),
            Permission.delete(Role.user(user.$id)),
        ];

        // The invoice takes the next number of the user's invoice sequence, like any new invoice.
        const issueDate = berlinIsoDate();
        const invoiceNumber = await takeNextInvoiceNumber(databases, user.$id, issueDate);

        // Payment terms: the offer's own, else the company default (like a new
        // invoice in the wizard). The due date follows the days named there.
        const { paymentTerms, dueDate } = await defaultPaymentTerms(databases, user.$id, issueDate, offerDoc.paymentTerms);

        // Create invoice document
        const invoiceData: Record<string, unknown> = {
            ...identifiers,
            userId: user.$id,
            clientId: offerDoc.clientId,
            invoiceNumber,
            issueDate,
            dueDate,
            subtotal: offerDoc.subtotal,
            totalVat: offerDoc.totalVat,
            totalGross: offerDoc.totalGross,
            status: "draft",
            notes: offerDoc.notes || null,
            purchaseOrderRef: offerDoc.purchaseOrderRef || null,
            deliveryDate: null,
            paymentTerms,
            // Gross offers stay gross invoices (item prices are stored net in both).
            ...(offerDoc.priceMode === "gross" ? { priceMode: "gross" } : {}),
        };

        try {
            await databases.createDocument(
                DATABASE_ID,
                COLLECTIONS.INVOICES,
                invoiceId,
                { ...invoiceData, correctionType: null, correctsInvoiceId: null },
                permissions,
            );
        } catch (firstErr) {
            const msg = (firstErr as { message?: string })?.message || "";
            if (msg.includes("Unknown attribute")) {
                await databases.createDocument(
                    DATABASE_ID,
                    COLLECTIONS.INVOICES,
                    invoiceId,
                    invoiceData,
                    permissions,
                );
            } else {
                throw firstErr;
            }
        }

        // Copy offer items to invoice items
        for (const item of itemsRes.documents) {
            await databases.createDocument(
                DATABASE_ID,
                COLLECTIONS.INVOICE_ITEMS,
                ID.unique(),
                {
                    invoiceId,
                    productId: item.productId || null,
                    description: item.description,
                    quantity: item.quantity,
                    unitOfMeasure: item.unitOfMeasure || "Stück",
                    price: item.price,
                    taxRatePercent: item.taxRatePercent,
                    discountPercent: item.discountPercent || 0,
                    subtotal: item.subtotal,
                    taxAmount: item.taxAmount,
                    total: item.total,
                },
                permissions,
            );
        }

        // Mark offer as converted
        await databases.updateDocument(DATABASE_ID, COLLECTIONS.OFFERS, id, {
            status: "converted",
            convertedInvoiceId: invoiceId,
        });

        return NextResponse.json({ invoiceId });
    } catch (error) {
        console.error("Error converting offer:", error);
        return NextResponse.json(
            { error: "Failed to convert offer" },
            { status: 500 },
        );
    }
}
