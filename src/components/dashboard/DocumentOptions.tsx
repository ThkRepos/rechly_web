"use client";

import { useId, useState, type ReactNode } from "react";
import { Check, Eye, ImagePlus, Maximize2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import {
    ACCENT_PRESETS,
    DEFAULT_ACCENT_COLOR,
    DOCUMENT_TEXT_MAX,
    PAYMENT_DAYS_MAX,
    companyPaymentDays,
    isReadableAccent,
    isStandardPaymentTerms,
    normalizeHexColor,
    normalizePaymentDays,
    showRechlyCredit,
    standardPaymentTerms,
} from "@/lib/documentStyle";
import type { UserCompany } from "@/types";
import { DocumentPreview, type PreviewKind } from "@/components/dashboard/DocumentPreview";

type Values = Partial<Omit<UserCompany, "id" | "created_at" | "updated_at">>;

type Translate = (key: string) => string;

/**
 * Payment term in days. Typing a number updates the payment terms text too,
 * as long as that text is still one of the standard sentences.
 */
export function PaymentDaysField({
    t,
    values,
    set,
    error,
}: {
    t: Translate;
    values: Values;
    set: (patch: Partial<Values>) => void;
    error?: string;
}) {
    const id = useId();
    const shown = companyPaymentDays(values);
    const [text, setText] = useState(String(shown));
    // Follow outside changes (loading the settings) without fighting the user's typing.
    const [lastShown, setLastShown] = useState(shown);
    if (shown !== lastShown) {
        setLastShown(shown);
        if (normalizePaymentDays(text) !== shown) setText(String(shown));
    }
    const invalid = normalizePaymentDays(text) === null;

    return (
        <div className="flex flex-col gap-1.5">
            <Label htmlFor={id}>{t("settings.paymentDays")}</Label>
            <Input
                id={id}
                type="number"
                inputMode="numeric"
                min={0}
                max={PAYMENT_DAYS_MAX}
                step={1}
                className="w-32"
                value={text}
                aria-invalid={invalid || !!error}
                aria-describedby={`${id}-hint`}
                onChange={(event) => {
                    const next = event.target.value;
                    setText(next);
                    const days = normalizePaymentDays(next);
                    if (days === null) return;
                    const patch: Partial<Values> = { payment_days: days };
                    const terms = values.payment_terms_default ?? "";
                    if (isStandardPaymentTerms(terms)) {
                        patch.payment_terms_default = standardPaymentTerms(days, /^Payable/.test(terms.trim()) ? "en" : "de");
                    }
                    set(patch);
                }}
            />
            <p id={`${id}-hint`} className="text-xs text-muted-foreground">{t("settings.paymentDaysHint")}</p>
            {(invalid || error) && <p className="text-xs text-destructive">{error || t("settings.paymentDaysInvalid")}</p>}
        </div>
    );
}

type TextKey = "invoice_intro_text" | "invoice_closing_text" | "offer_intro_text" | "offer_closing_text";

/** Rechnung / Angebot switch, shared by the texts card and the preview. */
export function KindSwitch({ t, kind, onChange, className }: { t: Translate; kind: PreviewKind; onChange: (kind: PreviewKind) => void; className?: string }) {
    return (
        <div className={cn("inline-flex rounded-lg bg-muted p-1", className)} role="group" aria-label={t("settings.previewKind")}>
            {(["invoice", "offer"] as const).map((value) => (
                <button
                    key={value}
                    type="button"
                    aria-pressed={kind === value}
                    onClick={() => onChange(value)}
                    className={cn(
                        "min-h-8 rounded-md px-3 text-sm font-medium transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
                        kind === value ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
                    )}
                >
                    {value === "invoice" ? t("settings.invoiceTexts") : t("settings.offerTexts")}
                </button>
            ))}
        </div>
    );
}

function DesignCard({ title, description, children, id }: { title: string; description?: string; children: ReactNode; id?: string }) {
    return (
        <Card id={id} className="scroll-mt-20">
            <CardHeader>
                <CardTitle className="text-base">{title}</CardTitle>
                {description && <CardDescription className="font-normal">{description}</CardDescription>}
            </CardHeader>
            <CardContent className="flex flex-col gap-5">{children}</CardContent>
        </Card>
    );
}

/** The live preview with its Rechnung/Angebot switch (desktop column and phone sheet). */
export function DocumentPreviewPanel({
    t,
    language,
    values,
    logo,
    kind,
    onKindChange,
    showHeader = true,
    onExpand,
}: {
    t: Translate;
    language: string;
    values: Values;
    logo: string | null;
    kind: PreviewKind;
    onKindChange: (kind: PreviewKind) => void;
    showHeader?: boolean;
    /** Opens the preview in a larger view (wide screens, where it sits in a narrow column). */
    onExpand?: () => void;
}) {
    return (
        <div className="flex flex-col gap-3">
            {showHeader && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-medium text-foreground">{t("settings.previewLabel")}</span>
                    <KindSwitch t={t} kind={kind} onChange={onKindChange} />
                </div>
            )}
            {onExpand ? (
                <button
                    type="button"
                    onClick={onExpand}
                    className="group relative cursor-zoom-in rounded-md text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                    aria-label={t("settings.previewExpand")}
                    title={t("settings.previewExpand")}
                >
                    <DocumentPreview company={values} logo={logo} kind={kind} language={language} paymentDays={companyPaymentDays(values)} />
                    <span className="absolute right-2 bottom-2 inline-flex items-center gap-1.5 rounded-md bg-foreground/80 px-2 py-1 text-xs font-medium text-background opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                        <Maximize2 className="size-3.5" aria-hidden="true" />
                        {t("settings.previewExpand")}
                    </span>
                </button>
            ) : (
                <DocumentPreview company={values} logo={logo} kind={kind} language={language} paymentDays={companyPaymentDays(values)} />
            )}
            <p className="text-xs text-muted-foreground">{t("settings.previewHint")}</p>
        </div>
    );
}

/** Bottom sheet with the preview, for screens without room for the side column. */
export function DocumentPreviewSheet({
    open,
    onOpenChange,
    ...panel
}: Parameters<typeof DocumentPreviewPanel>[0] & { open: boolean; onOpenChange: (open: boolean) => void }) {
    return (
        <Sheet open={open} onOpenChange={onOpenChange}>
            <SheetContent side="bottom" className="max-h-[94dvh] gap-0 overflow-y-auto rounded-t-xl">
                <SheetHeader className="mx-auto w-full max-w-md lg:max-w-2xl flex-row flex-wrap items-center gap-x-3 gap-y-2 pr-12 pb-3">
                    <SheetTitle>{panel.t("settings.previewSheetTitle")}</SheetTitle>
                    <SheetDescription className="sr-only">{panel.t("settings.previewSheetHint")}</SheetDescription>
                    <KindSwitch t={panel.t} kind={panel.kind} onChange={panel.onKindChange} />
                </SheetHeader>
                <div className="mx-auto w-full max-w-md lg:max-w-2xl px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
                    <DocumentPreviewPanel {...panel} showHeader={false} />
                </div>
            </SheetContent>
        </Sheet>
    );
}

/**
 * Everything that shapes the invoice and offer PDFs, in one place: logo,
 * accent colour, intro/closing texts, payment terms, numbering and the Rechly
 * note, next to a live preview (sticky column on wide screens; on phones the
 * preview opens as a sheet from the save bar).
 */
export function DocumentDesignSettings({
    t,
    language,
    values,
    set,
    errors,
    logo,
    onLogoUpload,
    onLogoRemove,
    numbering,
    kind,
    onKindChange,
    onExpandPreview,
}: {
    t: Translate;
    language: string;
    values: Values;
    set: (patch: Partial<Values>) => void;
    errors: Partial<Record<keyof Values, string>>;
    logo: string | null;
    onLogoUpload: (file: File) => void;
    onLogoRemove: () => void;
    numbering: ReactNode;
    kind: PreviewKind;
    onKindChange: (kind: PreviewKind) => void;
    onExpandPreview?: () => void;
}) {
    const baseId = useId();
    const selected = normalizeHexColor(values.accent_color) ?? DEFAULT_ACCENT_COLOR;
    const isPreset = ACCENT_PRESETS.some((preset) => preset.hex === selected);
    const tooLight = !isReadableAccent(selected);
    const creditOn = showRechlyCredit(values);

    const textField = (key: TextKey, label: string, placeholder: string) => {
        const value = values[key] ?? "";
        const id = `${baseId}-${key}`;
        const tooLong = value.length > DOCUMENT_TEXT_MAX;
        return (
            <div className="flex flex-col gap-1.5">
                <div className="flex items-baseline justify-between gap-2">
                    <Label htmlFor={id}>{label}</Label>
                    <span className={cn("text-xs tabular-nums", tooLong ? "text-destructive" : "text-muted-foreground")} aria-hidden="true">
                        {value.length.toLocaleString(language === "en" ? "en-GB" : "de-DE")} / {DOCUMENT_TEXT_MAX.toLocaleString(language === "en" ? "en-GB" : "de-DE")}
                    </span>
                </div>
                <Textarea
                    id={id}
                    rows={3}
                    value={value}
                    placeholder={placeholder}
                    aria-invalid={tooLong || !!errors[key]}
                    onChange={(event) => set({ [key]: event.target.value } as Partial<Values>)}
                />
                <div className="-my-1 flex flex-wrap items-center gap-x-3">
                    {!value.trim() && (
                        <button type="button" className="inline-flex min-h-8 items-center text-xs font-medium text-primary underline-offset-4 hover:underline" onClick={() => set({ [key]: placeholder } as Partial<Values>)}>
                            {t("settings.useSuggestion")}
                        </button>
                    )}
                    {value.trim() && (
                        <button type="button" className="inline-flex min-h-8 items-center text-xs font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline" onClick={() => set({ [key]: "" } as Partial<Values>)}>
                            {t("settings.clearText")}
                        </button>
                    )}
                </div>
                {(tooLong || errors[key]) && <p className="text-xs text-destructive">{errors[key] || t("settings.textTooLong")}</p>}
            </div>
        );
    };

    return (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(17rem,22rem)] lg:items-start xl:grid-cols-[minmax(0,1fr)_24rem]">
            <div className="flex min-w-0 flex-col gap-4">
                <DesignCard title={t("settings.lookTitle")} description={t("settings.documentHint")}>
                    {/* Logo */}
                    <div className="flex flex-col gap-2">
                        <span className="text-sm font-medium">{t("settings.logo")}</span>
                        <div className="flex flex-wrap items-center gap-4">
                            <div className="flex h-16 w-32 items-center justify-center overflow-hidden rounded-lg border border-dashed border-border bg-white p-2">
                                {logo ? (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img src={logo} alt={t("settings.logo")} className="max-h-full max-w-full object-contain" />
                                ) : (
                                    <ImagePlus className="size-6 text-muted-foreground" aria-hidden="true" />
                                )}
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                                <label className="inline-flex cursor-pointer">
                                    <input
                                        type="file"
                                        accept="image/png,image/jpeg,image/webp,image/gif"
                                        className="peer sr-only"
                                        aria-label={logo ? t("settings.replaceLogo") : t("settings.uploadLogo")}
                                        onChange={(event) => {
                                            const file = event.target.files?.[0];
                                            if (file) onLogoUpload(file);
                                            event.target.value = "";
                                        }}
                                    />
                                    <span className="inline-flex h-9 items-center gap-2 rounded-md border border-input bg-background px-4 text-sm font-medium shadow-xs hover:bg-accent peer-focus-visible:ring-[3px] peer-focus-visible:ring-ring/50">
                                        <ImagePlus className="size-4" aria-hidden="true" />
                                        {logo ? t("settings.replaceLogo") : t("settings.uploadLogo")}
                                    </span>
                                </label>
                                {logo && (
                                    <Button type="button" variant="ghost" size="sm" onClick={onLogoRemove}>
                                        <Trash2 />
                                        {t("settings.removeLogo")}
                                    </Button>
                                )}
                            </div>
                        </div>
                        <p className="text-xs text-muted-foreground">{t("settings.logoHint")}</p>
                    </div>

                    {/* Accent colour */}
                    <fieldset className="flex min-w-0 flex-col gap-2">
                        <legend className="mb-2 text-sm font-medium">{t("settings.accentColor")}</legend>
                        <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label={t("settings.accentColor")}>
                            {ACCENT_PRESETS.map((preset) => {
                                const active = preset.hex === selected;
                                const name = language === "en" ? preset.en : preset.de;
                                return (
                                    <button
                                        key={preset.hex}
                                        type="button"
                                        role="radio"
                                        aria-checked={active}
                                        aria-label={name}
                                        title={name}
                                        // The default blue is stored as "not set".
                                        onClick={() => set({ accent_color: preset.hex === DEFAULT_ACCENT_COLOR ? "" : preset.hex })}
                                        className={cn(
                                            "flex size-10 items-center justify-center rounded-full border-2 outline-none ring-offset-2 ring-offset-background transition-shadow focus-visible:ring-[3px] focus-visible:ring-ring/50",
                                            active ? "border-foreground" : "border-transparent",
                                        )}
                                        style={{ backgroundColor: preset.hex }}
                                    >
                                        {active && <Check className="size-4 text-white" aria-hidden="true" />}
                                    </button>
                                );
                            })}
                            <label
                                className={cn(
                                    "flex h-10 cursor-pointer items-center gap-2 rounded-full border-2 px-2.5 text-sm has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/50",
                                    !isPreset ? "border-foreground" : "border-border",
                                )}
                            >
                                <input
                                    type="color"
                                    value={selected}
                                    onChange={(event) => set({ accent_color: event.target.value })}
                                    className="size-6 cursor-pointer rounded-full border-0 bg-transparent p-0"
                                    aria-label={t("settings.accentCustom")}
                                />
                                <span>{t("settings.accentCustom")}</span>
                                {!isPreset && <span className="font-mono text-xs text-muted-foreground">{selected}</span>}
                            </label>
                        </div>
                        <p className="text-xs text-muted-foreground">{t("settings.accentColorHint")}</p>
                        {(tooLight || errors.accent_color) && (
                            <p className="text-xs text-destructive" role="alert">{errors.accent_color || t("settings.accentTooLight")}</p>
                        )}
                    </fieldset>

                    {/* Rechly note */}
                    <label
                        htmlFor={`${baseId}-credit`}
                        className="flex cursor-pointer items-center justify-between gap-4 rounded-lg border border-border p-3 hover:bg-muted/40"
                    >
                        <span className="flex flex-col gap-1">
                            <span className="text-sm font-medium leading-none">{t("settings.rechlyCredit")}</span>
                            <span className="text-xs text-muted-foreground">{t("settings.rechlyCreditHint")}</span>
                        </span>
                        <Switch
                            id={`${baseId}-credit`}
                            checked={creditOn}
                            onCheckedChange={(checked) => set({ show_rechly_credit: checked })}
                        />
                    </label>
                </DesignCard>

                <DesignCard title={t("settings.textsTitle")} description={t("settings.textsHint")} id="design-texts">
                    <KindSwitch t={t} kind={kind} onChange={onKindChange} className="self-start" />
                    {kind === "invoice" ? (
                        <>
                            {textField("invoice_intro_text", t("settings.introText"), t("settings.invoiceIntroPlaceholder"))}
                            {textField("invoice_closing_text", t("settings.closingText"), t("settings.invoiceClosingPlaceholder"))}
                        </>
                    ) : (
                        <>
                            {textField("offer_intro_text", t("settings.introText"), t("settings.offerIntroPlaceholder"))}
                            {textField("offer_closing_text", t("settings.closingText"), t("settings.offerClosingPlaceholder"))}
                        </>
                    )}
                </DesignCard>

                <DesignCard title={t("settings.paymentTitle")} id="design-payment">
                    <PaymentDaysField t={t} values={values} set={set} error={errors.payment_days} />
                    <div className="flex flex-col gap-1.5">
                        <Label htmlFor={`${baseId}-terms`}>
                            {t("settings.paymentTerms")}
                            <span aria-hidden="true" className="text-destructive">*</span>
                        </Label>
                        <Textarea
                            id={`${baseId}-terms`}
                            data-field="payment_terms_default"
                            rows={2}
                            placeholder={t("settings.paymentTermsPlaceholder")}
                            value={values.payment_terms_default ?? ""}
                            onChange={(event) => set({ payment_terms_default: event.target.value })}
                            aria-invalid={!!errors.payment_terms_default}
                        />
                        {!(values.payment_terms_default ?? "").trim() && (
                            <button
                                type="button"
                                className="-my-1 inline-flex min-h-8 items-center self-start text-xs font-medium text-primary underline-offset-4 hover:underline"
                                onClick={() => set({ payment_terms_default: standardPaymentTerms(companyPaymentDays(values), language === "en" ? "en" : "de") })}
                            >
                                {t("settings.useSuggestion")}
                            </button>
                        )}
                        <p className="text-xs text-muted-foreground">{t("settings.paymentTermsHint")}</p>
                        {errors.payment_terms_default && <p className="text-xs text-destructive">{errors.payment_terms_default}</p>}
                    </div>
                </DesignCard>

                <DesignCard title={t("settings.numberingTitle")}>{numbering}</DesignCard>
            </div>

            {/* Wide screens: the preview stays in view while scrolling through the settings */}
            <aside className="hidden lg:sticky lg:top-4 lg:block" aria-label={t("settings.previewLabel")}>
                <Card>
                    <CardContent>
                        <DocumentPreviewPanel t={t} language={language} values={values} logo={logo} kind={kind} onKindChange={onKindChange} onExpand={onExpandPreview} />
                    </CardContent>
                </Card>
            </aside>
        </div>
    );
}

/** Opens the preview sheet; shown in the save bar on screens without the preview column. */
export function PreviewButton({ t, onClick }: { t: Translate; onClick: () => void }) {
    return (
        <Button type="button" variant="outline" size="lg" className="lg:hidden" onClick={onClick}>
            <Eye />
            {t("settings.previewLabel")}
        </Button>
    );
}
