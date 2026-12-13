import { securityTxt } from "@/lib/securityTxt";

export const dynamic = "force-dynamic";

export async function GET() {
    return new Response(securityTxt(new Date()), {
        status: 200,
        headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=86400" },
    });
}
