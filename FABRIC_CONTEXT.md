# Fabric V4 project context

Use this page to locate the source, design rules, owners and evidence for a V4 change. Start a new session here and in [AGENTS.md](AGENTS.md).

## Product scope

V4 is a white-label banking platform for Philippines-first synthetic review. FABCore, FABON, FABAPI, FABLend, FABranch, FAB FLOW and FABPay are the seven primary Studios. Existing shared workspaces are in scope through their owning Studio. Use the [business blueprint](docs/architecture/BUSINESS_BLUEPRINT.md) for Studio and channel responsibilities and the [parity register](docs/parity/STUDIO_REGISTER.md) for fields, actions and acceptance. Client 360 is one journey in this scope. The [FABCore coverage audit](docs/parity/FABCORE_COVERAGE_AUDIT.md) and its gap register track recovery of the earlier native staff breadth, native Reports and Finance, and qualified Philippines reporting.

## Architecture and design

Keep Apache Fineract 1.16.1 and its API contract unchanged. Add only qualified scoped FABAPI bindings around existing native actions. FABPay qualifies OpenMF Payment Hub EE for payment workflows, and FABLend qualifies Apache Fineract LOS for origination. See the [technical blueprint and decision boundaries](docs/architecture/SYSTEM_BLUEPRINT.md) and the [upstream source register](docs/sources/UPSTREAM.md).

Use actual Kasturi React components across staff, customer and field surfaces. Apply approved bank logos, name and color through shared profiles and verified KoreNXT theme tokens. See the [design blueprint](docs/design/KASTURI_AND_TENANTS.md).

## Execution and release

Use the [execution playbook](docs/execution/PLAYBOOK.md) for agent assignments, shared dependencies, wave gates and owner review. Track [release evidence](docs/releases/README.md) at the exact commit and candidate image. The Studio frontends and their native results require owner sign-off before the SaaS Control Centre Tower. GCP and marketplace work follow approved deployment scope.

Bank A is the sole synthetic owner review and the candidate template for future banks. Keep the accepted build available while qualifying each isolated Bank A candidate. Deliver exact runtime provenance, role-specific test steps, and private verified access. JP's acceptance gates promotion and same-build Bank B template qualification. Bank B remains a private engineering fixture. Use the [Bank A parity scope](docs/parity/BANK_A_REVIEW_SCOPE.md) for the first review journeys.

## Verified progress

See the [recorded baseline](docs/releases/README.md#verified-baseline) for public main, the open savings candidate, and outstanding connected banking evidence. Treat the scope register as planned until the appropriate tests prove an entry.

## Source access

Public Git contains publication-safe architecture, plans, upstream pins and test summaries. The restricted KoreNXT project source index links working kits, authorized brand material and owner evidence to these Git sections. Keep bank and partner documents, private asset URLs, credentials, real records and tenant-specific evidence in restricted project storage.
