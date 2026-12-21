---
description: Rechly in dieser App abmelden (Sign out of Rechly), z. B. um ein anderes Konto zu verwenden
---

The user wants to sign this app out of Rechly.

1. Call the Rechly tool `sign_out` without `confirm`. It changes nothing
   and returns the account, what signing out does and a `confirmation_code`.
2. Show the user, in their language: which account is signed out, that
   invoices and other data stay unchanged, and that the next Rechly request
   asks them to sign in again (another account or a test without an account
   is possible there). If the result has a `warning` (test account), show it
   plainly and offer `get_signup_link` first in case they want to keep the
   data.
3. Only after the user's explicit yes, call `sign_out` again with
   `confirm=true` and that `confirmation_code`. If they say no, stop.
4. Confirm that Rechly is signed out. If the result says the connection uses
   a personal access token, pass on its note instead.

$ARGUMENTS
