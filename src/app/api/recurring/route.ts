import { NextRequest, NextResponse } from "next/server";
import { isAppwriteId } from "@/lib/server/appwriteId";
import { findOwnedClient } from "@/lib/server/clientOwnership";
import { INVALID_VAT_RATE_MESSAGE, isValidVatRate } from "@/lib/vatDefaults";
import { Query } from "node-appwrite";
import {
    createSessionClient,
    createAdminClient,
    DATABASE_ID,
    COLLECTIONS,
} from "@/lib/appwrite-server";
import { IdempotencyKeyError, readIdempotencyKey } from "@/lib/server/idempotency";
import { createRecurringRecord } from "@/lib/server/recurringWrite";

export async function GET() {
    try {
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

        const [templatesRes, clientsRes] = await Promise.all([
            databases.listDocuments(
                DATABASE_ID,
                COLLECTIONS.RECURRING_INVOICES,
                [
                    Query.equal("userId", user.$id),
                    Query.orderDesc("$createdAt"),
                    Query.limit(500),
                ],
            ),
            databases.listDocuments(DATABASE_ID, COLLECTIONS.CLIENTS, [
                Query.equal("userId", user.$id),
                Query.limit(1000),
            ]),
        ]);

        const clientsMap = new Map(
            clientsRes.documents.map((c) => [
                c.$id,
                {
                    id: c.$id,
                    name: c.name,
                    email: c.email ?? undefined,
                    city: c.city,
                    country: c.country || "Deutschland",
                    address_line1: c.addressLine1,
                    postal_code: c.postalCode,
                    created_at: new Date(c.$createdAt).getTime(),
                    updated_at: new Date(c.$updatedAt).getTime(),
                },
            ]),
        );

        const templates = await Promise.all(
            templatesRes.documents.map(async (doc) => {
                const itemsRes = await databases.listDocuments(
                    DATABASE_ID,
                    COLLECTIONS.RECURRING_INVOICE_ITEMS,
                    [
                        Query.equal("recurringInvoiceId", doc.$id),
                        Query.limit(200),
                    ],
                );
                return {
                    id: doc.$id,
                    template_name: doc.templateName,
                    client_id: doc.clientId,
                    interval: doc.interval,
                    next_due_date: doc.nextDueDate,
                    end_date: doc.endDate ?? null,
                    is_active: doc.isActive ?? true,
                    last_created_invoice_id: doc.lastCreatedInvoiceId ?? null,
                    notes: doc.notes ?? undefined,
                    payment_terms: doc.paymentTerms ?? undefined,
                    subtotal: doc.subtotal ?? 0,
                    total_vat: doc.totalVat ?? 0,
                    total_gross: doc.totalGross ?? 0,
                    created_at: new Date(doc.$createdAt).getTime(),
                    updated_at: new Date(doc.$updatedAt).getTime(),
                    client: clientsMap.get(doc.clientId) || undefined,
                    items: itemsRes.documents.map((item) => ({
                        id: item.$id,
                        recurring_invoice_id: item.recurringInvoiceId,
                        product_id: item.productId ?? undefined,
                        description: item.description,
                        quantity: item.quantity,
                        unit_of_measure: item.unitOfMeasure || "Stück",
                        price: item.price,
                        tax_rate_percent: item.taxRatePercent ?? 19,
                        discount_percent: item.discountPercent ?? 0,
                        subtotal: item.subtotal ?? 0,
                        tax_amount: item.taxAmount ?? 0,
                        total: item.total ?? 0,
                    })),
                };
            }),
        );

        return NextResponse.json(templates);
    } catch (error) {
        console.error("Error fetching recurring invoices:", error);
        return NextResponse.json(
            { error: "Failed to fetch recurring invoices" },
            { status: 500 },
        );
    }
}

export async function POST(request: NextRequest) {
    try {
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
        const body = await request.json();
        if (Array.isArray(body.items) && body.items.some((item: { tax_rate_percent?: unknown }) => !isValidVatRate(item?.tax_rate_percent))) {
            return NextResponse.json({ error: INVALID_VAT_RATE_MESSAGE }, { status: 400 });
        }

        // The client reference is used as a document id whenever the record is read.
        if (!isAppwriteId(body.client_id)) {
            return NextResponse.json({ error: "Invalid client" }, { status: 400 });
        }

        // A client of another account reads as not found, as for invoices.
        if (!(await findOwnedClient(databases, user.$id, body.client_id))) {
            return NextResponse.json({ error: "Not found" }, { status: 404 });
        }

        // With an Idempotency-Key a repeated request returns the recurring invoice of the first attempt.
        const idempotencyKey = readIdempotencyKey(request);
        const { id } = await createRecurringRecord(databases, user.$id, body, { idempotencyKey });
        return NextResponse.json({ id });
    } catch (error) {
        if (error instanceof IdempotencyKeyError) return NextResponse.json({ error: error.message }, { status: 400 });
        console.error("Error creating recurring invoice:", error);
        return NextResponse.json(
            { error: "Failed to create recurring invoice" },
            { status: 500 },
        );
    }
}
