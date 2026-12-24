# Bank A Finance and Reports parity

The reference is the pinned Mifos Angular staff application at `eba51e08eac1bd415dd62ac5e556b87c38cd0bef`. The target is Bank A's isolated Apache Fineract 1.16.1. The paired browser comparison and owner review remain open.

## Search Journal Entries

These controls map to the native accounting search. Filters read `GET journalentries` as the signed-in actor. FABAPI resolves the actor's exact office through `GET offices` before each journal read and rejects any returned row from another office. The scoped candidate preserves 25 as the existing API default and requests the native screen's initial page size of 50 from the browser.

| Native order | Field or control | Contract and candidate disposition |
| --- | --- | --- |
| 1 | Office Name | `officeId`. Native lists accessible offices. Bank A's approved binding fixes the verified exact office and displays its native name read-only. |
| 2 | GL Account Name or Code | `glAccountId`. Select a native account ID using its name and code, with an optional All accounts choice. The list comes from the entitled chart read. |
| 3 | Filter | `manualEntriesOnly`. All omits the query parameter. Manual Entries sends `true`. System Entries is visibly unavailable because 1.16.1 ignores `false`. |
| 4 | Transaction Date From | `fromDate`. Optional calendar date in the positional range. |
| 5 | Transaction Date To | `toDate`. Optional calendar date and end-on-or-after-start validation. The native initial one-month range and date bounds remain open. |
| 6 | Transaction ID | `transactionId`. Exact lookup. Retains the gateway's validated reference syntax. |
| 7 | Submitted on Date From | `submittedOnDateFrom`. Optional paired calendar range. |
| 8 | Submitted on Date To | `submittedOnDateTo`. Optional paired calendar range and end-on-or-after-start validation. The pinned native service checks the transaction start date when choosing the one-sided submitted-on branch, so only paired submitted-on bounds are enabled. |
| Result controls | Pagination | `offset`, `limit`, `orderBy`, `sortOrder`. First, previous, next, last and 10/25/50/100 page sizes. The current binding orders by ID descending. Interactive sorting remains open. |

| Native order | Result field | Native source key and presentation |
| --- | --- | --- |
| 1 | Entry ID | `id`. Line identifier. |
| 2 | Office | `officeId`. Verified own office name. |
| 3 | Transaction ID | `transactionId`. Transaction grouping identifier. Transaction and entry drill-down remain open. |
| 4 | Transaction Date | `transactionDate`. Calendar date. |
| 5 | Type | `glAccountType.value`. Native GL classification. |
| 6 | Created By | `createdByUserName`. Native staff identity when supplied. |
| 7 | Submitted on date | `submittedOnDate`. Installed API supplies a calendar date. There is no time to render. |
| 8 | Account Code | `glAccountCode`. Exact text. |
| 9 | Account Name | `glAccountName`. Native name. |
| 10 | Currency | `currency.code`. Explicit native ISO code. |
| 11 | Debit | `entryType.value=DEBIT` and `amount`. Exact Decimal with native negative and reversal treatment. |
| 12 | Credit | `entryType.value=CREDIT` and `amount`. Exact Decimal. The narrow layout combines the columns and labels the side. |
| Status | Reversal | `reversed`. Kasturi ledger reversal marker and struck amount. The reverse command is outside the approved read scope. |

The isolated native Finance role verified a same-office PHP debit/credit pair with amount scale preserved, separate native transaction and submitted dates, and zero Manual Entries for that transaction. The entitled branch role can read its own journal. The V4 gateway enforces the exact office before presenting native journal data. A restricted actor received native denials for office, journal, and chart reads.

[Native journal template](https://github.com/openMF/web-app/blob/eba51e08eac1bd415dd62ac5e556b87c38cd0bef/src/app/accounting/search-journal-entry/search-journal-entry.component.html) · [Mifos journal manual](https://docs.mifos.org/mifosx/user-manual/for-operational-users-mifos-x-web-app/accounting-operations/searching-accounting-transactions) · [Fineract journal query implementation](https://github.com/apache/fineract/blob/c643dab306fe29798951591ce825fd5e5272923e/fineract-provider/src/main/java/org/apache/fineract/accounting/journalentry/service/JournalEntryReadPlatformServiceImpl.java)

## Chart of accounts

The read uses the signed-in actor's `GET glaccounts?fetchRunningBalance=false` and lists the columns in the native order.

| Order | Field or control | Source and disposition |
| --- | --- | --- |
| Filter | Filter | Searches entitled chart rows by Account, GL Code, Type and Used as. |
| 1 | Account | `name`. |
| 2 | GL Code | `glCode`. Preserve leading zeroes and punctuation. |
| 3 | Type | `type.value`. |
| 4 | Disabled | `disabled`. Accessible enabled or disabled status. |
| 5 | Manual Entries Allowed | `manualEntriesAllowed`. Yes, No or missing value. |
| 6 | Used as | `usage.value`. |
| Actions | Tree View, account details, Add Account | Open. The current binding covers chart metadata with no running balances. |

[Native chart template](https://github.com/openMF/web-app/blob/eba51e08eac1bd415dd62ac5e556b87c38cd0bef/src/app/accounting/chart-of-accounts/chart-of-accounts.component.html) · [Mifos chart manual](https://docs.mifos.org/mifosx/user-manual/for-administrators-mifos-x-platform/accounting/chart-of-accounts-general-ledger-setup)

## Installed Reports and BSP evidence

The installed native catalogue includes three approved, enabled Accounting Table definitions with matching SQL fingerprints. V4 projects Name, Type and Category with Filter and row selection. The intended Finance role can read the catalogue but receives native 403 for executing the exact three definitions. The isolated administrator's successful reads qualify the command shape only. A restricted native actor received 403 for catalogue access. Do not qualify Finance or give the Finance reader an admin or broad reporting grant to unblock the screen.

| Definition | Installed parameter metadata | Proven runner query | Native table columns |
| --- | --- | --- | --- |
| Trial Balance Summary Report | `endDateSelect` → `endDate`, `OfficeIdSelectOne` → `officeId` | `R_endDate`, `R_officeId`. Exact actor office. | postingdate, product, glacct, description, beginningbalance, debitmovement, creditmovement, endingbalance |
| Trial Balance Table | `startDateSelect` → `fromDate`, `endDateSelect` → `toDate`, `OfficeIdSelectOne` → `branch` | `R_startDate`, `R_endDate`, `R_officeId`. Non-head-office only. The installed aliases did not execute this SQL. | glcode, name, debit, credit |
| Balance Sheet Table | `endDateSelect` → `date`, `OfficeIdSelectOne` → `branch` | `R_endDate`, `R_officeId`. Non-head-office only. The installed aliases did not execute this SQL. | glcode, name, balancetype, balance |

The scoped form requires Start Date for range reports and End Date for all three. It displays the fixed resolved Office. Native Angular dynamically derives the labels, order and dependent options from FullParameterList. The exact observed runtime labels, Decimal Places rendering control, broader catalogue, actual native exports and privileged Manage Reports remain separate parity rows. Native export options came from an administrator read of `availableExports`. Availability metadata alone leaves the native bytes unverified. V4's own spreadsheet-safe Export CSV uses current authorized Table rows and preserves precision. PDF, XLS and direct native exports remain open.

The BSP workspace permits a month-end source read when the actor can run an approved as-of report. It records the exact report name and definition ID, office, requested reference date, returned row count and read timestamp. Currency remains unverified when missing from the native data. Ledger reconciliation, applicable BSP form/version, approvals and filing require separate authority. An authorized owner decision on a report-specific role or supported definition is needed before Finance or Compliance can accept this connected journey.

[Native catalogue template](https://github.com/openMF/web-app/blob/eba51e08eac1bd415dd62ac5e556b87c38cd0bef/src/app/reports/reports.component.html) · [Native report parameter and output template](https://github.com/openMF/web-app/blob/eba51e08eac1bd415dd62ac5e556b87c38cd0bef/src/app/reports/run-report/run-report.component.html) · [Mifos standard reports](https://docs.mifos.org/mifosx/user-manual/for-all-users/reports/standard-reports-field-descriptions) · [BSP FRP forms and schedules](https://www.bsp.gov.ph/Pages/Regulations/GuidelinesOnTheEstablishmentOfBanks/FRPReportFormatsAndSchedules.aspx)
