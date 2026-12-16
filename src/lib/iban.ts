/**
 * Display an IBAN the way banks print it: groups of four characters
 * ("DE89 3704 0044 0532 0130 00"). Copy and payment payloads keep the
 * compact form; this is for reading only.
 */
export function formatIban(value: string): string {
    const compact = value.replace(/\s+/g, "").toUpperCase();
    return compact.replace(/(.{4})(?=.)/g, "$1 ");
}
