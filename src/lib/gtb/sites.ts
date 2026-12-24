import { getSiteUrl } from "@/lib/env";

/** One company with its own address: only its account opens there. */
export interface CompanySite {
    host: string;
    userId: string;
    /** Public origin, for links and origin checks. */
    origin: string;
}

const ENTRY = /^([a-z0-9][a-z0-9.-]*(?::\d{1,5})?)=([A-Za-z0-9][A-Za-z0-9._-]{0,35})$/;

/**
 * GTB_SIGN_IN_SITES lists `address=account ID`, separated by commas. The host must be the domain of
 * the company's GTB seal, because the phone shows that domain before the approval. A broken list
 * throws, so an address never opens for the wrong account.
 */
export function companySites(env: Record<string, string | undefined> = process.env): CompanySite[] {
    if (env.RECHLY_DESKTOP === "1") return [];
    const sites = (env.GTB_SIGN_IN_SITES ?? "").split(",").map((entry) => entry.trim()).filter(Boolean).map((entry) => {
        const match = ENTRY.exec(entry);
        if (!match) throw new Error("GTB_SIGN_IN_SITES must list address=account ID, separated by commas");
        const [, host, userId] = match;
        const local = env.NODE_ENV !== "production" && /^(localhost|127\.0\.0\.1|[a-z0-9-]+\.localhost)(:|$)/.test(host);
        return { host, userId, origin: `${local ? "http" : "https"}://${host}` };
    });
    if (new Set(sites.map((site) => site.host)).size !== sites.length) throw new Error("GTB_SIGN_IN_SITES names an address twice");
    return sites;
}

/** With company addresses the GTB phone is the only way in, on every address of this installation. */
export const gtbSignInOnly = () => companySites().length > 0;

type WithHeaders = { headers: { get(name: string): string | null } };

/** The company behind the address of this request, or null on the general address. Reads only Host, like the middleware. */
export function companySite(request: WithHeaders): CompanySite | null {
    const host = request.headers.get("host")?.toLowerCase();
    return companySites().find((site) => site.host === host) ?? null;
}

/** Public address the user is on. Only configured addresses count, so a forged Host never gets into a link. */
export function siteUrlOf(request: WithHeaders): string {
    return companySite(request)?.origin ?? getSiteUrl();
}
