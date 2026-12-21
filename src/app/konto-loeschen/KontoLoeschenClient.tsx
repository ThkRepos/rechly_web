"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { Mail, Smartphone, Globe, Monitor } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import Navbar from "@/components/landing/Navbar";
import Footer from "@/components/landing/Footer";
import { useAuth } from "@/contexts/AuthContext";
import { isDesktopRuntime } from "@/lib/runtime";
import { getContactEmail } from "@/lib/env";

const contactEmail = getContactEmail();
// Same word the mobile app asks for, so both places behave alike.
const CONFIRM_WORD = "LÖSCHEN";
const mailSubject = encodeURIComponent("Rechly-Konto löschen");
const mailBody = encodeURIComponent(
    "Guten Tag,\n\nbitte löschen Sie mein Rechly-Konto und alle zugehörigen Daten.\n\nE-Mail-Adresse des Kontos: \n\nViele Grüße",
);

const deleted = [
    "Ihr Konto: Name, E-Mail-Adresse, Passwort-Anmeldung und Einstellungen, auch gespeicherte KI-Schlüssel",
    "Firmendaten, Kunden und Produkte",
    "Rechnungen, Angebote, Mahnungen und wiederkehrende Rechnungen mit allen Positionen",
    "Ausgaben mit hochgeladenen Belegen, importierte Eingangsrechnungen samt Originaldateien und importierte Bankumsätze",
    "Daten der Terminbuchung und des Arbeitsbereichs (Projekte, Zeiten, Kalender)",
    "Zugänge für Ihre Steuerberatung und Verbindungen zu KI-Assistenten (ChatGPT, Claude) mit deren Protokoll",
];

function DeleteInBrowser() {
    const { user, loading, isAnonymous, deleteAccount } = useAuth();
    const [typed, setTyped] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [done, setDone] = useState(false);

    if (done) {
        return (
            <p role="status" style={{ fontSize: 15 }}>
                <strong>Ihr Konto und Ihre Daten wurden gelöscht.</strong> Sie sind jetzt abgemeldet. Wenn Sie die
                Rechly-App auf dem Telefon nutzen, melden Sie sich dort ab oder löschen Sie die App.
            </p>
        );
    }
    if (isDesktopRuntime) {
        return (
            <p style={{ fontSize: 15 }}>
                Diese Ansicht läuft in der Desktop-App. Dort gibt es kein Online-Konto, das gelöscht werden könnte.
            </p>
        );
    }
    if (loading) {
        return <p style={{ fontSize: 15, color: "#64748b" }}>Anmeldung wird geprüft …</p>;
    }
    if (!user) {
        return (
            <>
                <p style={{ fontSize: 15 }}>
                    Melden Sie sich mit dem Konto an, das Sie löschen möchten. Danach kommen Sie hierher zurück und
                    können das Konto direkt auf dieser Seite löschen.
                </p>
                <Button asChild>
                    <Link href="/login?next=/konto-loeschen">Anmelden und Konto löschen</Link>
                </Button>
            </>
        );
    }

    const submit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (busy) return;
        if (typed.trim() !== CONFIRM_WORD) {
            setError(`Bitte geben Sie ${CONFIRM_WORD} in Großbuchstaben ein.`);
            return;
        }
        setBusy(true);
        setError("");
        try {
            await deleteAccount();
            setDone(true);
        } catch {
            // Nothing is reported as deleted unless the server confirmed it.
            setError(
                `Das Löschen hat nicht geklappt. Ihre Daten sind noch vorhanden. Bitte versuchen Sie es später erneut oder schreiben Sie an ${contactEmail}.`,
            );
        } finally {
            setBusy(false);
        }
    };

    return (
        <form onSubmit={(event) => void submit(event)} noValidate>
            <p style={{ fontSize: 15 }}>
                {isAnonymous ? (
                    <>Sie nutzen einen Gastzugang. Gastzugänge werden ohnehin nach 24 Stunden gelöscht; Sie können ihn auch jetzt löschen.</>
                ) : (
                    <>
                        Angemeldet als <strong>{user.email}</strong>. Das Löschen geschieht sofort und kann nicht
                        rückgängig gemacht werden.
                    </>
                )}
            </p>
            <div className="flex flex-col gap-2" style={{ maxWidth: 360, marginTop: 12, marginBottom: 12 }}>
                <Label htmlFor="delete-confirm">Zur Bestätigung {CONFIRM_WORD} eingeben</Label>
                <Input
                    id="delete-confirm"
                    value={typed}
                    autoComplete="off"
                    autoCapitalize="characters"
                    spellCheck={false}
                    aria-invalid={error ? true : undefined}
                    aria-describedby={error ? "delete-error" : undefined}
                    onChange={(event) => {
                        setTyped(event.target.value);
                        setError("");
                    }}
                />
            </div>
            {error ? (
                <p id="delete-error" role="alert" style={{ fontSize: 14, color: "#dc2626" }}>
                    {error}
                </p>
            ) : null}
            <Button type="submit" variant="destructive" disabled={busy}>
                {busy ? "Wird gelöscht …" : "Konto und Daten endgültig löschen"}
            </Button>
        </form>
    );
}

export default function KontoLoeschenClient() {
    return (
        <div style={{ minHeight: "100vh", background: "#fff" }}>
            {/* Links inside the text are underlined, so they read as links. */}
            <style>{`.deletion-page p a, .deletion-page li a { color: #2855d9; text-decoration: underline; }`}</style>
            <Navbar />

            <main
                style={{
                    paddingTop: 100,
                    paddingBottom: 60,
                    paddingLeft: 24,
                    paddingRight: 24,
                    maxWidth: 700,
                    margin: "0 auto",
                }}
            >
                <Card className="legal-prose deletion-page" style={{ borderRadius: 10 }}>
                    <CardContent>
                        <h1 className="text-3xl font-bold" style={{ marginBottom: 16 }}>
                            Rechly-Konto und Daten löschen
                        </h1>
                        <p style={{ fontSize: 15 }}>
                            Diese Seite gilt für Ihr Konto bei Rechly (rechly.de) und für die Rechly-App für iPhone
                            und Android, die dasselbe Konto nutzt. Sie können Ihr Konto jederzeit selbst löschen.
                            Dabei werden das Konto und alle zugehörigen Daten sofort aus der Datenbank und dem
                            Dateispeicher von Rechly entfernt. Das lässt sich nicht rückgängig machen.
                        </p>

                        <h2>Bevor Sie löschen: Unterlagen sichern</h2>
                        <p style={{ fontSize: 15 }}>
                            Rechnungen und Buchungsbelege müssen Unternehmen in der Regel mehrere Jahre aufbewahren
                            (zum Beispiel nach § 147 AO und § 14b UStG). Diese Pflicht liegt bei Ihnen. Rechly
                            behält nach der Löschung keine Kopie Ihrer Rechnungen für Sie. Laden Sie deshalb vorher
                            alles herunter, was Sie noch brauchen: Rechnungen als PDF oder E-Rechnung, Belege und das
                            Rechly-Backup unter{" "}
                            <Link href="/dashboard/migration">Daten-Umzug &amp; Import</Link>. Mehr dazu in der
                            Anleitung <Link href="/hilfe/datensicherung-und-umzug">Datensicherung und Umzug</Link>.
                        </p>

                        <h2>
                            <Smartphone size={18} style={{ display: "inline", marginRight: 8, verticalAlign: "-3px" }} />
                            Weg 1: in der Rechly-App
                        </h2>
                        <p style={{ fontSize: 15 }}>
                            Öffnen Sie in der App <strong>Einstellungen</strong> und tippen Sie auf{" "}
                            <strong>Konto löschen</strong>. Geben Sie zur Bestätigung {CONFIRM_WORD} ein. Die App
                            löscht danach auch die gespeicherten Daten auf dem Telefon und meldet Sie ab.
                        </p>

                        <h2>
                            <Globe size={18} style={{ display: "inline", marginRight: 8, verticalAlign: "-3px" }} />
                            Weg 2: hier im Browser
                        </h2>
                        <DeleteInBrowser />
                        <p style={{ fontSize: 14, color: "#64748b", marginTop: 12 }}>
                            Im Dashboard finden Sie dieselbe Funktion unter Einstellungen → Konto → Konto löschen.
                        </p>

                        <h2>
                            <Mail size={18} style={{ display: "inline", marginRight: 8, verticalAlign: "-3px" }} />
                            Weg 3: per E-Mail
                        </h2>
                        <p style={{ fontSize: 15 }}>
                            Wenn Sie sich nicht mehr anmelden können, schreiben Sie an{" "}
                            <a href={`mailto:${contactEmail}?subject=${mailSubject}&body=${mailBody}`}>{contactEmail}</a>,
                            am besten von der E-Mail-Adresse Ihres Kontos aus. Wir prüfen, ob das Konto Ihnen gehört,
                            und löschen es dann. Sie erhalten eine Antwort spätestens innerhalb eines Monats.
                        </p>

                        <h2>Was gelöscht wird</h2>
                        <ul style={{ fontSize: 15, paddingLeft: 20, listStyle: "disc" }}>
                            {deleted.map((item) => (
                                <li key={item} style={{ marginBottom: 4 }}>
                                    {item}
                                </li>
                            ))}
                        </ul>

                        <h2>Was nicht gelöscht wird</h2>
                        <ul style={{ fontSize: 15, paddingLeft: 20, listStyle: "disc" }}>
                            <li style={{ marginBottom: 4 }}>
                                Rechnungen, Angebote und E-Mails, die Sie bereits an Kunden geschickt haben. Diese
                                liegen bei den Empfängern.
                            </li>
                            <li style={{ marginBottom: 4 }}>
                                Dateien, die Sie selbst heruntergeladen oder an Ihre Steuerberatung weitergegeben
                                haben.
                            </li>
                            <li style={{ marginBottom: 4 }}>
                                Daten, die ein von Ihnen verbundener KI-Anbieter (zum Beispiel ChatGPT oder Claude)
                                bei sich gespeichert hat. Dafür gelten dessen Regeln.
                            </li>
                        </ul>

                        <h2>
                            <Monitor size={18} style={{ display: "inline", marginRight: 8, verticalAlign: "-3px" }} />
                            Rechly Desktop
                        </h2>
                        <p style={{ fontSize: 15 }}>
                            Die Desktop-App hat kein Online-Konto. Ihre Daten liegen nur auf Ihrem Computer. Sie
                            entfernen sie, indem Sie den Datenordner der App löschen (in der App unter Einstellungen
                            → Daten → Ordner öffnen zu finden).
                        </p>

                        <p style={{ fontSize: 14, color: "#64748b", marginTop: 24 }}>
                            Weitere Angaben zum Umgang mit Ihren Daten finden Sie in der{" "}
                            <Link href="/datenschutz">Datenschutzerklärung</Link>.
                        </p>
                    </CardContent>
                </Card>
            </main>

            <Footer />
        </div>
    );
}
