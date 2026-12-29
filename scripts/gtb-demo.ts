// Operator-only: three fictitious companies to show a B2B delivery through GTB (docs/GTB.md).
// The GTB GmbH bills a quota to Alfa GmbH, and Alfa GmbH sends an invoice to Beta GmbH.
// The counterpart in the GTB repository is infrastructure/dispatch/demo/testunternehmen.py.
//   GTB_DEMO_DIR=<exchange directory> GTB_DEMO_CONFIRM=<Appwrite project ID> \
//     npx tsx --env-file=.env.local scripts/gtb-demo.ts <setup|prove|link|bill|reset>
// setup  creates the accounts with company data, their clients and one sent invoice from Alfa to Beta.
//        The accounts have no password, because sign-in is by GTB phone only
// prove  answers the check texts of the seal register
// link   assigns the clients to their companies in GTB
// bill   writes the invoices for the ordered quotas and reports them to GTB Accounting, which makes the quotas valid
// reset  deletes the accounts with everything in them
// The exchange directory holds only public values. Private keys never leave the database.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { type Databases, Permission, Role } from "node-appwrite";
import { getAppwriteProjectId } from "../src/lib/env";
import { COLLECTIONS, createAdminClient, DATABASE_ID } from "../src/lib/appwrite-server";
import { berlinIsoDate } from "../src/lib/localDate";
import { GtbClient, gtbOrigin } from "../src/lib/gtb/client";
import { eraseAccountData } from "../src/lib/server/accountDeletion";
import { ensureGtbKey, loadGtbAccess, proveGtbKey } from "../src/lib/server/gtbAccess";
import { createInvoiceRecord, type InvoiceItemInput } from "../src/lib/server/invoiceWrite";

type Admin = Awaited<ReturnType<typeof createAdminClient>>;
type Party = "operator" | "alfa" | "beta";

/** Invented throughout, also for the operator: example.test cannot receive mail, the numbers belong to nobody. */
const party = (id: Party, number: number, name: string, prefix: string, addressLine1: string, director: string, bankIban: string, city = "Musterstadt") => ({
    userId: `gtb-demo-${id}`,
    email: `rechnung.${id === "operator" ? "gtb" : id}@example.test`,
    company: {
        name, legalForm: "GmbH", addressLine1, postalCode: `0000${number}`, city, country: "Deutschland",
        email: `rechnung.${id === "operator" ? "gtb" : id}@example.test`, phone: `+49 30 23125 0${number}${number}`,
        vatId: `DE00000000${number}`, taxNumber: `00/000/0000${number}`,
        commercialRegisterNumber: `HRB 90000${number}`, registryCourt: "Amtsgericht Musterstadt (fiktiv)",
        managingDirectors: `${director} (fiktiv)`, bankName: "Testbank (fiktiv)", bankIban,
        invoiceNumberPrefix: prefix, paymentDays: 14, invoiceClosingText: "Testdaten für eine Vorführung, keine echte Rechnung.",
    },
});
export const DEMO = {
    operator: party("operator", 1, "GTB - Global Trust Bridge GmbH", "GTB", "Musterweg 11", "Greta Muster", "DE02120300000000202051"),
    alfa: party("alfa", 2, "Alfa GmbH", "AL", "Beispielallee 22", "Anna Alfa", "DE02500105170137075030"),
    beta: party("beta", 3, "Beta GmbH", "BE", "Testplatz 33", "Ben Beta", "DE02100500000054540402", "Musterstedt"),
};
/** Who invoices whom. */
const CLIENTS = { operator: "alfa", alfa: "beta" } as const;
const clientId = (seller: keyof typeof CLIENTS) => `gtb-demo-client-${CLIENTS[seller]}`;
const SELLERS = Object.keys(CLIENTS) as (keyof typeof CLIENTS)[];
const ROLES = Object.keys(DEMO) as Party[];

const code = (error: unknown) => (error as { code?: number })?.code;
const owner = (userId: string) => [
    Permission.read(Role.user(userId)), Permission.update(Role.user(userId)), Permission.delete(Role.user(userId)),
];

/** An existing row stays as it is. */
async function ensureRow(databases: Databases, table: string, id: string, userId: string, data: Record<string, unknown>) {
    try {
        await databases.createDocument(DATABASE_ID, table, id, { ...data, userId }, owner(userId));
    } catch (error) {
        if (code(error) !== 409) throw error;
    }
}

/** Null when absent. Stops when the reserved ID belongs to somebody else, so reset never deletes a real account. */
async function demoUser(admin: Admin, role: Party) {
    const { userId, email } = DEMO[role];
    try {
        const user = await admin.users.get(userId);
        if (user.email !== email) throw new Error(`${userId} is not the demo account`);
        return user;
    } catch (error) {
        if (code(error) === 404) return null;
        throw error;
    }
}

export async function setup(admin: Admin, directory: string) {
    const { databases } = admin;
    for (const role of ROLES) {
        const { userId, email, company } = DEMO[role];
        if (!(await demoUser(admin, role))) {
            await admin.users.create(userId, email, undefined, undefined, company.managingDirectors);
            await admin.users.updateEmailVerification(userId, true);
        }
        await ensureRow(databases, COLLECTIONS.COMPANY_INFO, userId, userId, company);
        const { publicKey } = await ensureGtbKey(databases, userId);
        writeFileSync(join(directory, `${role}.public.pem`), publicKey!);
    }
    for (const seller of SELLERS) {
        const { name, addressLine1, postalCode, city, country, email, phone, vatId, taxNumber, managingDirectors } = DEMO[CLIENTS[seller]].company;
        await ensureRow(databases, COLLECTIONS.CLIENTS, clientId(seller), DEMO[seller].userId, {
            clientType: "company", status: "active", registrationDate: new Date().toISOString(),
            name, contactPerson: managingDirectors, addressLine1, postalCode, city, country, email, phone, vatId, taxNumber,
        });
    }
    return sentInvoice(databases, "alfa", "gtb-demo-invoice", [
        { description: "Leuchtschild Eingang, 120 x 60 cm", quantity: 1, unit_of_measure: "Stück", price: 480, tax_rate_percent: 19 },
        { description: "Montage vor Ort", quantity: 3, unit_of_measure: "Stunde", price: 65, tax_rate_percent: 19 },
    ]);
}

/** Repeatable with the same key. */
async function sentInvoice(databases: Databases, seller: keyof typeof CLIENTS, key: string, items: InvoiceItemInput[]) {
    const today = berlinIsoDate();
    const invoice = await createInvoiceRecord(databases, DEMO[seller].userId, {
        client_id: clientId(seller), issue_date: today, delivery_date: today,
        due_date: berlinIsoDate(new Date(Date.now() + 14 * 86_400_000)),
        payment_terms: "Zahlbar innerhalb von 14 Tagen ohne Abzug.", items,
    }, { idempotencyKey: key });
    await databases.updateDocument(DATABASE_ID, COLLECTIONS.INVOICES, invoice.id, { status: "sent" });
    return invoice;
}

/** What a quota of GTB pays for. An unknown type stays unbilled instead of getting a wrong text. */
const QUOTA_TEXT: Record<string, string> = {
    INVOICE: "Kontingent für signierte Rechnungen, 9 Jahre Aufbewahrung",
    DOCUMENT: "Kontingent für signierte PDF-Dokumente, 9 Jahre Aufbewahrung",
};

/** The operator's billing access to GTB Accounting. Only this script has it, never the app. */
async function accounting<T>(method: string, path: string, body?: unknown): Promise<T> {
    const origin = process.env.GTB_ACCOUNTING_ORIGIN ?? "";
    const token = process.env.GTB_ACCOUNTING_BILLING_TOKEN;
    if (!origin.startsWith("https://") || !token) throw new Error("GTB_ACCOUNTING_ORIGIN with https and GTB_ACCOUNTING_BILLING_TOKEN are required");
    const answer = await fetch(new URL(path, origin), {
        method, body: body === undefined ? undefined : JSON.stringify(body), redirect: "error", signal: AbortSignal.timeout(10_000),
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    });
    if (!answer.ok) throw new Error(`GTB Accounting answered ${answer.status}`);
    return await answer.json() as T;
}

/**
 * The quota is valid as soon as its invoice is issued, without waiting for a payment. After an interruption the same
 * purchase gets the same invoice. Only Alfa GmbH orders a quota in this demo, purchases of other companies are left alone.
 */
export async function bill(admin: Admin) {
    const purchases = await accounting<{ purchase: { id: string; type: string; quantity: number; unitCents: number }; recipient: { name: string } }[]>(
        "GET", "/internal/purchases/unbilled");
    const invoices = [];
    for (const { purchase } of purchases.filter(({ recipient }) => recipient.name === DEMO.alfa.company.name)) {
        const description = QUOTA_TEXT[purchase.type];
        if (!description) {
            console.warn("Skipped a quota of the unknown type", purchase.type);
            continue;
        }
        const invoice = await sentInvoice(admin.databases, "operator", purchase.id, [{
            description, quantity: purchase.quantity, unit_of_measure: "Stück", price: purchase.unitCents / 100, tax_rate_percent: 19,
        }]);
        // GTB Accounting accepts every reference once, but the numbers start again after a reset.
        await accounting("PUT", `/internal/purchases/${purchase.id}/invoice`, { invoice: `${invoice.invoiceNumber}.${invoice.id.slice(0, 8)}` });
        invoices.push(invoice);
    }
    return invoices;
}

export async function prove(admin: Admin, directory: string) {
    for (const role of ROLES) {
        const challenge = readFileSync(join(directory, `${role}.challenge.txt`), "utf8").trim();
        const result = await proveGtbKey(admin.databases, DEMO[role].userId, challenge);
        if (!result) throw new Error(`No key or no valid check text for the ${role}`);
        writeFileSync(join(directory, `${role}.proof.txt`), `${result.proof}\n`);
    }
}

export async function link(admin: Admin, directory: string) {
    const origin = gtbOrigin();
    if (!origin) throw new Error("GTB_DELIVERY_ORIGIN is missing");
    for (const seller of SELLERS) {
        const access = await loadGtbAccess(admin.databases, DEMO[seller].userId);
        if (!access) throw new Error(`The seal of ${seller} is missing`);
        const seal = readFileSync(join(directory, `${CLIENTS[seller]}.seal.txt`), "utf8").trim();
        const contact = await new GtbClient(origin, access).contact(clientId(seller), seal, true);
        if (contact?.name !== DEMO[CLIENTS[seller]].company.name) throw new Error(`GTB refused ${CLIENTS[seller]} as recipient`);
    }
}

export async function reset(admin: Admin) {
    for (const role of ROLES) {
        if (await demoUser(admin, role)) await eraseAccountData(admin, DEMO[role].userId);
    }
}

async function main(command: string | undefined) {
    const directory = process.env.GTB_DEMO_DIR ?? "";
    if (!["setup", "prove", "link", "bill", "reset"].includes(command ?? "")) throw new Error("Usage: gtb-demo.ts <setup|prove|link|bill|reset>");
    if (!existsSync(directory)) throw new Error("GTB_DEMO_DIR must be an existing directory");
    if (process.env.GTB_DEMO_CONFIRM !== getAppwriteProjectId()) throw new Error("GTB_DEMO_CONFIRM must name the Appwrite project of the test instance");
    const admin = await createAdminClient();
    if (command === "setup") {
        console.log("Invoice", (await setup(admin, directory)).invoiceNumber, "is ready.");
    } else if (command === "prove") await prove(admin, directory);
    else if (command === "link") await link(admin, directory);
    else if (command === "bill") for (const { invoiceNumber } of await bill(admin)) console.log("Invoice", invoiceNumber, "is ready, its quota is valid.");
    else await reset(admin);
    console.log(`${command} done.`);
}

if (process.argv[1]?.endsWith("gtb-demo.ts")) {
    main(process.argv[2]).catch((error) => {
        console.error(error instanceof Error ? error.message : error);
        process.exitCode = 1;
    });
}
