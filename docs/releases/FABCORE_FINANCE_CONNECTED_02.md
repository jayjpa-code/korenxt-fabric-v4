# FABCore connected Finance review 02

This candidate uses the existing Apache Fineract 1.16.1 endpoints. It preserves the native engine, data model, APIs, and staff authentication. Its new FABAPI bindings are local, read-only, and individually scoped.

| Screen | What to review |
| --- | --- |
| Finance | With an entitled native staff account, compare the Chart of accounts and Journal entries to native reads. Filter a known journal reference and date, use Next and Previous when available, and check the debit/credit line, currency and reversal. The chart exposes metadata, without balances. The journal uses the actor's verified office and 25 lines per page. |
| Native reports | Run the installed, enabled and entitled Trial Balance Summary Report. Non-head-office users can also run the exact reviewed PostgreSQL Trial Balance Table and Balance Sheet Table definitions. Confirm the report columns, office, period and values. Download the spreadsheet-safe CSV of those same native report rows. The download reruns the authorized report, so record its read separately if transactions are still changing. |
| BSP reporting | Enter a valid month-end. Read native Balance Sheet evidence if the approved office report is available, or separately labelled Trial Balance evidence. Compare the displayed source, definition ID, scope, date, row count and read time. Complete the bank's ledger reconciliation, currency qualification, applicability and approved schema review before any use as regulatory evidence. |
| Denials | Repeat with a second office and a restricted synthetic role. Verify another office cannot be chosen for the journal, that missing native grants hide report entries or deny reads, and that Preview still opens the separate synthetic reference views. |

## Native role requirements

The scoped Finance role needs `READ_OFFICE` and `READ_JOURNALENTRY` for journal. Chart metadata needs `READ_GLACCOUNT`. Reports need `READ_OFFICE`, `READ_REPORT` and a native exact report grant or eligible native reporting super-grant. Do not substitute a privileged account in the gateway. Keep approval and read evidence independent from an administrator's read.

Report discovery projects only allowed display fields. The gateway checks the native installed definition against the reviewed SQL fingerprint using the same actor and tenant, never exposes its SQL, and uses server-owned native parameter names. Branch Table definitions that broaden office ID 1 are withheld at that office. Use the exact-office Trial Balance Summary Report there when present. The PostgreSQL Table definitions are pinned to the native [0018 migration](https://github.com/apache/fineract/blob/c643dab306fe29798951591ce825fd5e5272923e/fineract-provider/src/main/resources/db/changelog/tenant/parts/0018_pentaho_reports_to_table.xml) and the summary to [0097](https://github.com/apache/fineract/blob/c643dab306fe29798951591ce825fd5e5272923e/fineract-provider/src/main/resources/db/changelog/tenant/parts/0097_update_accounting_summary_table_reports.xml). Definition management remains in native Mifos.

The table format does not supply a currency field for these totals. The app preserves that uncertainty. CSV is an export of the authorized native table values. PDF, Excel, native receipts, chart/accounting writes, and generation, approval, or filing of BSP returns remain open.

## Evidence boundary

The scope is the reviewed synthetic candidate. A test against a native-shaped HTTP fixture establishes FABAPI request and projection behavior. Owner validation against the installed Fineract version, audited actor and office, report definition, and reconciled native outputs remains required. The original [54-gap register](../parity/FABCORE_GAP_REGISTER.csv) keeps those remaining controls visible.

The release checks use a production-built browser app and a local native HTTP
fixture using the reviewed SQL definitions. Desktop and 390px Chromium
validated exact amounts, pagination, named report execution, CSV values,
BSP evidence source and date reset, and authorization denials through the
actual scoped gateway. The server suite covers invalid and duplicate filters,
office mismatch, restricted actor and office denial, rejected definition drift,
chart projection, and spreadsheet-safe CSV. No live data was used.
