import test from "node:test";
import assert from "node:assert/strict";
import {
    AI_MODEL_PRESETS,
    chatCompletionOptions,
    isValidAIProvider,
    openAICompatibleBaseUrl,
} from "../src/lib/server/ai";
import type { AIProvider } from "../src/types";
import { keepSkonto } from "../src/lib/skonto";

const providers: AIProvider[] = ["openai", "anthropic", "gemini", "mistral", "xai", "openrouter", "ollama"];

test("every provider is accepted and has suggested models", () => {
    for (const provider of providers) {
        assert.equal(isValidAIProvider(provider), true, provider);
        assert.ok(AI_MODEL_PRESETS[provider].length > 0, provider);
    }
    assert.equal(isValidAIProvider("deepseek"), false);
});

test("suggestions contain no retired model generations", () => {
    const all = Object.values(AI_MODEL_PRESETS).flat();
    for (const retired of ["gpt-4o", "gpt-4.1", "claude-3", "gemini-2.0", "anthropic/claude-3.5"]) {
        assert.ok(!all.some((model) => model.startsWith(retired)), retired);
    }
});

test("Ollama suggests the fine-tuned Rechly model first and no older one", () => {
    assert.equal(AI_MODEL_PRESETS.ollama[0], "jonprompter/rechly-v6-2b");
    assert.ok(!AI_MODEL_PRESETS.ollama.some((model) => /rechly-de/i.test(model)));
});

test("an agreed Skonto survives when the model drops it", () => {
    const prompt = "10 Std. Beratung à 120€, zahlbar in 14 Tagen mit 2% Skonto";
    assert.equal(keepSkonto(prompt, "Zahlbar innerhalb von 14 Tagen ohne Abzug.", 14), "Zahlbar innerhalb von 14 Tagen. 2 % Skonto.");
    assert.equal(keepSkonto(prompt, "14 Tage netto, 2 % Skonto bei 7 Tagen.", 14), "14 Tage netto, 2 % Skonto bei 7 Tagen.");
    assert.equal(keepSkonto("5 Std. mit 3 Prozent Skonto", null, null), "3 % Skonto.");
    assert.equal(keepSkonto("5 Std. Beratung", null, null), null);
});

test("cloud providers use their fixed OpenAI-compatible endpoints", () => {
    assert.equal(openAICompatibleBaseUrl("openai"), "https://api.openai.com/v1");
    assert.equal(openAICompatibleBaseUrl("gemini"), "https://generativelanguage.googleapis.com/v1beta/openai");
    assert.equal(openAICompatibleBaseUrl("mistral"), "https://api.mistral.ai/v1");
    assert.equal(openAICompatibleBaseUrl("xai"), "https://api.x.ai/v1");
    assert.equal(openAICompatibleBaseUrl("openrouter"), "https://openrouter.ai/api/v1");
    // A stored base URL only applies to Ollama.
    assert.equal(openAICompatibleBaseUrl("openai", "https://evil.example/v1"), "https://api.openai.com/v1");
});

test("Anthropic has no OpenAI-compatible endpoint; Ollama uses the configured server", () => {
    assert.equal(openAICompatibleBaseUrl("anthropic"), null);
    assert.equal(openAICompatibleBaseUrl("ollama", "http://192.168.1.20:11434"), "http://192.168.1.20:11434/v1");
});

test("OpenAI gets max_completion_tokens and no custom temperature", () => {
    assert.deepEqual(chatCompletionOptions("openai", 1500), { max_completion_tokens: 1500 });
    assert.deepEqual(chatCompletionOptions("openai"), {});
});

test("other providers get max_tokens; a low temperature only where accepted", () => {
    assert.deepEqual(chatCompletionOptions("gemini", 1500), { max_tokens: 1500 });
    assert.deepEqual(chatCompletionOptions("xai", 1500), { max_tokens: 1500 });
    assert.deepEqual(chatCompletionOptions("mistral", 1500), { temperature: 0.3, max_tokens: 1500 });
    assert.deepEqual(chatCompletionOptions("ollama"), { temperature: 0.3 });
});
