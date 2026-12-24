# KoreNXT Fabric V4

KoreNXT Fabric V4 is a staff workspace for synthetic banking review. The first connected FABCore journey covers staff sign-in, client search, Client 360 and linked savings and loan details. Apache Fineract owns the native identities, permissions, balances and transaction history.

## Local review

The Docker profile starts a new project called `korenxt-fabric-v4`. It publishes the review app at [127.0.0.1:47000](http://127.0.0.1:47000) and keeps Fineract and PostgreSQL on internal networks. The local review uses HTTP on loopback and synthetic records. Staff with the native savings permissions can open the transaction template and submit deposits or withdrawals against linked accounts in a connected synthetic bank. The application exposes scoped FABAPI routes and sends the original staff actor to Fineract.

Create a local Compose env file outside the checkout with independent random values for `V4_DB_ADMIN_PASSWORD`, `V4_DB_PASSWORD` and `V4_TENANT_MASTER_PASSWORD`. Keep it readable only by its owner. Check the Compose project name and port against any existing local projects before starting.

```sh
docker compose --env-file /path/to/v4-local.env up -d --build
docker compose --env-file /path/to/v4-local.env ps
```

After Fineract is healthy, prepare a private JSON file with the isolated tenant's `adminUsername` and `adminPassword`, plus independent passwords of at least 16 characters in `staffPassword`, `restrictedPassword` and `tellerPassword`. Provision the synthetic records with the native API:

```sh
docker compose --env-file /path/to/v4-local.env exec -T web node scripts/seed.mjs < /path/to/v4-seed.json
```

Sign in with `v4-review-staff` and the configured staff password, then find Maya Santos to review the linked accounts. The role `v4-review-restricted` can read the client and should receive a denial on account detail. Keep the credential file and the seed output outside public Git.

For an authorized owner logo, set `V4_OWNER_LOGO_PATH` to an absolute local WebP file and add `-f compose.yaml -f ops/review-brand.compose.yaml` to the Compose commands. Profile settings default to PHP, en-PH and Asia/Manila. Staff credentials are provisioned in the isolated Fineract instance and distributed through a local channel. Use the seeded Teller role for deposit review. The shipped seed grants deposit only. Withdrawal review uses a separately configured synthetic staff actor with native withdrawal permission. Use the restricted role to confirm that it cannot access restricted accounts or commands.

To pause the review and retain V4 records, use the same project settings with `docker compose --env-file /path/to/v4-local.env stop`. The prior running projects can stay up while V4 runs.

## Development

Use Node 24 and pnpm 11.25.0.

```sh
pnpm install --frozen-lockfile
pnpm test
pnpm run build
APP_MODE=preview APP_PORT=47001 pnpm start
```

Preview mode is labelled in the UI, uses sample records, and keeps banking writes disabled. It provides a fixture experience without Fineract. Connected mode uses native Fineract authentication and enforces access through the actor's own credentials. The backend keeps those credentials in an expiring, in-memory session and returns only public session metadata.

## Staff UI

V4 uses the pinned Kasturi design framework throughout the staff journey. The workspace uses Kasturi AppShell and the upstream Portal Workspace, Client 360, Savings Account and Loan Account patterns. Use Kasturi's financial components for balances, statuses and ledgers, and Astryx primitives from the same framework for forms. Apply each bank's brand colors through the Kasturi theme tokens and keep the framework's typography, spacing, responsive layouts, and financial semantics.

## Native Mifos parity

[The native route inventory and acceptance guide](docs/parity/README.md) map the starting point for the full staff scope. Compare collected runtime OpenAPI data with the scoped V4 bindings before claiming API or module coverage.

For a connected savings review, use the Teller on a synthetic linked savings account. Open Deposit or Withdraw, load the native payment options, and submit one transaction. Check that the same native transaction reference appears in the refreshed account activity. When the outcome is uncertain, reconcile the original request before another submission. Native receipt PDFs require the qualified Fineract reporting service and report definition.

The build verifies the pinned Kasturi package, stylesheet order, and use of native Kasturi and Astryx components. CI also checks the shipped V4 web image with preview data. Pass the actual commit through `V4_BUILD` when starting a review build.

## Provenance

- Apache Fineract 1.16.1 runs from the official image pinned in Compose. Source revision [c643dab](https://github.com/apache/fineract/commit/c643dab306fe29798951591ce825fd5e5272923e).
- Kasturi 0.2.0 comes from the pinned [upstream repository and build](web/vendor/README.md).
- Original Fabric source uses the [Apache License 2.0](LICENSE).

## Execution framework

Start with [Fabric V4 project context](FABRIC_CONTEXT.md) for Studio scope, architecture, design rules, work assignments, native parity and release evidence.
