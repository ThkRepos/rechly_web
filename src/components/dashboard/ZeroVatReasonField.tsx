"use client";

import { useId } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useLanguage } from "@/contexts/LanguageContext";
import { ZERO_VAT_REASONS, type ZeroVat, type ZeroVatReason } from "@/lib/eRechnung/zeroVat";

const NONE = "none";

/** Why lines carry 0 % VAT: decides the VAT category in the e-invoice and the note on the PDF. */
export function ZeroVatReasonField({ label, value, onChange, allowNone = false, invalid = false, buyerVatIdMissing = false }: {
    label: string;
    value?: ZeroVat;
    onChange: (value: ZeroVat | undefined) => void;
    /** Offers "no default" (customer form). */
    allowNone?: boolean;
    invalid?: boolean;
    buyerVatIdMissing?: boolean;
}) {
    const { t } = useLanguage();
    const id = useId();
    const needsBuyerVatId = value?.reason === "reverse_charge" || value?.reason === "intra_eu_supply";
    return (
        <div className="flex min-w-0 flex-col gap-1.5">
            <Label htmlFor={id}>{label}</Label>
            <Select
                value={value?.reason ?? (allowNone ? NONE : "")}
                onValueChange={(next) => onChange(next === NONE ? undefined : { reason: next as ZeroVatReason })}
            >
                <SelectTrigger id={id} className="w-full sm:w-[420px]" aria-invalid={invalid || undefined} aria-describedby={`${id}-help`}>
                    <SelectValue placeholder={t("zeroVat.placeholder")} />
                </SelectTrigger>
                <SelectContent>
                    {allowNone && <SelectItem value={NONE}>{t("zeroVat.none")}</SelectItem>}
                    {ZERO_VAT_REASONS.map((reason) => (
                        <SelectItem key={reason} value={reason}>{t(`zeroVat.${reason}`)}</SelectItem>
                    ))}
                </SelectContent>
            </Select>
            {invalid && <p role="alert" className="text-sm text-destructive">{t("zeroVat.required")}</p>}
            <p id={`${id}-help`} className="text-xs text-muted-foreground">
                {value ? t(`zeroVat.${value.reason}.help`) : t("zeroVat.help")}
            </p>
            {needsBuyerVatId && buyerVatIdMissing && (
                <p role="status" className="text-xs text-amber-700 dark:text-amber-400">{t("zeroVat.buyerVatIdMissing")}</p>
            )}
            {value?.reason === "exempt" && (
                <div className="mt-1 flex flex-col gap-1.5">
                    <Label htmlFor={`${id}-note`}>{t("zeroVat.note")}</Label>
                    <Input
                        id={`${id}-note`}
                        className="w-full sm:w-[420px]"
                        maxLength={200}
                        value={value.note ?? ""}
                        placeholder={t("zeroVat.notePlaceholder")}
                        onChange={(event) => onChange({ reason: "exempt", ...(event.target.value ? { note: event.target.value } : {}) })}
                    />
                </div>
            )}
        </div>
    );
}
