/** Only paths inside this app (no other host, no protocol-relative URL) are followed after signing in. */
export function safeNext(value: string | null): string {
    return value && /^\/(?!\/)[A-Za-z0-9/_\-?=&.%]*$/.test(value) && !value.includes("\\") ? value : "/dashboard";
}
