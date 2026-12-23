/**
 * Statutory default interest rates (Verzugszinsen) under German law:
 * - § 247 BGB: Basiszinssatz determined semi-annually by Deutsche Bundesbank
 * - § 288 Abs. 1 BGB: B2C (Verbraucher) = Basiszinssatz + 5 percentage points
 * - § 288 Abs. 2 BGB: B2B (Geschäftskunden) = Basiszinssatz + 9 percentage points
 * - § 288 Abs. 5 BGB: Statutory 40 € default compensation fee (Verzugspauschale) for B2B claims!
 */

export interface BasiszinssatzPeriod {
    from: string; // YYYY-MM-DD
    to: string; // YYYY-MM-DD or open
    rate: number; // e.g. 2.27
}

// Historical and current Bundesbank base rates (§ 247 BGB)
export const BUNDESBANK_BASE_RATES: BasiszinssatzPeriod[] = [
    // Newest first. The newest period stays open until the next value is
    // published (1 January / 1 July); see calculateVerzugszinsen.
    { from: "2027-01-01", to: "2027-06-30", rate: 2.02 },
    { from: "2026-07-01", to: "2026-12-31", rate: 1.52 },
    { from: "2026-01-01", to: "2026-06-30", rate: 1.27 },
    { from: "2025-07-01", to: "2025-12-31", rate: 1.27 },
    { from: "2025-01-01", to: "2025-06-30", rate: 2.27 },
    { from: "2024-07-01", to: "2024-12-31", rate: 3.37 },
    { from: "2024-01-01", to: "2024-06-30", rate: 3.62 },
    { from: "2023-07-01", to: "2023-12-31", rate: 3.12 },
    { from: "2023-01-01", to: "2023-06-30", rate: 1.62 },
    { from: "2022-07-01", to: "2022-12-31", rate: -0.88 },
];

export interface VerzugszinsResult {
    principalAmount: number;
    startDate: string;
    endDate: string;
    isB2B: boolean;
    totalDays: number;
    interestAmount: number;
    lumpSum40Eur: number;
    totalAmountDue: number;
    periodBreakdown: Array<{
        periodLabel: string;
        baseRate: number;
        applicableRate: number;
        days: number;
        periodInterest: number;
    }>;
}

export function calculateVerzugszinsen(
    principal: number,
    dueDate: string,
    calcDate: string,
    isB2B: boolean
): VerzugszinsResult {
    const start = new Date(dueDate);
    const end = new Date(calcDate);

    // Default starts the day AFTER the due date (§ 187 Abs. 1 BGB)
    const effectiveStart = new Date(start);
    effectiveStart.setDate(effectiveStart.getDate() + 1);

    if (effectiveStart > end || isNaN(start.getTime()) || isNaN(end.getTime()) || principal <= 0) {
        return {
            principalAmount: principal,
            startDate: dueDate,
            endDate: calcDate,
            isB2B,
            totalDays: 0,
            interestAmount: 0,
            lumpSum40Eur: 0,
            totalAmountDue: principal,
            periodBreakdown: [],
        };
    }

    const margin = isB2B ? 9.0 : 5.0;
    const breakdown: VerzugszinsResult["periodBreakdown"] = [];
    let totalInterest = 0;
    let totalDays = 0;

    // Split across Bundesbank base rate half-year intervals; days are
    // counted as whole calendar days (both ends inclusive), in UTC so
    // half-year boundaries and time zones never add or drop a day.
    const dayIndex = (iso: string) => Math.floor(Date.parse(iso.slice(0, 10) + "T00:00:00Z") / 86_400_000);
    const firstDay = dayIndex(dueDate) + 1;
    const lastDay = dayIndex(calcDate);
    BUNDESBANK_BASE_RATES.forEach((period, index) => {
        const pStart = dayIndex(period.from);
        // The newest period applies until the next rate is published.
        const open = index === 0;
        const pEnd = open ? Number.POSITIVE_INFINITY : dayIndex(period.to);

        const overlapStart = Math.max(firstDay, pStart);
        const overlapEnd = Math.min(lastDay, pEnd);

        if (overlapStart <= overlapEnd) {
            const days = overlapEnd - overlapStart + 1;

            if (days > 0) {
                const applicableRate = period.rate + margin;
                // German statutory interest formula: Betrag * Zinssatz / 100 * (Tage / 365)
                const interest = (principal * (applicableRate / 100) * days) / 365;

                totalInterest += interest;
                totalDays += days;

                breakdown.push({
                    periodLabel: open && lastDay > dayIndex(period.to)
                        ? `ab ${period.from} (letzter veröffentlichter Satz)`
                        : `${period.from} bis ${period.to}`,
                    baseRate: period.rate,
                    applicableRate: Math.round(applicableRate * 100) / 100,
                    days,
                    periodInterest: Math.round(interest * 100) / 100,
                });
            }
        }
    });

    const lumpSum = isB2B ? 40.0 : 0.0;
    const roundedInterest = Math.round(totalInterest * 100) / 100;
    const totalAmount = Math.round((principal + roundedInterest + lumpSum) * 100) / 100;

    return {
        principalAmount: principal,
        startDate: dueDate,
        endDate: calcDate,
        isB2B,
        totalDays,
        interestAmount: roundedInterest,
        lumpSum40Eur: lumpSum,
        totalAmountDue: totalAmount,
        periodBreakdown: breakdown,
    };
}

/** The base rate in force on a day. A rate published ahead of its start date does not count yet. */
export function getBaseRateOn(dateISO: string): BasiszinssatzPeriod {
    const day = dateISO.slice(0, 10);
    return BUNDESBANK_BASE_RATES.find((period) => period.from <= day) ?? BUNDESBANK_BASE_RATES[BUNDESBANK_BASE_RATES.length - 1];
}

