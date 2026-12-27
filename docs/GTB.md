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

## Orders from the own shop

A shop of the company with the GTB checkout can hand over its orders. Rechly writes the invoice and delivers it over GTB to the person who approved the purchase on the phone. Off by default, draft like the rest.

1. The shop sends the approved order to `POST /api/gtb/orders`, signed with the key of its own GTB seal.
2. Rechly creates the client (private person) and the invoice with gross prices and the next number of the company, marks it as sent and hands it to GTB. The order names the purchase instead of a client UUID, so Rechly never learns an identifier of the person at GTB beyond the one the shop already has.
3. GTB checks that the shop belongs to the same company and that the purchase was approved at most seven days ago. It signs the PDF, stores it once and gives the person and the shop access.
4. The shop repeats the same request until the answer is final. That also continues a delivery after an outage, so Rechly needs no job of its own.

`GTB_SHOP_ORDERS` lists `seal ID=account ID=public key`, separated by commas. The key is the public part of the shop key in base64url, so the setting holds no secret:

```bash
openssl pkey -in shop-key.pem -pubout -outform DER | base64 -w0 | tr '+/' '-_' | tr -d '='
```

The account needs complete company data and its own GTB access (see Setup).

### Request

`Content-Type: application/jose`, a compact JWS with `ES256`. Header: `typ` `gtb-shop-order+jws`, `kid` seal ID. Claims: `iss` seal ID, `aud` the address of the company in Rechly, `op` `invoice`, `iat`, `exp` at most 60 seconds later, `jti`, and `order`:

| Field | Content |
|---|---|
| `request` | Request ID of the GTB checkout. One purchase has one invoice |
| `number`, `date` | Order number of the shop and day of the approval (`YYYY-MM-DD`) |
| `customer` | UUID of the person for this company from the checkout, or `null` |
| `buyer` | `name`, `street`, `postalCode`, `city` from the approval, address in Germany |
| `items` | `description`, `quantity`, `unitPrice` (gross, in cents), `taxRate` in percent. Shipping is an item |
| `total` | Gross, in cents. Must match the items to the cent |

| Answer | Meaning |
|---|---|
| 200 | `state` `PENDING` (ask again later), `DELIVERED` or `REJECTED`, with `invoice` (number) and `reason` |
| 400 | Incomplete or malformed |
| 403 | Unknown seal, wrong signature, address or time |
| 409 | `order_changed`: this purchase already has an invoice with another order number or total |
| 422 | `total_mismatch`, or the invoice cannot be written like this |
| 404, 429, 500, 503 | Not set up yet, too many requests, or an error. Ask again later |

A missing quota, an invalid own seal and incomplete company data stay `PENDING` with a reason, because the company can fix them.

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

The account belongs to the company, and its employees share it. **Delete Account** is therefore closed as well: the server refuses it with `COMPANY_ACCOUNT`, and the settings show the reason instead of the button.

1. Rechly opens a request at GTB, signed with the seal key of the company (`/shop/v1/open`, purpose `OWNER`, `employees`: `true`).
2. GTB accepts the scan only from the person behind the seal and from employees who have the right **In Rechly anmelden**. The phone shows company and domain from the seal.
3. On approval GTB checks the right again. Rechly then opens the account of this company for one hour, as the phone says. The limit is the lifetime of the browser cookie.

**On the paired phone itself** (Android) the page also offers **GTB-App auf diesem Handy öffnen**. After the approval the app opens `/login` with a one-time code behind the `#`. Until then GTB reports `RETURN`. The code counts only together with the ticket cookie of the browser that started, so a link sent on by a fraudster opens nothing for them (`/shop/v1/return`).

The sign-in can also begin in the app, in the tab of the company under **Rechly öffnen**. The app then opens `/login` with request and code, and the page asks before it signs in (`/shop/v1/enter`). GTB offers this for an address after the first sign-in there with this version.

Both need a GTB that answers `open` with `appLink`. With an older one the QR code works as before.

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
- On the paired phone the app returns to the default browser only. A sign-in started in another browser or a private window ends without access.
- A QR code can be passed on by a fraudster, so the domain on the phone has to be checked before confirming.

## What is stored

| Where | Content |
|---|---|
| `gtb_access` | One row per company: seal ID and private key, encrypted with AES-256-GCM |
| `gtb_deliveries` | One row per invoice: order, UUID and name of the recipient (for a person the request ID of the purchase), status, reason, digest of the PDF |
| `gtb_invoices` | The PDF as it was sent |

None of them has permissions, so only the server reads and writes them. Deleting the account deletes all three, but not what GTB has already delivered.

## Limits

- PDF up to 2 MB. Invoice numbers may contain letters, digits and hyphens, up to 32 characters.
- GTB deducts one prepaid invoice per delivery. Rechly shows when the quota is used up, but not the balance.
- Nothing is sent automatically, except invoices for orders from the own shop.
- The signed PDF of an invoice to a person can be fetched by the person and the shop, not by Rechly. Rechly keeps the unsigned PDF it sent.
- An order from the shop uses the approval day as delivery date. Cancellations and credit notes for a purchase are not passed on.
- The status is updated while the invoice page is open.

## Tests

```bash
npx tsx --test tests/gtbSignIn.test.ts tests/gtbDelivery.test.ts tests/gtbShopOrders.test.ts tests/gtbDemo.test.ts tests/account-deletion.test.ts tests/schema.test.ts
```
