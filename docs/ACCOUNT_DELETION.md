# Self-Service Account and Data Deletion

## Overview

Users can immediately and permanently delete their own account and all associated data from **Settings → Account → Delete Account** (`DELETE /api/auth/account`) without operator review.

This is switched off where companies sign in with the GTB phone (`GTB_SIGN_IN_SITES`, see [GTB](GTB.md#sign-in-with-the-gtb-phone)), because all users of a company share one account.

## What is deleted

1. **Storage files**: All files owned by the user in the `receipts` bucket, and the archived originals of the user's incoming invoices in the `incoming_invoices` bucket. PDFs sent through GTB in the `gtb_invoices` bucket go as well, together with the server-only records `gtb_deliveries` and `gtb_access`.
2. **Child records**: `invoice_items`, `offer_items`, and `recurring_invoice_items` belonging to the user's documents.
3. **Tenant documents**: All documents in `invoices`, `offers`, `recurring_invoices`, `dunning_notices`, `expenses`, `incoming_invoices`, `bank_transactions`, `products`, `clients`, and `user_company` owned by the user.
4. **User identity & preferences**: The Appwrite user record and preferences (including any saved AI settings/keys), followed by clearing the session cookie.

## Verification

```bash
npx tsx --test tests/account-deletion.test.ts
npx tsc --noEmit
npm run build
```
