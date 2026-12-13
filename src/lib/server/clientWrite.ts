import type { Databases, Models } from "node-appwrite";
import { isAppwriteId } from "./appwriteId";
import {
    eInvoiceWrite,
    IdentifierValidationError,
    readEInvoiceData,
} from "../eRechnung/identifiers";
import {
    ClientMetadataUnavailableError,
    writeClientWithMetadata,
} from "./clientMetadata";

const DATABASE_ID = "rechly-db";
const CLIENTS_COLLECTION = "clients";

export type ClientDocument = Models.Document & Record<string, unknown>;
export type ClientDatabase = Pick<
    Databases,
    "getDocument" | "updateDocument" | "getAttribute" | "createStringAttribute"
>;

export class ClientUpdateError extends Error {
    constructor(
        message: string,
        public status = 400,
        public field?: string,
        public code?: string,
    ) {
        super(message);
        this.name = "ClientUpdateError";
    }
}

/** Matches `appwrite.config.json` `clients` collection string column sizes and required flags. */
const CLIENT_STRING_FIELDS = [
    ["name", "name", 128, "Firmenname / Name", true],
    ["contact_person", "contactPerson", 128, "Ansprechpartner", false],
    ["address_line1", "addressLine1", 255, "Straße und Hausnummer", true],
    ["address_line2", "addressLine2", 255, "Adresszusatz", false],
    ["postal_code", "postalCode", 32, "Postleitzahl", true],
    ["city", "city", 128, "Ort", true],
    ["country", "country", 128, "Land", false],
    ["email", "email", 128, "E-Mail-Adresse", false],
    ["phone", "phone", 48, "Telefonnummer", false],
    ["vat_id", "vatId", 32, "USt-IdNr.", false],
    ["tax_number", "taxNumber", 32, "Steuernummer", false],
    ["leitweg_id", "leitwegId", 32, "Leitweg-ID", false],
] as const;

const EXTRA_FIELD_LABELS: Record<string, { api: string; label: string }> = {
    clientType: { api: "client_type", label: "Kundentyp" },
    registrationDate: { api: "registration_date", label: "Registrierungsdatum" },
    status: { api: "status", label: "Status" },
    eInvoiceData: { api: "e_invoice", label: "E-Rechnungsdaten" },
};

const VALID_CLIENT_TYPES = new Set(["company", "person"]);
const VALID_STATUSES = new Set(["active", "inactive", "suspended"]);
const BASIC_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isValidIsoDate(value: string): boolean {
    const ms = Date.parse(value);
    return Number.isFinite(ms);
}

/**
 * Build a validated Appwrite patch object for `PUT /api/clients/[id]`.
 * - Partial updates preserve untouched fields (never overwriting them with undefined/null).
 * - Empty optional strings normalize to `null` (safe for optional/email Appwrite attributes).
 * - Never writes `registrationDate: null` (required datetime in Appwrite); backfills legacy docs
 *   missing `registrationDate` with `$createdAt` / current ISO timestamp.
 */
export function buildClientUpdatePayload(
    body: unknown,
    existing: ClientDocument,
): Record<string, unknown> {
    if (!body || typeof body !== "object" || Array.isArray(body)) {
        throw new ClientUpdateError("Die Kundendaten haben ein ungültiges Format.", 400);
    }

    const input = body as Record<string, unknown>;
    const data: Record<string, unknown> = {};

    for (const [apiKey, dbKey, maxLen, label, required] of CLIENT_STRING_FIELDS) {
        if (input[apiKey] === undefined) {
            continue;
        }
        const raw = input[apiKey];
        if (raw !== null && typeof raw !== "string") {
            throw new ClientUpdateError(
                `${label}: Bitte geben Sie einen gültigen Text ein.`,
                400,
                apiKey,
            );
        }
        let text = typeof raw === "string" ? raw.trim() : "";
        if (apiKey === "country" && !text) {
            text = "Deutschland";
        }
        if (required && !text) {
            throw new ClientUpdateError(
                `${label}: Bitte füllen Sie dieses Pflichtfeld aus.`,
                400,
                apiKey,
            );
        }
        if (text.length > maxLen) {
            throw new ClientUpdateError(
                `${label}: Höchstens ${maxLen} Zeichen erlaubt.`,
                400,
                apiKey,
            );
        }
        if (apiKey === "email" && text && !BASIC_EMAIL_RE.test(text)) {
            throw new ClientUpdateError(
                "E-Mail-Adresse: Bitte geben Sie eine gültige E-Mail-Adresse ein.",
                400,
                apiKey,
            );
        }
        data[dbKey] = required ? text : text || null;
    }

    if (input.client_type !== undefined) {
        if (typeof input.client_type !== "string") {
            throw new ClientUpdateError(
                "Kundentyp: Bitte wählen Sie Unternehmen oder Privatperson.",
                400,
                "client_type",
            );
        }
        const normalizedType = input.client_type.trim().toLowerCase();
        if (!VALID_CLIENT_TYPES.has(normalizedType)) {
            throw new ClientUpdateError(
                "Kundentyp: Bitte wählen Sie Unternehmen oder Privatperson.",
                400,
                "client_type",
            );
        }
        data.clientType = normalizedType;
    }

    if (input.status !== undefined) {
        if (typeof input.status !== "string") {
            throw new ClientUpdateError(
                "Status: Ungültiger Kundenstatus.",
                400,
                "status",
            );
        }
        const normalizedStatus = input.status.trim().toLowerCase();
        if (!VALID_STATUSES.has(normalizedStatus)) {
            throw new ClientUpdateError(
                "Status: Ungültiger Kundenstatus.",
                400,
                "status",
            );
        }
        data.status = normalizedStatus;
    } else if (!existing.status) {
        data.status = "active";
    }

    // `registrationDate` is a required datetime column in Appwrite.
    // Never overwrite it with null; preserve existing value or backfill legacy records.
    if (input.registration_date !== undefined) {
        const rawDate = input.registration_date;
        if (rawDate === null || rawDate === "") {
            if (!existing.registrationDate) {
                data.registrationDate =
                    typeof existing.$createdAt === "string" &&
                    isValidIsoDate(existing.$createdAt)
                        ? existing.$createdAt
                        : new Date().toISOString();
            }
        } else if (typeof rawDate === "string" && isValidIsoDate(rawDate.trim())) {
            data.registrationDate = rawDate.trim();
        } else {
            throw new ClientUpdateError(
                "Registrierungsdatum: Bitte geben Sie ein gültiges Datum an.",
                400,
                "registration_date",
            );
        }
    } else if (!existing.registrationDate) {
        data.registrationDate =
            typeof existing.$createdAt === "string" &&
            isValidIsoDate(existing.$createdAt)
                ? existing.$createdAt
                : new Date().toISOString();
    }

    if (input.e_invoice !== undefined) {
        Object.assign(data, eInvoiceWrite(input.e_invoice));
    }

    return data;
}

export function mapClientDocument(doc: ClientDocument) {
    return {
        id: doc.$id,
        e_invoice: readEInvoiceData(doc.eInvoiceData),
        client_type:
            doc.clientType === "person" ? ("person" as const) : ("company" as const),
        name: String(doc.name ?? ""),
        contact_person: (doc.contactPerson as string | null) ?? undefined,
        address_line1: String(doc.addressLine1 ?? ""),
        address_line2: (doc.addressLine2 as string | null) ?? undefined,
        postal_code: String(doc.postalCode ?? ""),
        city: String(doc.city ?? ""),
        country: (doc.country as string | null) || "Deutschland",
        email: (doc.email as string | null) ?? undefined,
        phone: (doc.phone as string | null) ?? undefined,
        vat_id: (doc.vatId as string | null) ?? undefined,
        tax_number: (doc.taxNumber as string | null) ?? undefined,
        leitweg_id: (doc.leitwegId as string | null) ?? undefined,
        registration_date: (doc.registrationDate as string | null) ?? undefined,
        status: (doc.status as string | null) || "active",
        created_at: new Date(doc.$createdAt).getTime(),
        updated_at: new Date(doc.$updatedAt).getTime(),
    };
}

function isUnknownClientTypeError(error: unknown): boolean {
    const e = error as { code?: number; message?: string } | null;
    return (
        e?.code === 400 &&
        typeof e.message === "string" &&
        /Unknown attribute:\s*["']clientType["']/i.test(e.message)
    );
}

/**
 * Ownership-checked, schema-validated client update with automatic `eInvoiceData` repair
 * and safe legacy fallback when `clientType` is not yet provisioned for default `"company"`.
 */
export async function updateClientRecord(
    databases: ClientDatabase,
    userId: string,
    clientId: string,
    body: unknown,
    databaseId: string = DATABASE_ID,
    collectionId: string = CLIENTS_COLLECTION,
) {
    if (!isAppwriteId(clientId)) throw new ClientUpdateError("Kunde wurde nicht gefunden.", 404);
    let existing: ClientDocument;
    try {
        existing = await databases.getDocument<ClientDocument>(
            databaseId,
            collectionId,
            clientId,
        );
    } catch (error) {
        if ((error as { code?: number } | null)?.code === 404) {
            throw new ClientUpdateError("Kunde wurde nicht gefunden.", 404);
        }
        throw error;
    }

    if (existing.userId !== userId) {
        throw new ClientUpdateError("Kunde wurde nicht gefunden.", 404);
    }

    const payload = buildClientUpdatePayload(body, existing);
    if (Object.keys(payload).length === 0) {
        return mapClientDocument(existing);
    }

    const performWrite = async (values: Record<string, unknown>) => {
        try {
            return await databases.updateDocument<ClientDocument>(
                databaseId,
                collectionId,
                clientId,
                values,
            );
        } catch (error) {
            if (isUnknownClientTypeError(error) && values.clientType === "company") {
                const legacy = { ...values };
                delete legacy.clientType;
                return await databases.updateDocument<ClientDocument>(
                    databaseId,
                    collectionId,
                    clientId,
                    legacy,
                );
            }
            throw error;
        }
    };

    const updatedDoc = await writeClientWithMetadata(
        databases,
        payload,
        performWrite,
    );
    return mapClientDocument(updatedDoc);
}

function findFieldInErrorMessage(message: string): { api: string; label: string } | undefined {
    for (const [api, db, , label] of CLIENT_STRING_FIELDS) {
        if (message.includes(`"${db}"`) || message.includes(`'${db}'`)) {
            return { api, label };
        }
    }
    for (const [db, info] of Object.entries(EXTRA_FIELD_LABELS)) {
        if (message.includes(`"${db}"`) || message.includes(`'${db}'`)) {
            return info;
        }
    }
    return undefined;
}

/**
 * Translate validation and Appwrite errors into safe, formal German HTTP errors
 * without leaking raw upstream details, values, or secrets.
 */
export function clientFailure(error: unknown): ClientUpdateError {
    if (error instanceof ClientUpdateError) return error;
    if (error instanceof IdentifierValidationError) {
        return new ClientUpdateError(error.message, 400, "e_invoice");
    }
    if (error instanceof ClientMetadataUnavailableError) {
        return new ClientUpdateError(
            error.message,
            503,
            "e_invoice",
            "client_metadata_unavailable",
        );
    }

    const backend = error as { code?: number; type?: string; message?: string } | null;
    const message = typeof backend?.message === "string" ? backend.message : "";
    const matchedField = findFieldInErrorMessage(message);

    if (backend?.code === 401 || backend?.code === 403) {
        return new ClientUpdateError(
            "Sitzung abgelaufen – bitte melden Sie sich erneut an.",
            401,
        );
    }
    if (backend?.code === 404) {
        return new ClientUpdateError("Kunde wurde nicht gefunden.", 404);
    }
    if (backend?.code === 400) {
        if (/Unknown attribute/i.test(message)) {
            const prefix = matchedField ? `${matchedField.label}: ` : "";
            return new ClientUpdateError(
                `${prefix}Dieses Feld ist auf dem Server noch nicht vollständig eingerichtet. Ihre Eingaben wurden nicht gespeichert.`,
                503,
                matchedField?.api,
            );
        }
        if (matchedField) {
            return new ClientUpdateError(
                `${matchedField.label}: Der Wert wird vom Server nicht akzeptiert. Bitte prüfen Sie Format und Länge.`,
                400,
                matchedField.api,
            );
        }
        return new ClientUpdateError(
            "Ungültige Kundendaten – bitte prüfen Sie alle Pflichtfelder sowie Format und Länge Ihrer Eingaben.",
            400,
        );
    }
    if (backend?.code === 429) {
        return new ClientUpdateError(
            "Zu viele Anfragen. Bitte warten Sie kurz und versuchen Sie es erneut.",
            429,
        );
    }

    return new ClientUpdateError(
        "Der Kunde konnte momentan nicht aktualisiert werden. Bitte versuchen Sie es erneut.",
        500,
    );
}
