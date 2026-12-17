"use client";

import { useId, useState } from "react";
import { Check } from "lucide-react";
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
    RECHLY_CREDIT_TEXT,
    companyPaymentDays,
    isReadableAccent,
    isStandardPaymentTerms,
    normalizeHexColor,
    normalizePaymentDays,
    showRechlyCredit,
    standardPaymentTerms,
} from "@/lib/documentStyle";
import type { UserCompany } from "@/types";

type Values = Pick<
    UserCompany,
    | "accent_color"
    | "invoice_intro_text"
    | "invoice_closing_text"
    | "offer_intro_text"
    | "offer_closing_text"
    | "payment_days"
    | "payment_terms_default"
    | "show_rechly_credit"
>;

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

/** Accent colour, intro and closing texts, with a small live preview. */
export function DocumentOptionsSection({
    t,
    language,
    values,
    set,
    errors,
}: {
    t: Translate;
    language: string;
    values: Values;
    set: (patch: Partial<Values>) => void;
    errors: Partial<Record<keyof Values, string>>;
}) {
    const baseId = useId();
    const selected = normalizeHexColor(values.accent_color) ?? DEFAULT_ACCENT_COLOR;
    const isPreset = ACCENT_PRESETS.some((preset) => preset.hex === selected);
    const tooLight = !isReadableAccent(selected);
    const preview = tooLight ? DEFAULT_ACCENT_COLOR : selected;
    const creditOn = showRechlyCredit(values);

    const textField = (key: "invoice_intro_text" | "invoice_closing_text" | "offer_intro_text" | "offer_closing_text", label: string, placeholder: string) => {
        const value = values[key] ?? "";
        const id = `${baseId}-${key}`;
        const tooLong = value.length > DOCUMENT_TEXT_MAX;
        return (
            <div className="flex flex-col gap-1.5">
                <Label htmlFor={id}>{label}</Label>
                <Textarea
                    id={id}
                    rows={3}
                    value={value}
                    placeholder={placeholder}
                    aria-invalid={tooLong || !!errors[key]}
                    onChange={(event) => set({ [key]: event.target.value } as Partial<Values>)}
                />
                {(tooLong || errors[key]) && (
                    <p className="text-xs text-destructive">{errors[key] || t("settings.textTooLong")}</p>
                )}
            </div>
        );
    };

    return (
        <div className="flex flex-col gap-6">
            <p className="text-sm text-muted-foreground">{t("settings.documentHint")}</p>

            <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_16rem]">
                <div className="flex min-w-0 flex-col gap-6">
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
                                            "flex size-9 items-center justify-center rounded-full border-2 outline-none transition-shadow focus-visible:ring-[3px] focus-visible:ring-ring/50",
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
                                    "flex h-9 cursor-pointer items-center gap-2 rounded-full border-2 px-2 text-sm",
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
                            <p className="text-xs text-destructive">{errors.accent_color || t("settings.accentTooLight")}</p>
                        )}
                    </fieldset>

                    <div className="flex flex-col gap-4">
                        <p className="text-sm font-semibold text-foreground">{t("settings.invoiceTexts")}</p>
                        {textField("invoice_intro_text", t("settings.introText"), t("settings.invoiceIntroPlaceholder"))}
                        {textField("invoice_closing_text", t("settings.closingText"), t("settings.invoiceClosingPlaceholder"))}
                    </div>

                    <div className="flex flex-col gap-4">
                        <p className="text-sm font-semibold text-foreground">{t("settings.offerTexts")}</p>
                        {textField("offer_intro_text", t("settings.introText"), t("settings.offerIntroPlaceholder"))}
                        {textField("offer_closing_text", t("settings.closingText"), t("settings.offerClosingPlaceholder"))}
                    </div>

                    <div className="flex items-center justify-between gap-4">
                        <div className="flex flex-col gap-1">
                            <Label htmlFor={`${baseId}-credit`}>{t("settings.rechlyCredit")}</Label>
                            <p className="text-xs text-muted-foreground">{t("settings.rechlyCreditHint")}</p>
                        </div>
                        <Switch
                            id={`${baseId}-credit`}
                            checked={creditOn}
                            onCheckedChange={(checked) => set({ show_rechly_credit: checked })}
                        />
                    </div>
                </div>

                {/* Small sketch of an invoice page, so the choice is visible before saving */}
                <div className="flex flex-col gap-2 lg:sticky lg:top-4 lg:self-start">
                    <span className="text-xs font-medium text-muted-foreground">{t("settings.previewLabel")}</span>
                    <div
                        aria-hidden="true"
                        className="flex aspect-[210/297] w-full max-w-56 flex-col sm:max-w-64 gap-2 overflow-hidden rounded-md border border-border bg-white p-4 text-[7px] leading-snug text-neutral-800 shadow-sm"
                    >
                        <div className="flex items-start justify-between">
                            <div className="flex flex-col gap-0.5">
                                <span className="h-1.5 w-14 rounded-sm bg-neutral-300" />
                                <span className="h-1 w-10 rounded-sm bg-neutral-200" />
                            </div>
                            <span className="text-[10px] font-bold" style={{ color: preview }}>{t("settings.previewTitle")}</span>
                        </div>
                        <div className="mt-2 flex flex-col gap-0.5">
                            <span className="h-1 w-16 rounded-sm bg-neutral-200" />
                            <span className="h-1 w-12 rounded-sm bg-neutral-200" />
                        </div>
                        {values.invoice_intro_text?.trim() && (
                            <p className="line-clamp-3 whitespace-pre-line">{values.invoice_intro_text.trim()}</p>
                        )}
                        <div className="flex flex-col">
                            <span className="h-2 w-full rounded-sm bg-neutral-100" />
                            {[0, 1, 2].map((row) => (
                                <span key={row} className="flex justify-between border-b border-neutral-100 py-0.5">
                                    <span>{t("settings.previewItem")}</span>
                                    <span>100,00 €</span>
                                </span>
                            ))}
                        </div>
                        <div className="ml-auto flex w-24 flex-col gap-0.5">
                            <span className="h-[1.5px] w-full" style={{ backgroundColor: preview }} />
                            <span className="flex justify-between font-bold">
                                <span>{t("settings.previewTotal")}</span>
                                <span style={{ color: preview }}>357,00 €</span>
                            </span>
                        </div>
                        {values.invoice_closing_text?.trim() && (
                            <p className="mt-1 line-clamp-3 whitespace-pre-line">{values.invoice_closing_text.trim()}</p>
                        )}
                        {creditOn && (
                            <p className="mt-auto text-center text-[5px] text-neutral-400">
                                {language === "en" ? RECHLY_CREDIT_TEXT.en : RECHLY_CREDIT_TEXT.de}
                            </p>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
