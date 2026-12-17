import type { Metadata } from "next";
import AuthShell from "@/components/auth/AuthShell";
import SaveGuestAccountForm from "@/components/mcp/SaveGuestAccountForm";
import { createAdminClient } from "@/lib/appwrite-server";
import { verifyAccountLink } from "@/lib/mcp/accountLinks";
import { getFileSigningSecret } from "@/lib/mcp/fileLinks";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Konto sichern", robots: { index: false, follow: false } };

/**
 * "Keep your test data": a guest from an AI chat opens the signed link
 * from the get_signup_link tool and turns the trial into a normal account.
 */
export default async function SaveGuestAccountPage({
    searchParams,
}: {
    searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
    const raw = (await searchParams).t;
    const token = typeof raw === "string" ? raw : "";
    const secret = getFileSigningSecret();
    const link = secret && token ? verifyAccountLink(secret, token) : null;

    let state: "ok" | "invalid" | "done" = link ? "ok" : "invalid";
    if (link) {
        try {
            const { users } = await createAdminClient();
            const user = await users.get(link.userId);
            if (user.email) state = "done";
        } catch {
            state = "invalid";
        }
    }

    return (
        <AuthShell mode="register" title="Rechly" subtitle="">
            <SaveGuestAccountForm token={token} state={state} />
        </AuthShell>
    );
}
