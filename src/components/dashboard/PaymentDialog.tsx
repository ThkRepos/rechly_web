"use client";

import { useState } from "react";
import dayjs from "dayjs";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import {
    Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { useLanguage } from "@/contexts/LanguageContext";
import { formatCurrency } from "@/lib/currencyUtils";
import { formatDateGerman } from "@/lib/dateUtils";
import { berlinIsoDate } from "@/lib/localDate";
import { formatSkontoPercent, invoiceSkonto, type PaymentInput } from "@/lib/skonto";
import type { Invoice } from "@/types";

/**
 * Records the payment of an invoice that grants a Skonto: the day the money
 * arrived and whether the customer deducted the Skonto. Render it only while
 * it is open, so each invoice starts with fresh values.
 */
export function PaymentDialog({ invoice, onConfirm, onClose }: {
    invoice: Invoice;
    /** Resolves to true when the payment was saved. */
    onConfirm: (payment: PaymentInput) => Promise<boolean>;
    onClose: () => void;
}) {
    const { language, t } = useLanguage();
    const [paidAt, setPaidAt] = useState(berlinIsoDate());
    const [withSkonto, setWithSkonto] = useState(false);
    const [saving, setSaving] = useState(false);
    const skonto = invoiceSkonto(invoice);
    if (!skonto) return null;

    const save = async () => {
        setSaving(true);
        try {
            if (await onConfirm({ paid_at: paidAt, with_skonto: withSkonto })) onClose();
        } finally {
            setSaving(false);
        }
    };

    const options = [
        { value: "full", label: t("skonto.fullAmount"), amount: invoice.total_gross, hint: "" },
        {
            value: "skonto",
            label: t("skonto.withSkonto").replace("{percent}", formatSkontoPercent(skonto.percent, language)),
            amount: skonto.payable,
            hint: t("skonto.deductedUntil")
                .replace("{amount}", formatCurrency(skonto.amount, language))
                .replace("{date}", formatDateGerman(skonto.until)),
        },
    ];

    return (
        <Dialog open onOpenChange={(open) => { if (!open && !saving) onClose(); }}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>{t("skonto.paymentTitle").replace("{number}", invoice.invoice_number)}</DialogTitle>
                    <DialogDescription>{t("skonto.paymentText")}</DialogDescription>
                </DialogHeader>
                <div className="flex flex-col gap-1.5">
                    <Label>{t("skonto.paidOn")}</Label>
                    <DatePicker value={dayjs(paidAt)} format="DD.MM.YYYY" onChange={(date) => date && setPaidAt(date.format("YYYY-MM-DD"))} />
                </div>
                <RadioGroup value={withSkonto ? "skonto" : "full"} onValueChange={(value) => setWithSkonto(value === "skonto")} aria-label={t("skonto.received")} className="gap-2">
                    {options.map((option) => (
                        <label key={option.value} className="flex cursor-pointer items-start gap-3 rounded-lg border p-3 text-sm has-data-[state=checked]:border-primary has-data-[state=checked]:bg-primary/5">
                            <RadioGroupItem value={option.value} className="mt-0.5" />
                            <span className="min-w-0 flex-1">
                                <span className="font-medium">{option.label}</span>
                                {option.hint && <span className="block text-xs text-muted-foreground">{option.hint}</span>}
                            </span>
                            <span className="font-semibold tabular-nums">{formatCurrency(option.amount, language)}</span>
                        </label>
                    ))}
                </RadioGroup>
                {withSkonto && paidAt > skonto.until && (
                    <p role="status" className="text-sm text-amber-700 dark:text-amber-400">
                        {t("skonto.afterDeadline").replace("{date}", formatDateGerman(skonto.until))}
                    </p>
                )}
                <DialogFooter>
                    <Button type="button" variant="outline" disabled={saving} onClick={onClose}>{t("invoices.cancel")}</Button>
                    <Button type="button" disabled={saving} onClick={() => void save()}>
                        {saving && <Loader2 className="animate-spin" />}
                        {t("skonto.savePayment")}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
