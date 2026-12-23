import { createHash } from "node:crypto";
import { Query, type Databases, type Models } from "node-appwrite";
import { COLLECTIONS, DATABASE_ID } from "@/lib/appwrite-server";
import { isAppwriteId } from "@/lib/server/appwriteId";
import { storedUnitPrice } from "@/lib/currencyUtils";
import { defaultVatRate } from "@/lib/vatDefaults";
import type { MissingInput } from "./guard";

/**
 * Turns what a person said in chat ("Rechnung an Müller über 3 Stunden zu
 * 90 Euro") into a complete document request, the way the web editor does
 * it: the client is found by name, the VAT rate comes from the account,
 * a missing quantity is 1. Whatever cannot be filled in safely comes back
 * as a question for the user; every value that was filled in is reported
 * as an assumption so the user sees it.
 */

type Doc = Models.Document & Record<string, unknown>;
type Db = Pick<Databases, "listDocuments" | "getDocument">;

export interface DraftItemInput {
    description?: string;
    quantity?: number;
    price?: number;
    tax_rate_percent?: number;
    unit_of_measure?: string;
    discount_percent?: number;
    product_id?: string;
}

export interface CompleteItem {
    description: string;
    quantity: number;
    price: number;
    tax_rate_percent: number;
    unit_of_measure?: string;
    discount_percent?: number;
    product_id?: string;
}

export interface AccountDefaults {
    company: Doc | null;
    isSmallBusiness: boolean;
    isFlatRateFarming: boolean;
}

export async function accountDefaults(db: Db, userId: string): Promise<AccountDefaults> {
    const res = await db.listDocuments(DATABASE_ID, COLLECTIONS.COMPANY_INFO, [Query.equal("userId", userId), Query.limit(1)]);
    const company = (res.documents[0] as Doc | undefined) ?? null;
    return {
        company,
        isSmallBusiness: company?.isSmallBusiness === true,
        isFlatRateFarming: company?.isFlatRateFarming === true,
    };
}

const clientChoice = (doc: Doc) => ({ client_id: doc.$id, name: String(doc.name ?? ""), city: doc.city ?? null });

const CLIENT_CHOICES = 8;
/** Says that a list of clients is only its beginning, so nobody takes it for all of them. */
const moreClients = (total: number): { options_note?: string } =>
    total > CLIENT_CHOICES
        ? { options_note: `Nur ${CLIENT_CHOICES} von ${total} Kunden gezeigt (and ${total - CLIENT_CHOICES} more). list_clients mit search findet die übrigen.` }
        : {};

const NEW_CLIENT_HINT = "Für einen neuen Kunden werden Name, Straße und Hausnummer, Postleitzahl und Ort gebraucht (create_client).";

/**
 * The user's client for an id or a name. A name must match exactly one
 * client; several matches or none become a question, never a guess.
 */
export async function resolveClient(
    db: Db,
    userId: string,
    ref: { client_id?: string; client_name?: string },
): Promise<{ client: Doc; matchedByName: boolean } | { missing: MissingInput }> {
    const id = ref.client_id?.trim();
    if (id && isAppwriteId(id)) {
        try {
            const doc = (await db.getDocument(DATABASE_ID, COLLECTIONS.CLIENTS, id)) as Doc;
            if (doc.userId === userId) return { client: doc, matchedByName: false };
        } catch {
            // Not one of this user's client ids; it may be a name, see below.
        }
    }
    const res = await db.listDocuments(DATABASE_ID, COLLECTIONS.CLIENTS, [
        Query.equal("userId", userId),
        Query.orderAsc("name"),
        Query.limit(1000),
    ]);
    const clients = res.documents as Doc[];
    const existing = clients.slice(0, CLIENT_CHOICES).map(clientChoice);
    // Assistants often put the name where the id belongs.
    const name = (ref.client_name?.trim() || id || "").toLowerCase();
    if (!name) {
        return {
            missing: {
                field: "client_name",
                ask: clients.length > 0 ? "Für welchen Kunden?" : `Für welchen Kunden? Es ist noch kein Kunde angelegt. ${NEW_CLIENT_HINT}`,
                ...(existing.length ? { options: existing, ...moreClients(clients.length) } : {}),
            },
        };
    }
    const nameOf = (doc: Doc) => String(doc.name ?? "").trim().toLowerCase();
    const exact = clients.filter((doc) => nameOf(doc) === name);
    const matches = exact.length > 0 ? exact : clients.filter((doc) => nameOf(doc).includes(name));
    if (matches.length === 1) return { client: matches[0], matchedByName: true };
    const shown = (ref.client_name?.trim() || id || "").slice(0, 128);
    if (matches.length > 1) {
        return {
            missing: {
                field: "client_id",
                ask: `Mehrere Kunden passen zu „${shown}“. Welcher ist gemeint?`,
                options: matches.slice(0, CLIENT_CHOICES).map(clientChoice),
                ...moreClients(matches.length),
            },
        };
    }
    return {
        missing: {
            field: "client_name",
            ask: `Der Kunde „${shown}“ ist noch nicht angelegt. Soll er neu angelegt werden? ${NEW_CLIENT_HINT}`,
            ...(existing.length ? { options: existing, ...moreClients(clients.length) } : {}),
        },
    };
}

const rateLabel = (rate: number) => `${String(rate).replace(".", ",")} %`;

/**
 * Fills line items from the product they name and from the account's
 * defaults. Returns the questions for what is still open.
 */
export async function completeItems(
    db: Db,
    userId: string,
    input: DraftItemInput[] | undefined,
    defaults: AccountDefaults,
    priceMode: "net" | "gross" | undefined,
    /** Name of the argument the lines came in, for the questions: `items` or `add_items`. */
    argument = "items",
): Promise<{ items: CompleteItem[]; missing: MissingInput[]; assumptions: string[]; warnings: string[] }> {
    const missing: MissingInput[] = [];
    const assumptions: string[] = [];
    const warnings: string[] = [];
    if (!input || input.length === 0) {
        missing.push({
            field: argument,
            ask: "Was soll berechnet werden? Bitte Beschreibung, Menge und Preis pro Einheit nennen.",
        });
        return { items: [], missing, assumptions, warnings };
    }
    const items: CompleteItem[] = [];
    const assumedRates = new Set<number>();
    let assumedQuantity = false;
    let vatOnSmallBusiness = false;
    for (const [index, raw] of input.entries()) {
        let product: Doc | null = null;
        if (raw.product_id && isAppwriteId(raw.product_id)) {
            try {
                const doc = (await db.getDocument(DATABASE_ID, COLLECTIONS.PRODUCTS, raw.product_id)) as Doc;
                if (doc.userId === userId) product = doc;
            } catch {
                product = null;
            }
        }
        const description = raw.description?.trim() || (product ? String(product.name ?? "").trim() : "");
        const price = raw.price ?? (product && typeof product.price === "number" ? product.price : undefined);
        if (!description) {
            missing.push({ field: `${argument}[${index}].description`, ask: `Position ${index + 1}: Was wurde geliefert oder geleistet?` });
        }
        if (price === undefined) {
            missing.push({
                field: `${argument}[${index}].price`,
                ask: `Position ${index + 1}${description ? ` („${description.slice(0, 60)}“)` : ""}: Welcher Preis pro Einheit in Euro, netto oder brutto?`,
            });
        }
        if (raw.quantity === undefined) assumedQuantity = true;
        let rate = raw.tax_rate_percent;
        if (rate === undefined) {
            const productRate = product && typeof product.taxRatePercent === "number" ? product.taxRatePercent : null;
            rate = defaultVatRate(defaults.isSmallBusiness, productRate, defaults.isFlatRateFarming);
            assumedRates.add(rate);
        } else if (defaults.isSmallBusiness && rate > 0) {
            vatOnSmallBusiness = true;
        }
        // Rechly stores net unit prices in both modes. A price the user named
        // as gross is converted here; a saved product's price is already net.
        const storedPrice = price !== undefined && raw.price !== undefined && priceMode === "gross"
            ? storedUnitPrice(price, rate, "gross")
            : price;
        const unit = raw.unit_of_measure ?? (product?.unitOfMeasure ? String(product.unitOfMeasure) : undefined);
        items.push({
            description,
            quantity: raw.quantity ?? 1,
            price: storedPrice ?? 0,
            tax_rate_percent: rate,
            ...(unit ? { unit_of_measure: unit } : {}),
            ...(raw.discount_percent !== undefined ? { discount_percent: raw.discount_percent } : {}),
            ...(product ? { product_id: product.$id } : {}),
        });
    }
    if (assumedQuantity) assumptions.push("Menge 1 angenommen, wo keine Menge genannt war.");
    if (assumedRates.size > 0) {
        assumptions.push(
            defaults.isSmallBusiness
                ? "Ohne Umsatzsteuer (0 %), weil das Konto als Kleinunternehmer nach § 19 UStG eingestellt ist."
                : `Umsatzsteuer ${[...assumedRates].map(rateLabel).join(" und ")} angenommen (Standard des Kontos bzw. des Produkts).`,
        );
    }
    const anyVat = items.some((item) => item.tax_rate_percent > 0);
    if (priceMode === undefined && anyVat) assumptions.push("Preise als Nettopreise verstanden (zuzüglich Umsatzsteuer).");
    if (priceMode === "gross" && anyVat) assumptions.push("Genannte Preise als Bruttopreise verstanden (inklusive Umsatzsteuer); gespeicherte Produktpreise bleiben netto.");
    if (vatOnSmallBusiness) {
        warnings.push(
            "Das Konto ist als Kleinunternehmer (§ 19 UStG) eingestellt, die Positionen enthalten aber Umsatzsteuer. Bitte mit dem Nutzer klären, bevor der Entwurf versendet wird.",
        );
    }
    return { items, missing, assumptions, warnings };
}

export const ZERO_VAT_REASON_WARNING =
    "Mindestens eine Position hat 0 % Umsatzsteuer, aber der Grund ist nicht angegeben (zum Beispiel Reverse Charge oder innergemeinschaftliche Lieferung). Davon hängt die Steuerkategorie der E-Rechnung ab. Bitte den Nutzer fragen und mit update_invoice_draft (zero_vat_reason) nachtragen oder beim Entwurf in Rechly auswählen, bevor er versendet wird.";

const dayNumber = (isoDate: string) => Date.parse(`${isoDate}T00:00:00Z`) / 86_400_000;

/**
 * Dates that are allowed but usually a slip: due before the document date,
 * a document dated ahead, a year typed wrong. The document is still saved;
 * the assistant has to tell the user.
 */
export function dateWarnings(dates: { issueDate?: string; dueDate?: string; validUntil?: string; today: string; document?: "Rechnung" | "Angebot" }): string[] {
    const warnings: string[] = [];
    const { issueDate, dueDate, validUntil, today } = dates;
    const label = dates.document === "Angebot" ? "Angebotsdatum" : "Rechnungsdatum";
    if (issueDate && dueDate && dueDate < issueDate) {
        warnings.push(`Das Fälligkeitsdatum ${dueDate} liegt vor dem ${label} ${issueDate}. Bitte mit dem Nutzer klären, ob das so gewollt ist.`);
    }
    if (issueDate && validUntil && validUntil < issueDate) {
        warnings.push(`„Gültig bis“ ${validUntil} liegt vor dem ${label} ${issueDate}. Bitte mit dem Nutzer klären, ob das so gewollt ist.`);
    }
    if (issueDate && issueDate > today) {
        warnings.push(`Das ${label} ${issueDate} liegt in der Zukunft (heute ist ${today}). Bitte mit dem Nutzer klären, ob das so gewollt ist.`);
    }
    if (issueDate && dayNumber(today) - dayNumber(issueDate) > 366) {
        warnings.push(`Das ${label} ${issueDate} liegt mehr als ein Jahr zurück (heute ist ${today}). Bitte das Jahr mit dem Nutzer prüfen.`);
    }
    return warnings;
}

/** Same request, same key: a repeated call finds the first draft instead of creating a second. */
export function requestKey(parts: unknown): string {
    return createHash("sha256").update(JSON.stringify(parts)).digest("hex");
}

const COMPANY_FIELDS: Array<[doc: string, label: string]> = [
    ["name", "Firmenname"],
    ["addressLine1", "Straße und Hausnummer"],
    ["postalCode", "Postleitzahl"],
    ["city", "Ort"],
    ["email", "E-Mail-Adresse"],
    ["bankIban", "IBAN"],
];

/** What the company profile still lacks before an invoice PDF can be made. */
export function companyGaps(company: Doc | null): string[] {
    const gaps = COMPANY_FIELDS.filter(([field]) => !String(company?.[field] ?? "").trim()).map(([, label]) => label);
    if (!String(company?.vatId ?? "").trim() && !String(company?.taxNumber ?? "").trim()) {
        gaps.push("Steuernummer oder Umsatzsteuer-ID");
    }
    return gaps;
}
