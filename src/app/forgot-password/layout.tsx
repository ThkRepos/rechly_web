import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { gtbSignInOnly } from "@/lib/gtb/sites";

export const metadata: Metadata = {
    title: { absolute: "Passwort vergessen | Rechly" },
    robots: { index: false, follow: false },
};

export default async function ForgotPasswordLayout({ children }: { children: React.ReactNode }) {
    await connection(); // The setting is read when the page is opened, not when it is built.
    if (gtbSignInOnly()) redirect("/login");
    return children;
}
