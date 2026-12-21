import { createPageMetadata } from "@/lib/seo";

export const metadata = createPageMetadata({
    title: "Rechly-Konto und Daten löschen",
    description:
        "So löschen Sie Ihr Rechly-Konto und alle zugehörigen Daten: in der App, im Browser oder per E-Mail. Was gelöscht wird und was Sie vorher sichern sollten.",
    path: "/konto-loeschen",
});

export default function KontoLoeschenLayout({
    children,
}: Readonly<{ children: React.ReactNode }>) {
    return children;
}
