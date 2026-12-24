import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { gtbSignInOnly } from "@/lib/gtb/sites";

export const metadata: Metadata = {
    title: { absolute: "Neues Passwort setzen | Rechly" },
    robots: { index: false, follow: false },
};

export default async function ResetPasswordLayout({ children }: { children: React.ReactNode }) {
    await connection(); // The setting is read when the page is opened, not when it is built.
    if (gtbSignInOnly()) redirect("/login");
    return children;
}
