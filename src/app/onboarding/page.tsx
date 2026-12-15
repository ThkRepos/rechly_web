"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, CircleCheck, FileText, Import, Info, Loader2, Lock, MailCheck } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { getCompanyInfo, saveCompanyInfo } from "@/lib/companyService";
import { euCountryOptions } from "@/lib/euCountries";
import { ApiError } from "@/lib/apiClient";
import { isValidGermanVatIdFormat, isValidIban } from "@/lib/validation";
import { useLanguage } from "@/contexts/LanguageContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Steps } from "@/components/ui/steps";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FormError } from "@/components/auth/AuthFields";
import { cn } from "@/lib/utils";

type FormValues = {
    company_name: string;
    legal_form: string;
    owner_name: string;
    street: string;
    postal_code: string;
    city: string;
    country: string;
    vat_mode: "standard" | "small";
    tax_id: string;
    vat_id: string;
    email: string;
    phone: string;
    iban: string;
    bic: string;
    bank_name: string;
    payment_days: string;
};

type Field = keyof FormValues;

const initialValues: FormValues = {
    company_name: "",
    legal_form: "",
    owner_name: "",
    street: "",
    postal_code: "",
    city: "",
    country: "Deutschland",
    vat_mode: "standard",
    tax_id: "",
    vat_id: "",
    email: "",
    phone: "",
    iban: "",
    bic: "",
    bank_name: "",
    payment_days: "14",
};

/** A half-filled form survives a reload or a closed tab. Session only: it holds an IBAN. */
const DRAFT_KEY = "rechly.onboarding.draft";

const legalForms = ["Einzelunternehmen", "Freiberufler/in", "GbR", "UG (haftungsbeschränkt)", "GmbH", "Andere"];

/** Server messages start with the field label ("IBAN: …"); that tells which step to go back to. */
const labelStep: Array<[string, number]> = [
    ["Firmenname", 0], ["Rechtsform", 0], ["Straße", 0], ["Postleitzahl", 0], ["Ort", 0], ["Land", 0], ["Geschäftsführung", 0],
    ["Umsatzsteuer-ID", 1], ["Steuernummer", 1], ["Kleinunternehmer", 1],
    ["E-Mail", 2], ["Telefon", 2], ["IBAN", 2], ["BIC", 2], ["Bankname", 2], ["Zahlungsbedingungen", 2],
];

function paymentTerms(days: string, de: boolean) {
    return de ? `Zahlbar innerhalb von ${days} Tagen ohne Abzug.` : `Payable within ${days} days without deduction.`;
}

function formatIban(value: string) {
    return value.replace(/\s+/g, "").toUpperCase().replace(/(.{4})/g, "$1 ").trim();
}

export default function OnboardingPage() {
    const router = useRouter();
    const { user, loading: authLoading } = useAuth();
    const { language } = useLanguage();
    const de = language === "de";
    const l = (deText: string, en: string) => (de ? deText : en);
    const [values, setValues] = useState<FormValues>(initialValues);
    const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
    const [saveError, setSaveError] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [currentStep, setCurrentStep] = useState(0);
    const headingRef = useRef<HTMLHeadingElement>(null);

    const setField = (field: Field, value: string) => {
        setValues((prev) => ({ ...prev, [field]: value }));
        if (errors[field]) setErrors((prev) => ({ ...prev, [field]: undefined }));
    };

    useEffect(() => {
        if (!authLoading && !user) {
            router.push("/login");
            return;
        }
        if (!user) return;
        let active = true;
        (async () => {
            try {
                const companyInfo = await getCompanyInfo();
                if (companyInfo?.name) {
                    router.push("/dashboard");
                    return;
                }
            } catch (error) {
                console.error("Error checking company info:", error);
            }
            if (!active) return;
            // Start from the draft if there is one, otherwise from what the account already knows.
            let restored: { values?: Partial<FormValues>; step?: number } | null = null;
            try { restored = JSON.parse(sessionStorage.getItem(DRAFT_KEY) || "null"); } catch { restored = null; }
            setValues({
                ...initialValues,
                owner_name: user.name || "",
                email: user.email || "",
                ...(restored?.values ?? {}),
            });
            if (typeof restored?.step === "number" && restored.step >= 0 && restored.step <= 2) setCurrentStep(restored.step);
            setLoading(false);
        })();
        return () => { active = false; };
    }, [user, authLoading, router]);

    useEffect(() => {
        if (loading || currentStep > 2) return;
        try { sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ values, step: currentStep })); } catch { /* storage full or blocked: not worth an error */ }
    }, [values, currentStep, loading]);

    // Each step starts at its heading: screen readers announce it and phones scroll back up.
    useEffect(() => {
        if (loading) return;
        headingRef.current?.focus({ preventScroll: true });
        window.scrollTo({ top: 0, behavior: "smooth" });
    }, [currentStep, loading]);

    const validate = (step: number) => {
        const next: Partial<Record<Field, string>> = {};
        const required = l("Bitte ausfüllen", "Required");
        if (step === 0) {
            if (!values.company_name.trim()) next.company_name = required;
            if (!values.street.trim()) next.street = required;
            if (!values.postal_code.trim()) next.postal_code = required;
            else if (values.country === "Deutschland" && !/^\d{5}$/.test(values.postal_code.trim())) next.postal_code = l("5 Ziffern", "5 digits");
            if (!values.city.trim()) next.city = required;
        }
        if (step === 1) {
            const vat = values.vat_id.trim();
            if (vat && vat.toUpperCase().startsWith("DE") && !isValidGermanVatIdFormat(vat)) {
                next.vat_id = l("Format: DE und 9 Ziffern, z. B. DE123456789", "Format: DE and 9 digits, e.g. DE123456789");
            }
        }
        if (step === 2) {
            const email = values.email.trim();
            if (!email) next.email = required;
            else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) next.email = l("Bitte eine gültige E-Mail-Adresse eingeben", "Please enter a valid email address");
            if (!values.iban.trim()) next.iban = required;
            else if (!isValidIban(values.iban)) next.iban = l("Diese IBAN stimmt nicht. Bitte prüfen Sie die Ziffern.", "This IBAN is not valid. Please check the digits.");
            const bic = values.bic.replace(/\s+/g, "").toUpperCase();
            if (bic && !/^[A-Z]{6}[A-Z0-9]{2}([A-Z0-9]{3})?$/.test(bic)) next.bic = l("8 oder 11 Zeichen, z. B. COBADEFFXXX", "8 or 11 characters, e.g. COBADEFFXXX");
        }
        setErrors(next);
        const first = Object.keys(next)[0];
        if (first) document.getElementById(`ob-${first}`)?.focus();
        return !first;
    };

    const handleNext = () => {
        if (!validate(currentStep)) return;
        setSaveError(null);
        setCurrentStep((step) => step + 1);
    };

    const handleFinish = async () => {
        if (!validate(2)) return;
        setSaving(true);
        setSaveError(null);
        try {
            await saveCompanyInfo({
                name: values.company_name.trim(),
                legal_form: values.legal_form,
                managing_directors: values.owner_name.trim(),
                address_line1: values.street.trim(),
                postal_code: values.postal_code.trim(),
                city: values.city.trim(),
                country: values.country || "Deutschland",
                email: values.email.trim(),
                phone: values.phone.trim(),
                tax_number: values.tax_id.trim(),
                vat_id: values.vat_id.replace(/\s+/g, "").toUpperCase(),
                is_small_business: values.vat_mode === "small",
                bank_name: values.bank_name.trim(),
                bank_iban: values.iban,
                bank_bic: values.bic,
                payment_terms_default: paymentTerms(values.payment_days, de),
            });
            try { sessionStorage.removeItem(DRAFT_KEY); } catch { /* ignore */ }
            setCurrentStep(3);
        } catch (error) {
            console.error("Error saving company info:", error);
            const step = error instanceof ApiError ? labelStep.find(([label]) => error.message.startsWith(label))?.[1] : undefined;
            if (step !== undefined) setCurrentStep(step);
            setSaveError(error instanceof ApiError && error.message
                ? error.message
                : l("Speichern hat nicht geklappt. Bitte prüfen Sie die Verbindung und versuchen Sie es erneut. Ihre Eingaben bleiben erhalten.",
                    "Saving did not work. Please check your connection and try again. Your input is kept."));
        } finally {
            setSaving(false);
        }
    };

    if (authLoading || loading) {
        return (
            <div className="flex h-dvh items-center justify-center bg-[#f5f7fb]">
                <Loader2 className="size-8 animate-spin text-[#2855d9]" aria-label={l("Wird geladen", "Loading")} />
            </div>
        );
    }

    const steps = [
        { title: l("Unternehmen", "Company") },
        { title: l("Steuern", "Taxes") },
        { title: l("Zahlung", "Payment") },
    ];
    const isCompany = values.legal_form === "GmbH" || values.legal_form === "UG (haftungsbeschränkt)";
    const err = (field: Field) => errors[field] ? <p className="text-sm text-destructive" id={`ob-${field}-error`}>{errors[field]}</p> : null;
    const inputProps = (field: Field) => ({
        id: `ob-${field}`,
        value: values[field],
        onChange: (e: React.ChangeEvent<HTMLInputElement>) => setField(field, e.target.value),
        "aria-invalid": !!errors[field],
        "aria-describedby": errors[field] ? `ob-${field}-error` : undefined,
        className: "h-11",
    });

    const stepIntro = [
        { title: l("Ihr Unternehmen", "Your business"), text: l("Diese Angaben stehen als Absender auf jeder Rechnung und jedem Angebot.", "These details appear as the sender on every invoice and quote.") },
        { title: l("Umsatzsteuer", "VAT"), text: l("Davon hängt ab, ob Ihre Rechnungen Umsatzsteuer ausweisen.", "This decides whether your invoices show VAT.") },
        { title: l("Kontakt und Bankverbindung", "Contact and bank account"), text: l("Damit Ihre Kunden Sie erreichen und bezahlen können.", "So your clients can reach and pay you.") },
    ][Math.min(currentStep, 2)];

    return (
        <div className="min-h-dvh bg-[#f5f7fb] text-[#152438]">
            <header className="border-b border-[#e3e9f1] bg-white">
                <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-4 px-5">
                    <span className="inline-flex items-center gap-2 text-xl font-bold tracking-tight">
                        <Image src="/logo.png" alt="" width={28} height={28} className="rounded-md" priority />
                        <span>Rechly<span className="text-[#2855d9]">.</span></span>
                    </span>
                    {currentStep < 3 && (
                        <Link href="/dashboard" className="text-sm font-medium text-[#5b6b82] underline-offset-4 hover:text-[#152438] hover:underline">
                            {l("Später einrichten", "Set up later")}
                        </Link>
                    )}
                </div>
            </header>

            <main className="mx-auto max-w-5xl px-5 py-8 sm:py-10">
                {currentStep < 3 ? (
                    <>
                        <div className="mb-6 max-w-2xl">
                            <p className="text-sm font-semibold text-[#2855d9]">
                                {l(`Willkommen${user?.name ? `, ${user.name.split(" ")[0]}` : ""}`, `Welcome${user?.name ? `, ${user.name.split(" ")[0]}` : ""}`)}
                            </p>
                            <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-[28px]">
                                {l("Richten Sie Ihre Rechnungsdaten ein", "Set up your invoice details")}
                            </h1>
                            <p className="mt-2 text-[15px] leading-relaxed text-[#5b6b82]">
                                {l("Drei kurze Schritte, etwa zwei Minuten. Danach können Sie direkt Ihre erste Rechnung schreiben. Alles lässt sich später in den Einstellungen ändern.",
                                    "Three short steps, about two minutes. Then you can write your first invoice right away. Everything can be changed later in the settings.")}
                            </p>
                        </div>

                        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
                            <section className="rounded-2xl border border-[#e3e9f1] bg-white p-5 shadow-sm sm:p-8">
                                <Steps current={currentStep} items={steps} className="mb-7" />

                                <div className="mb-6">
                                    <p className="text-xs font-semibold tracking-wide text-[#8494ab] uppercase">
                                        {l(`Schritt ${currentStep + 1} von 3`, `Step ${currentStep + 1} of 3`)}
                                    </p>
                                    <h2 ref={headingRef} tabIndex={-1} className="mt-1 text-xl font-semibold outline-none">{stepIntro.title}</h2>
                                    <p className="mt-1 text-sm text-[#5b6b82]">{stepIntro.text}</p>
                                </div>

                                <form
                                    noValidate
                                    onSubmit={(e) => { e.preventDefault(); if (currentStep < 2) handleNext(); else void handleFinish(); }}
                                    className="flex flex-col gap-5"
                                >
                                    {currentStep === 0 && (
                                        <>
                                            <div className="flex flex-col gap-2">
                                                <Label htmlFor="ob-company_name">{l("Name des Unternehmens", "Business name")} <span className="text-destructive">*</span></Label>
                                                <Input {...inputProps("company_name")} autoComplete="organization" placeholder={l("z. B. Musterfirma GmbH", "e.g. Musterfirma GmbH")} />
                                                {err("company_name") ?? <p className="text-sm text-muted-foreground">{l("Als Einzelunternehmer oder Freiberufler reicht Ihr Vor- und Nachname.", "As a sole trader or freelancer, your full name is enough.")}</p>}
                                            </div>

                                            <div className="grid gap-5 sm:grid-cols-2">
                                                <div className="flex flex-col gap-2">
                                                    <Label htmlFor="ob-legal_form">{l("Rechtsform", "Legal form")}</Label>
                                                    <Select value={values.legal_form || undefined} onValueChange={(v) => setField("legal_form", v === "Andere" ? "" : v)}>
                                                        <SelectTrigger id="ob-legal_form" className="h-11! w-full">
                                                            <SelectValue placeholder={l("Bitte wählen (optional)", "Choose (optional)")} />
                                                        </SelectTrigger>
                                                        <SelectContent>
                                                            {legalForms.map((form) => <SelectItem key={form} value={form}>{form}</SelectItem>)}
                                                        </SelectContent>
                                                    </Select>
                                                </div>
                                                <div className="flex flex-col gap-2">
                                                    <Label htmlFor="ob-owner_name">{isCompany ? l("Geschäftsführung", "Managing director") : l("Inhaber/in", "Owner")}</Label>
                                                    <Input {...inputProps("owner_name")} autoComplete="name" placeholder={l("Vor- und Nachname", "First and last name")} />
                                                </div>
                                            </div>

                                            <div className="flex flex-col gap-2">
                                                <Label htmlFor="ob-street">{l("Straße und Hausnummer", "Street and number")} <span className="text-destructive">*</span></Label>
                                                <Input {...inputProps("street")} autoComplete="street-address" placeholder="Musterstraße 1" />
                                                {err("street")}
                                            </div>

                                            <div className="grid grid-cols-[7rem_minmax(0,1fr)] gap-3 sm:grid-cols-[9rem_minmax(0,1fr)] sm:gap-5">
                                                <div className="flex flex-col gap-2">
                                                    <Label htmlFor="ob-postal_code">{l("PLZ", "Postal code")} <span className="text-destructive">*</span></Label>
                                                    <Input {...inputProps("postal_code")} autoComplete="postal-code" inputMode={values.country === "Deutschland" ? "numeric" : "text"} placeholder="12345" />
                                                    {err("postal_code")}
                                                </div>
                                                <div className="flex flex-col gap-2">
                                                    <Label htmlFor="ob-city">{l("Ort", "City")} <span className="text-destructive">*</span></Label>
                                                    <Input {...inputProps("city")} autoComplete="address-level2" placeholder="Musterstadt" />
                                                    {err("city")}
                                                </div>
                                            </div>

                                            <div className="flex flex-col gap-2">
                                                <Label htmlFor="ob-country">{l("Land", "Country")}</Label>
                                                <Select value={values.country} onValueChange={(v) => setField("country", v)}>
                                                    <SelectTrigger id="ob-country" className="h-11! w-full">
                                                        <SelectValue />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        {euCountryOptions(language).map((opt) => (
                                                            <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                                                        ))}
                                                    </SelectContent>
                                                </Select>
                                            </div>
                                        </>
                                    )}

                                    {currentStep === 1 && (
                                        <>
                                            <fieldset className="flex flex-col gap-3">
                                                <legend className="mb-3 text-sm font-medium">{l("Weisen Sie auf Ihren Rechnungen Umsatzsteuer aus?", "Do your invoices show VAT?")}</legend>
                                                <RadioGroup value={values.vat_mode} onValueChange={(v) => setField("vat_mode", v)} className="gap-3">
                                                    {([
                                                        ["standard", l("Ja, ich weise Umsatzsteuer aus", "Yes, I charge VAT"), l("Regelbesteuerung: Rechnungen enthalten 19 % oder 7 % Umsatzsteuer.", "Standard taxation: invoices show 19 % or 7 % VAT.")],
                                                        ["small", l("Nein, ich bin Kleinunternehmer (§ 19 UStG)", "No, I am a small business (§ 19 UStG)"), l("Rechnungen ohne Umsatzsteuer, mit dem Hinweis auf § 19 UStG.", "Invoices without VAT, with the § 19 UStG note.")],
                                                    ] as const).map(([value, title, text]) => (
                                                        <label
                                                            key={value}
                                                            htmlFor={`ob-vat-${value}`}
                                                            className={cn(
                                                                "flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors",
                                                                values.vat_mode === value ? "border-[#2855d9] bg-[#f3f6fe] ring-1 ring-[#2855d9]" : "border-[#e3e9f1] hover:border-[#c5d0e0]",
                                                            )}
                                                        >
                                                            <RadioGroupItem id={`ob-vat-${value}`} value={value} className="mt-0.5" />
                                                            <span>
                                                                <span className="block text-[15px] font-semibold">{title}</span>
                                                                <span className="mt-0.5 block text-sm text-[#5b6b82]">{text}</span>
                                                            </span>
                                                        </label>
                                                    ))}
                                                </RadioGroup>
                                                <p className="text-sm text-muted-foreground">
                                                    {l("Unsicher? Das haben Sie im Fragebogen zur steuerlichen Erfassung angegeben. Im Zweifel fragen Sie Ihre Steuerberatung.",
                                                        "Not sure? You chose this in your tax registration form. If in doubt, ask your tax adviser.")}
                                                </p>
                                            </fieldset>

                                            <div className="grid gap-5 sm:grid-cols-2">
                                                <div className="flex flex-col gap-2">
                                                    <Label htmlFor="ob-tax_id">{l("Steuernummer", "Tax number")}</Label>
                                                    <Input {...inputProps("tax_id")} placeholder="12/345/67890" />
                                                </div>
                                                <div className="flex flex-col gap-2">
                                                    <Label htmlFor="ob-vat_id">{l("USt-IdNr.", "VAT ID")}</Label>
                                                    <Input {...inputProps("vat_id")} autoCapitalize="characters" placeholder="DE123456789" />
                                                    {err("vat_id")}
                                                </div>
                                            </div>
                                            <p className="flex gap-2 rounded-lg bg-[#f5f7fb] px-3.5 py-3 text-sm leading-relaxed text-[#41516b]">
                                                <Info className="mt-0.5 size-4 shrink-0 text-[#2855d9]" aria-hidden />
                                                <span>
                                                    {l("Auf Rechnungen muss die Steuernummer oder die USt-IdNr. stehen (§ 14 Abs. 4 UStG). Noch keine erhalten? Dann lassen Sie die Felder leer und tragen sie später in den Einstellungen nach.",
                                                        "Invoices must show the tax number or the VAT ID (§ 14 (4) UStG). Not received yet? Leave the fields empty and add them later in the settings.")}
                                                </span>
                                            </p>
                                        </>
                                    )}

                                    {currentStep === 2 && (
                                        <>
                                            <div className="grid gap-5 sm:grid-cols-2">
                                                <div className="flex flex-col gap-2">
                                                    <Label htmlFor="ob-email">{l("E-Mail für Rückfragen", "Email for questions")} <span className="text-destructive">*</span></Label>
                                                    <Input {...inputProps("email")} type="email" inputMode="email" autoComplete="email" autoCapitalize="none" placeholder="kontakt@firma.de" />
                                                    {err("email")}
                                                </div>
                                                <div className="flex flex-col gap-2">
                                                    <Label htmlFor="ob-phone">{l("Telefon", "Phone")}</Label>
                                                    <Input {...inputProps("phone")} type="tel" inputMode="tel" autoComplete="tel" placeholder="+49 30 1234567" />
                                                </div>
                                            </div>

                                            <div className="flex flex-col gap-2">
                                                <Label htmlFor="ob-iban">IBAN <span className="text-destructive">*</span></Label>
                                                <Input
                                                    {...inputProps("iban")}
                                                    value={formatIban(values.iban)}
                                                    onChange={(e) => setField("iban", e.target.value.replace(/\s+/g, "").toUpperCase())}
                                                    onBlur={() => { if (values.iban && !isValidIban(values.iban)) setErrors((prev) => ({ ...prev, iban: l("Diese IBAN stimmt nicht. Bitte prüfen Sie die Ziffern.", "This IBAN is not valid. Please check the digits.") })); }}
                                                    autoCapitalize="characters"
                                                    spellCheck={false}
                                                    placeholder="DE00 0000 0000 0000 0000 00"
                                                    className="h-11 font-mono tracking-wide"
                                                />
                                                {err("iban") ?? (
                                                    <p className="text-sm text-muted-foreground">
                                                        {l("Steht auf jeder Rechnung, damit Ihre Kunden überweisen können. Daraus entsteht auch der GiroCode, ein QR-Code für Banking-Apps.",
                                                            "Shown on every invoice so clients can pay by transfer. It also creates the GiroCode, a QR code for banking apps.")}
                                                    </p>
                                                )}
                                            </div>

                                            <div className="grid gap-5 sm:grid-cols-2">
                                                <div className="flex flex-col gap-2">
                                                    <Label htmlFor="ob-bic">{l("BIC (optional)", "BIC (optional)")}</Label>
                                                    <Input {...inputProps("bic")} autoCapitalize="characters" spellCheck={false} placeholder="COBADEFFXXX" />
                                                    {err("bic")}
                                                </div>
                                                <div className="flex flex-col gap-2">
                                                    <Label htmlFor="ob-bank_name">{l("Bank (optional)", "Bank (optional)")}</Label>
                                                    <Input {...inputProps("bank_name")} placeholder={l("z. B. Sparkasse", "e.g. Sparkasse")} />
                                                </div>
                                            </div>

                                            <div className="flex flex-col gap-2">
                                                <Label htmlFor="ob-payment_days">{l("Zahlungsziel", "Payment terms")}</Label>
                                                <Select value={values.payment_days} onValueChange={(v) => setField("payment_days", v)}>
                                                    <SelectTrigger id="ob-payment_days" className="h-11! w-full sm:w-64">
                                                        <SelectValue />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        {["7", "14", "30"].map((d) => <SelectItem key={d} value={d}>{l(`${d} Tage`, `${d} days`)}</SelectItem>)}
                                                    </SelectContent>
                                                </Select>
                                                <p className="text-sm text-muted-foreground">{l("Vorschlag für neue Rechnungen. Pro Rechnung änderbar.", "Default for new invoices. Can be changed per invoice.")}</p>
                                            </div>
                                        </>
                                    )}

                                    {saveError && <FormError>{saveError}</FormError>}

                                    <div className="mt-2 flex flex-col-reverse gap-3 border-t border-[#eef2f7] pt-5 sm:flex-row sm:items-center sm:justify-between">
                                        {currentStep > 0 ? (
                                            <Button type="button" variant="ghost" onClick={() => { setErrors({}); setCurrentStep((s) => s - 1); }} disabled={saving}>
                                                <ArrowLeft />
                                                {l("Zurück", "Back")}
                                            </Button>
                                        ) : <span className="hidden sm:block" />}
                                        <Button type="submit" size="lg" className="h-11 sm:min-w-44" disabled={saving}>
                                            {saving && <Loader2 className="animate-spin" />}
                                            {currentStep < 2 ? l("Weiter", "Continue") : saving ? l("Wird gespeichert …", "Saving …") : l("Speichern und loslegen", "Save and start")}
                                            {currentStep < 2 && <ArrowRight />}
                                        </Button>
                                    </div>
                                </form>
                            </section>

                            <aside className="flex flex-col gap-4 lg:sticky lg:top-6">
                                <InvoicePreview values={values} de={de} />
                                <p className="flex items-start gap-2 px-1 text-[13px] leading-relaxed text-[#5b6b82]">
                                    <Lock className="mt-0.5 size-3.5 shrink-0 text-[#2e8c6e]" aria-hidden />
                                    <span>
                                        {l("Ihre Angaben werden nur für Ihre eigenen Rechnungen verwendet und auf Servern in Helsinki (EU) gespeichert.", "Your details are only used for your own invoices and stored on servers in Helsinki (EU).")}{" "}
                                        <Link href="/vertrauen" target="_blank" className="font-medium text-[#2855d9] hover:underline">{l("Mehr dazu", "Learn more")}</Link>
                                    </span>
                                </p>
                            </aside>
                        </div>
                    </>
                ) : (
                    <Done
                        de={de}
                        name={values.company_name.trim()}
                        email={user?.email}
                        emailVerified={!!user?.emailVerification}
                        onGo={(path) => router.push(path)}
                    />
                )}
            </main>
        </div>
    );
}

/** A live letterhead: users see what their input does on a real invoice, before they save. */
function InvoicePreview({ values, de }: { values: FormValues; de: boolean }) {
    const l = (deText: string, en: string) => (de ? deText : en);
    const blank = (text: string, placeholder: string) =>
        text.trim() ? text.trim() : <span className="text-[#b3bfcf]">{placeholder}</span>;
    const small = values.vat_mode === "small";
    const sender = [values.company_name, values.street, [values.postal_code, values.city].filter(Boolean).join(" ")].filter((p) => p.trim()).join(" · ");
    const net = 1000;
    const money = (n: number) => n.toLocaleString(de ? "de-DE" : "en-GB", { style: "currency", currency: "EUR" });
    return (
        <figure className="overflow-hidden rounded-2xl border border-[#e3e9f1] bg-white shadow-sm" aria-label={l("Vorschau Ihrer Rechnung", "Preview of your invoice")}>
            <figcaption className="flex items-center gap-2 border-b border-[#eef2f7] px-4 py-2.5 text-xs font-semibold text-[#5b6b82]">
                <FileText className="size-3.5" aria-hidden />
                {l("So sieht Ihre Rechnung aus", "How your invoice looks")}
            </figcaption>
            <div className="px-5 pt-5 pb-4 text-[11px] leading-snug text-[#152438]">
                <p className="truncate border-b border-[#eef2f7] pb-1 text-[9.5px] text-[#5b6b82]">
                    {sender || <span className="text-[#b3bfcf]">{l("Ihr Name · Straße · PLZ Ort", "Your name · Street · Postal code City")}</span>}
                </p>
                <div className="mt-3 text-[10.5px] text-[#5b6b82]">
                    <p>Beispiel Kunde GmbH</p>
                    <p>Hauptstraße 5, 10115 Berlin</p>
                </div>
                <p className="mt-4 text-[15px] font-semibold tracking-tight">{l("Rechnung", "Invoice")} <span className="font-normal text-[#7d8ba0]">RE-2026-0001</span></p>
                <div className="mt-3 flex justify-between border-b border-[#eef2f7] pb-2">
                    <span>{l("Ihre Leistung", "Your service")}</span>
                    <span>{money(net)}</span>
                </div>
                {!small && (
                    <div className="flex justify-between pt-1.5 text-[#5b6b82]">
                        <span>{l("zzgl. 19 % USt.", "plus 19 % VAT")}</span>
                        <span>{money(net * 0.19)}</span>
                    </div>
                )}
                <div className="flex justify-between pt-1.5 text-[13px] font-semibold">
                    <span>{l("Gesamt", "Total")}</span>
                    <span className="text-[#2855d9]">{money(small ? net : net * 1.19)}</span>
                </div>
                {small && <p className="mt-2 text-[10px] text-[#5b6b82]">{l("Gemäß §19 UStG wird keine Umsatzsteuer berechnet.", "No VAT is charged according to § 19 UStG (small business regulation).")}</p>}
                <p className="mt-2 text-[10px] text-[#5b6b82]">{paymentTerms(values.payment_days, de)}</p>
                <div className="mt-4 grid grid-cols-2 gap-x-3 gap-y-1 border-t border-[#eef2f7] pt-2.5 text-[9.5px] text-[#5b6b82]">
                    <span className="truncate">{blank(values.email, l("E-Mail", "Email"))}</span>
                    <span className="truncate">IBAN {blank(values.iban ? formatIban(values.iban) : "", "DE00 …")}</span>
                    <span className="truncate">{values.vat_id.trim() ? <>USt-IdNr. {values.vat_id.trim()}</> : <>{l("St.-Nr.", "Tax no.")} {blank(values.tax_id, "…")}</>}</span>
                    <span className="truncate">{values.legal_form ? values.legal_form : ""}{values.owner_name.trim() ? `${values.legal_form ? " · " : ""}${values.owner_name.trim()}` : ""}</span>
                </div>
            </div>
        </figure>
    );
}

function Done({ de, name, email, emailVerified, onGo }: { de: boolean; name: string; email?: string; emailVerified: boolean; onGo: (path: string) => void }) {
    const l = (deText: string, en: string) => (de ? deText : en);
    return (
        <section className="mx-auto max-w-xl rounded-2xl border border-[#e3e9f1] bg-white p-6 text-center shadow-sm sm:p-10">
            <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-[#e8f6f0]">
                <CircleCheck className="size-8 text-[#2e8c6e]" aria-hidden />
            </span>
            <h1 className="mt-5 text-2xl font-bold tracking-tight">{l("Alles eingerichtet", "All set up")}</h1>
            <p className="mt-2 text-[15px] leading-relaxed text-[#5b6b82]">
                {l(`Die Daten von ${name || "Ihrem Unternehmen"} stehen ab jetzt auf jeder Rechnung. Ändern können Sie sie jederzeit unter Einstellungen.`,
                    `The details of ${name || "your business"} now appear on every invoice. You can change them any time in the settings.`)}
            </p>

            {!emailVerified && email && (
                <p className="mt-5 flex items-start gap-2.5 rounded-lg bg-[#f5f7fb] px-4 py-3 text-left text-sm leading-relaxed text-[#41516b]">
                    <MailCheck className="mt-0.5 size-4 shrink-0 text-[#2855d9]" aria-hidden />
                    <span>
                        {l("Bitte bestätigen Sie noch Ihre E-Mail-Adresse. Den Link haben wir an ", "Please confirm your email address. We sent the link to ")}
                        <strong className="break-all">{email}</strong>
                        {l(" geschickt.", ".")}
                    </span>
                </p>
            )}

            <div className="mt-7 flex flex-col gap-3">
                <Button size="lg" className="h-12 w-full text-[15px]" onClick={() => onGo("/dashboard/invoices/create")}>
                    {l("Erste Rechnung schreiben", "Write your first invoice")}
                    <ArrowRight />
                </Button>
                <Button size="lg" variant="outline" className="h-auto min-h-12 w-full whitespace-normal py-2.5 text-center leading-snug" onClick={() => onGo("/dashboard/migration")}>
                    <Import />
                    {l("Daten aus einem anderen Programm übernehmen", "Bring data from another program")}
                </Button>
                <button type="button" onClick={() => onGo("/dashboard")} className="mx-auto mt-1 inline-flex items-center gap-1.5 text-sm font-medium text-[#5b6b82] hover:text-[#152438] hover:underline">
                    <Check className="size-4" aria-hidden />
                    {l("Zur Übersicht", "Go to overview")}
                </button>
            </div>
        </section>
    );
}
