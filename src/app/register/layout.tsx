import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { gtbSignInOnly } from "@/lib/gtb/sites";

export const metadata: Metadata = {
    title: "Registrieren",
    description:
        "Erstelle dein Rechly-Konto, um Rechnungen online zu schreiben und deine Kunden zentral zu verwalten.",
    alternates: {
        canonical: "/register",
    },
    robots: {
        index: false,
        follow: false,
    },
};

export default async function RegisterLayout({
    children,
}: Readonly<{ children: React.ReactNode }>) {
    await connection(); // The setting is read when the page is opened, not when it is built.
    if (gtbSignInOnly()) redirect("/login");
    return children;
}
