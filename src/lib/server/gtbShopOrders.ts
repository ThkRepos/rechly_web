import { Permission, Role, type Databases } from "node-appwrite";
import { COLLECTIONS, DATABASE_ID } from "@/lib/appwrite-server";
import { calculateInvoiceTotals, netUnitPriceFromGross } from "@/lib/currencyUtils";
import { GtbError } from "@/lib/gtb/client";
import type { ShopOrder } from "@/lib/gtb/shopOrder";
import { berlinIsoDate } from "@/lib/localDate";
import { writeClientWithMetadata } from "@/lib/server/clientMetadata";
import { deliverOverGtb, gtbDeliveryState, GtbDeliveryError, type GtbDeliveryBackend, type GtbDeliveryView } from "@/lib/server/gtbDelivery";
import { createOnce, findOwnDocument, idempotentId } from "@/lib/server/idempotency";
import { InvoicePdfError } from "@/lib/server/invoicePdf";
import { createInvoiceRecord, defaultPaymentTerms } from "@/lib/server/invoiceWrite";

/**
 * Order from the shop: writes the invoice and delivers it over GTB to the buyer. The shop repeats the same order until
 * the answer is final, so every step continues where the last attempt stopped.
 */

export interface ShopOrderAnswer {
    /** PENDING asks the shop to come back later. */
    state: "PENDING" | "DELIVERED" | "REJECTED";
    invoice: string;
    reason: string | null;
}

export class ShopOrderError extends Error {
    constructor(readonly code: "total_mismatch" | "order_changed", readonly status: number) {
        super(code);
        this.name = "ShopOrderError";
    }
}

/** Reasons that end without a change to the order, for example when a new quota is there. */
const TEMPORARY = ["QUOTA_EXHAUSTED", "SENDER_NOT_VALID"];

export async function receiveShopOrder(
    databases: Databases, gtb: GtbDeliveryBackend, userId: string, order: ShopOrder,
): Promise<ShopOrderAnswer> {
    const items = order.items.map((item) => ({
        description: item.description,
        quantity: item.quantity,
        price: netUnitPriceFromGross(item.unitPrice / 100, item.taxRate),
        tax_rate_percent: item.taxRate,
        discount_percent: 0,
    }));
    // The buyer approved exactly this total on the phone.
    if (Math.round(calculateInvoiceTotals(items, "gross").totalGross * 100) !== order.total) throw new ShopOrderError("total_mismatch", 422);

    const invoiceId = idempotentId(userId, "invoice", order.request);
    const find = () => findOwnDocument(databases, COLLECTIONS.INVOICES, invoiceId, userId);
    let invoice = await find();
    if (!invoice || (invoice.status || "draft") === "draft") {
        await writeInvoice(databases, userId, order, items);
        invoice = await find();
    }
    if (!invoice) throw new Error("Invoice is missing after it was written");
    if (invoice.purchaseOrderRef !== order.number || Math.round(Number(invoice.totalGross) * 100) !== order.total) {
        throw new ShopOrderError("order_changed", 409);
    }
    if ((invoice.status || "draft") === "draft") {
        await databases.updateDocument(DATABASE_ID, COLLECTIONS.INVOICES, invoiceId, { status: "sent" });
    }
    return answer(String(invoice.invoiceNumber), await deliver(gtb, userId, invoiceId, order));
}

async function writeInvoice(
    databases: Databases, userId: string, order: ShopOrder, items: { description: string }[],
): Promise<void> {
    const issueDate = berlinIsoDate();
    const { paymentTerms, dueDate } = await defaultPaymentTerms(databases, userId, issueDate, null);
    await createInvoiceRecord(databases, userId, {
        client_id: await buyer(databases, userId, order),
        issue_date: issueDate,
        delivery_date: order.date,
        due_date: dueDate,
        payment_terms: paymentTerms,
        purchase_order_ref: order.number,
        price_mode: "gross",
        items,
    }, { idempotencyKey: order.request });
}

/** The same person with the same address is one client. A new address is a new client, so older invoices keep theirs. */
async function buyer(databases: Databases, userId: string, order: ShopOrder): Promise<string> {
    const { name, street, postalCode, city } = order.buyer;
    const id = idempotentId(userId, "gtb-client", JSON.stringify([order.customer ?? order.request, name, street, postalCode, city]));
    await createOnce(databases, COLLECTIONS.CLIENTS, id, userId, true, () => writeClientWithMetadata(databases, {
        userId, clientType: "person", name, addressLine1: street, postalCode, city, country: "Deutschland",
        registrationDate: new Date().toISOString(), status: "active",
    }, (data) => databases.createDocument(DATABASE_ID, COLLECTIONS.CLIENTS, id, data, [
        Permission.read(Role.user(userId)), Permission.update(Role.user(userId)), Permission.delete(Role.user(userId)),
    ])));
    return id;
}

async function deliver(
    gtb: GtbDeliveryBackend, userId: string, invoiceId: string, order: ShopOrder,
): Promise<GtbDeliveryView | { status: string; reason: string }> {
    try {
        const { delivery } = await gtbDeliveryState(gtb, userId, invoiceId);
        if (delivery && !(delivery.status === "REJECTED" && TEMPORARY.includes(delivery.reason ?? ""))) return delivery;
        return await deliverOverGtb(gtb, userId, invoiceId, { request: order.request, name: order.buyer.name });
    } catch (error) {
        // The invoice exists, so the shop learns its number and comes back for the delivery.
        if (error instanceof GtbError) return { status: "PENDING", reason: `GTB_${error.code.toUpperCase()}` };
        if (error instanceof InvoicePdfError) return { status: "PENDING", reason: "INVOICE_INCOMPLETE" };
        if (error instanceof GtbDeliveryError) return { status: "REJECTED", reason: error.code.toUpperCase() };
        throw error;
    }
}

function answer(invoice: string, delivery: { status: string; reason: string | null }): ShopOrderAnswer {
    const reason = delivery.reason ?? null;
    if (delivery.status === "COMPLETED") return { state: "DELIVERED", invoice, reason: null };
    const ended = delivery.status === "FAILED" || (delivery.status === "REJECTED" && !TEMPORARY.includes(reason ?? ""));
    return { state: ended ? "REJECTED" : "PENDING", invoice, reason };
}
