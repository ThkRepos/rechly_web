# Tax adviser: package and read-only access

Two things for handing the books over to a tax adviser ("Steuerberater"):

- **Steuerberater-Paket**: one ZIP for a month or a date range. Always
  available, also in the desktop app.
- **Read-only access**: the account owner invites the adviser by e-mail. The
  adviser can look at the account but change nothing. Opt-in per instance,
  web only.

Not legal or tax advice. Rechly is not certified, also not under GoBD.

## The package

`Dashboard → Steuerberater`, or `GET /api/reports/advisor-package?from=YYYY-MM-DD&to=YYYY-MM-DD`.

| Path in the ZIP | Content |
| --- | --- |
| `datev/EXTF_Buchungsstapel_<from>_<to>.csv` | The existing DATEV export (`src/lib/datevExport.ts`, unchanged) for sent and paid invoices of the period. Same rule as the UStVA/EÜR report: no drafts, no cancelled invoices. |
| `ausgangsrechnungen/<number>.pdf` and `.xml` | Every issued invoice (sent, paid, cancelled) by invoice date: the ZUGFeRD PDF and, as a separate file, the EN 16931 XML that is embedded in it. |
| `eingangsrechnungen/…` | Archived incoming originals by date of receipt, byte for byte, with their own `index.csv`. Only when the inbox is enabled. |
| `belege/<date>_<vendor>_<id>.<ext>` | Receipts of the expenses by expense date. The extension comes from the file content. |
| `index.csv` | One row per document: type, date, number, partner, amounts, status, files, SHA-256, note. UTF-8 with BOM, semicolons. |
| `LIESMICH.txt` | Period, counts, and every document that could not be included. |

Rules:

- A document that cannot be included does not stop the package. It is listed
  in `index.csv` and `LIESMICH.txt` with the reason (invoice with missing
  mandatory data, an original whose checksum no longer matches, a receipt
  that cannot be read). The response header `X-Package-Notes` carries the
  number of such notes and the page shows it.
- The receipt reference on an expense is user input. A receipt only goes
  into the package when Appwrite lists read access for the account owner on
  that file.
- Limits per package: 366 days, 300 outgoing invoices, 500 incoming
  invoices, 1000 expenses, 200 MB. 6 packages per user in 10 minutes.

## Read-only access

### How it works

An access is one row in the collection `advisor_access` (owner → adviser).
It starts in one of two ways and grants nothing until it is active.

**The owner invites** (`Dashboard → Steuerberater`):

- The owner enters the adviser's e-mail address and, optionally, an end
  date. Rechly stores the invitation and sends the link itself (Resend, like
  the booking e-mails). **No account is created at this point.** Only the
  SHA-256 of the one-time token is stored.
- The link opens `/steuerberater/einladung`. The page shows who invites and
  what the access covers, and offers one of three things:
  - no account for that address yet: create one, which needs the consent to
    the terms of use and the privacy policy; a password is optional;
  - an account exists: sign in first (the login page returns to the link),
    then accept;
  - signed in with another address: switch accounts.
- Accepting happens on a click, never on page load (mail scanners open
  links). The token works once and lapses after 7 days
  (`ADVISOR_INVITE_TTL_DAYS`).
- Without a password, the sign-in after accepting lasts for this visit only
  (`ADVISOR_ONE_VISIT_HOURS`, 8 hours). The Mandanten page offers to set a
  password.

**The adviser asks** (`Dashboard → Mandanten`, "Zugriff bei Mandanten
anfragen"):

- A signed-in user enters a client's e-mail address. The answer is always
  the same, whether that address has a Rechly account or not, and the
  e-mail to the owner is sent in the background so the response time does
  not tell either. No account is ever created by a request.
- The owner sees the request in `Dashboard → Steuerberater` (and gets an
  e-mail), and accepts with an optional end date or declines. Requests lapse
  after 14 days (`ADVISOR_REQUEST_TTL_DAYS`). At most 20 open requests per
  adviser, 5 requests per hour.

**For both:**

- The owner sees invitations, requests and accesses with their state, can
  change the end date and remove any of them. Removal and the end date take
  effect on the next request. At most 5 open invitations and accesses per
  account. The end date is the last day of the access, counted in German
  time.
- Accounts created through an invitation get a small menu (only
  "Mandanten") until the person switches the full app on for their own
  bookkeeping.

### Clean-up

An account that an invitation created is deleted automatically when all of
this is true: it has no password, no access is left as an adviser, and it
holds no data of its own (company, invoices, clients, expenses, offers,
products). This runs when an access is removed and in the daily job
`POST /api/cron/advisor-cleanup`, which also deletes lapsed invitations and
requests and expired accesses. Accounts that existed before an invitation
are never deleted by this.

### Where the permission is enforced

On the server, in one place: `requireAdvisorAccess()` in
`src/lib/server/advisorAccess.ts`. Access needs a row in `advisor_access`
with the owner's id, the caller's id, status `active` and no end date in the
past. Only the server writes this collection; it has no permissions for any
client.

Everything else follows from the structure:

- Adviser routes that read client data live under `/api/advisor/[ownerId]/`
  and export `GET` only. Their handlers read through an object that has no
  write methods (`readOnlyBackend()`). The only `POST` routes under
  `/api/advisor/` are accepting an invitation, sending a request and the
  adviser's own password; none of them reads client data.
- All other routes, and the MCP tools, act on the signed-in user's own data.
  There is no parameter that selects another account. An adviser who calls
  them with the owner's ids gets "not found", like any stranger.
- Appwrite itself gives the adviser nothing: no document or file carries a
  permission for them. An adviser who talks to Appwrite directly sees none
  of the owner's data.
- Adviser responses contain invoices, offers, expenses, incoming invoices,
  clients and reports. Of the company record only the name. No settings,
  bank details, credentials or tokens.

`tests/advisor.test.ts` covers invitations (no account before acceptance,
consent, one-time token, expiry, existing accounts), requests (same answer
for every address, approval, lapse, limits), end dates, clean-up, the access
matrix, the content of the responses, and calls every mutating route of the
app as an adviser with the owner's ids.

### API

| Route | Who | Purpose |
| --- | --- | --- |
| `GET /api/advisors` | owner | accesses, invitations and incoming requests |
| `POST /api/advisors` `{ email, accessUntil? }` | owner | invite (10 per hour); creates no account |
| `PATCH /api/advisors/[id]` `{ approve: true, accessUntil? }` or `{ accessUntil }` | owner | accept a request, change the end date |
| `DELETE /api/advisors/[id]` | owner | remove an access, withdraw an invitation, decline a request |
| `GET /api/advisor/invitation?token=` | link holder | what the invitation page shows |
| `POST /api/advisor/accept` `{ token, acceptTerms?, password?, firmName? }` | link holder | accept |
| `POST /api/advisor/requests` `{ email, firmName? }` | signed-in user | ask for access |
| `POST /api/advisor/account` `{ password }` or `{ advisorOnly: false }` | adviser | first password, or the full app |
| `GET /api/advisor/clients` | adviser | accounts the caller may read |
| `GET /api/advisor/[ownerId]/data?type=…` | adviser | `overview`, `invoices`, `offers`, `expenses`, `inbox`, `clients`, `reports` |
| `GET /api/advisor/[ownerId]/file?kind=…&id=…` | adviser | one invoice PDF, incoming original or receipt |
| `GET /api/advisor/[ownerId]/package?from=&to=` | adviser | the package |
| `POST /api/cron/advisor-cleanup` | operator | daily clean-up (operator secret) |

### Setup (operator)

1. Create the collection (additive, safe to repeat):

   ```bash
   node --env-file=.env.local scripts/migrate-advisor.mjs
   ```

2. The server API key needs `users.read` and `users.write` (accounts are
   created, looked up, given a password and deleted). The Teams scopes of the
   first version are only used to remove an old team when an account is
   deleted.
3. `RESEND_API_KEY` must be set: Rechly sends the invitation and request
   e-mails itself. Sender: `ADVISOR_FROM_EMAIL`, else `RESEND_FROM_EMAIL`,
   else `Rechly <no-reply@rechly.de>`. Without it an invitation is refused
   with "konnte nicht per E-Mail versendet werden".
4. Set `NEXT_PUBLIC_RECHLY_ADVISOR_ENABLED=1` and rebuild.
5. Call the clean-up once a day, with the same secret as the other operator
   jobs:

   ```bash
   curl -fsS -X POST -H "Authorization: Bearer $CLEANUP_API_SECRET" https://rechly.de/api/cron/advisor-cleanup
   ```

6. Do the manual check below.

### Manual check on a real instance

The Appwrite calls in `src/lib/server/advisorAccounts.ts` and the e-mails
are not covered by the automated tests, which use in-memory versions.

1. Invite an address that has no Rechly account. In Appwrite (Auth → Users)
   no user appears. The e-mail arrives from Rechly with a link to
   `/steuerberater/einladung?token=…`.
2. Open the link: "Konto anlegen und annehmen" with the consent checkbox.
   Accept without a password. You land on Mandanten and see the account, with
   the offer to set a password. In Appwrite the user now exists, with a
   verified e-mail address.
3. Close the browser, wait past 8 hours or delete the cookie: you are signed
   out. As the owner, remove the access: the user disappears from Appwrite.
4. Invite again, accept with a password, remove the access: the user stays.
5. Invite an address that already has an account: the page asks to sign in
   first, then accepts.
6. As another account, send a request to the owner's address and to an
   unknown address: both show the same message. The owner gets one e-mail
   and sees the request; accept it with an end date of today, and check the
   next day that access has ended.
7. Run the clean-up call once and check its JSON answer.

### Account deletion

Deleting an account deletes its `advisor_access` rows on both sides: as
owner (every adviser loses access) and as adviser (every access to other
accounts ends). A team left over from the first version is removed as well.
