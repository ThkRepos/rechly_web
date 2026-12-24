# Delivery of invoices through GTB

Optional add-on, off by default. "Über GTB zustellen" on a sent or paid invoice starts it. It is separate from the normal sending, which does not change.

Status: draft. The GTB side is a LAB service, its signature has no legal effect yet. Use synthetic data only.

## Flow

1. Rechly asks the GTB queue service for the UUID of the client. The mapping service of GTB creates it for one sender only, so it cannot be compared between companies. For a new client the user enters the public seal ID of the recipient once and sees the registered company name.
2. Rechly renders the ZUGFeRD PDF once and stores exactly these bytes in the private bucket `gtb_invoices`.
3. Rechly encrypts invoice number and PDF with the public key of the queue service and hands over the order, signed with the seal key of the company. The queue service cannot read the content.
4. GTB receives, checks, signs, delivers and reports. The invoice page shows each status and offers the signed PDF at the end.

Repeating any step never delivers twice. There is one row per invoice, and an order that did not reach GTB is continued with the same number and the same PDF. Only a rejected or failed order can be replaced by a new one. Its number follows from the replaced one, so two attempts at the same time are still one order.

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
| `bill` | Writes the invoices for the ordered quotas and reports them to GTB Accounting. The quota is valid from then on, without waiting for a payment. Needs `GTB_ACCOUNTING_ORIGIN`, `GTB_ACCOUNTING_BILLING_TOKEN` and, for the GTB service CA, `NODE_EXTRA_CA_CERTS`. Set them only for this call, never for the app |
| `reset` | Deletes the three accounts with everything in them |

```bash
GTB_DEMO_DIR=<directory> GTB_DEMO_CONFIRM=<project ID> \
  npx tsx --env-file=.env.local scripts/gtb-demo.ts setup
```

The accounts have no password. Only the GTB phone of the company opens them.

## Sign-in with the GTB phone

A company can have its own address, for example `gtb-alfa.gtb.zone`. Several addresses lead to the same Rechly and the same Appwrite. The sign-in page there shows **Mit GTB-Handy anmelden**: a QR code, scanned in the GTB app under **Web-Anmeldung** and confirmed on the phone.

`GTB_SIGN_IN_SITES` switches this on for the whole installation. From then on there is no password any more, on no address: password, registration, password recovery, guest access, Google and the adviser access are refused by the server and gone from the pages. The general address only points to the address of the company. Without the setting Rechly works as before.

1. Rechly opens a request at GTB, signed with the seal key of the company (`/shop/v1/open`, purpose `OWNER`, `employees`: `true`).
2. GTB accepts the scan only from the person behind the seal and from employees who have the right **In Rechly anmelden**. The phone shows company and domain from the seal.
3. On approval GTB checks the right again. Rechly then opens the account of this company for one hour, as the phone says. The limit is the lifetime of the browser cookie.

The owner grants the right once per employee in GTB LAB for Windows, under **Unternehmen**, and confirms on the phone. Withdrawing it stops the next sign-in. An open session ends after an hour at the latest. GTB services without this right ignore `employees` and admit only the owner.

Links in e-mails and shared invoices use the address of the company.

| Setup | |
|---|---|
| `GTB_SIGN_IN_SITES` | `address=account ID`, separated by commas. For the demo: `gtb-accounting.gtb.zone=gtb-demo-operator,gtb-alfa.gtb.zone=gtb-demo-alfa,gtb-beta.gtb.zone=gtb-demo-beta` |
| Seal | Must be issued for exactly this address. The phone shows the domain of the seal, and a different one would train people to ignore it |
| DNS | A or CNAME for each address, and the TXT record of the seal under `_gtb-siegel.<address>` |
| Proxy | HTTPS certificate for each address, `Host` passed on unchanged |
| Appwrite | Create the accounts without a password. If its API can be reached from outside, also switch off the other sign-in methods in the project, because Rechly cannot refuse what goes past it |

Limits:
- All employees open the same account with full access. Rechly does not learn who signed in, GTB records it under a pseudonym.
- An assistant connected in Rechly keeps its access after the right was withdrawn, until the connection is removed in the settings.
- Without GTB nobody gets in. There is no second way.
- A person who opens Rechly on the paired phone itself cannot scan the code.
- A QR code can be passed on by a fraudster, so the domain on the phone has to be checked before confirming.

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
- Nothing is sent automatically.
- The status is updated while the invoice page is open.

## Tests

```bash
npx tsx --test tests/gtbSignIn.test.ts tests/gtbDelivery.test.ts tests/gtbDemo.test.ts tests/account-deletion.test.ts tests/schema.test.ts
```
