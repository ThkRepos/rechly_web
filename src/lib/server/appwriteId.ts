// Appwrite's id format: letters, digits, period, hyphen and underscore, at most 36
// characters, not starting with a special character. The ids the desktop compatibility
// layer generates (randomUUID) fit it as well.
const APPWRITE_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,35}$/;

/**
 * Whether `value` can name a document, file, bucket or user.
 *
 * The server SDK places an id into the request path as it is. Check every id that comes
 * from a route parameter, a query string, a request body or a stored reference before it
 * is used in a backend call, and treat a value that fails as a record that does not exist.
 */
export function isAppwriteId(value: unknown): value is string {
    return typeof value === "string" && APPWRITE_ID.test(value);
}
