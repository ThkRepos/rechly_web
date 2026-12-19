/**
 * Small models sometimes drop an agreed discount and write "ohne Abzug"
 * instead. If the user typed a Skonto and the terms do not mention one,
 * it is put back from the user's own words.
 */
export function keepSkonto(
    promptText: string,
    terms: string | null,
    dueDays: number | null | undefined,
): string | null {
    const percent = promptText.match(/(\d+(?:[.,]\d+)?)\s*(?:%|prozent)\s*skonto/i)?.[1];
    if (!percent || (terms && /skonto/i.test(terms))) return terms;
    return dueDays
        ? `Zahlbar innerhalb von ${dueDays} Tagen. ${percent} % Skonto.`
        : `${percent} % Skonto.`;
}
