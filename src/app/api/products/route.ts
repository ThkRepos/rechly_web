import { NextRequest, NextResponse } from "next/server";
import { createOnce, idempotentId, IdempotencyKeyError, readIdempotencyKey } from "@/lib/server/idempotency";
import { INVALID_VAT_RATE_MESSAGE, isValidVatRate } from "@/lib/vatDefaults";
import { Query, Permission, Role } from "node-appwrite";
import {
    createSessionClient,
    createAdminClient,
    DATABASE_ID,
    COLLECTIONS,
} from "@/lib/appwrite-server";
import { productUnit } from "@/lib/units";

// GET all products
export async function GET() {
    try {
        let account;
        try {
            const sessionClient = await createSessionClient();
            account = sessionClient.account;
        } catch {
            return NextResponse.json(
                { error: "Not authenticated" },
                { status: 401 }
            );
        }

        const { databases } = await createAdminClient();

        // Get current user
        const user = await account.get();
        if (!user) {
            return NextResponse.json(
                { error: "Not authenticated" },
                { status: 401 }
            );
        }

        // Get products filtered by userId
        const response = await databases.listDocuments(
            DATABASE_ID,
            COLLECTIONS.PRODUCTS,
            [
                Query.equal("userId", user.$id),
                Query.orderDesc("$createdAt"),
                Query.limit(5000),
            ]
        );

        // Map documents to product format
        const products = response.documents.map((doc) => ({
            id: doc.$id,
            name: doc.name,
            description: doc.description ?? undefined,
            price: doc.price,
            tax_rate_percent: doc.taxRatePercent,
            unit_of_measure: doc.unitOfMeasure || "Stück",
            created_at: new Date(doc.$createdAt).getTime(),
            updated_at: new Date(doc.$updatedAt).getTime(),
        }));

        return NextResponse.json(products);
    } catch (error) {
        console.error("Error fetching products:", error);
        return NextResponse.json(
            { error: "Failed to fetch products" },
            { status: 500 }
        );
    }
}

// POST create new product
export async function POST(request: NextRequest) {
    try {
        let account;
        try {
            const sessionClient = await createSessionClient();
            account = sessionClient.account;
        } catch {
            return NextResponse.json(
                { error: "Not authenticated" },
                { status: 401 }
            );
        }

        const { databases } = await createAdminClient();

        // Get current user
        const user = await account.get();
        if (!user) {
            return NextResponse.json(
                { error: "Not authenticated" },
                { status: 401 }
            );
        }

        const idempotencyKey = readIdempotencyKey(request);
        const body = await request.json();
        if (!isValidVatRate(body.tax_rate_percent)) {
            return NextResponse.json({ error: INVALID_VAT_RATE_MESSAGE }, { status: 400 });
        }
        const { ID } = await import("node-appwrite");

        // Create document with userId and permissions.
        // With an Idempotency-Key a repeated request returns the product of the first attempt.
        const documentId = idempotencyKey ? idempotentId(user.$id, "product", idempotencyKey) : ID.unique();
        const { doc } = await createOnce(databases, COLLECTIONS.PRODUCTS, documentId, user.$id, Boolean(idempotencyKey), () =>
            databases.createDocument(
                DATABASE_ID,
                COLLECTIONS.PRODUCTS,
                documentId,
                {
                    userId: user.$id,
                    name: body.name,
                    description: body.description || null,
                    price: body.price,
                    taxRatePercent: body.tax_rate_percent,
                    unitOfMeasure: productUnit(body.unit_of_measure),
                },
                [
                    Permission.read(Role.user(user.$id)),
                    Permission.update(Role.user(user.$id)),
                    Permission.delete(Role.user(user.$id)),
                ]
            ));

        const product = {
            id: doc.$id,
            name: doc.name,
            description: doc.description ?? undefined,
            price: doc.price,
            tax_rate_percent: doc.taxRatePercent,
            unit_of_measure: doc.unitOfMeasure || "Stück",
            created_at: new Date(doc.$createdAt).getTime(),
            updated_at: new Date(doc.$updatedAt).getTime(),
        };

        return NextResponse.json(product);
    } catch (error) {
        if (error instanceof IdempotencyKeyError) return NextResponse.json({ error: error.message }, { status: 400 });
        console.error("Error creating product:", error);
        return NextResponse.json(
            { error: "Failed to create product" },
            { status: 500 }
        );
    }
}
