/**
 * Auth requests fail with English server messages ("Invalid email or password").
 * The status code is enough to say what went wrong, so the screens show their own,
 * translated text instead of whatever the backend returned.
 */
export class AuthRequestError extends Error {
    constructor(message: string, public status: number) {
        super(message);
        this.name = "AuthRequestError";
    }
}

export type AuthAction = "login" | "register" | "guest" | "recovery" | "reset";

export type AuthErrorKind = "credentials" | "exists" | "rateLimit" | "offline" | "invalidLink" | "paused" | "generic";

export function authErrorKind(error: unknown, action: AuthAction): AuthErrorKind {
    if (error instanceof TypeError) return "offline"; // fetch() itself failed: no connection
    const status = error instanceof AuthRequestError ? error.status : undefined;
    if (status === 429) return "rateLimit";
    if (action === "login" && status === 401) return "credentials";
    if (action === "register" && status === 409) return "exists";
    if ((action === "register" || action === "guest") && status === 503) return "paused";
    if (action === "reset" && status === 400) return "invalidLink";
    return "generic";
}

export function authErrorText(kind: AuthErrorKind, action: AuthAction, language: "de" | "en"): string {
    const de = language === "de";
    switch (kind) {
        case "credentials":
            return de ? "E-Mail-Adresse oder Passwort ist nicht korrekt." : "The email address or password is not correct.";
        case "exists":
            return de ? "Für diese E-Mail-Adresse gibt es bereits ein Konto." : "There is already an account for this email address.";
        case "rateLimit":
            return de
                ? "Zu viele Versuche in kurzer Zeit. Bitte warten Sie eine Minute und versuchen Sie es dann erneut."
                : "Too many attempts in a short time. Please wait a minute and try again.";
        case "offline":
            return de
                ? "Keine Verbindung zum Server. Bitte prüfen Sie Ihre Internetverbindung und versuchen Sie es erneut."
                : "No connection to the server. Please check your internet connection and try again.";
        case "paused":
            return de
                ? "Neue Registrierungen sind vorübergehend pausiert (Wartung und neue Funktionen). Rechly Desktop kannst du schon jetzt nutzen."
                : "New sign-ups are temporarily paused (maintenance and new features). You can already use Rechly Desktop.";
        case "invalidLink":
            return de ? "Der Link ist ungültig oder abgelaufen. Bitte fordern Sie einen neuen an." : "This link is invalid or has expired. Please request a new one.";
        default:
            if (action === "register") return de ? "Das Konto konnte nicht angelegt werden. Bitte prüfen Sie Ihre Angaben und versuchen Sie es erneut." : "The account could not be created. Please check your details and try again.";
            if (action === "guest") return de ? "Der Gastzugang konnte nicht gestartet werden. Bitte versuchen Sie es erneut." : "The guest access could not be started. Please try again.";
            return de ? "Das hat nicht geklappt. Bitte versuchen Sie es erneut." : "That did not work. Please try again.";
    }
}
