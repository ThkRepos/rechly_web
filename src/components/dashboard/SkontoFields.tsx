"use client";

import DecimalInput from "@/components/DecimalInput";
import { Label } from "@/components/ui/label";
import { useLanguage } from "@/contexts/LanguageContext";
import { checkSkonto, skontoSentence, SKONTO_DAYS_MAX } from "@/lib/skonto";

/**
 * Skonto of an invoice: percentage and days from the invoice date. Shows the
 * sentence exactly as it is printed, so date and amounts can be checked while typing.
 */
export function SkontoFields({ percent, days, onChange, issueDate, dueDate, totalGross, paymentTerms, showErrors = false }: {
    percent: number | null;
    days: number | null;
    onChange: (percent: number | null, days: number | null) => void;
    /** YYYY-MM-DD */
    issueDate: string;
    /** YYYY-MM-DD */
    dueDate: string;
    totalGross: number;
    paymentTerms: string;
    /** Also point out a field that is still empty, not only wrong values. */
    showErrors?: boolean;
}) {
    const { language, t } = useLanguage();
    const { terms, problem } = checkSkonto({ percent, days, issueDate, dueDate });
    const isError = problem !== undefined && (problem !== "incomplete" || showErrors);
    const sentence = terms && skontoSentence(
        { issue_date: issueDate, total_gross: totalGross, skonto_percent: terms.percent, skonto_days: terms.days },
        language,
    );
    return (
        <fieldset className="flex flex-col gap-2">
            <legend className="mb-1.5 text-sm leading-none font-medium">{t("skonto.title")}</legend>
            <div className="grid grid-cols-2 items-end gap-4">
                <div className="flex flex-col gap-1.5">
                    <Label htmlFor="inv-skonto-percent" className="font-normal text-muted-foreground">{t("skonto.percent")}</Label>
                    <DecimalInput
                        id="inv-skonto-percent" value={percent} min={0} max={99.99} addonAfter="%"
                        placeholder={language === "en" ? "e.g. 2" : "z. B. 2"}
                        invalid={isError && (problem === "percent" || (problem === "incomplete" && percent === null))}
                        // An entered 0 means the same as an empty field: no Skonto.
                        onChange={(value) => onChange(value || null, days)}
                    />
                </div>
                <div className="flex flex-col gap-1.5">
                    <Label htmlFor="inv-skonto-days" className="font-normal text-muted-foreground">{t("skonto.days")}</Label>
                    <DecimalInput
                        id="inv-skonto-days" value={days} min={0} max={SKONTO_DAYS_MAX} addonAfter={t("skonto.daysUnit")}
                        placeholder={language === "en" ? "e.g. 10" : "z. B. 10"}
                        invalid={isError && (problem === "days" || problem === "afterDueDate" || (problem === "incomplete" && days === null))}
                        onChange={(value) => onChange(percent, value || null)}
                    />
                </div>
            </div>
            <p role="status" className={isError ? "text-sm text-destructive" : "text-xs text-muted-foreground"}>
                {problem ? t(`skonto.problem.${problem}`) : sentence ? `${t("skonto.printed")} ${sentence}` : t("skonto.help")}
            </p>
            {/skonto/i.test(paymentTerms) && (
                <p className="text-xs text-amber-700 dark:text-amber-400">{t("skonto.alsoInText")}</p>
            )}
        </fieldset>
    );
}
