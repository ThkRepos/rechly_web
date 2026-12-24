# Delivery of invoices through GTB

Optional add-on, off by default. "Über GTB zustellen" on a sent or paid invoice starts it. It is separate from the normal sending, which does not change.

Status: draft. The GTB side is a LAB service, its signature has no legal effect yet. Use synthetic data only.

## Flow

1. Rechly asks the GTB queue service for the UUID of the client. The mapping service of GTB creates it for one sender only, so it cannot be compared between companies. For a new client the user enters the public seal ID of the recipient once and sees the registered company name.
2. Rechly renders the ZUGFeRD PDF once and stores exactly these bytes in the private bucket `gtb_invoices`.
3. Rechly encrypts invoice number and PDF with the public key of the queue service and hands over the order, signed with the seal key of the company. The queue service cannot read the content.
4. GTB receives, checks, signs, delivers and reports. The invoice page shows each status and offers the signed PDF at the end.

Repeating any step never delivers twice. There is one row per invoice, and an order that did not reach GTB is continued with the same number and the same PDF. Only a rejected or failed order can be replaced by a new one.

Rechly never talks to the mapping service or the queue directly. The wire format is described in the GTB repository, `backend/services/dispatch/README.md`; the code is in `src/lib/gtb/protocol.ts`.

## Setup

1. Set `GTB_DELIVERY_ORIGIN` and `GTB_ACCESS_ENCRYPTION_SECRET` (at least 32 characters). Without the origin the feature is hidden, and the desktop app never offers it. Changing the secret makes stored seal keys unreadable.
2. Create the schema: `node --env-file=.env.local scripts/migrate-gtb.mjs`. It is additive and safe to run again.
3. In **Settings → Company → GTB access**, create the key, register its public part with the GTB seal of the company, then enter the seal ID.

The recipient company needs a GTB seal as well.

## What is stored

| Where | Content |
|---|---|
| `gtb_access` | One row per company: seal ID and private key, encrypted with AES-256-GCM |
| `gtb_deliveries` | One row per invoice: order, UUID and name of the recipient, status, reason, digest of the PDF |
| `gtb_invoices` | The PDF as it was sent |

None of them has permissions, so only the server reads and writes them. Deleting the account deletes all three, but not what GTB has already delivered.

## Limits

- PDF up to 2 MB. Invoice numbers may contain letters, digits and hyphens, up to 32 characters.
- GTB does not deduct a quota yet.
- Nothing is sent automatically, and invoices received through GTB do not appear in the inbox of Rechly.
- The status is updated while the invoice page is open.

## Tests

```bash
npx tsx --test tests/gtbDelivery.test.ts tests/account-deletion.test.ts tests/schema.test.ts
```
