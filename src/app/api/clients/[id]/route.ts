import { isDocumentNotFound } from "@/lib/appwrite-errors";
import { ClientMetadataUnavailableError } from "@/lib/server/clientMetadata";
import { isAppwriteId } from "@/lib/server/appwriteId";
import { IdentifierValidationError } from "@/lib/eRechnung/identifiers";
import {
    clientFailure,
    mapClientDocument,
    updateClientRecord,
    type ClientDocument,
} from "@/lib/server/clientWrite";
import { clearProjectClientLinks } from "@/lib/workspace/repository";
import { NextRequest, NextResponse } from "next/server";
import {
    createSessionClient,
    createAdminClient,
    DATABASE_ID,
    COLLECTIONS,
} from "@/lib/appwrite-server";

// GET single client
export async function GET(
    _request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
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

        const doc = await databases.getDocument<ClientDocument>(
            DATABASE_ID,
            COLLECTIONS.CLIENTS,
            id
        );

        if (doc.userId !== user.$id) return NextResponse.json({ error: "Not found" }, { status: 404 });

        return NextResponse.json(mapClientDocument(doc));
    } catch (error) {
        if (isDocumentNotFound(error)) return NextResponse.json({ error: "Not found" }, { status: 404 });
        if (error instanceof IdentifierValidationError) return NextResponse.json({ error: error.message }, { status: 400 });
        console.error("Error fetching client:", {
            code: (error as { code?: number } | null)?.code,
            type: (error as { type?: string } | null)?.type,
        });
        return NextResponse.json(
            { error: "Failed to fetch client" },
            { status: 500 }
        );
    }
}

// PUT update client
export async function PUT(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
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

        let body: unknown;
        try {
            body = await request.json();
        } catch {
            return NextResponse.json(
                { error: "Ungültige JSON-Anfrage." },
                { status: 400 }
            );
        }

        const client = await updateClientRecord(
            databases,
            user.$id,
            id,
            body,
            DATABASE_ID,
            COLLECTIONS.CLIENTS,
        );

        return NextResponse.json(client);
    } catch (error) {
        if (error instanceof ClientMetadataUnavailableError) {
            console.error("Customer metadata schema unavailable: verify clients.eInvoiceData or run scripts/migrate-einvoice.mjs with an operator key.");
            return NextResponse.json(
                { error: error.message, code: "client_metadata_unavailable" },
                { status: 503, headers: { "Retry-After": "5" } },
            );
        }
        const failure = clientFailure(error);
        const backend = error as { code?: number; type?: string } | null;
        console.error("Error updating client:", {
            status: failure.status,
            field: failure.field,
            backendCode: backend?.code,
            backendType: backend?.type,
        });
        return NextResponse.json(
            {
                error: failure.message,
                ...(failure.field ? { field: failure.field } : {}),
                ...(failure.code ? { code: failure.code } : {}),
            },
            {
                status: failure.status,
                ...(failure.status === 503 ? { headers: { "Retry-After": "5" } } : {}),
            },
        );
    }
}

// DELETE client
export async function DELETE(
    _request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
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

        const existing = await databases.getDocument(DATABASE_ID, COLLECTIONS.CLIENTS, id);
        if (existing.userId !== user.$id) return NextResponse.json({ error: "Not found" }, { status: 404 });
        await databases.deleteDocument(DATABASE_ID, COLLECTIONS.CLIENTS, id);
        // Projects must not keep a dead customer link. Invoices, offers and appointments stay as they are.
        // Saving a project also drops a dead link, so a failure here is only logged.
        try {
            await clearProjectClientLinks(databases, user.$id, id);
        } catch (error) {
            console.error("Could not clear project links of a deleted client:", {
                code: (error as { code?: number } | null)?.code,
                type: (error as { type?: string } | null)?.type,
            });
        }

        return NextResponse.json({ success: true });
    } catch (error) {
        if (isDocumentNotFound(error)) return NextResponse.json({ error: "Not found" }, { status: 404 });
        if (error instanceof IdentifierValidationError) return NextResponse.json({ error: error.message }, { status: 400 });
        console.error("Error deleting client:", error);
        return NextResponse.json(
            { error: "Failed to delete client" },
            { status: 500 }
        );
    }
}
