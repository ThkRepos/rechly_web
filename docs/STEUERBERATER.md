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

- The owner invites an e-mail address (`Dashboard → Steuerberater`). The
  server creates one Appwrite team per owner and a membership with the role
  `steuerberater`. Appwrite sends the invitation e-mail.
- The link in the e-mail opens `/steuerberater/einladung`. The invitation is
  accepted on a click (not on page load), within 7 days
  (`ADVISOR_INVITE_TTL_DAYS`). After that the adviser sees
  `Dashboard → Mandanten`.
- The owner sees every invitation and adviser with its status (invited,
  active, expired) and can remove each one. Removal takes effect on the next
  request. At most 5 advisers per account.

### Where the permission is enforced

On the server, in one place: `requireAdvisorAccess()` in
`src/lib/server/advisorAccess.ts`. Access needs all of this:

1. a row in the `advisor_teams` collection for the owner. Only the server
   writes this collection; it has no permissions for any client. This is the
   trust anchor, because any Appwrite user can create teams of their own;
2. a membership of the caller in exactly that team,
3. with the role `steuerberater` (and not `owner`),
4. confirmed, and confirmed within the time limit after the invitation.

Everything else follows from the structure:

- Adviser routes live under `/api/advisor/` and export `GET` only
  (`/api/advisor/accept` is the one `POST`). Their handlers read through an
  object that has no write methods (`readOnlyBackend()`).
- All other routes, and the MCP tools, act on the signed-in user's own data.
  There is no parameter that selects another account. An adviser who calls
  them with the owner's ids gets "not found", like any stranger.
- Appwrite itself gives the role nothing: no document or file carries a
  permission for the team. An adviser who talks to Appwrite directly sees
  none of the owner's data.
- Adviser responses contain invoices, offers, expenses, incoming invoices,
  clients and reports. Of the company record only the name. No settings,
  bank details, credentials or tokens.

`tests/advisor.test.ts` covers the access matrix, the content of the
responses, and calls every mutating route of the app as an adviser with the
owner's ids.

### API

| Route | Who | Purpose |
| --- | --- | --- |
| `GET /api/advisors` | owner | advisers and open invitations |
| `POST /api/advisors` `{ email }` | owner | invite (10 per hour) |
| `DELETE /api/advisors/[membershipId]` | owner | remove access or withdraw an invitation |
| `POST /api/advisor/accept` | invited person | accept with the secret from the e-mail |
| `GET /api/advisor/clients` | adviser | accounts the caller may read |
| `GET /api/advisor/[ownerId]/data?type=…` | adviser | `overview`, `invoices`, `offers`, `expenses`, `inbox`, `clients`, `reports` |
| `GET /api/advisor/[ownerId]/file?kind=…&id=…` | adviser | one invoice PDF, incoming original or receipt |
| `GET /api/advisor/[ownerId]/package?from=&to=` | adviser | the package |

### Setup (operator)

1. Create the collection (additive, safe to repeat):

   ```bash
   node --env-file=.env.local scripts/migrate-advisor.mjs
   ```

2. Give the server API key these scopes in addition: `teams.read`,
   `teams.write`, `users.read`, `users.write`.
3. Appwrite must be able to send e-mail (SMTP), and the site's domain must be
   a web platform of the project, as for the password reset.
4. Set `NEXT_PUBLIC_RECHLY_ADVISOR_ENABLED=1` and rebuild.
5. Do the manual check below before telling users about it.

### Manual check on a test instance

The Appwrite calls in `src/lib/server/advisorDirectory.ts` are not covered
by the automated tests, which use an in-memory directory. Check once against
a real Appwrite instance:

1. Invite an address that has no Rechly account. An e-mail arrives; its link
   points to `/steuerberater/einladung` with `teamId`, `membershipId`,
   `userId` and `secret`.
2. Accept. You are signed in and see the account under `Mandanten`. Invoices,
   expenses, reports and the package can be opened.
3. Set a password with "Passwort vergessen", sign out and in again.
4. As the adviser, try to open `/dashboard/settings` of the owner: you see
   your own (empty) account, never the owner's.
5. As the owner, remove the access. The adviser's next request fails.
6. Invite again and do not accept. After 7 days the entry shows "Abgelaufen"
   and the link no longer works.
7. Invite an address that already has a Rechly account and repeat step 2.

`TODO(owner)`: the invitation e-mail is Appwrite's own template (English by
default). Set a German text in the Appwrite console under Auth → Templates →
Invite user.

`TODO(owner)`: it is not verified here whether Appwrite expires team
invitations on its own. Rechly enforces its own 7-day limit either way.

### Account deletion

Deleting the owner's account deletes the `advisor_teams` row, which ends
every adviser's access, and removes the Appwrite team. An adviser who
deletes their own account loses their memberships with it.
