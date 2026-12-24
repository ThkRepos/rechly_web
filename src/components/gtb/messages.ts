import { ApiError } from "@/lib/apiClient";

/** German and English text for the codes of the GTB routes. */
const ERRORS: Record<string, [string, string]> = {
    no_client: ["Diese Rechnung hat keinen Kunden.", "This invoice has no client."],
    not_final: ["Nur versendete oder bezahlte Rechnungen können zugestellt werden.", "Only sent or paid invoices can be delivered."],
    invalid_seal: ["Das ist keine gültige Siegel-ID. Sie beginnt mit GS-.", "This is not a valid seal ID. It starts with GS-."],
    invalid_challenge: [
        "Das ist kein Prüftext von GTB. Er beginnt mit gtb-siegel-shop-key-v1.",
        "This is not a check text from GTB. It starts with gtb-siegel-shop-key-v1.",
    ],
    recipient_refused: [
        "GTB kennt dieses Unternehmen nicht, sein Siegel ist nicht gültig, oder der Kunde ist schon anders zugeordnet.",
        "GTB does not know this company, its seal is not valid, or the client is already assigned differently.",
    ],
    recipient_required: ["Bitte zuerst den Empfänger zuordnen.", "Please assign the recipient first."],
    number_unsupported: [
        "GTB erlaubt in der Rechnungsnummer nur Buchstaben, Ziffern und Bindestriche, höchstens 32 Zeichen.",
        "GTB only allows letters, digits and hyphens in the invoice number, 32 characters at most.",
    ],
    too_large: ["Die PDF ist größer als 2 MB.", "The PDF is larger than 2 MB."],
    "Validation failed": [
        "Der Rechnung fehlen Pflichtangaben. Der Download als ZUGFeRD zeigt, welche.",
        "The invoice lacks required details. The ZUGFeRD download shows which ones.",
    ],
    gtb_access: [
        "GTB hat den Zugang abgelehnt. Bitte Siegel-ID und hinterlegten Schlüssel prüfen.",
        "GTB refused the access. Please check the seal ID and the registered key.",
    ],
    gtb_unavailable: [
        "GTB ist gerade nicht erreichbar. Eine begonnene Zustellung wird beim nächsten Öffnen fortgesetzt.",
        "GTB cannot be reached right now. A delivery that has started continues the next time you open this page.",
    ],
};

export const gtbErrorText = (error: unknown, german: boolean): string => {
    const text = error instanceof ApiError ? ERRORS[error.message] : undefined;
    const [de, en] = text ?? ["Das hat nicht geklappt. Bitte später erneut versuchen.", "That did not work. Please try again later."];
    return german ? de : en;
};
