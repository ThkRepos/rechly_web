import KeywordLandingPage from "@/components/landing/KeywordLandingPage";
import { createPageMetadata } from "@/lib/seo";

const path = "/e-rechnung-software";

export const metadata = createPageMetadata({
    title: "E-Rechnung-Software: XRechnung & ZUGFeRD erstellen",
    description:
        "Kostenlose E-Rechnung Software für Deutschland: XRechnung 3.0 & ZUGFeRD 2.3 (EN 16931) erstellen, ansehen und exportieren. Kostenlos, Open Source und ohne Abo.",
    path,
    type: "article",
    keywords: [
        "E-Rechnung Software",
        "XRechnung Software",
        "Software E-Rechnungen",
        "E-Rechnung kostenlos",
        "ZUGFeRD erstellen",
        "XRechnung Generator",
        "E-Rechnungspflicht Deutschland",
    ],
});

export default function ERechnungSoftwarePage() {
    return (
        <KeywordLandingPage
            path={path}
            tutorial={{ slug: "e-rechnung-erstellen", heading: "Im Video: ZUGFeRD und XRechnung erstellen" }}
            eyebrow="E-RECHNUNG SOFTWARE"
            title="E-Rechnung Software kostenlos: XRechnung & ZUGFeRD nach EN 16931"
            intro="Seit 2025 müssen Unternehmen in Deutschland E-Rechnungen empfangen können; die Pflicht zum Ausstellen folgt 2027/2028. Mit Rechly erstellst, prüfst und exportierst du elektronische Rechnungen im XML-Format (XRechnung 3.0) und als hybrides PDF (ZUGFeRD 2.3) – kostenlos und Open Source."
            summary="Rechly deckt den kompletten E-Rechnungs-Lebenszyklus ab: Valide XML-Generierung nach EN 16931, Leitweg-ID-Prüfung für öffentliche Auftraggeber (B2G), Rechnungsprüfung mit integriertem Viewer und unkomplizierter PDF-Export."
            keywordPills={[
                "E-Rechnung Software kostenlos",
                "XRechnung 3.0",
                "ZUGFeRD 2.3",
                "EN 16931 konform",
                "Leitweg-ID Prüfung",
            ]}
            sections={[
                {
                    title: "E-Rechnungspflicht 2025 bis 2028: Was gilt für dein Unternehmen?",
                    body: [
                        "Mit dem Wachstumschancengesetz müssen alle inländischen Unternehmen seit dem 1. Januar 2025 E-Rechnungen im strukturierten elektronischen Format empfangen können. Ab 2027 müssen Unternehmen mit mehr als 800.000 € Vorjahresumsatz E-Rechnungen ausstellen, ab 2028 alle; bis dahin sind PDF- oder Papierrechnungen übergangsweise zulässig.",
                        "Rechly unterstützt beide führenden Standards in Deutschland: XRechnung (reine XML-Datei, UN/CEFACT CII) und ZUGFeRD (druckbares PDF/A-3 mit eingebetteter XML-Datei). Damit bist du sowohl für private Geschäftskunden als auch für Behörden (B2G) optimal aufgestellt.",
                    ],
                    bullets: [
                        "EN 16931 konforme XML-Syntax (UN/CEFACT CII); der Viewer liest auch UBL",
                        "Unterstützung aller Pflichtfelder inklusive Käuferreferenz (Leitweg-ID)",
                        "ZUGFeRD 2.3 im Profil EN 16931 (Comfort) mit maschinenlesbarem Datensatz",
                        "Keine Abhängigkeit von kostenpflichtigen Cloud-Portalen",
                    ],
                },
                {
                    title: "Wie Rechly E-Rechnungen einfach macht",
                    body: [
                        "Viele Softwareanbieter verlangen für das E-Rechnungsmodul teure Zusatzabos. Bei Rechly ist die E-Rechnung vollwertiger Kernbestandteil der kostenlosen Software – sowohl in der Web-App als auch in der offline nutzbaren Desktop-App.",
                        "Du erfasst deine Rechnung ganz normal in der gewohnten Eingabemaske. Mit einem einzigen Klick erzeugt Rechly neben dem gewohnten PDF-Dokument die standardkonforme XRechnung-XML oder bettet die Daten direkt als ZUGFeRD ein.",
                    ],
                    bullets: [
                        "1-Klick-Export für XRechnung 3.0 und ZUGFeRD 2.3",
                        "Integrierter Leitweg-ID-Validator prüft Aufbau und Prüfziffer vor dem Versand",
                        "Kostenloser integrierter E-Rechnung Viewer zur Sichtprüfung",
                        "DATEV-Export für die nahtlose Übergabe an das Steuerbüro",
                    ],
                },
                {
                    title: "Sicherheit & Datenschutz: Deine Rechnungsdaten gehören dir",
                    body: [
                        "Gerade bei E-Rechnungen fallen sensible Geschäftsdaten an: Umsätze, Kundenadressen, Zahlungskonditionen und Bankdaten. Rechly ist Open Source und speichert Daten wahlweise auf einem eigenen Server in der EU (Rechenzentrum in Helsinki, Finnland) oder mit Rechly Desktop komplett lokal auf deinem Rechner.",
                    ],
                },
            ]}
            faqs={[
                {
                    question: "Ist die E-Rechnung-Funktion in Rechly kostenlos?",
                    answer: "Ja. Als Open-Source-Software gibt es bei Rechly keine Rechnungsbegrenzung, keine Paywall und keine versteckten Gebühren für den XML-Export.",
                },
                {
                    question: "Was ist der Unterschied zwischen XRechnung und ZUGFeRD?",
                    answer: "XRechnung ist eine reine, maschinenlesbare XML-Datei ohne visuelle Darstellung, die vor allem von Bundes- und Landesbehörden verlangt wird. ZUGFeRD ist ein hybrides Format: Eine für Menschen lesbare PDF-Datei, in die dieselben XML-Rechnungsdaten unsichtbar eingebettet sind.",
                },
                {
                    question: "Was bedeutet die Leitweg-ID bei E-Rechnungen?",
                    answer: "Die Leitweg-ID ist eine Adressierungsnummer für Rechnungen an die öffentliche Verwaltung in Deutschland (B2G). Sie stellt sicher, dass die Rechnung im Behördennetzwerk automatisch der richtigen Dienststelle zugeordnet wird.",
                },
            ]}
            clusterLinks={[
                {
                    href: "/tools/e-rechnung-viewer",
                    title: "Kostenloser E-Rechnung & XRechnung Viewer",
                    description:
                        "Öffnen und prüfen Sie XRechnung-XML und ZUGFeRD-PDFs kostenlos direkt im Browser ohne Upload.",
                },
                {
                    href: "/tools/ust-idnr-pruefen",
                    title: "USt-IdNr. prüfen (VIES) – kostenlos",
                    description:
                        "Umsatzsteuer-IDs von B2B-Kunden in Deutschland und der EU live über EU-VIES prüfen.",
                },
                {
                    href: "/tools/girocode-generator",
                    title: "GiroCode Generator für Rechnungen",
                    description:
                        "SEPA-QR-Code (EPC-QR) als PNG für schnelle Überweisungen auf Ihrer Rechnung erstellen.",
                },
                {
                    href: "/tools/leitweg-id-pruefen",
                    title: "Leitweg-ID Prüfer",
                    description:
                        "Format und Prüfziffer Ihrer Leitweg-ID vor dem Rechnungsversand an Behörden prüfen.",
                },
                {
                    href: "/desktop",
                    title: "Rechly Desktop (E-Rechnung offline)",
                    description:
                        "XRechnung 3.0 und ZUGFeRD 2.3 lokal auf Windows und macOS ohne Cloud erstellen.",
                },
                {
                    href: "/lexikon/e-rechnung-pflicht",
                    title: "E-Rechnungspflicht 2025–2028",
                    description:
                        "Fristen, Übergangsregelungen und Ausnahmen für deutsche Unternehmen im Detail.",
                },
            ]}
        />
    );
}
