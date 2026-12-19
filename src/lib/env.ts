type RequiredEnvKey =
    | "NEXT_PUBLIC_APPWRITE_ENDPOINT"
    | "NEXT_PUBLIC_APPWRITE_PROJECT_ID";

const PRODUCTION_SITE_URL = "https://rechly.de";
const PRODUCTION_REPOSITORY_URL = "https://github.com/myaxyo/rechly_web";
const PRODUCTION_CONTACT_EMAIL = "admin@rechly.de";

/** Public listing of the Rechly app in ChatGPT (connects to rechly.de). */
export const CHATGPT_APP_URL =
    "https://chatgpt.com/plugins/plugin_asdk_app_6b152793ccb881919c62f28c91f57f35";

/** Public listing of the Rechly connector in Claude's connector directory (connects to rechly.de). */
export const CLAUDE_CONNECTOR_URL = "https://claude.ai/directory/rechly";

/** Rechly's YouTube channel with German how-to videos. */
export const YOUTUBE_CHANNEL_URL = "https://www.youtube.com/@rechly_de";

/** Rechly's profile on OMR Reviews, an independent software review platform (German page). */
export const OMR_REVIEWS_URL = "https://omr.com/de/reviews/product/rechly";

/** The ChatGPT app and the Claude directory connector only reach accounts on rechly.de, not on own installations. */
export function isHostedRechlyOrigin(origin: string): boolean {
    return /^https:\/\/(www\.)?rechly\.de$/.test(origin);
}

function trimTrailingSlashes(value: string): string {
    return value.replace(/\/+$/, "");
}

// NEXT_PUBLIC_* vars must be accessed with literal keys so Next.js can inline
// them at build time. Dynamic `process.env[key]` access is only valid server-side.
const CLIENT_ENV: Record<string, string | undefined> = {
    NEXT_PUBLIC_APPWRITE_ENDPOINT: process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT,
    NEXT_PUBLIC_APPWRITE_PROJECT_ID:
        process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID,
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
    NEXT_PUBLIC_GOOGLE_ANALYTICS_ID:
        process.env.NEXT_PUBLIC_GOOGLE_ANALYTICS_ID,
    NEXT_PUBLIC_REPOSITORY_URL: process.env.NEXT_PUBLIC_REPOSITORY_URL,
    NEXT_PUBLIC_CONTACT_EMAIL: process.env.NEXT_PUBLIC_CONTACT_EMAIL,
    NEXT_PUBLIC_LINKEDIN_URL: process.env.NEXT_PUBLIC_LINKEDIN_URL,
    NEXT_PUBLIC_TWITTER_HANDLE: process.env.NEXT_PUBLIC_TWITTER_HANDLE,
    NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION:
        process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION,
};

function getEnvValue(key: string): string | undefined {
    const value = (CLIENT_ENV[key] ?? process.env[key])?.trim();
    return value ? value : undefined;
}

export function getRequiredEnv(key: RequiredEnvKey): string {
    const value = getEnvValue(key);

    if (!value) {
        throw new Error(`${key} is not configured`);
    }

    return value;
}

export function getOptionalEnv(key: string): string | undefined {
    return getEnvValue(key);
}

export function getAppwriteEndpoint(): string {
    return trimTrailingSlashes(getRequiredEnv("NEXT_PUBLIC_APPWRITE_ENDPOINT"));
}

export function getAppwriteProjectId(): string {
    return getRequiredEnv("NEXT_PUBLIC_APPWRITE_PROJECT_ID");
}

export function getSiteUrl(): string {
    const value = getOptionalEnv("NEXT_PUBLIC_APP_URL");

    if (!value) {
        return process.env.NODE_ENV === "production"
            ? PRODUCTION_SITE_URL
            : "http://localhost:3000";
    }

    const normalized = trimTrailingSlashes(value);

    if (
        process.env.NODE_ENV === "production" &&
        /localhost|127\.0\.0\.1/.test(normalized)
    ) {
        return PRODUCTION_SITE_URL;
    }

    return normalized;
}

export function getOptionalAnalyticsId(): string | undefined {
    return getOptionalEnv("NEXT_PUBLIC_GOOGLE_ANALYTICS_ID");
}

export function getRepoUrl(): string {
    return (
        getOptionalEnv("NEXT_PUBLIC_REPOSITORY_URL") ||
        PRODUCTION_REPOSITORY_URL
    );
}

export function getContactEmail(): string {
    return getOptionalEnv("NEXT_PUBLIC_CONTACT_EMAIL") || PRODUCTION_CONTACT_EMAIL;
}

export function getOptionalLinkedInUrl(): string | undefined {
    return getOptionalEnv("NEXT_PUBLIC_LINKEDIN_URL");
}

export function getTwitterHandle(): string | undefined {
    return getOptionalEnv("NEXT_PUBLIC_TWITTER_HANDLE");
}

export function getGoogleSiteVerification(): string | undefined {
    return getOptionalEnv("NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION");
}
