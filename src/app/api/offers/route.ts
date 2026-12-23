import { createOfferRecord, OfferWriteError } from "@/lib/server/offerWrite";
import { IdempotencyKeyError, readIdempotencyKey } from "@/lib/server/idempotency";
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
import { normalizePriceMode } from "@/lib/currencyUtils";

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

        const [offersRes, clientsRes] = await Promise.all([
            databases.listDocuments(DATABASE_ID, COLLECTIONS.OFFERS, [
                Query.equal("userId", user.$id),
                Query.orderDesc("$createdAt"),
                Query.limit(1000),
            ]),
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
                    contact_person: c.contactPerson ?? undefined,
                    address_line1: c.addressLine1,
                    address_line2: c.addressLine2 ?? undefined,
                    postal_code: c.postalCode,
                    city: c.city,
                    country: c.country || "Deutschland",
                    email: c.email ?? undefined,
                    phone: c.phone ?? undefined,
                    vat_id: c.vatId ?? undefined,
                    tax_number: c.taxNumber ?? undefined,
                    leitweg_id: c.leitwegId ?? undefined,
                    created_at: new Date(c.$createdAt).getTime(),
                    updated_at: new Date(c.$updatedAt).getTime(),
                },
            ]),
        );

        const offers = offersRes.documents.map((doc) => ({
            id: doc.$id,
            client_id: doc.clientId,
            offer_number: doc.offerNumber,
            issue_date: doc.issueDate,
            valid_until: doc.validUntil ?? undefined,
            subtotal: doc.subtotal ?? 0,
            total_vat: doc.totalVat ?? 0,
            total_gross: doc.totalGross ?? 0,
            status: doc.status || "draft",
            notes: doc.notes ?? undefined,
            purchase_order_ref: doc.purchaseOrderRef ?? undefined,
            payment_terms: doc.paymentTerms ?? undefined,
            converted_invoice_id: doc.convertedInvoiceId ?? null,
            price_mode: normalizePriceMode(doc.priceMode),
            created_at: new Date(doc.$createdAt).getTime(),
            updated_at: new Date(doc.$updatedAt).getTime(),
            client: clientsMap.get(doc.clientId) || undefined,
        }));

        return NextResponse.json(offers);
    } catch (error) {
        console.error("Error fetching offers:", error);
        return NextResponse.json(
            { error: "Failed to fetch offers" },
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
        const idempotencyKey = readIdempotencyKey(request);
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

        try {
            const created = await createOfferRecord(databases, user.$id, body, { idempotencyKey });
            return NextResponse.json({ id: created.id });
        } catch (writeError) {
            if (writeError instanceof OfferWriteError) {
                return NextResponse.json({ error: writeError.message }, { status: writeError.status });
            }
            throw writeError;
        }
    } catch (error) {
        if (error instanceof IdempotencyKeyError) return NextResponse.json({ error: error.message }, { status: 400 });
        console.error("Error creating offer:", error);
        return NextResponse.json(
            { error: "Failed to create offer" },
            { status: 500 },
        );
    }
}
