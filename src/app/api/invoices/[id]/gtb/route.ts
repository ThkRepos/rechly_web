import type { NextRequest } from "next/server";
import { deliverOverGtb, gtbDeliveryState } from "@/lib/server/gtbDelivery";
import { withGtbDelivery } from "@/lib/server/gtbHttp";

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: NextRequest, { params }: Context) {
    const { id } = await params;
    return withGtbDelivery((backend, userId) => gtbDeliveryState(backend, userId, id));
}

/** "Über GTB zustellen". Repeating it never delivers twice. */
export async function POST(_request: NextRequest, { params }: Context) {
    const { id } = await params;
    return withGtbDelivery((backend, userId) => deliverOverGtb(backend, userId, id));
}
