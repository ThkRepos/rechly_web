import { type Databases, Permission, Query, Role } from "node-appwrite";
import { COLLECTIONS, DATABASE_ID } from "@/lib/appwrite-server";
import { companyPaymentDays } from "@/lib/documentStyle";
import { addIsoDays, berlinIsoDate } from "@/lib/localDate";
import { writeClientWithMetadata } from "@/lib/server/clientMetadata";
import { createOnce, idempotentId } from "@/lib/server/idempotency";
import { createInvoiceRecord } from "@/lib/server/invoiceWrite";
import { defaultVatRate } from "@/lib/vatDefaults";

/**
 * Invoices for the quotas that companies order at GTB (docs/GTB.md). Only operator scripts use this. The app itself
 * never has the billing token.
 */

export interface GtbPurchase {
    id: string;
    organization: string;
    type: string;
    quantity: number;
    unitCents: number;
    totalCents: number;
}

export interface GtbBuyer {
    name: string;
    legalForm: string;
    street: string;
    postalCode: string;
    city: string;
    country: string;
}

export interface GtbUnbilled {
    purchase: GtbPurchase;
    recipient: GtbBuyer;
}

export interface GtbAccounting {
    unbilled(): Promise<GtbUnbilled[]>;
    /** Makes the quota valid. Repeatable with the same reference. */
    report(purchase: string, invoice: string): Promise<void>;
}

export interface BillingResult {
    issued: { purchase: string; invoiceNumber: string }[];
    failed: { purchase: string; reason: string }[];
}

/** The operator's billing access to GTB Accounting, which is reachable in the internal network only. */
export function gtbAccounting(origin: string | undefined, token: string | undefined, request: typeof fetch = fetch): GtbAccounting {
    if (!origin?.startsWith("https://") || !token) {
        throw new Error("GTB_ACCOUNTING_ORIGIN with https and GTB_ACCOUNTING_BILLING_TOKEN are required");
    }
    const call = async (method: string, path: string, body?: unknown) => {
        const answer = await request(new URL(path, origin), {
            method, body: body === undefined ? undefined : JSON.stringify(body), redirect: "error", signal: AbortSignal.timeout(10_000),
            headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        });
        if (!answer.ok) throw new Error(`GTB Accounting answered ${answer.status}`);
        return answer.json();
    };
    return {
        unbilled: async () => await call("GET", "/internal/purchases/unbilled") as GtbUnbilled[],
        report: async (purchase, invoice) => {
            await call("PUT", `/internal/purchases/${encodeURIComponent(purchase)}/invoice`, { invoice });
        },
    };
}

/**
 * The company as a client of the operator. Changed company data gives a new client, because Rechly prints invoices
 * with the current data of the client and an issued invoice must stay as it is.
 */
async function buyerClient(databases: Databases, operator: string, organization: string, buyer: GtbBuyer): Promise<string> {
    const { name, legalForm, street, postalCode, city } = buyer;
    const id = idempotentId(operator, "gtb-buyer", organization, JSON.stringify([name, legalForm, street, postalCode, city]));
    const permissions = [Permission.read(Role.user(operator)), Permission.update(Role.user(operator)), Permission.delete(Role.user(operator))];
    const data = {
        userId: operator, clientType: "company", status: "active", registrationDate: new Date().toISOString(),
        name: name.toLowerCase().endsWith(` ${legalForm.toLowerCase()}`) ? name : `${name} ${legalForm}`,
        addressLine1: street, postalCode, city, country: "Deutschland",
    };
    await createOnce(databases, COLLECTIONS.CLIENTS, id, operator, true, () =>
        writeClientWithMetadata(databases, data, (fields) =>
            databases.createDocument(DATABASE_ID, COLLECTIONS.CLIENTS, id, fields, permissions)));
    return id;
}

/** After an interruption the same purchase gets the same invoice. */
async function issue(databases: Databases, operator: string, company: Record<string, unknown>, { purchase, recipient }: GtbUnbilled, client?: string) {
    if (purchase.type !== "INVOICE") throw new Error("Unknown document type");
    if (purchase.quantity * purchase.unitCents !== purchase.totalCents) throw new Error("The total does not match quantity and price");
    if (recipient.country !== "DE") throw new Error("Companies abroad need an invoice by hand because of the VAT");
    const today = berlinIsoDate();
    const days = companyPaymentDays({ payment_days: company.paymentDays as number | null, payment_terms_default: company.paymentTermsDefault });
    const invoice = await createInvoiceRecord(databases, operator, {
        client_id: client ?? await buyerClient(databases, operator, purchase.organization, recipient),
        issue_date: today, delivery_date: today, due_date: addIsoDays(today, days),
        payment_terms: `Zahlbar innerhalb von ${days} Tagen ohne Abzug.`,
        items: [{
            description: "Kontingent für signierte Rechnungen, 9 Jahre Aufbewahrung",
            quantity: purchase.quantity, unit_of_measure: "Stück", price: purchase.unitCents / 100,
            tax_rate_percent: defaultVatRate(company.isSmallBusiness === true),
        }],
    }, { idempotencyKey: purchase.id });
    const { status } = await databases.getDocument(DATABASE_ID, COLLECTIONS.INVOICES, invoice.id);
    if (status === "cancelled") throw new Error("The invoice was cancelled before GTB knew it");
    if (status === "draft") await databases.updateDocument(DATABASE_ID, COLLECTIONS.INVOICES, invoice.id, { status: "sent" });
    return invoice;
}

/**
 * Writes one invoice for every open purchase and reports it, which makes the quota valid without waiting for a payment.
 * Safe to repeat at any time. A purchase that fails does not hold up the others and stays open for the next run.
 * With `clientOf` only purchases for which it names a client are billed.
 */
export async function billGtbQuotas(
    databases: Databases,
    operator: string,
    accounting: GtbAccounting,
    clientOf?: (open: GtbUnbilled) => string | null,
): Promise<BillingResult> {
    const { documents: [company] } = await databases.listDocuments(DATABASE_ID, COLLECTIONS.COMPANY_INFO, [
        Query.equal("userId", operator), Query.limit(1),
    ]);
    if (!company) throw new Error("The billing account has no company data");
    const result: BillingResult = { issued: [], failed: [] };
    for (const open of await accounting.unbilled()) {
        const client = clientOf?.(open);
        if (client === null) continue;
        const { id } = open.purchase;
        try {
            const { id: invoice, invoiceNumber } = await issue(databases, operator, company, open, client);
            // GTB Accounting accepts every reference once, so the number alone is not enough: a new account starts again at 1.
            await accounting.report(id, `${invoiceNumber.replace(/[^A-Za-z0-9._-]/g, "-").slice(0, 55)}.${invoice.slice(0, 8)}`);
            result.issued.push({ purchase: id, invoiceNumber });
        } catch (error) {
            result.failed.push({ purchase: id, reason: error instanceof Error ? error.message : "Unknown error" });
        }
    }
    return result;
}
