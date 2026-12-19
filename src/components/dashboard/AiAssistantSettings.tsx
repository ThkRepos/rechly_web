"use client";

import { useEffect, useState } from "react";
import { Bot, Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import { getAISettings, saveAISettings, testAI } from "@/lib/aiService";
import { useLanguage } from "@/contexts/LanguageContext";
import type { AIProvider } from "@/types";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import {
    Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";

/** Typical key prefix per provider, so the field hints at the right key. */
const API_KEY_PLACEHOLDERS: Partial<Record<AIProvider, string>> = {
    openai: "sk-...",
    anthropic: "sk-ant-...",
    gemini: "AIza...",
    xai: "xai-...",
    openrouter: "sk-or-...",
    ollama: "Optional...",
};

interface AiValues {
    provider: AIProvider;
    model: string;
    base_url?: string;
    api_key?: string;
    system_prompt?: string;
    test_prompt?: string;
}

function Field({
    label, children, hint, htmlFor,
}: {
    label: string;
    children: React.ReactNode;
    hint?: string;
    htmlFor?: string;
}) {
    return (
        <div className="flex flex-col gap-1.5">
            <Label htmlFor={htmlFor}>{label}</Label>
            {children}
            {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
        </div>
    );
}

/** Provider, model and key for the AI features inside Rechly (moved from the settings page). */
export default function AiAssistantSettings() {
    const { t } = useLanguage();
    const [aiLoading, setAiLoading] = useState(true);
    const [aiSaving, setAiSaving] = useState(false);
    const [aiTesting, setAiTesting] = useState(false);
    const [aiKeyConfigured, setAiKeyConfigured] = useState(false);
    const [aiResponse, setAiResponse] = useState<string>("");
    const [aiDailyUsage, setAiDailyUsage] = useState<{
        used: number;
        limit: number;
        remaining: number;
    } | null>(null);
    const [aiLocalAllowed, setAiLocalAllowed] = useState<boolean>(true);
    const [aiModelPresets, setAiModelPresets] = useState<Record<AIProvider, string[]>>({
        openai: [],
        anthropic: [],
        gemini: [],
        mistral: [],
        xai: [],
        openrouter: [],
        ollama: [],
    });
    const [aiValues, setAiValues] = useState<AiValues>({
        provider: "openai",
        model: "",
        base_url: "http://localhost:11434/v1",
        api_key: "",
        system_prompt: "You are Rechly AI. Help the user write invoice-related text clearly and concisely.",
        test_prompt: "",
    });
    const setAi = (patch: Partial<AiValues>) => setAiValues((v) => ({ ...v, ...patch }));
    const selectedProvider = aiValues.provider;

    useEffect(() => {
        void loadAISettings();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const loadAISettings = async () => {
        try {
            setAiLoading(true);
            const data = await getAISettings();
            if (data) {
                setAiValues((v) => ({
                    ...v,
                    provider: data.provider,
                    model: data.model,
                    base_url: data.base_url || "http://localhost:11434/v1",
                    system_prompt: data.system_prompt,
                    api_key: "",
                }));
                setAiKeyConfigured(data.api_key_configured);
                setAiLocalAllowed(data.local_ai_allowed ?? true);
                setAiDailyUsage(data.daily_usage || null);
                if (data.model_presets) {
                    setAiModelPresets(data.model_presets);
                }
            }
        } catch (error) {
            console.error("Error loading AI settings:", error);
            toast.error(t("settings.aiLoadError"));
        } finally {
            setAiLoading(false);
        }
    };

    const handleSaveAISettings = async (event: React.FormEvent) => {
        event.preventDefault();
        setAiSaving(true);
        try {
            const saved = await saveAISettings({
                provider: aiValues.provider,
                model: aiValues.model,
                base_url: aiValues.base_url,
                api_key: aiValues.api_key,
                system_prompt: aiValues.system_prompt,
            });
            setAi({ api_key: "" });
            setAiKeyConfigured(saved.api_key_configured);
            setAiLocalAllowed(saved.local_ai_allowed ?? true);
            setAiDailyUsage(saved.daily_usage || null);
            if (saved.model_presets) {
                setAiModelPresets(saved.model_presets);
            }
            toast.success(t("settings.aiSaved"));
        } catch (error) {
            console.error("Error saving AI settings:", error);
            toast.error(error instanceof Error ? error.message : t("settings.aiTestError"));
        } finally {
            setAiSaving(false);
        }
    };

    const handleTestAI = async () => {
        const prompt = aiValues.test_prompt?.trim();
        if (!prompt) {
            toast.error(t("settings.required"));
            return;
        }

        setAiTesting(true);
        try {
            const result = await testAI(prompt);
            setAiResponse(result.content);
            const refreshedSettings = await getAISettings();
            if (refreshedSettings?.daily_usage) {
                setAiDailyUsage(refreshedSettings.daily_usage);
            }
            toast.success(t("settings.aiTestSuccess"));
        } catch (error) {
            console.error("Error testing AI:", error);
            setAiResponse("");
            toast.error(error instanceof Error ? error.message : t("settings.aiTestError"));
        } finally {
            setAiTesting(false);
        }
    };

    const providerOptions = [
        { value: "ollama", label: t("settings.aiProviderOllama"), disabled: !aiLocalAllowed },
        { value: "openai", label: t("settings.aiProviderOpenAI") },
        { value: "anthropic", label: t("settings.aiProviderAnthropic") },
        { value: "gemini", label: t("settings.aiProviderGemini") },
        { value: "mistral", label: t("settings.aiProviderMistral") },
        { value: "xai", label: t("settings.aiProviderXai") },
        { value: "openrouter", label: t("settings.aiProviderOpenRouter") },
    ];
    const modelOptions = aiModelPresets[selectedProvider] || [];
    const trimmedModel = aiValues.model.trim();
    // A saved model that is no longer suggested may have been retired by the provider.
    const modelNotSuggested =
        !aiLoading && modelOptions.length > 0 && trimmedModel !== "" && !modelOptions.includes(trimmedModel);

    return (
        <div className="flex max-w-3xl flex-col gap-4">
            <form onSubmit={handleSaveAISettings} className={aiLoading ? "pointer-events-none flex flex-col gap-4 opacity-60" : "flex flex-col gap-4"} noValidate>
                <Card>
                    <CardHeader>
                        <CardTitle>{t("settings.aiTitle")}</CardTitle>
                    </CardHeader>
                    <CardContent className="flex flex-col gap-4">
                        <p className="text-sm text-muted-foreground">{t("settings.aiDescription")}</p>
                        <Separator />

                        {aiDailyUsage && (
                            <Card>
                                <CardContent className="flex flex-col gap-1.5">
                                    <p className="font-semibold">{t("settings.aiUsageTitle")}</p>
                                    <p className="text-sm text-muted-foreground">
                                        {t("settings.aiUsageSummary")
                                            .replace("{used}", String(aiDailyUsage.used))
                                            .replace("{limit}", String(aiDailyUsage.limit))
                                            .replace("{remaining}", String(aiDailyUsage.remaining))}
                                    </p>
                                    <Progress
                                        value={aiDailyUsage.limit > 0 ? Math.min(100, (aiDailyUsage.used / aiDailyUsage.limit) * 100) : 0}
                                        className={aiDailyUsage.remaining === 0 ? "[&>[data-slot=progress-indicator]]:bg-destructive" : undefined}
                                    />
                                </CardContent>
                            </Card>
                        )}

                        <Field label={t("settings.aiProvider")}>
                            <Select
                                value={selectedProvider}
                                onValueChange={(value) => {
                                    const provider = value as AIProvider;
                                    const presets = aiModelPresets[provider] || [];
                                    const patch: Partial<AiValues> = { provider };
                                    if (presets.length > 0 && !presets.includes(aiValues.model)) {
                                        patch.model = presets[0];
                                    }
                                    if (provider === "ollama" && !aiValues.base_url) {
                                        patch.base_url = "http://localhost:11434/v1";
                                    }
                                    setAi(patch);
                                }}
                            >
                                <SelectTrigger aria-label={t("settings.aiProvider")}><SelectValue /></SelectTrigger>
                                <SelectContent>
                                    {providerOptions.map((o) => (
                                        <SelectItem key={o.value} value={o.value} disabled={o.disabled}>{o.label}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </Field>

                        {!aiLocalAllowed && (
                            <Alert>
                                <AlertTitle>{t("settings.aiOllamaHostedTitle")}</AlertTitle>
                                <AlertDescription>{t("settings.aiOllamaHostedBody")}</AlertDescription>
                            </Alert>
                        )}

                        {selectedProvider === "ollama" && aiLocalAllowed && (
                            <>
                                <Alert>
                                    <AlertTitle>{t("settings.aiLocalPrivacyBadge")}</AlertTitle>
                                </Alert>
                                <Card className="dashboard-success-panel">
                                    <CardContent className="flex flex-col gap-1.5">
                                        <p className="font-semibold text-emerald-600">
                                            ⭐ Empfohlenes Modell: <code>jonprompter/rechly-v6-2b</code>
                                        </p>
                                        <p className="text-xs text-muted-foreground">
                                            Für Rechly trainiert: Rechnungsentwürfe, Texte und Erinnerungen. 2 GB Download.
                                            Das Modell kann Fehler machen. Bitte jedes Ergebnis prüfen, keine Steuerberatung.
                                            Terminal-Befehl zum Starten:
                                        </p>
                                        <code className="rounded bg-muted px-1.5 py-0.5 text-xs">ollama run jonprompter/rechly-v6-2b</code>
                                        <div className="mt-1 flex gap-3 text-xs">
                                            <a href="https://ollama.com/jonprompter/rechly-v6-2b" target="_blank" rel="noreferrer" className="text-primary hover:underline">
                                                Ollama Modell-Seite ↗
                                            </a>
                                            <a href="https://huggingface.co/jonprompter/rechly-v6-2b" target="_blank" rel="noreferrer" className="text-primary hover:underline">
                                                Hugging Face Repo ↗
                                            </a>
                                        </div>
                                    </CardContent>
                                </Card>
                            </>
                        )}

                        <Field label={t("settings.aiModel")} htmlFor="ai-model">
                            <>
                                <Input
                                    id="ai-model"
                                    list="ai-model-presets"
                                    value={aiValues.model}
                                    onChange={(e) => setAi({ model: e.target.value })}
                                    placeholder={t("settings.aiModelPlaceholder")}
                                />
                                <datalist id="ai-model-presets">
                                    {modelOptions.map((model) => (
                                        <option key={model} value={model} />
                                    ))}
                                </datalist>
                                {modelOptions.length > 0 && (
                                    <div className="flex flex-wrap items-center gap-1.5">
                                        <span className="text-xs text-muted-foreground">{t("settings.aiModelSuggestions")}</span>
                                        {modelOptions.map((model) => (
                                            <Button
                                                key={model}
                                                type="button"
                                                size="sm"
                                                variant={model === trimmedModel ? "secondary" : "outline"}
                                                className="h-7 px-2 font-mono text-xs"
                                                aria-pressed={model === trimmedModel}
                                                onClick={() => setAi({ model })}
                                            >
                                                {model}
                                            </Button>
                                        ))}
                                    </div>
                                )}
                                {modelNotSuggested && (
                                    <p className="text-xs text-amber-700 dark:text-amber-400">{t("settings.aiModelNotSuggested")}</p>
                                )}
                            </>
                        </Field>

                        {selectedProvider === "ollama" && (
                            <Field label={t("settings.aiBaseUrl")} htmlFor="ai-base" hint={t("settings.aiBaseUrlHelp")}>
                                <Input id="ai-base" placeholder="http://localhost:11434/v1" value={aiValues.base_url ?? ""}
                                    onChange={(e) => setAi({ base_url: e.target.value })} />
                            </Field>
                        )}

                        <Field label={t("settings.aiApiKey")} htmlFor="ai-key"
                            hint={selectedProvider === "ollama" ? "Optional für lokale Server (Standard: nicht benötigt)" : aiKeyConfigured ? t("settings.aiApiKeyHelp") : t("settings.aiApiKeyNewHelp")}>
                            <Input id="ai-key" type="password" value={aiValues.api_key ?? ""}
                                onChange={(e) => setAi({ api_key: e.target.value })}
                                placeholder={API_KEY_PLACEHOLDERS[selectedProvider] ?? ""} />
                        </Field>

                        <p className={aiKeyConfigured ? "text-sm text-emerald-600" : "text-sm text-muted-foreground"}>
                            {aiKeyConfigured ? t("settings.aiConfigured") : t("settings.aiNotConfigured")}
                        </p>

                        <Field label={t("settings.aiSystemPrompt")} htmlFor="ai-prompt">
                            <Textarea id="ai-prompt" rows={3} value={aiValues.system_prompt ?? ""}
                                onChange={(e) => setAi({ system_prompt: e.target.value })}
                                placeholder={t("settings.aiSystemPromptPlaceholder")} />
                        </Field>

                        <div>
                            <Button type="submit" disabled={aiSaving || aiLoading}>
                                {aiSaving ? <Loader2 className="animate-spin" /> : <Save />}
                                {t("settings.aiSave")}
                            </Button>
                        </div>
                    </CardContent>
                </Card>
            </form>

            <Card>
                <CardHeader>
                    <CardTitle>{t("settings.aiTestRun")}</CardTitle>
                </CardHeader>
                <CardContent className="flex flex-col gap-4">
                    <Field label={t("settings.aiTestPrompt")} htmlFor="ai-test">
                        <Textarea id="ai-test" rows={4} value={aiValues.test_prompt ?? ""}
                            onChange={(e) => setAi({ test_prompt: e.target.value })}
                            placeholder={t("settings.aiTestPromptPlaceholder")} />
                    </Field>
                    <div>
                        <Button type="button" variant="outline" disabled={aiTesting} onClick={() => void handleTestAI()}>
                            {aiTesting ? <Loader2 className="animate-spin" /> : <Bot />}
                            {t("settings.aiTestRun")}
                        </Button>
                    </div>
                    {aiResponse && (
                        <Card>
                            <CardContent className="flex flex-col gap-2">
                                <p className="font-semibold">{t("settings.aiResponse")}</p>
                                <div className="text-sm whitespace-pre-wrap">{aiResponse}</div>
                            </CardContent>
                        </Card>
                    )}
                </CardContent>
            </Card>
        </div>
    );
}
