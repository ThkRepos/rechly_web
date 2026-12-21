import { Query } from "node-appwrite";
import { DB, T, TermineError, missing, recordId, type TermineStore } from "./store";
import type { AppointmentRow, ServiceRow } from "./booking";
import { findOrCreateCustomer } from "./customers";
import { serviceVatRate } from "./pricing";
import { isAppwriteId } from "../server/appwriteId";
import { dateInTz } from "./time";
import { berlinIsoDate } from "../localDate";

// Mirrors COLLECTIONS/DATABASE_ID in src/lib/appwrite-server.ts.
const DATABASE_ID = "rechly-db";
const INVOICES = "invoices";
const COMPANY_INFO = "user_company";
const PRODUCTS = "products";

/** Payment period of the draft, counted from the issue date like new invoices in the editor. */
export const APPOINTMENT_INVOICE_DUE_DAYS = 14;

function addDays(date: string, days: number): string {
    const d = new Date(`${date}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
}

/**
 * Draft invoice for a completed appointment. Uses the same path as invoices
 * written in the editor: the user's number series, § 19 UStG and VAT rates,
 * service date and default payment terms. Idempotent: an existing linked
 * draft is returned; a short lock row stops double clicks from creating two.
 */
export async function createDraftFromAppointment(
    store: TermineStore,
    appointmentId: string,
    today: string = berlinIsoDate(),
): Promise<{ invoiceId: string; invoiceNumber: string; existed: boolean }> {
    const appt = (await store.own(T.APPOINTMENTS, appointmentId)) as unknown as AppointmentRow;
    if (appt.status !== "COMPLETED")
        throw new TermineError("Nur abgeschlossene Termine können abgerechnet werden.", 409);

    if (isAppwriteId(appt.linkedInvoiceId)) {
        try {
            const existingDoc = await store.db.getDocument(DATABASE_ID, INVOICES, appt.linkedInvoiceId);
            if (existingDoc && existingDoc.userId === store.userId) {
                return {
                    invoiceId: appt.linkedInvoiceId,
                    invoiceNumber: String(existingDoc.invoiceNumber ?? ""),
                    existed: true,
                };
            }
        } catch (error) {
            if (!missing(error)) throw error;
            // Draft was deleted in /dashboard/invoices — allow regenerating cleanly.
        }
    }

    const lockId = recordId(store.userId, `invoice-lock:${appt.$id}`);
    try {
        await store.db.createDocument(
            DB,
            T.RESERVATIONS,
            lockId,
            { userId: store.userId, staffId: "invoice", startUtc: new Date().toISOString(), appointmentId: appt.$id },
            store.perms(),
        );
    } catch (error) {
        if ((error as { code?: number }).code !== 409) throw error;
        // A lock older than a minute belongs to an aborted attempt.
        const lock = await store.db.getDocument(DB, T.RESERVATIONS, lockId).catch(() => null);
        const age = lock ? Date.now() - Date.parse(String(lock.startUtc)) : Infinity;
        if (age < 60_000) throw new TermineError("Die Rechnung wird gerade erstellt. Bitte kurz warten.", 409);
        await store.db.updateDocument(DB, T.RESERVATIONS, lockId, { startUtc: new Date().toISOString() });
    }

    try {
        const { id: clientId } = await findOrCreateCustomer(store.db, store.userId, {
            customerId: appt.customerId,
            name: appt.customerName,
            email: appt.customerEmail,
            phone: appt.customerPhone,
        });

        const companyRes = await store.db
            .listDocuments(DATABASE_ID, COMPANY_INFO, [Query.equal("userId", store.userId), Query.limit(1)])
            .catch(() => ({ documents: [] as Array<Record<string, unknown>> }));
        const companyDoc = companyRes.documents[0] as Record<string, unknown> | undefined;
        const paymentTerms =
            typeof companyDoc?.paymentTermsDefault === "string" && companyDoc.paymentTermsDefault.trim()
                ? companyDoc.paymentTermsDefault.trim()
                : undefined;

        const service = await store.own<ServiceRow>(T.SERVICES, appt.serviceId).catch(() => null);
        let productTaxRate: number | undefined;
        let unitOfMeasure = "Stück";
        if (service && isAppwriteId(service.productId)) {
            try {
                const prod = await store.db.getDocument(DATABASE_ID, PRODUCTS, service.productId);
                if (prod && prod.userId === store.userId) {
                    if (typeof prod.taxRatePercent === "number") productTaxRate = prod.taxRatePercent;
                    if (typeof prod.unitOfMeasure === "string" && prod.unitOfMeasure.trim())
                        unitOfMeasure = prod.unitOfMeasure.trim();
                }
            } catch {
                // Product was removed; fall back gracefully.
            }
        }
        const taxRatePercent = serviceVatRate(
            { isSmallBusiness: companyDoc?.isSmallBusiness === true, isFlatRateFarming: companyDoc?.isFlatRateFarming === true },
            service?.taxRatePercent,
            productTaxRate,
        );

        // Service date in the business time zone, not the UTC day.
        const serviceDate = dateInTz(appt.startUtc, appt.businessTimezone || "Europe/Berlin");
        // Loaded on demand: the invoice module reads the server configuration on import.
        const { createInvoiceRecord } = await import("../server/invoiceWrite");
        const created = await createInvoiceRecord(store.db, store.userId, {
            client_id: clientId,
            issue_date: today,
            due_date: addDays(today, APPOINTMENT_INVOICE_DUE_DAYS),
            notes: `Termin am ${serviceDate.split("-").reverse().join(".")} (${appt.serviceNameSnapshot})`,
            ...(paymentTerms ? { payment_terms: paymentTerms } : {}),
            delivery_date_start: serviceDate,
            delivery_date_end: serviceDate,
            price_mode: "net",
            items: [
                {
                    ...(service?.productId ? { product_id: service.productId } : {}),
                    description: appt.serviceNameSnapshot,
                    quantity: 1,
                    unit_of_measure: unitOfMeasure,
                    price: appt.servicePriceCents / 100,
                    tax_rate_percent: taxRatePercent,
                    discount_percent: 0,
                    service_date_start: serviceDate,
                    service_date_end: serviceDate,
                },
            ],
        });

        await store.db.updateDocument(DB, T.APPOINTMENTS, appt.$id, {
            linkedInvoiceId: created.id,
            customerId: clientId,
        });
        return { invoiceId: created.id, invoiceNumber: created.invoiceNumber, existed: false };
    } finally {
        await store.db.deleteDocument(DB, T.RESERVATIONS, lockId).catch(() => undefined);
    }
}
