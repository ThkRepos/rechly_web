"use client";

import { useEffect, useRef } from "react";
import { useSearchParams } from "next/navigation";

/**
 * A link ending in "?new=1" (e.g. /dashboard/clients?new=1) opens the page's
 * create form right away. The start page, the search palette and the phone
 * "Neu" menu link this way, so nobody has to find the button first.
 * Render inside <Suspense>, as every reader of search params must be.
 */
export default function OpenOnNewParam({ onOpen }: { onOpen: () => void }) {
    const wanted = useSearchParams().get("new") === "1";
    const open = useRef(onOpen);
    useEffect(() => { open.current = onOpen; });
    useEffect(() => {
        if (!wanted) return;
        open.current();
        window.history.replaceState(null, "", window.location.pathname);
    }, [wanted]);
    return null;
}

/**
 * Calls `onValue` whenever the address carries `?<name>=<value>`, also when the
 * page is already open (the search palette links to /dashboard/clients?client=…).
 * Render inside <Suspense>.
 */
export function OnSearchParam({ name, onValue }: { name: string; onValue: (value: string) => void }) {
    const value = useSearchParams().get(name);
    const handler = useRef(onValue);
    useEffect(() => { handler.current = onValue; });
    useEffect(() => {
        if (value) handler.current(value);
    }, [value]);
    return null;
}
