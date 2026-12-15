/**
 * Statutory German tax rates, Gewerbesteuer Hebesätze, and BMF travel per-diems.
 */

export interface MunicipalityHebesatz {
    city: string;
    hebesatz: number; // percentage, e.g. 490
    state: string;
}

export const TOP_MUNICIPALITIES: MunicipalityHebesatz[] = [
    { city: "München", hebesatz: 490, state: "BY" },
    { city: "Frankfurt am Main", hebesatz: 460, state: "HE" },
    { city: "Berlin", hebesatz: 410, state: "BE" },
    { city: "Hamburg", hebesatz: 470, state: "HH" },
    { city: "Köln", hebesatz: 475, state: "NW" },
    { city: "Düsseldorf", hebesatz: 440, state: "NW" },
    { city: "Stuttgart", hebesatz: 430, state: "BW" },
    { city: "Leipzig", hebesatz: 460, state: "SN" },
    { city: "Dresden", hebesatz: 450, state: "SN" },
    { city: "Nürnberg", hebesatz: 467, state: "BY" },
    { city: "Bremen", hebesatz: 460, state: "HB" },
    { city: "Hannover", hebesatz: 480, state: "NI" },
    { city: "Dortmund", hebesatz: 485, state: "NW" },
    { city: "Essen", hebesatz: 479, state: "NW" },
    { city: "Duisburg", hebesatz: 495, state: "NW" },
    { city: "Bonn", hebesatz: 537, state: "NW" },
    { city: "Wiesbaden", hebesatz: 460, state: "HE" },
    { city: "Mannheim", hebesatz: 430, state: "BW" },
    { city: "Augsburg", hebesatz: 470, state: "BY" },
    { city: "Münster", hebesatz: 460, state: "NW" },
    { city: "Monheim am Rhein (Niedrighebesatz)", hebesatz: 250, state: "NW" },
    { city: "Grünwald (Niedrighebesatz)", hebesatz: 240, state: "BY" },
    { city: "Zossen (Niedrighebesatz)", hebesatz: 270, state: "BB" },
];

export interface GewerbesteuerResult {
    profit: number;
    entityType: "freiberufler" | "einzelunternehmen" | "kapitalgesellschaft";
    hebesatz: number;
    allowance: number; // Freibetrag
    taxableProfit: number;
    steuermessbetrag: number;
    gewerbesteuer: number;
    estAnrechnungMax: number; // § 35 EStG credit (4.0 * Steuermessbetrag)
    effectiveBurden: number;
    notes: string[];
}

export function calculateGewerbesteuer(
    profit: number,
    entityType: "freiberufler" | "einzelunternehmen" | "kapitalgesellschaft",
    hebesatz: number
): GewerbesteuerResult {
    if (entityType === "freiberufler") {
        return {
            profit,
            entityType,
            hebesatz,
            allowance: profit,
            taxableProfit: 0,
            steuermessbetrag: 0,
            gewerbesteuer: 0,
            estAnrechnungMax: 0,
            effectiveBurden: 0,
            notes: [
                "Als Freiberufler nach § 18 EStG (z. B. IT-Berater, Designer, Ärzte, Anwälte, Journalisten) bist du kraft Gesetzes von der Gewerbesteuer befreit.",
                "Es fällt keine Gewerbesteuer an, unabhängig von der Höhe des Gewinns.",
            ],
        };
    }

    const allowance = entityType === "einzelunternehmen" ? 24500 : 0;
    // § 11 Abs. 1 S. 3 GewStG: the Gewerbeertrag is rounded down to full 100 € before the allowance.
    const taxableProfit = Math.max(0, Math.floor(Math.max(0, profit) / 100) * 100 - allowance);
    // § 11 Abs. 2 GewStG: Steuermesszahl ist 3,5%
    const steuermessbetrag = Math.round(taxableProfit * 0.035 * 100) / 100;
    const gewerbesteuer = Math.round(steuermessbetrag * (hebesatz / 100) * 100) / 100;

    // § 35 EStG allows individuals/partnerships to offset up to 4.0x the Steuermessbetrag against income tax
    const estAnrechnungMax =
        entityType === "einzelunternehmen"
            ? Math.min(gewerbesteuer, Math.round(steuermessbetrag * 4.0 * 100) / 100)
            : 0;

    const effectiveBurden = Math.max(0, gewerbesteuer - estAnrechnungMax);

    const notes: string[] = [];
    if (entityType === "einzelunternehmen") {
        notes.push("Gesetzlicher Freibetrag von 24.500 € nach § 11 Abs. 1 GewStG angewendet.");
        if (hebesatz <= 400) {
            notes.push(
                `Bei einem Hebesatz von ${hebesatz}% wird die Gewerbesteuer über § 35 EStG nahezu vollständig (Faktor 4,0) auf deine persönliche Einkommensteuer angerechnet!`
            );
        } else {
            notes.push(
                `Da der Hebesatz über 400% liegt, verbleibt eine geringe effektive Mehrbelastung von ca. ${effectiveBurden.toFixed(2)} € nach § 35 EStG Anrechnung.`
            );
        }
    } else {
        notes.push("GmbH / UG unterliegen ab dem ersten Euro Gewinn der Gewerbesteuer (kein Freibetrag).");
        notes.push("Die Gewerbesteuer ist keine Betriebsausgabe (§ 4 Abs. 5b EStG; gilt für alle Unternehmen).");
    }

    return {
        profit,
        entityType,
        hebesatz,
        allowance,
        taxableProfit,
        steuermessbetrag,
        gewerbesteuer,
        estAnrechnungMax,
        effectiveBurden,
        notes,
    };
}

// BMF per-diem allowances (§ 9 Abs. 4a EStG)
export interface CountryPerDiem {
    country: string;
    fullDay: number; // 24h
    partialDay: number; // arrival/departure or >8h
}

/**
 * Foreign rates from the BMF-Schreiben of 5 December 2025 (valid from
 * 1 January 2026; § 9 Abs. 4a EStG). Update when the next letter is out.
 */
export const PER_DIEM_SOURCE = "BMF-Schreiben vom 05.12.2025, gültig ab 1. Januar 2026";

export const POPULAR_PER_DIEMS: CountryPerDiem[] = [
    { country: "Deutschland", fullDay: 28, partialDay: 14 },
    { country: "Österreich", fullDay: 50, partialDay: 33 },
    { country: "Schweiz (Bern)", fullDay: 82, partialDay: 55 },
    { country: "Schweiz (übrige Orte, z. B. Zürich, Genf)", fullDay: 70, partialDay: 47 },
    { country: "Frankreich (Paris)", fullDay: 58, partialDay: 39 },
    { country: "Frankreich (übrige Orte)", fullDay: 53, partialDay: 36 },
    { country: "Niederlande", fullDay: 58, partialDay: 39 },
    { country: "Italien (Rom)", fullDay: 48, partialDay: 32 },
    { country: "Italien (Mailand und übrige Orte)", fullDay: 42, partialDay: 28 },
    { country: "Spanien (Madrid)", fullDay: 42, partialDay: 28 },
    { country: "Spanien (Barcelona und übrige Orte)", fullDay: 34, partialDay: 23 },
    { country: "Großbritannien (London)", fullDay: 66, partialDay: 44 },
    { country: "USA (New York City)", fullDay: 66, partialDay: 44 },
    { country: "USA (San Francisco)", fullDay: 59, partialDay: 40 },
    { country: "Polen (Warschau)", fullDay: 40, partialDay: 27 },
    { country: "Polen (übrige Orte)", fullDay: 34, partialDay: 23 },
];
