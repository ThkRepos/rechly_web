/** What the GTB app has put behind the # when it opened this page on the same phone. */
export type AppReturn =
    | { kind: "return"; code: string }
    | { kind: "enter"; request: string; code: string }
    | { kind: "back" };

export function appReturn(hash: string): AppReturn | null {
    if (hash === "#gtb-back") return { kind: "back" };
    const returned = /^#gtb-return=([A-Za-z0-9_-]{43})$/.exec(hash);
    if (returned) return { kind: "return", code: returned[1] };
    const entered = /^#gtb-enter=([0-9a-f-]{36})\.([A-Za-z0-9_-]{43})$/.exec(hash);
    return entered && { kind: "enter", request: entered[1], code: entered[2] };
}
