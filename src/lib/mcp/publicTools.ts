import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { calculateInvoiceTotals, calculateLineItemTotals, grossUnitPrice, roundCurrency, storedUnitPrice } from "@/lib/currencyUtils";
import { berlinIsoDate } from "@/lib/localDate";
import { isValidVatRate } from "@/lib/vatDefaults";
import { asText, needsInput, type MissingInput } from "./guard";
import { INVOICE_CARD_META } from "./invoiceCard";
import { shownNetPrice } from "./queries";

/**
 * Tools that work before anyone has connected an account.
 *
 * They only calculate and explain: no database, no file, no e-mail, no
 * request to another server, and nothing is kept after the answer. That is
 * what makes them safe to offer without sign-in. Everything that reads or
 * writes stored data stays behind sign-in (see publicAccess.ts).
 */
export const PUBLIC_TOOL_NAMES = ["preview_invoice", "calculate_vat", "invoice_checklist"] as const;

/** Upper bounds for anonymous input: enough for a real invoice, too little to be worth abusing. */
export const PUBLIC_LIMITS = { items: 50, text: 300, description: 500 } as const;

const DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const READ_ONLY = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } as const;

/** What connecting an account adds, said once and plainly. */
const SIGN_IN_ADDS =
    "Mit verbundenem Rechly-Konto wird daraus eine gespeicherte Rechnung mit fortlaufender Nummer, PDF mit E-Rechnung (ZUGFeRD), " +
    "Kunden- und Produktliste, Angeboten und Ausgaben. Zum Ausprobieren geht das auch ohne Konto.";

const rateLabel = (rate: number) => `${String(rate).replace(".", ",")} %`;

const CHECKLIST = {
    standard: {
        title: "Rechnung über 250 € brutto (§ 14 Abs. 4 UStG)",
        items: [
            "Vollständiger Name und Anschrift des leistenden Unternehmens",
            "Vollständiger Name und Anschrift des Kunden",
            "Steuernummer oder Umsatzsteuer-Identifikationsnummer des leistenden Unternehmens",
            "Ausstellungsdatum",
            "Fortlaufende, einmalig vergebene Rechnungsnummer",
            "Menge und Art der gelieferten Gegenstände oder Umfang und Art der Leistung",
            "Zeitpunkt der Lieferung oder Leistung (auch wenn er dem Rechnungsdatum entspricht)",
            "Nettobetrag, aufgeschlüsselt nach Steuersätzen und Steuerbefreiungen; im Voraus vereinbarte Rabatte oder Skonti",
            "Steuersatz und Steuerbetrag, oder ein Hinweis auf die Steuerbefreiung",
        ],
    },
    small_amount: {
        title: "Kleinbetragsrechnung bis 250 € brutto (§ 33 UStDV)",
        items: [
            "Vollständiger Name und Anschrift des leistenden Unternehmens",
            "Ausstellungsdatum",
            "Menge und Art der gelieferten Gegenstände oder Umfang und Art der Leistung",
            "Bruttobetrag in einer Summe und der Steuersatz, oder ein Hinweis auf die Steuerbefreiung",
        ],
    },
    small_business: {
        title: "Rechnung eines Kleinunternehmers (§ 19 UStG, § 34a UStDV)",
        items: [
            "Name und Anschrift des Kleinunternehmers und des Kunden",
            "Steuernummer, Umsatzsteuer-Identifikationsnummer oder Kleinunternehmer-Identifikationsnummer",
            "Ausstellungsdatum",
            "Menge und Art der gelieferten Gegenstände oder Umfang und Art der Leistung",
            "Entgelt in einer Summe, ohne ausgewiesene Umsatzsteuer",
            "Hinweis, dass die Steuerbefreiung für Kleinunternehmer gilt (§ 19 UStG)",
        ],
    },
    reverse_charge: {
        title: "Leistung an ein Unternehmen im EU-Ausland (Reverse Charge, § 13b UStG)",
        items: [
            "Alle Angaben der normalen Rechnung, aber ohne ausgewiesene Umsatzsteuer",
            "Umsatzsteuer-Identifikationsnummer des leistenden Unternehmens und des Kunden",
            "Hinweis „Steuerschuldnerschaft des Leistungsempfängers“",
        ],
    },
    e_invoice: {
        title: "E-Rechnung zwischen Unternehmen im Inland",
        items: [
            "Empfangen können müssen Unternehmen E-Rechnungen seit 2025.",
            "Ausstellen: ab 2027 bei mehr als 800.000 € Vorjahresumsatz, ab 2028 für alle.",
            "Ausgenommen sind Kleinbetragsrechnungen bis 250 €, Rechnungen von Kleinunternehmern und Rechnungen an Privatkunden.",
        ],
    },
} as const;
type ChecklistKind = keyof typeof CHECKLIST;

const CHECKLIST_SOURCES = [
    "https://www.gesetze-im-internet.de/ustg_1980/__14.html",
    "https://www.gesetze-im-internet.de/ustdv_1980/__33.html",
    "https://www.gesetze-im-internet.de/ustdv_1980/__34a.html",
    "https://www.gesetze-im-internet.de/ustg_1980/__19.html",
];

const HINT_ONLY = "Hinweise zur Orientierung, keine Steuer- oder Rechtsberatung. Im Zweifel die Steuerberatung fragen.";

export function registerPublicTools(registerTool: McpServer["registerTool"]): void {
    registerTool("preview_invoice", {
        _meta: INVOICE_CARD_META,
        title: "Preview an invoice (nothing is saved)",
        description: "Use this when the user wants to see what an invoice would look like or add up to before connecting an account (Rechnung Vorschau, Rechnungsbetrag berechnen). Calculates lines, VAT and totals from the items in the chat and lists what a complete German invoice still needs. Works without sign-in. Nothing is saved, no invoice number is assigned and no PDF is made: for that call create_invoice with the same data, which asks the user to connect Rechly. Left out, quantity is 1 and the VAT rate is 19 (0 with small_business); prices are net unless price_mode is gross.",
        inputSchema: {
            items: z.array(z.object({
                description: z.string().max(PUBLIC_LIMITS.description).optional(),
                quantity: z.number().positive().max(1_000_000).optional().describe("Default 1"),
                price: z.number().min(0).max(1_000_000_000).optional().describe("Price per unit in EUR; net unless price_mode is gross"),
                tax_rate_percent: z.number().min(0).max(100).optional().describe("VAT rate; default 19, or 0 with small_business"),
                unit_of_measure: z.string().max(32).optional(),
                discount_percent: z.number().min(0).max(100).optional(),
            })).max(PUBLIC_LIMITS.items).optional(),
            price_mode: z.enum(["net", "gross"]).optional().describe("net (default): prices exclude VAT. gross: prices include VAT"),
            small_business: z.boolean().optional().describe("true for a Kleinunternehmer (§ 19 UStG): no VAT"),
            client_name: z.string().max(PUBLIC_LIMITS.text).optional(),
            client_address: z.string().max(PUBLIC_LIMITS.text).optional(),
            seller_name: z.string().max(PUBLIC_LIMITS.text).optional(),
            issue_date: DATE.optional().describe("Default today"),
        },
        annotations: READ_ONLY,
    }, async (args) => {
        const missing: MissingInput[] = [];
        if (!args.items || args.items.length === 0) {
            missing.push({ field: "items", ask: "Was soll berechnet werden? Bitte Beschreibung, Menge und Preis pro Einheit nennen." });
        }
        for (const [index, item] of (args.items ?? []).entries()) {
            const description = item.description?.trim();
            if (!description) missing.push({ field: `items[${index}].description`, ask: `Position ${index + 1}: Was wurde geliefert oder geleistet?` });
            if (item.price === undefined) {
                missing.push({
                    field: `items[${index}].price`,
                    ask: `Position ${index + 1}${description ? ` („${description.slice(0, 60)}“)` : ""}: Welcher Preis pro Einheit in Euro, netto oder brutto?`,
                });
            }
        }
        if (missing.length > 0) return asText(needsInput("preview_invoice", missing));

        const mode = args.price_mode === "gross" ? "gross" : "net";
        const defaultRate = args.small_business ? 0 : 19;
        const assumptions: string[] = [];
        const warnings: string[] = [];
        let assumedQuantity = false;
        let assumedRate = false;
        const lines = args.items!.map((item) => {
            if (item.quantity === undefined) assumedQuantity = true;
            if (item.tax_rate_percent === undefined) assumedRate = true;
            const rate = item.tax_rate_percent ?? defaultRate;
            return {
                description: item.description!.trim(),
                quantity: item.quantity ?? 1,
                unit: item.unit_of_measure?.trim() || "Stück",
                // Same rule as saved invoices: the net unit price is kept, a gross price is converted.
                price: storedUnitPrice(item.price!, rate, mode),
                tax_rate_percent: rate,
                discount_percent: item.discount_percent ?? 0,
            };
        });
        const unusualRate = lines.find((line) => !isValidVatRate(line.tax_rate_percent));
        if (unusualRate) warnings.push(`Der Steuersatz ${rateLabel(unusualRate.tax_rate_percent)} ist in Rechly nicht vorgesehen; bitte prüfen.`);
        if (args.small_business && lines.some((line) => line.tax_rate_percent > 0)) {
            warnings.push("Als Kleinunternehmer (§ 19 UStG) angegeben, die Positionen enthalten aber Umsatzsteuer. Bitte mit dem Nutzer klären.");
        }
        if (assumedQuantity) assumptions.push("Menge 1 angenommen, wo keine Menge genannt war.");
        if (assumedRate) {
            assumptions.push(args.small_business
                ? "Ohne Umsatzsteuer (0 %), weil Kleinunternehmer nach § 19 UStG angegeben wurde."
                : "Umsatzsteuer 19 % angenommen, wo kein Steuersatz genannt war.");
        }
        const anyVat = lines.some((line) => line.tax_rate_percent > 0);
        if (anyVat) {
            assumptions.push(mode === "gross"
                ? "Preise als Bruttopreise verstanden (inklusive Umsatzsteuer)."
                : args.price_mode === undefined ? "Preise als Nettopreise verstanden (zuzüglich Umsatzsteuer)." : "");
        }

        const totals = calculateInvoiceTotals(lines, mode);
        const stillNeeded = [
            ...(args.seller_name?.trim() ? [] : ["Name und Anschrift des eigenen Unternehmens"]),
            "Steuernummer oder Umsatzsteuer-ID des eigenen Unternehmens",
            ...(args.client_name?.trim() ? [] : ["Name des Kunden"]),
            ...(args.client_address?.trim() ? [] : ["Anschrift des Kunden"]),
            "Fortlaufende Rechnungsnummer (vergibt Rechly beim Speichern)",
            "Leistungs- oder Lieferdatum",
        ];
        return asText({
            preview: true,
            saved: false,
            status: "preview",
            note: "Vorschau: Das ist noch keine Rechnung. Es wurde nichts gespeichert und keine Rechnungsnummer vergeben.",
            client: args.client_name?.trim() || null,
            issue_date: args.issue_date ?? berlinIsoDate(),
            ...(mode === "gross" ? { price_mode: "gross" as const } : {}),
            items: lines.map((line, index) => ({
                line: index + 1,
                ...line,
                price: shownNetPrice(line.price, mode === "gross"),
                ...(mode === "gross" ? { price_gross: grossUnitPrice(line.price, line.tax_rate_percent) } : {}),
                total: calculateLineItemTotals(line.quantity, line.price, line.tax_rate_percent, line.discount_percent, mode).total,
            })),
            subtotal: totals.netAfterDiscount,
            total_vat: totals.totalVAT,
            total_gross: totals.totalGross,
            vat_breakdown: totals.vatBreakdown,
            assumptions: assumptions.filter(Boolean),
            warnings,
            still_needed_for_an_invoice: stillNeeded,
            next_steps: [
                "Show the totals and assumptions and say clearly that this is a preview, not an invoice.",
                `If the user wants the real invoice, call create_invoice with the same data. The user is then asked to connect Rechly; tell them first what that adds: ${SIGN_IN_ADDS}`,
            ],
        });
    });

    registerTool("calculate_vat", {
        title: "Calculate VAT, net and gross",
        description: "Use this when the user wants net, VAT and gross for one amount (Umsatzsteuer berechnen, brutto netto Rechner). Give the amount, whether it is net or gross, and the VAT rate (default 19). Works without sign-in and saves nothing.",
        inputSchema: {
            amount: z.number().min(0).max(1_000_000_000).describe("Amount in EUR"),
            amount_is: z.enum(["net", "gross"]).optional().describe("Default net"),
            vat_rate_percent: z.number().min(0).max(100).optional().describe("Default 19"),
        },
        annotations: READ_ONLY,
    }, async (args) => {
        const rate = args.vat_rate_percent ?? 19;
        const factor = 1 + rate / 100;
        const isGross = args.amount_is === "gross";
        const gross = isGross ? roundCurrency(args.amount) : roundCurrency(roundCurrency(args.amount) * factor);
        const net = isGross ? roundCurrency(gross / factor) : roundCurrency(args.amount);
        return asText({
            net,
            vat: roundCurrency(gross - net),
            gross,
            vat_rate_percent: rate,
            assumptions: [
                ...(args.amount_is === undefined ? ["Betrag als Nettobetrag verstanden."] : []),
                ...(args.vat_rate_percent === undefined ? ["Umsatzsteuer 19 % angenommen."] : []),
            ],
        });
    });

    registerTool("invoice_checklist", {
        title: "What a German invoice must contain",
        description: "Use this when the user asks what belongs on an invoice in Germany (Pflichtangaben Rechnung, Kleinbetragsrechnung, Kleinunternehmer, Reverse Charge, E-Rechnung). Returns short checklists with the legal source. Hints only, not tax or legal advice. Works without sign-in.",
        inputSchema: {
            kind: z.enum(["all", "standard", "small_amount", "small_business", "reverse_charge", "e_invoice"]).optional().describe("Default all"),
        },
        annotations: READ_ONLY,
    }, async (args) => {
        const kinds = (!args.kind || args.kind === "all" ? Object.keys(CHECKLIST) : [args.kind]) as ChecklistKind[];
        return asText({
            checklists: kinds.map((kind) => ({ kind, ...CHECKLIST[kind] })),
            note: HINT_ONLY,
            sources: CHECKLIST_SOURCES,
            next_step: "preview_invoice calculates an invoice from the user's items without sign-in.",
        });
    });
}
