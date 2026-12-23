import { NextRequest, NextResponse } from "next/server";
import { Query, ID, Permission, Role } from "node-appwrite";
import {
    createSessionClient,
    createAdminClient,
    DATABASE_ID,
    COLLECTIONS,
} from "@/lib/appwrite-server";
import { isCollectionNotFound } from "@/lib/appwrite-errors";
import { isOwnReceiptFile } from "@/lib/server/receiptOwnership";
import { createOnce, idempotentId, IdempotencyKeyError, readIdempotencyKey } from "@/lib/server/idempotency";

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

        const res = await databases.listDocuments(
            DATABASE_ID,
            COLLECTIONS.EXPENSES,
            [
                Query.equal("userId", user.$id),
                Query.orderDesc("date"),
                Query.limit(1000),
            ],
        );

        const expenses = res.documents.map((doc) => ({
            id: doc.$id,
            date: doc.date,
            vendor_name: doc.vendorName,
            description: doc.description ?? undefined,
            amount_net: doc.amountNet ?? 0,
            vat_amount: doc.vatAmount ?? 0,
            amount_gross: doc.amountGross ?? 0,
            vat_rate_percent: doc.vatRatePercent ?? 19,
            category: doc.category || "other",
            payment_method: doc.paymentMethod || "bank_transfer",
            receipt_file_id: doc.receiptFileId ?? undefined,
            status: doc.status || "pending",
            created_at: new Date(doc.$createdAt).getTime(),
            updated_at: new Date(doc.$updatedAt).getTime(),
        }));

        return NextResponse.json(expenses);
    } catch (error) {
        console.error("Error fetching expenses:", error);
        if (isCollectionNotFound(error)) {
            return NextResponse.json([]);
        }
        return NextResponse.json(
            { error: "Failed to fetch expenses" },
            { status: 500 },
        );
    }
}

const finiteOr = (value: unknown, fallback: number): number => {
    if (value === null || value === undefined || value === "") return fallback;
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
};

const isIsoDate = (value: string): boolean => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const d = new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
};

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

        const { databases, storage } = await createAdminClient();
        const user = await account.get();
        const idempotencyKey = readIdempotencyKey(request);
        const body = await request.json();

        if (typeof body?.vendor_name !== "string" || !body.vendor_name.trim()) {
            return NextResponse.json({ error: "Lieferant: Bitte ausfüllen." }, { status: 400 });
        }
        if (typeof body.date !== "string" || !isIsoDate(body.date)) {
            return NextResponse.json({ error: "Datum: Bitte ein gültiges Datum angeben." }, { status: 400 });
        }

        if (body.receipt_file_id && !(await isOwnReceiptFile(storage, user.$id, body.receipt_file_id))) {
            return NextResponse.json({ error: "Beleg: Die Datei wurde nicht gefunden." }, { status: 400 });
        }

        // Number() never yields null/undefined, so "??" defaults never applied and a
        // missing field became NaN. Fall back explicitly for missing or invalid values.
        const amountNet = finiteOr(body.amount_net, 0);
        const vatRatePercent = finiteOr(body.vat_rate_percent, 19);
        const vatAmount = finiteOr(body.vat_amount, Math.round(amountNet * vatRatePercent) / 100);
        const amountGross = finiteOr(body.amount_gross, Math.round((amountNet + vatAmount) * 100) / 100);

        // With an Idempotency-Key a repeated request returns the expense of the first attempt.
        const expenseId = idempotencyKey ? idempotentId(user.$id, "expense", idempotencyKey) : ID.unique();
        const permissions = [
            Permission.read(Role.user(user.$id)),
            Permission.update(Role.user(user.$id)),
            Permission.delete(Role.user(user.$id)),
        ];

        await createOnce(databases, COLLECTIONS.EXPENSES, expenseId, user.$id, Boolean(idempotencyKey), () => databases.createDocument(
            DATABASE_ID,
            COLLECTIONS.EXPENSES,
            expenseId,
            {
                userId: user.$id,
                date: body.date,
                vendorName: body.vendor_name.trim(),
                description: body.description || null,
                amountNet,
                vatAmount,
                amountGross,
                vatRatePercent,
                category: body.category || "other",
                paymentMethod: body.payment_method || "bank_transfer",
                receiptFileId: body.receipt_file_id || null,
                status: "pending",
            },
            permissions,
        ));

        return NextResponse.json({ id: expenseId });
    } catch (error) {
        if (error instanceof IdempotencyKeyError) return NextResponse.json({ error: error.message }, { status: 400 });
        console.error("Error creating expense:", error);
        return NextResponse.json(
            { error: "Failed to create expense" },
            { status: 500 },
        );
    }
}
