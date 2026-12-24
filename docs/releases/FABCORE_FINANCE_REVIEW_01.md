# FABCore Finance review 01

This candidate restores the Finance portal and makes the Finance, Native reports and BSP reporting screens testable in the existing Kasturi staff workspace. It advances the interface for FC-11, FC-12, MR-01 and the BSP preparation items in the [gap register](../parity/FABCORE_GAP_REGISTER.csv). Those entries still require connected or applicable regulatory evidence.

| Screen | Owner review |
| --- | --- |
| Finance | Open Journal entries and Chart of accounts. In Preview, search `DEMO-JE-001`, `1001` and an unmatched term. Check labels, sample debit/credit amounts and the phone layout. |
| Native reports | Search Balance Sheet and Daily Teller Cash Report, browse the available native categories, and check that installation and export capability are shown as unverified. |
| BSP reporting | Review a standalone rural bank and a subsidiary example. Compare the December 2026 and June 2027 reference periods. Inspect the source and evidence requirements and verify that report generation and filing are unavailable. |
| Existing staff flow | Switch back to Clients. Reopen a sample Client 360, check linked account reads, and sign out. |

## Release boundary

Use the unchanged local Preview runtime for owner testing. The Finance data is fictional. The report catalogue references the native manual and does not assert bank installation or permission. BSP guidance is read-only and requires a qualified bank profile, effective schema and ledger reconciliation.

The current connected gateway only serves session, client and linked-account paths. The connected Finance screen therefore reports the missing scoped accounting connection. Authorization and writes continue to belong to the owning native system. Connected journal retrieval, native report execution, receipts and BSP filings are open. The next connected release needs an existing authorized interface for those operations, or explicit approval to extend only scoped FABAPI bindings while preserving the Fineract engine and its APIs.

## Verification

The frozen install, production typecheck and Vite build passed. The existing
server suite passed both preview and connected-fixture tests. Chromium covered
desktop and 390px staff navigation, deep links and history, Finance search and
mobile debit/credit labels, report search, BSP period guidance and invalid
input, the Client 360 return path, and sign-out. The connected-mode fixture
showed Finance as unavailable and the new review pages issued no banking
requests. This evidence covers the interface and its access boundary.
