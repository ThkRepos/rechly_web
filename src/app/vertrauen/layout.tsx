import { createPageMetadata } from "@/lib/seo";

export const metadata = createPageMetadata({
    title: "Vertrauen & Sicherheit: Hosting, Verschlüsselung, Prüfungen",
    description:
        "Wo Rechly gehostet wird, welche Dienstleister beteiligt sind, wie Daten verschlüsselt, exportiert und gelöscht werden und wie E-Rechnungen geprüft werden.",
    path: "/vertrauen",
});

export default function VertrauenLayout({ children }: Readonly<{ children: React.ReactNode }>) {
    return children;
}
