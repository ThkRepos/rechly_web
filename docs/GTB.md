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

## Receiving

With the [inbox](INBOX.md) enabled, opening it fetches the invoices that other companies delivered to the own seal. The signed PDF is archived like an upload, with the source "Über GTB zugestellt" and the sender in the note. The GTB document number is the ID of the entry, so nothing is stored twice. Rechly reads the XML of the invoice, but does not check the signature itself.

## Setup

1. Set `GTB_DELIVERY_ORIGIN` and `GTB_ACCESS_ENCRYPTION_SECRET` (at least 32 characters). Without the origin the feature is hidden, and the desktop app never offers it. Changing the secret makes stored seal keys unreadable.
2. Create the schema: `node --env-file=.env.local scripts/migrate-gtb.mjs`. It is additive and safe to run again.
3. In **Settings → Company → GTB access**, create the key and use its public part in the seal registration of GTB (`publicKey` of `seal-request`). GTB answers with a check text. Paste it on the same card to get the key proof (`keyProof` of `seal-approve`); this also stores the seal ID.

The recipient company needs a GTB seal as well. To see received invoices in Rechly it needs its own account with step 3 and an enabled inbox.

## Demo with three companies

`scripts/gtb-demo.ts` creates accounts for the fictitious GTB - Global Trust Bridge GmbH, Alfa GmbH and Beta GmbH. All data is invented. The GTB GmbH bills a quota to Alfa GmbH, and Alfa GmbH sends an invoice to Beta GmbH. The order of all steps, starting with the person who registers a company at GTB, is in `infrastructure/dispatch/README.md` of the GTB repository. Its tool `testunternehmen.py` uses the same `GTB_DEMO_DIR`, which holds only public values. Use the script only on a test instance: `GTB_DEMO_CONFIRM` must name its Appwrite project.

| Command | Effect |
|---|---|
| `setup` | Accounts, company data, clients, seal keys and one sent invoice from Alfa to Beta |
| `prove` | Answers the check texts of the seal register |
| `link` | Assigns the clients to their companies in GTB |
| `bill` | Writes the invoices for the ordered quotas and reports them to GTB Accounting. The quota is valid from then on, without waiting for a payment. Needs `GTB_ACCOUNTING_ORIGIN`, `GTB_ACCOUNTING_BILLING_TOKEN` and, for the GTB service CA, `NODE_EXTRA_CA_CERTS`. Set them only for this call, never for the app. Bills Alfa GmbH only, do not combine it with `gtb-billing.ts` on the same GTB Accounting |
| `reset` | Deletes the three accounts with everything in them |

```bash
GTB_DEMO_DIR=<directory> GTB_DEMO_CONFIRM=<project ID> GTB_DEMO_PASSWORD=<your choice> \
  npx tsx --env-file=.env.local scripts/gtb-demo.ts setup
```

Sign in as `rechnung.gtb@example.test`, `rechnung.alfa@example.test` or `rechnung.beta@example.test`.

## Invoices for quotas

A company can deliver only with a quota, and a quota is valid only once its invoice is issued. `scripts/gtb-billing.ts` does this for every company that orders one at GTB:

1. It fetches the open purchases from GTB Accounting.
2. It creates the company as a client of the operator. Changed company data gives a new client, so issued invoices stay as they are.
3. It writes the invoice, sets it to sent and reports it. The quota is valid from then on, without waiting for a payment.

The script runs once and ends. Repeating it never bills a purchase twice. A purchase that fails stays open for the next run and does not hold up the others.

| Variable | Content |
|---|---|
| `GTB_BILLING_USER_ID` | User ID of the Rechly account that writes the invoices. Its company data must be complete |
| `GTB_ACCOUNTING_ORIGIN` | GTB Accounting, reachable in the internal network only |
| `GTB_ACCOUNTING_BILLING_TOKEN` | Billing token. Keep it in a protected file of its own, never in the environment of the app |
| `NODE_EXTRA_CA_CERTS` | CA of the GTB services. Node reads it only from the environment, not from the env file |

It also needs the Appwrite variables of the app. Schedule it on a host in the internal network, for example every minute:

```cron
* * * * * cd <rechly> && NODE_EXTRA_CA_CERTS=<ca.crt> flock -n /tmp/gtb-billing.lock npx tsx --env-file=<protected file> scripts/gtb-billing.ts
```

The exit code is 1 when a purchase stays open. Limits:

- Only companies in Germany. Others stay open and need an invoice by hand because of the VAT.
- The invoice lies in the account of the operator and is not sent by itself. Delivery through GTB works once the buyer has a seal.
- The app image does not contain the script. It runs from a checkout of the repository.

## What is stored

| Where | Content |
|---|---|
| `gtb_access` | One row per company: seal ID and private key, encrypted with AES-256-GCM |
| `gtb_deliveries` | One row per invoice: order, UUID and name of the recipient, status, reason, digest of the PDF |
| `gtb_invoices` | The PDF as it was sent |

None of them has permissions, so only the server reads and writes them. Deleting the account deletes all three, but not what GTB has already delivered.

## Limits

- PDF up to 2 MB. Invoice numbers may contain letters, digits and hyphens, up to 32 characters.
- GTB deducts one prepaid invoice per delivery. Rechly shows when the quota is used up, but not the balance.
- Nothing is delivered automatically.
- The status is updated while the invoice page is open.

## Tests

```bash
npx tsx --test tests/gtbDelivery.test.ts tests/gtbBilling.test.ts tests/gtbDemo.test.ts tests/account-deletion.test.ts tests/schema.test.ts
```
