import { NextResponse } from "next/server";
import { Query } from "node-appwrite";
import { receivedAmount, skontoFromDoc } from "@/lib/skonto";
import { roundCurrency } from "@/lib/currencyUtils";
import {
    createSessionClient,
    createAdminClient,
    DATABASE_ID,
    COLLECTIONS,
} from "@/lib/appwrite-server";

// GET invoice stats
export async function GET() {
    try {
        let account;
        try {
            const sessionClient = await createSessionClient();
            account = sessionClient.account;
        } catch {
            return NextResponse.json(
                { error: "Not authenticated" },
                { status: 401 }
            );
        }

        const { databases } = await createAdminClient();

        // Get current user
        const user = await account.get();
        if (!user) {
            return NextResponse.json(
                { error: "Not authenticated" },
                { status: 401 }
            );
        }

        // Get all invoices
        const response = await databases.listDocuments(
            DATABASE_ID,
            COLLECTIONS.INVOICES,
            [Query.equal("userId", user.$id), Query.limit(1000)]
        );

        const stats = {
            total: response.documents.length,
            draft: 0,
            sent: 0,
            paid: 0,
            cancelled: 0,
            paidAmount: 0,
            unpaidAmount: 0,
        };

        for (const doc of response.documents) {
            const totalGross = doc.totalGross ?? 0;

            switch (doc.status) {
                case "draft":
                    stats.draft++;
                    stats.unpaidAmount += totalGross;
                    break;
                case "sent":
                    stats.sent++;
                    stats.unpaidAmount += totalGross;
                    break;
                case "paid":
                    stats.paid++;
                    stats.paidAmount += receivedAmount({ total_gross: totalGross, ...skontoFromDoc(doc) });
                    break;
                case "cancelled":
                    stats.cancelled++;
                    break;
            }
        }

        stats.paidAmount = roundCurrency(stats.paidAmount);
        stats.unpaidAmount = roundCurrency(stats.unpaidAmount);
        return NextResponse.json(stats);
    } catch (error) {
        console.error("Error fetching invoice stats:", error);
        return NextResponse.json(
            {
                total: 0,
                draft: 0,
                sent: 0,
                paid: 0,
                cancelled: 0,
                paidAmount: 0,
                unpaidAmount: 0,
            },
            { status: 200 }
        );
    }
}
