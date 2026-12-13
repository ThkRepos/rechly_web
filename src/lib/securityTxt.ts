import { getContactEmail, getRepoUrl, getSiteUrl } from "@/lib/env";

const VALID_FOR_DAYS = 180;

/**
 * security.txt (RFC 9116): where to report a vulnerability. The contact and
 * the addresses come from the configuration of this installation, the same
 * values the trust page shows. The file is written on each request, so
 * "Expires" always lies ahead.
 */
export function securityTxt(now: Date): string {
    const expires = new Date(now.getTime() + VALID_FOR_DAYS * 24 * 60 * 60 * 1000);
    expires.setUTCHours(0, 0, 0, 0);
    return [
        `Contact: mailto:${getContactEmail()}`,
        `Expires: ${expires.toISOString()}`,
        "Preferred-Languages: de, en",
        `Canonical: ${getSiteUrl()}/.well-known/security.txt`,
        `Policy: ${getRepoUrl()}/blob/main/SECURITY.md`,
        "",
    ].join("\n");
}
