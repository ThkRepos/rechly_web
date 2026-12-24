import { notFound, redirect } from "next/navigation";
import { gtbSignInOnly } from "@/lib/gtb/sites";
import AuthShell from "@/components/auth/AuthShell";
import AuthorizeFlow from "@/components/mcp/AuthorizeFlow";
import { createAdminClient, getLoggedInUser } from "@/lib/appwrite-server";
import { isMcpEnabled } from "@/lib/features";
import { getIssuer, isExpectedResource, parseAuthorizeParams, resolveClient } from "@/lib/mcp/oauth";
import { parseScopes } from "@/lib/mcp/store";

export const dynamic = "force-dynamic";

/**
 * OAuth authorize page ("Login with Rechly"). The request is validated
 * server-side against the registered client before anything renders;
 * invalid requests get a plain error — never a redirect to an
 * unvalidated URI.
 */
export default async function AuthorizePage({
    searchParams,
}: {
    searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
    if (!isMcpEnabled()) notFound();
    const raw = await searchParams;
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(raw)) {
        if (typeof value === "string") params.set(key, value);
    }

    const parsed = parseAuthorizeParams(params);
    let invalid = !parsed.ok || (parsed.ok && !isExpectedResource(parsed.value.resource, getIssuer()));
    let clientName = "";
    if (parsed.ok) {
        try {
            const { databases } = await createAdminClient();
            const client = await resolveClient(databases, parsed.value.clientId);
            if (!client || !client.redirectUris.includes(parsed.value.redirectUri)) {
                invalid = true;
            } else {
                clientName = client.clientName;
            }
        } catch {
            invalid = true;
        }
    }

    const user = invalid ? null : await getLoggedInUser();
    // Without passwords the sign-in happens on its own page and comes back here.
    if (!invalid && !user && gtbSignInOnly()) {
        redirect(`/login?next=${encodeURIComponent(`/oauth/authorize?${params.toString().replaceAll("+", "%20")}`)}`);
    }

    return (
        <AuthShell mode="login" title="Rechly" subtitle="">
            {invalid || !parsed.ok ? (
                <p className="text-sm text-destructive">
                    Diese Verbindungsanfrage ist ungültig oder abgelaufen. / This connection request is invalid or expired.
                </p>
            ) : (
                <AuthorizeFlow
                    request={{
                        clientId: parsed.value.clientId,
                        clientName,
                        redirectUri: parsed.value.redirectUri,
                        codeChallenge: parsed.value.codeChallenge,
                        scope: parsed.value.scope,
                        state: parsed.value.state,
                        scopes: parseScopes(parsed.value.scope),
                        resource: parsed.value.resource,
                    }}
                    account={user ? { email: user.email || null, isGuest: !user.email } : null}
                />
            )}
        </AuthShell>
    );
}
