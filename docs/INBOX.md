# E-invoice inbox and archive

The inbox takes incoming invoices (XML or PDF), reads and validates them, and
archives the original file unchanged. It is opt-in per instance.

Not legal or tax advice. Rechly is not certified, also not under GoBD; the
person who runs the business stays responsible for proper record keeping.

## Setup (operator)

1. Create the collection and the storage bucket (additive, safe to repeat):

   ```bash
   node --env-file=.env.local scripts/migrate-inbox.mjs
   ```

   The API key needs write scopes for collections, attributes, indexes and
   buckets.
2. Make sure backups cover the database **and** Appwrite Storage
   (`deploy/appwrite/backup-appwrite.sh`). An archive without a backup is
   not an archive.
3. Set `NEXT_PUBLIC_RECHLY_INBOX_ENABLED=1` and rebuild (the flag is read at
   build time, like the other `NEXT_PUBLIC_` flags).
4. Optional: run the validator sidecar and set `EINVOICE_VALIDATOR_URL`
   (see `services/validator/README.md`). Without it files are archived with
   the validation status "nicht geprüft" and can be checked later.

## What happens to a file

| Step | Rule |
|---|---|
| Type | Decided from the content (PDF header or XML start), never from the name or the browser's MIME type. Anything else is refused. |
| Size | 10 MB per file and per request, up to 10 files per request. The dashboard sends one file per request. |
| XML safety | Files with a `DOCTYPE` or `ENTITY` declaration are refused, also inside a PDF. The parsers run without entity processing. Malformed XML is refused. |
| Parse | XRechnung UBL (Invoice, CreditNote), CII, ZUGFeRD/Factur-X PDFs with embedded XML. Fields that are not in the file stay empty; nothing is guessed. |
| Label | Plain PDFs are stored as "PDF ohne Rechnungsdaten" / "keine E-Rechnung". MINIMUM and BASIC WL are read but flagged as not an e-invoice. |
| Validate | KoSIT validator and Mustang through the sidecar. An outage never blocks archiving. |
| Archive | The original bytes go to the `incoming_invoices` bucket. SHA-256, size, MIME type, received-at and source are stored with the entry. |
| Duplicates | The identical file (same SHA-256) is not stored twice. The same seller and invoice number in a different file is stored and flagged. |

## Permissions

All access goes through `src/lib/server/inbox.ts`, which takes the user id
from the session and returns "not found" for another user's entry.

Documents and files carry **one** permission: read for the owner. There is
no update or delete permission for anyone, so no client SDK can change or
remove an archived original. Collection and bucket have no collection-level
permissions.

## Retention

`INBOX_RETENTION_YEARS = 8` (`src/lib/server/inbox.ts`). The period ends on
31 December of the eighth year after the year of receipt, counted in German
time. Until then `DELETE /api/inbox/{id}` answers `409 retention`; the
status "abgelehnt" is the way to set an invoice aside.

Deleting the whole account removes the archive as well (see
`docs/ACCOUNT_DELETION.md`). Export the archive first: the ZIP export
contains every original plus `index.csv` with the SHA-256 of each file.

`TODO(owner)`: have the retention rule and the account-deletion behaviour
reviewed by a tax adviser or lawyer before the module is offered to users.

## Integrity

Every download and every export reads the file from storage, hashes it and
compares the result with the stored SHA-256. A mismatch stops the download
with an error instead of handing out a changed file. The download also
sends the hash in the `X-Content-SHA256` header.

## API

| Route | Purpose |
|---|---|
| `GET /api/inbox` | List, with `status`, `validation`, `type`, `q`, `from`, `to` |
| `POST /api/inbox` | Upload (multipart, field `files`) |
| `GET /api/inbox/{id}` | Entry with extracted data and validation report |
| `PATCH /api/inbox/{id}` | `status` (`neu`, `geprueft`, `gebucht`, `bezahlt`, `abgelehnt`) and `note` only |
| `DELETE /api/inbox/{id}` | Refused within the retention period |
| `GET /api/inbox/{id}/file` | Original file, as a download |
| `POST /api/inbox/gtb` | Fetch invoices delivered through GTB ([GTB.md](GTB.md)), 10 per call |
| `POST /api/inbox/{id}/validate` | Validate again |
| `POST /api/inbox/{id}/expense` | Create the linked, pre-filled expense (once) |
| `GET /api/inbox/export` | ZIP with the originals and `index.csv`, same filters as the list |

## Adding another intake (e.g. a mailbox)

Mailbox polling is not built. The intake is one function:

```ts
archiveIncomingFile(backend, userId, { bytes, fileName, source: "imap", send })
```

A poller only has to fetch attachments and call it for each one; checks,
parsing, validation, duplicate detection and archiving are the same as for
an upload. `source` is stored with the entry and shown in the UI.
