// Operator-only: writes the invoices for all quotas ordered at GTB and reports them to GTB Accounting (docs/GTB.md).
// Runs once and ends. Schedule it every minute inside the internal network.
//   npx tsx --env-file=<protected file> scripts/gtb-billing.ts
// Exit code 1 when a purchase stays open, so the scheduler can raise an alarm.
import { createAdminClient } from "../src/lib/appwrite-server";
import { billGtbQuotas, gtbAccounting } from "../src/lib/server/gtbBilling";

async function main() {
    const operator = process.env.GTB_BILLING_USER_ID;
    if (!operator) throw new Error("GTB_BILLING_USER_ID must name the Rechly account of the GTB operator");
    const accounting = gtbAccounting(process.env.GTB_ACCOUNTING_ORIGIN, process.env.GTB_ACCOUNTING_BILLING_TOKEN);
    const { databases } = await createAdminClient();
    const { issued, failed } = await billGtbQuotas(databases, operator, accounting);
    // Only numbers, no company data: this output ends up in the log of the scheduler.
    for (const { purchase, invoiceNumber } of issued) console.log(`Purchase ${purchase}: invoice ${invoiceNumber}, quota valid.`);
    for (const { purchase, reason } of failed) console.error(`Purchase ${purchase} stays open: ${reason}`);
    if (failed.length) process.exitCode = 1;
}

main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
});
