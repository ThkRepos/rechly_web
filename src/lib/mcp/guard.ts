import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { CallToolRequestSchema, type CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";

/**
 * What the assistant sees when a tool cannot do its job. Three rules:
 *
 *  - Missing information is not an error. The tool answers with
 *    `status: "needs_input"` and a question per missing value, so the
 *    assistant asks the user instead of reporting a failure.
 *  - A wrong value (text where a number belongs) is an error that names the
 *    field and how to fix it.
 *  - Anything unexpected is logged here and answered with a fixed sentence.
 *    No schema dump, database message or stack ever reaches the chat.
 */

export const asError = (message: string): CallToolResult => ({
    content: [{ type: "text", text: message }],
    isError: true,
});

/**
 * Results are compact JSON: the reader is a model, and indentation made
 * every reply about a third longer, which uses up a short chat quickly.
 */
export const asText = (value: unknown): CallToolResult => ({
    content: [{ type: "text", text: JSON.stringify(value) }],
});

/**
 * One key style for everything a tool returns: `invoice_number`, never
 * `invoiceNumber`. Shared server code answers in camelCase; this renames
 * keys only, never values.
 */
export function snakeKeys(value: unknown): unknown {
    if (Array.isArray(value)) return value.map(snakeKeys);
    if (value === null || typeof value !== "object") return value;
    return Object.fromEntries(
        Object.entries(value as Record<string, unknown>).map(([key, entry]) => [
            key.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`),
            snakeKeys(entry),
        ]),
    );
}

export interface MissingInput {
    /** Argument the answer belongs in, e.g. `client_name` or `items[0].price`. */
    field: string;
    /** The question for the user, in German. */
    ask: string;
    /** Choices the user can pick from, when Rechly knows them. */
    options?: unknown[];
    /** Says when `options` is only the start of a longer list, and how to see the rest. */
    options_note?: string;
}

export interface NeedsInput {
    status: "needs_input";
    saved: false;
    tool: string;
    missing: MissingInput[];
    next_step: string;
    [key: string]: unknown;
}

/** A result that tells the assistant what to ask the user. Nothing was saved. */
export function needsInput(tool: string, missing: MissingInput[], extra: Record<string, unknown> = {}): NeedsInput {
    return {
        status: "needs_input",
        saved: false,
        tool,
        ...extra,
        missing,
        next_step:
            `Nothing was saved. Ask the user these questions in one message, in the user's language, then call ${tool} again with the answers. Do not guess the missing values.`,
    };
}

export const isNeedsInput = (value: unknown): value is NeedsInput =>
    Boolean(value) && typeof value === "object" && (value as { status?: unknown }).status === "needs_input";

export interface InvalidField {
    /** Argument that is wrong, e.g. `due_date` or `update_items[0].line`. */
    field: string;
    /** What is wrong and how to fix it. */
    problem: string;
}

/**
 * Thrown by tool code for a value that only it can judge (a line number
 * the draft does not have, an empty name). The guard answers with the same
 * `invalid_input` result as for a wrong type.
 */
export class InvalidInputError extends Error {
    constructor(readonly invalid: InvalidField[]) {
        super(invalid.map((entry) => `${entry.field} ${entry.problem}`).join("; "));
        this.name = "InvalidInputError";
    }
}

/** Thrown by tool code when it has to ask the user; answered as `needs_input`. */
export class NeedsInputError extends Error {
    constructor(readonly missing: MissingInput[], readonly extra: Record<string, unknown> = {}) {
        super(missing.map((entry) => entry.ask).join(" "));
        this.name = "NeedsInputError";
    }
}

/** True for a date that exists: 2026-02-30 and 2026-13-01 do not. */
export function isRealIsoDate(value: string): boolean {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (!match) return false;
    const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
    if (year < 1900 || year > 2200) return false;
    const date = new Date(Date.UTC(year, month - 1, day));
    return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

export const NOT_A_REAL_DATE = "is not a date that exists (YYYY-MM-DD, for example 2026-02-28). Ask the user for the date instead of moving it";

/**
 * A calendar date argument. The pattern alone lets 2026-02-30 through, which
 * JavaScript then silently moves to 2 March, and 2026-13-45, which the
 * database refuses. Both are answered as `invalid_input` instead.
 */
export const isoDate = () => z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD").refine(isRealIsoDate, NOT_A_REAL_DATE);

/** German questions for values people often leave out. `*` matches any tool. */
const QUESTIONS: Record<string, string> = {
    "create_client.name": "Wie heißt der Kunde (Firma oder Name)?",
    "create_client.address_line1": "Straße und Hausnummer des Kunden?",
    "create_client.postal_code": "Postleitzahl des Kunden?",
    "create_client.city": "Ort des Kunden?",
    "create_product.name": "Wie heißt das Produkt oder die Leistung?",
    "create_product.price": "Nettopreis pro Einheit in Euro?",
    "create_expense.vendor_name": "Bei wem wurde gekauft (Händler oder Lieferant)?",
    "create_expense.amount_gross": "Bruttobetrag der Ausgabe in Euro?",
    "set_invoice_status.status": "Neuer Status: versendet, bezahlt oder storniert?",
    "*.invoice_id": "Um welche Rechnung geht es (Rechnungsnummer, z. B. RE-2026-0001)?",
    "*.offer_id": "Um welches Angebot geht es (Angebotsnummer)?",
    "*.client_id": "Um welchen Kunden geht es?",
    "*.description": "Was wurde geliefert oder geleistet (Beschreibung der Position)?",
    "*.price": "Preis pro Einheit in Euro?",
    "*.quantity": "Welche Menge?",
    "*.line": "Welche Positionsnummer der Rechnung?",
};

function questionFor(tool: string, field: string): string {
    const last = field.split(".").pop()!.replace(/\[\d+\]$/, "");
    return QUESTIONS[`${tool}.${field}`] ?? QUESTIONS[`*.${last}`] ?? `Bitte „${field}“ angeben.`;
}

const pathText = (path: ReadonlyArray<PropertyKey>): string =>
    path.reduce<string>((text, part) => (typeof part === "number" ? `${text}[${part}]` : text ? `${text}.${String(part)}` : String(part)), "");

function valueAt(value: unknown, path: ReadonlyArray<PropertyKey>): unknown {
    let current = value;
    for (const part of path) {
        if (current === null || typeof current !== "object") return undefined;
        current = (current as Record<PropertyKey, unknown>)[part];
    }
    return current;
}

const EXPECTED: Record<string, string> = {
    number: "a JSON number such as 2 or 99.5, not text",
    int: "a whole number",
    string: "text",
    boolean: "true or false",
    array: "a list",
    object: "an object",
};

function problemText(issue: z.core.$ZodIssue): string {
    const detail = issue as unknown as { expected?: string; values?: unknown[]; format?: string; minimum?: unknown; maximum?: unknown; inclusive?: boolean };
    switch (issue.code) {
        case "invalid_type":
            return `must be ${EXPECTED[String(detail.expected)] ?? String(detail.expected)}`;
        case "invalid_value":
            return `must be one of: ${(detail.values ?? []).map(String).join(", ")}`;
        case "invalid_format":
            return detail.format === "regex" ? "has the wrong format (dates are YYYY-MM-DD)" : `is not a valid ${String(detail.format)}`;
        case "too_small":
            return detail.inclusive === false
                ? `must be greater than ${String(detail.minimum)}`
                : `is too small or too short (minimum ${String(detail.minimum)})`;
        case "too_big":
            return `is too large or too long (maximum ${String(detail.maximum)})`;
        case "unrecognized_keys":
            return "is not an argument of this tool";
        case "custom":
            return issue.message || "is not valid";
        default:
            return "is not valid";
    }
}

/**
 * Turns schema issues into an answer the assistant can act on: questions for
 * values that are absent, fix instructions for values that are wrong.
 */
export function inputProblem(tool: string, args: unknown, issues: ReadonlyArray<z.core.$ZodIssue>): CallToolResult {
    const missing: MissingInput[] = [];
    const invalid: InvalidField[] = [];
    for (const issue of issues) {
        const field = pathText(issue.path) || "arguments";
        if (issue.code === "invalid_type" && valueAt(args, issue.path) === undefined) {
            if (!missing.some((entry) => entry.field === field)) missing.push({ field, ask: questionFor(tool, field) });
        } else if (!invalid.some((entry) => entry.field === field)) {
            // One problem per argument: a date in the wrong format is not also "not a real date".
            invalid.push({ field, problem: problemText(issue) });
        }
    }
    if (invalid.length === 0) return asText(needsInput(tool, missing));
    return invalidInput(tool, invalid, missing);
}

/** The answer for wrong values: which argument, what is wrong, and that nothing was saved. */
export function invalidInput(tool: string, invalid: InvalidField[], missing: MissingInput[] = []): CallToolResult {
    return {
        ...asText({
            status: "invalid_input",
            saved: false,
            tool,
            invalid,
            ...(missing.length ? { missing } : {}),
            next_step:
                `Nothing was saved. Correct these arguments and call ${tool} again. If you do not know a value, ask the user instead of guessing.`,
        }),
        isError: true,
    };
}

export const unexpectedFailure = (tool: string): CallToolResult =>
    asError(
        `Rechly konnte „${tool}“ gerade nicht ausführen (unexpected server error). Do not simply repeat the call: ` +
            "for a tool that creates or changes something, first check with the matching list or get tool whether it was already saved. " +
            "Then try once more. If it fails again, tell the user to try later or to do this step on rechly.de.",
    );

interface GuardOptions {
    /** Errors whose message is written for the user and may be shown as is. */
    isUserFacing: (error: unknown) => boolean;
}

type AnyHandler = (...handlerArgs: never[]) => unknown;

/**
 * Returns a drop-in for `server.registerTool` with the three rules above.
 *
 * The schema is advertised with every top-level argument optional, so a
 * client never rejects a call for a value the user has not given yet; the
 * strict schema is checked here and answered with questions. Calls the SDK
 * still rejects (wrong types inside a list) are rewritten the same way.
 */
export function guardedRegistrar(server: McpServer, options: GuardOptions): McpServer["registerTool"] {
    const schemas = new Map<string, z.ZodType>();

    const protocol = server.server;
    const setRequestHandler = protocol.setRequestHandler.bind(protocol) as (schema: unknown, handler: AnyHandler) => void;
    (protocol as unknown as { setRequestHandler: unknown }).setRequestHandler = (schema: unknown, handler: AnyHandler) => {
        if (schema !== CallToolRequestSchema) return setRequestHandler(schema, handler);
        const callTool = handler as unknown as (request: { params: { name: string; arguments?: unknown } }, extra: unknown) => Promise<CallToolResult>;
        return setRequestHandler(schema, (async (request: { params: { name: string; arguments?: unknown } }, extra: unknown) => {
            const result = await callTool(request, extra);
            const first = result?.content?.[0];
            const text = first && first.type === "text" ? first.text : "";
            if (!result?.isError || !text.startsWith("MCP error")) return result;
            const tool = request.params.name;
            const schema = schemas.get(tool);
            if (!schema) {
                return asError(`Rechly has no tool named "${tool}". Available tools: ${[...schemas.keys()].join(", ")}.`);
            }
            const parsed = schema.safeParse(request.params.arguments ?? {});
            if (!parsed.success) return inputProblem(tool, request.params.arguments ?? {}, parsed.error.issues);
            return asError(`The arguments for ${tool} were not accepted. Check names and types against the tool's schema, then call it again.`);
        }) as unknown as AnyHandler);
    };

    const register = (name: string, config: Record<string, unknown>, callback: (...callbackArgs: unknown[]) => Promise<CallToolResult>) => {
        const shape = (config.inputSchema ?? {}) as Record<string, z.ZodType>;
        const strict = z.object(shape);
        schemas.set(name, strict);
        const advertised = Object.fromEntries(Object.entries(shape).map(([key, schema]) => [key, schema.optional()]));
        const run = async (args: unknown, extra: unknown): Promise<CallToolResult> => {
            const parsed = strict.safeParse(args ?? {});
            if (!parsed.success) return inputProblem(name, args ?? {}, parsed.error.issues);
            try {
                return await (config.inputSchema ? callback(parsed.data, extra) : callback(extra));
            } catch (error) {
                if (error instanceof NeedsInputError) return asText(needsInput(name, error.missing, error.extra));
                if (error instanceof InvalidInputError) return invalidInput(name, error.invalid);
                if (options.isUserFacing(error)) return asError((error as Error).message);
                console.error(`MCP tool ${name} failed:`, error instanceof Error ? error.message : "unknown");
                return unexpectedFailure(name);
            }
        };
        // Tools without arguments get only `extra` from the SDK.
        const handler = config.inputSchema ? run : (extra: unknown) => run({}, extra);
        return (server.registerTool as unknown as (...registerArgs: unknown[]) => unknown)(
            name,
            config.inputSchema ? { ...config, inputSchema: advertised } : config,
            handler,
        );
    };
    return register as unknown as McpServer["registerTool"];
}
