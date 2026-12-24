import type { Metadata } from "next";
import { headers } from "next/headers";
import CompanyLogin from "@/components/gtb/CompanyLogin";
import { companySite, gtbSignInOnly } from "@/lib/gtb/sites";

export const metadata: Metadata = {
    title: "Anmelden",
    description:
        "Melde dich bei Rechly an, um Rechnungen, Kunden und Zahlungserinnerungen zu verwalten.",
    alternates: {
        canonical: "/login",
    },
    robots: {
        index: false,
        follow: false,
    },
};

export default async function LoginLayout({
    children,
}: Readonly<{ children: React.ReactNode }>) {
    const site = companySite({ headers: await headers() });
    return gtbSignInOnly() ? <CompanyLogin atCompany={site !== null} /> : children;
}
