"use client";
import HelpLink from "@/components/dashboard/HelpLink";
import { EInvoiceFieldsControlled } from "@/components/dashboard/EInvoiceFields";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
    Building2, CalendarDays, Loader2, Palette, Save, Trash2, User,
} from "lucide-react";
import { toast } from "sonner";
import OnlineBookingSettingsTab from "@/components/termine/OnlineBookingSettingsTab";
import { isTermineEnabled } from "@/lib/features";
import { getCompanyInfo, saveCompanyInfo } from "@/lib/companyService";
import { euCountryOptions } from "@/lib/euCountries";
import { LogoError, normalizeLogoFile } from "@/lib/companyLogo";
import { getNextInvoiceNumber } from "@/lib/invoiceService";
import {
    DEFAULT_NUMBER_PATTERN,
    DEFAULT_NUMBER_PREFIX,
    formatInvoiceNumber,
    validateNumberPattern,
} from "@/lib/invoiceNumbering";
import { ApiError } from "@/lib/apiClient";
import { movedSettingsTabTarget } from "@/lib/dashboardRoutes";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import type { UserCompany } from "@/types";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
    Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useCompanyAccount } from "@/components/gtb/CompanyAccount";
import GtbAccessCard from "@/components/gtb/GtbAccessCard";
import {
    AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
    AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import DecimalInput from "@/components/DecimalInput";
import { DocumentDesignSettings, DocumentPreviewSheet, PreviewButton } from "@/components/dashboard/DocumentOptions";
import type { PreviewKind } from "@/components/dashboard/DocumentPreview";
import { TextSizeSetting } from "@/components/dashboard/DashboardAppearance";
import { DOCUMENT_TEXT_MAX, isReadableAccent } from "@/lib/documentStyle";
import { localIsoDate } from "@/lib/localDate";

type CompanyValues = Omit<UserCompany, "id" | "created_at" | "updated_at">;

const emptyCompany: CompanyValues = {
    name: "",
    legal_form: "",
    address_line1: "",
    address_line2: "",
    postal_code: "",
    city: "",
    country: "Deutschland",
    email: "",
    phone: "",
    website: "",
    vat_id: "",
    tax_number: "",
    commercial_register_number: "",
    registry_court: "",
    managing_directors: "",
    bank_name: "",
    bank_iban: "",
    bank_bic: "",
    payment_terms_default: "",
    is_small_business: false,
    is_flat_rate_farming: false,
    invoice_number_prefix: "",
    invoice_number_pattern: "",
    next_invoice_number: 1,
    accent_color: "",
    invoice_intro_text: "",
    invoice_closing_text: "",
    offer_intro_text: "",
    offer_closing_text: "",
    show_rechly_credit: true,
};

const SETTINGS_TABS = ["company", "design", "booking", "account"];

/** Fields that live on the "Rechnungsdesign" tab; errors there switch to that tab. */
const DESIGN_FIELDS = new Set<keyof CompanyValues>([
    "accent_color",
    "invoice_intro_text",
    "invoice_closing_text",
    "offer_intro_text",
    "offer_closing_text",
    "payment_days",
    "payment_terms_default",
    "invoice_number_prefix",
    "invoice_number_pattern",
    "next_invoice_number",
]);

/** Order in which errors are reported: the first one gets the focus. */
const ERROR_ORDER: (keyof CompanyValues)[] = [
    "name", "address_line1", "postal_code", "city", "email", "bank_iban",
    "accent_color", "invoice_intro_text", "invoice_closing_text", "offer_intro_text", "offer_closing_text",
    "payment_days", "payment_terms_default",
];

/** What counts as "changed": the saved form values plus the logo. */
function snapshot(values: CompanyValues, logo: string | null): string {
    return JSON.stringify([values, logo || ""]);
}

function Field({
    label, children, error, hint, htmlFor, required,
}: {
    label: string;
    children: React.ReactNode;
    error?: string;
    hint?: string;
    htmlFor?: string;
    required?: boolean;
}) {
    return (
        <div className="flex flex-col gap-1.5">
            <Label htmlFor={htmlFor}>
                {label}
                {required && <span aria-hidden="true" className="text-destructive">*</span>}
            </Label>
            {children}
            {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
            {error && <p className="text-xs text-destructive">{error}</p>}
        </div>
    );
}

/** One titled group of the company form. */
function Section({ title, children }: { title: string; children: React.ReactNode }) {
    return (
        <Card>
            <CardHeader>
                <CardTitle className="text-base">{title}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">{children}</CardContent>
        </Card>
    );
}

/** Live-validated invoice numbering settings with format preview. */
function NumberingSection({
    t,
    values,
    set,
}: {
    t: (key: string) => string;
    values: CompanyValues;
    set: (patch: Partial<CompanyValues>) => void;
}) {
    const [suggesting, setSuggesting] = useState(false);
    const pattern = values.invoice_number_pattern;
    const prefix = values.invoice_number_prefix;
    const next = values.next_invoice_number;

    const activePattern = pattern && pattern.trim() ? pattern.trim() : DEFAULT_NUMBER_PATTERN;
    const activePrefix = prefix && prefix.trim() ? prefix.trim().slice(0, 32) : DEFAULT_NUMBER_PREFIX;
    const patternError = validateNumberPattern(activePattern);
    const preview =
        patternError === null
            ? formatInvoiceNumber({
                  pattern: activePattern,
                  prefix: activePrefix,
                  dateISO: localIsoDate(),
                  seq: typeof next === "number" && next > 0 ? Math.floor(next) : 1,
              })
            : null;

    return (
        <div className="flex flex-col gap-4">
            <div className="grid gap-4 sm:grid-cols-[1fr_2fr]">
                <Field label={t("settings.numberPrefix")} htmlFor="num-prefix">
                    <Input id="num-prefix" placeholder="RE" maxLength={32} value={prefix ?? ""}
                        onChange={(e) => set({ invoice_number_prefix: e.target.value })} />
                </Field>
                <Field label={t("settings.numberPattern")} htmlFor="num-pattern"
                    hint={t("settings.numberPatternHelp")}
                    error={patternError ? t("settings.numberPatternInvalid") : undefined}>
                    <Input id="num-pattern" placeholder={DEFAULT_NUMBER_PATTERN} maxLength={64} value={pattern ?? ""}
                        onChange={(e) => set({ invoice_number_pattern: e.target.value })}
                        aria-invalid={!!patternError} />
                </Field>
            </div>
            <div className="grid items-end gap-4 sm:grid-cols-2">
                <Field label={t("settings.nextInvoiceNumber")} hint={t("settings.nextInvoiceNumberHint")}>
                    <DecimalInput min={1} precision={0} style={{ width: "100%" }} value={next ?? 1}
                        onChange={(v) => set({ next_invoice_number: v ?? 1 })} />
                </Field>
                <div className="flex flex-col gap-2">
                    <Button
                        type="button"
                        variant="outline"
                        className="self-start"
                        disabled={suggesting}
                        onClick={async () => {
                            setSuggesting(true);
                            try {
                                const suggestion = await getNextInvoiceNumber(true);
                                if (suggestion) {
                                    set({ next_invoice_number: suggestion.next });
                                    toast.success(t("settings.numberSuggested"));
                                }
                            } catch {
                                toast.error(t("settings.saveError"));
                            } finally {
                                setSuggesting(false);
                            }
                        }}
                    >
                        {suggesting && <Loader2 className="animate-spin" />}
                        {t("settings.suggestFromHistory")}
                    </Button>
                    <p className="text-sm text-muted-foreground">
                        {t("settings.numberPreview")}:{" "}
                        <code className="rounded bg-muted px-1.5 py-0.5 font-semibold">{preview ?? "—"}</code>
                    </p>
                </div>
            </div>
        </div>
    );
}

export default function SettingsPage() {
    const router = useRouter();
    const { user, logout, deleteAccount } = useAuth();
    const companyAccount = useCompanyAccount();
    const { t, language } = useLanguage();
    const [activeTab, setActiveTab] = useState("company");
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [companyLoadError, setCompanyLoadError] = useState<string | null>(null);
    const [companySaveError, setCompanySaveError] = useState<string | null>(null);
    const [deleting, setDeleting] = useState(false);
    const [deleteOpen, setDeleteOpen] = useState(false);
    const [logoPreview, setLogoPreview] = useState<string | null>(null);
    const [verifySending, setVerifySending] = useState(false);
    const [values, setValues] = useState<CompanyValues>(emptyCompany);
    const [errors, setErrors] = useState<Partial<Record<keyof CompanyValues, string>>>({});
    const set = (patch: Partial<CompanyValues>) => setValues((v) => ({ ...v, ...patch }));
    const [previewKind, setPreviewKind] = useState<PreviewKind>("invoice");
    const [previewOpen, setPreviewOpen] = useState(false);
    // Snapshot of what was loaded or last saved, to tell the user about unsaved changes.
    const [savedSnapshot, setSavedSnapshot] = useState<string | null>(null);
    const dirty = savedSnapshot !== null && snapshot(values, logoPreview) !== savedSnapshot;
    const pendingFocus = useRef<keyof CompanyValues | null>(null);

    useEffect(() => {
        if (!dirty) return;
        const warn = (event: BeforeUnloadEvent) => {
            event.preventDefault();
            event.returnValue = "";
        };
        window.addEventListener("beforeunload", warn);
        return () => window.removeEventListener("beforeunload", warn);
    }, [dirty]);

    // After a failed save, bring the first invalid field into view once its tab is shown.
    useEffect(() => {
        const field = pendingFocus.current;
        if (!field) return;
        const frame = window.requestAnimationFrame(() => {
            const target = document.querySelector<HTMLElement>(`[data-field="${field}"]`)
                ?? document.querySelector<HTMLElement>('[aria-invalid="true"]');
            if (!target) return;
            pendingFocus.current = null;
            target.scrollIntoView({ behavior: "smooth", block: "center" });
            target.focus({ preventScroll: true });
        });
        return () => window.cancelAnimationFrame(frame);
    }, [errors, activeTab, previewKind]);

    useEffect(() => {
        const tabParam = new URLSearchParams(window.location.search).get("tab");
        const moved = movedSettingsTabTarget(tabParam);
        if (moved) {
            router.replace(moved);
            return;
        }
        if (tabParam && SETTINGS_TABS.includes(tabParam)) {
            setActiveTab(tabParam);
        }
        void loadCompanyInfo();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const loadCompanyInfo = async () => {
        try {
            setLoading(true);
            setCompanyLoadError(null);
            const data = await getCompanyInfo({ throwOnError: true });
            const loaded = data ? { ...emptyCompany, ...data } : emptyCompany;
            const loadedLogo = data?.logo_base64 || null;
            setValues(loaded);
            setLogoPreview(loadedLogo);
            setSavedSnapshot(snapshot(loaded, loadedLogo));
        } catch (error) {
            setCompanyLoadError(error instanceof ApiError && error.status === 401
                ? (language === "de" ? "Ihre Sitzung ist abgelaufen. Bitte erneut anmelden." : "Your session has expired. Please sign in again.")
                : (language === "de" ? "Die Firmendaten konnten nicht geladen werden. Bitte erneut laden, bevor Sie Änderungen speichern." : "Company details could not be loaded. Reload them before saving changes."));
        } finally {
            setLoading(false);
        }
    };


    const handleSave = async (event?: React.FormEvent) => {
        event?.preventDefault();
        if (loading || companyLoadError) return;
        const nextErrors: Partial<Record<keyof CompanyValues, string>> = {};
        if (!values.name.trim()) nextErrors.name = t("settings.required");
        if (!values.address_line1.trim()) nextErrors.address_line1 = t("settings.required");
        if (!values.postal_code.trim()) nextErrors.postal_code = t("settings.required");
        if (!values.city.trim()) nextErrors.city = t("settings.required");
        if (!values.email.trim()) nextErrors.email = t("settings.required");
        else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)) nextErrors.email = t("settings.invalidEmail");
        if (!values.bank_iban.trim()) nextErrors.bank_iban = t("settings.required");
        if (!values.payment_terms_default.trim()) nextErrors.payment_terms_default = t("settings.required");
        if (values.accent_color && !isReadableAccent(values.accent_color)) nextErrors.accent_color = t("settings.accentTooLight");
        for (const key of ["invoice_intro_text", "invoice_closing_text", "offer_intro_text", "offer_closing_text"] as const) {
            if ((values[key] ?? "").length > DOCUMENT_TEXT_MAX) nextErrors[key] = t("settings.textTooLong");
        }
        setErrors(nextErrors);
        const firstError = ERROR_ORDER.find((key) => nextErrors[key]);
        if (firstError) {
            pendingFocus.current = firstError;
            if (DESIGN_FIELDS.has(firstError)) {
                setActiveTab("design");
                if (firstError.startsWith("offer_")) setPreviewKind("offer");
                else if (firstError.startsWith("invoice_")) setPreviewKind("invoice");
            } else {
                setActiveTab("company");
            }
            const count = Object.keys(nextErrors).length;
            toast.error(count === 1 ? t("settings.fixOneError") : t("settings.fixErrors").replace("{count}", String(count)));
            return;
        }

        setSaving(true);
        setCompanySaveError(null);
        try {
            const saved = await saveCompanyInfo({
                ...values,
                logo_base64: logoPreview || "",
            });
            const next = { ...emptyCompany, ...saved };
            setValues(next);
            setSavedSnapshot(snapshot(next, logoPreview));
            toast.success(t("settings.saved"));
        } catch (error) {
            setCompanySaveError(error instanceof ApiError
                ? (error.status === 401
                    ? (language === "de" ? "Ihre Sitzung ist abgelaufen. Bitte erneut anmelden." : "Your session has expired. Please sign in again.")
                    : error.message)
                : (language === "de" ? "Speichern fehlgeschlagen. Bitte die Verbindung prüfen und erneut versuchen. Ihre Eingaben bleiben erhalten." : "Save failed. Check your connection and try again. Your entries have been kept."));
        } finally {
            setSaving(false);
        }
    };

    const handleLogoUpload = (file: File) => {
        void (async () => {
            try {
                const normalized = await normalizeLogoFile(file);
                setLogoPreview(normalized);
            } catch (error) {
                if (error instanceof LogoError && error.code === "size") {
                    toast.error(t("settings.imageTooLarge"));
                } else {
                    toast.error(t("settings.imageFormatUnsupported"));
                }
            }
        })();
    };

    const handleRemoveLogo = () => {
        setLogoPreview(null);
    };

    const handleLogout = async () => {
        await logout();
        window.location.href = "/login";
    };

    const confirmDeleteAccount = async () => {
        setDeleting(true);
        try {
            await deleteAccount();
            toast.success(t("settings.accountDeleted"));
            window.location.href = "/";
        } catch (error) {
            console.error("Error deleting account:", error);
            toast.error(t("settings.deleteError"));
            // Keep confirmation open; do not imply completion on failure.
        } finally {
            setDeleting(false);
        }
    };



    const handleResendVerification = async () => {
        setVerifySending(true);
        try {
            const res = await fetch("/api/auth/verification", { method: "POST" });
            if (!res.ok) throw new Error("send failed");
            toast.success(t("verify.sent"));
        } catch {
            toast.error(t("verify.sendFailed"));
        } finally {
            setVerifySending(false);
        }
    };

    const formDisabled = loading || !!companyLoadError;

    return (
        <div className="flex flex-col gap-4">
            <div><HelpLink href="/hilfe/erste-schritte#firma" label="Hilfe zur Einrichtung" /></div>

            <Tabs value={activeTab} onValueChange={setActiveTab}>
                <TabsList className="h-auto! max-w-full flex-wrap justify-start *:flex-none">
                    <TabsTrigger value="company"><Building2 />{t("settings.company")}</TabsTrigger>
                    <TabsTrigger value="design"><Palette />{t("settings.designTab")}</TabsTrigger>
                    {isTermineEnabled() && (
                        <TabsTrigger value="booking">
                            <CalendarDays />
                            {language === "de" ? "Online-Buchung & Termine" : "Online Booking"}
                        </TabsTrigger>
                    )}
                    <TabsTrigger value="account"><User />{t("settings.account")}</TabsTrigger>
                </TabsList>

                <TabsContent value="company" className="flex flex-col gap-4">
                    {companyLoadError && (
                        <Alert variant="destructive">
                            <AlertTitle>{companyLoadError}</AlertTitle>
                            <AlertDescription>
                                <Button type="button" size="sm" className="mt-2" disabled={loading} onClick={() => void loadCompanyInfo()}>
                                    {loading && <Loader2 className="animate-spin" />}
                                    {language === "de" ? "Erneut laden" : "Retry"}
                                </Button>
                            </AlertDescription>
                        </Alert>
                    )}
                    {companySaveError && (
                        <Alert variant="destructive">
                            <AlertTitle>{companySaveError}</AlertTitle>
                        </Alert>
                    )}

                    <form onSubmit={handleSave} className={formDisabled ? "pointer-events-none flex max-w-3xl flex-col gap-4 opacity-60" : "flex max-w-3xl flex-col gap-4"} noValidate>
                        <Section title={t("settings.company")}>
                            <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
                                <Field label={t("settings.companyName")} htmlFor="co-name" required error={errors.name}>
                                    <Input id="co-name" placeholder={t("settings.companyName")} value={values.name}
                                        onChange={(e) => set({ name: e.target.value })} aria-invalid={!!errors.name} />
                                </Field>

                                <Field label={t("settings.legalForm")} htmlFor="co-legal">
                                    <Input id="co-legal" placeholder={t("settings.legalFormPlaceholder")} value={values.legal_form ?? ""}
                                        onChange={(e) => set({ legal_form: e.target.value })} />
                                </Field>
                            </div>
                        </Section>

                        <Section title={t("settings.address")}>
                            <Field label={t("settings.streetNumber")} htmlFor="co-addr1" required error={errors.address_line1}>
                                <Input id="co-addr1" placeholder={t("settings.streetNumber")} value={values.address_line1}
                                    onChange={(e) => set({ address_line1: e.target.value })} aria-invalid={!!errors.address_line1} />
                            </Field>

                            <Field label={t("settings.addressExtra")} htmlFor="co-addr2">
                                <Input id="co-addr2" placeholder={t("settings.addressExtra")} value={values.address_line2 ?? ""}
                                    onChange={(e) => set({ address_line2: e.target.value })} />
                            </Field>

                            <div className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-3 sm:grid-cols-[1fr_2fr] sm:gap-4">
                                <Field label={t("settings.postalCode")} htmlFor="co-postal" required error={errors.postal_code}>
                                    <Input id="co-postal" placeholder="12345" value={values.postal_code}
                                        onChange={(e) => set({ postal_code: e.target.value })} aria-invalid={!!errors.postal_code} />
                                </Field>
                                <Field label={t("settings.city")} htmlFor="co-city" required error={errors.city}>
                                    <Input id="co-city" placeholder={t("settings.city")} value={values.city}
                                        onChange={(e) => set({ city: e.target.value })} aria-invalid={!!errors.city} />
                                </Field>
                            </div>

                            <Field label={t("settings.country")}>
                                <Select value={values.country} onValueChange={(v) => set({ country: v })}>
                                    <SelectTrigger className="w-full" aria-label={t("settings.country")}><SelectValue placeholder={t("settings.country")} /></SelectTrigger>
                                    <SelectContent>
                                        {euCountryOptions(language, values.country).map((o) => (
                                            <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </Field>
                        </Section>

                        <Section title={t("settings.contact")}>
                            <Field label={t("settings.email")} htmlFor="co-email" required error={errors.email}>
                                <Input id="co-email" type="email" autoComplete="email" placeholder="info@company.com" value={values.email ?? ""}
                                    onChange={(e) => set({ email: e.target.value })} aria-invalid={!!errors.email} />
                            </Field>

                            <div className="grid gap-4 sm:grid-cols-2">
                                <Field label={t("settings.phone")} htmlFor="co-phone">
                                    <Input id="co-phone" placeholder="+49 30 123456" value={values.phone ?? ""}
                                        onChange={(e) => set({ phone: e.target.value })} />
                                </Field>

                                <Field label={t("settings.website")} htmlFor="co-website">
                                    <Input id="co-website" placeholder="https://www.company.com" value={values.website ?? ""}
                                        onChange={(e) => set({ website: e.target.value })} />
                                </Field>
                            </div>
                        </Section>

                        <Section title={t("settings.taxInfo")}>
                            <div className="grid items-start gap-4 sm:grid-cols-2">
                                <Field label={t("settings.vatId")} htmlFor="co-vat">
                                    <Input id="co-vat" placeholder="DE123456789" value={values.vat_id ?? ""}
                                        onChange={(e) => set({ vat_id: e.target.value })} />
                                </Field>
                                <Field label={t("settings.taxNumber")} htmlFor="co-tax">
                                    <Input id="co-tax" placeholder="12/345/67890" value={values.tax_number ?? ""}
                                        onChange={(e) => set({ tax_number: e.target.value })} />
                                </Field>
                            </div>

                            <div className="grid gap-4 sm:grid-cols-2">
                                <Field label={t("settings.commercialRegister")} htmlFor="co-register">
                                    <Input id="co-register" placeholder="HRB 12345" value={values.commercial_register_number ?? ""}
                                        onChange={(e) => set({ commercial_register_number: e.target.value })} />
                                </Field>

                                <Field label={t("settings.registryCourt")} htmlFor="co-court">
                                    <Input id="co-court" placeholder={t("settings.registryCourt")} value={values.registry_court ?? ""}
                                        onChange={(e) => set({ registry_court: e.target.value })} />
                                </Field>
                            </div>

                            <Field label={t("settings.managingDirectors")} htmlFor="co-directors">
                                <Input id="co-directors" placeholder={t("settings.managingDirectors")} value={values.managing_directors ?? ""}
                                    onChange={(e) => set({ managing_directors: e.target.value })} />
                            </Field>

                            <div className="flex items-center justify-between gap-4">
                                <div className="flex flex-col gap-1">
                                    <Label htmlFor="co-small">{t("settings.smallBusiness")}</Label>
                                    <p className="text-xs text-muted-foreground">{t("settings.smallBusinessHint")}</p>
                                </div>
                                <Switch id="co-small" checked={!!values.is_small_business}
                                    onCheckedChange={(checked) => set(checked ? { is_small_business: true, is_flat_rate_farming: false } : { is_small_business: false })} />
                            </div>

                            <div className="flex items-center justify-between gap-4">
                                <div className="flex flex-col gap-1">
                                    <Label htmlFor="co-flat">{t("settings.flatRateFarming")}</Label>
                                    <p className="text-xs text-muted-foreground">{t("settings.flatRateFarmingHint")}</p>
                                </div>
                                <Switch id="co-flat" checked={!!values.is_flat_rate_farming}
                                    onCheckedChange={(checked) => set(checked ? { is_flat_rate_farming: true, is_small_business: false } : { is_flat_rate_farming: false })} />
                            </div>
                            {/* The collapsible brings its own bottom margin, which the card padding already covers. */}
                            <div className="-mb-6">
                                <EInvoiceFieldsControlled seller value={values.e_invoice} onChange={(e_invoice) => set({ e_invoice })} />
                            </div>
                        </Section>

                        <Section title={t("settings.bankDetails")}>
                            <Field label={t("settings.iban")} htmlFor="co-iban" hint={t("settings.ibanGirocodeHelp")} required error={errors.bank_iban}>
                                <Input id="co-iban" placeholder="DE89 3704 0044 0532 0130 00" value={values.bank_iban ?? ""}
                                    onChange={(e) => set({ bank_iban: e.target.value })} aria-invalid={!!errors.bank_iban} />
                            </Field>

                            <div className="grid gap-4 sm:grid-cols-2">
                                <Field label={t("settings.bic")} htmlFor="co-bic">
                                    <Input id="co-bic" placeholder="COBADEFFXXX" value={values.bank_bic ?? ""}
                                        onChange={(e) => set({ bank_bic: e.target.value })} />
                                </Field>
                                <Field label={t("settings.bankName")} htmlFor="co-bank">
                                    <Input id="co-bank" placeholder={t("settings.bankName")} value={values.bank_name ?? ""}
                                        onChange={(e) => set({ bank_name: e.target.value })} />
                                </Field>
                            </div>
                        </Section>

                    </form>
                    <GtbAccessCard />
                </TabsContent>

                <TabsContent value="design" className="flex flex-col gap-4">
                    {companyLoadError && (
                        <Alert variant="destructive">
                            <AlertTitle>{companyLoadError}</AlertTitle>
                            <AlertDescription>
                                <Button type="button" size="sm" className="mt-2" disabled={loading} onClick={() => void loadCompanyInfo()}>
                                    {loading && <Loader2 className="animate-spin" />}
                                    {language === "de" ? "Erneut laden" : "Retry"}
                                </Button>
                            </AlertDescription>
                        </Alert>
                    )}
                    {companySaveError && (
                        <Alert variant="destructive">
                            <AlertTitle>{companySaveError}</AlertTitle>
                        </Alert>
                    )}
                    <form onSubmit={handleSave} className={formDisabled ? "pointer-events-none opacity-60" : undefined} noValidate>
                        <DocumentDesignSettings
                            t={t}
                            language={language}
                            values={values}
                            set={set}
                            errors={errors}
                            logo={logoPreview}
                            onLogoUpload={handleLogoUpload}
                            onLogoRemove={handleRemoveLogo}
                            numbering={<NumberingSection t={t} values={values} set={set} />}
                            kind={previewKind}
                            onKindChange={setPreviewKind}
                            onExpandPreview={() => setPreviewOpen(true)}
                        />
                    </form>
                </TabsContent>

                {isTermineEnabled() && (
                    <TabsContent value="booking">
                        <OnlineBookingSettingsTab />
                    </TabsContent>
                )}



                <TabsContent value="account" className="flex flex-col gap-4">
                    <Card>
                        <CardHeader>
                            <CardTitle>{t("settings.displayTitle")}</CardTitle>
                        </CardHeader>
                        <CardContent>
                            <TextSizeSetting />
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle>{t("settings.accountInfo")}</CardTitle>
                        </CardHeader>
                        <CardContent className="flex flex-col gap-4">
                            <div>
                                <p className="text-sm text-muted-foreground">{t("settings.accountEmail")}</p>
                                <p className="font-semibold">{user?.email || t("settings.guest")}</p>
                                {user?.email && (
                                    <div className="mt-1.5 flex flex-wrap items-center gap-2">
                                        {user.emailVerification ? (
                                            <Badge className="bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">{t("verify.verifiedBadge")}</Badge>
                                        ) : (
                                            <>
                                                <Badge className="bg-orange-100 text-orange-700 dark:bg-orange-950 dark:text-orange-300">{t("verify.unverifiedBadge")}</Badge>
                                                <Button type="button" size="sm" variant="outline" disabled={verifySending} onClick={() => void handleResendVerification()}>
                                                    {verifySending && <Loader2 className="animate-spin" />}
                                                    {t("verify.resend")}
                                                </Button>
                                            </>
                                        )}
                                    </div>
                                )}
                            </div>
                            <div>
                                <p className="text-sm text-muted-foreground">{t("settings.accountId")}</p>
                                <code className="rounded bg-muted px-1.5 py-0.5 text-sm">{user?.$id}</code>
                            </div>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle>{t("settings.logout")}</CardTitle>
                        </CardHeader>
                        <CardContent className="flex flex-col items-start gap-4">
                            <p className="text-sm text-muted-foreground">{t("settings.logoutDesc")}</p>
                            <Button type="button" variant="destructive" onClick={() => void handleLogout()}>
                                {t("settings.logout")}
                            </Button>
                        </CardContent>
                    </Card>

                    <Card className={companyAccount ? undefined : "border-destructive"}>
                        <CardHeader>
                            <CardTitle className={companyAccount ? undefined : "text-destructive"}>{t("settings.deleteAccount")}</CardTitle>
                        </CardHeader>
                        <CardContent className="flex flex-col items-start gap-4">
                            <p className="text-sm text-muted-foreground">{t(companyAccount ? "settings.deleteAccountCompany" : "settings.deleteAccountWarning")}</p>
                            {!companyAccount && (
                                <Button type="button" variant="destructive" disabled={deleting} onClick={() => setDeleteOpen(true)}>
                                    {deleting ? <Loader2 className="animate-spin" /> : <Trash2 />}
                                    {t("settings.deleteAccount")}
                                </Button>
                            )}
                        </CardContent>
                    </Card>
                </TabsContent>

            </Tabs>

            {(activeTab === "company" || activeTab === "design") && (
                <div className="sticky bottom-[var(--dash-tabbar)] z-10 -mx-1 flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-border bg-background/95 px-1 py-3 backdrop-blur">
                    <Button type="button" size="lg" disabled={saving || formDisabled} onClick={() => void handleSave()}>
                        {saving ? <Loader2 className="animate-spin" /> : <Save />}
                        {t("settings.save")}
                    </Button>
                    {activeTab === "design" && <PreviewButton t={t} onClick={() => setPreviewOpen(true)} />}
                    <p className="text-xs text-muted-foreground" aria-live="polite">
                        {dirty ? (
                            <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                                <span aria-hidden="true" className="size-2 rounded-full bg-amber-500" />
                                {t("settings.unsavedChanges")}
                            </span>
                        ) : (
                            <>
                                <span aria-hidden="true" className="text-destructive">*</span> {t("settings.requiredLegend")}
                            </>
                        )}
                    </p>
                </div>
            )}

            <DocumentPreviewSheet
                open={previewOpen && activeTab === "design"}
                onOpenChange={setPreviewOpen}
                t={t}
                language={language}
                values={values}
                logo={logoPreview}
                kind={previewKind}
                onKindChange={setPreviewKind}
            />

            <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>{t("settings.deleteAccountTitle")}</AlertDialogTitle>
                        <AlertDialogDescription>
                            <span className="flex flex-col gap-2">
                                <span>{t("settings.deleteAccountConfirm")}</span>
                                <span className="font-medium text-destructive">{t("settings.deleteAccountWarning")}</span>
                            </span>
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>{t("settings.deleteAccountCancel")}</AlertDialogCancel>
                        <AlertDialogAction variant="destructive" disabled={deleting} onClick={() => void confirmDeleteAccount()}>
                            {deleting && <Loader2 className="animate-spin" />}
                            {t("settings.deleteAccountButton")}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}
