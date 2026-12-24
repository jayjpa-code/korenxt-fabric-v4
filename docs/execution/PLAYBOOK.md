# Fabric V4 execution playbook

This is the maintained operating plan for the all-Studio kit, the FABPay and Apache LOS scope update, and the parallel agent model. Start at [Fabric context](../../FABRIC_CONTEXT.md).

## Roles and ownership

| Role | Responsibility and handoff |
| --- | --- |
| Principal coordinator | Review the current repo, build identity and parity register. Assign use cases, dependencies, files and QA owners. Resolve ownership conflicts, sequence integration and report blocked gates. |
| Product and native mapping | Record fields, actions, state, role, native source and acceptance criteria. Give engineers a scoped use case and QA a role-specific test card. |
| Kasturi and design | Own the Angular staff theme overlay, approved channel patterns and bank profiles. Pair the clean and styled Angular builds and verify shipped styling and control semantics. |
| Studio engineering | Deliver individual use cases across all seven Studios and shared workspaces. Use dedicated Payment Hub and Apache LOS integration tracks. Keep implementations linked to register entries. |
| Architecture and FABAPI | Own shared contracts, explicit scoped bindings and downstream handoffs. Verify source pins, native actor and tenant scope, request and response behavior and outcome readbacks. |
| Independent QA | Run parity and binding tests in isolated banks, record evidence and review results independently of implementation. Test connected, simulated and fixture behavior separately. |
| Docker, Git and release | Own shared runtime files, isolated review profiles and artifact verification. Verify pushed revisions and the matching CI and review build. Keep the owner lane available. |

## Use-case assignment and integration

1. Give each assignment an ID, Studio, channel, actor, native reference, expected result, implementation owner, independent QA owner, owned paths, prerequisites and acceptance result. Use the [register fields](../parity/STUDIO_REGISTER.md#record-for-each-capability).
2. Confirm the baseline Git SHA, existing changes and synthetic fixtures. Schedule work within available agent slots. Give each writer a branch and worktree. Give shared files one writer. Independent mapping, setup, UI composition and test design can proceed while shared operations are resolved.
3. Review upstream behavior and agree on method, input schema, state, authorization and readback before binding consumers. Keep a blocked dependency on its use-case record, with the team, decision and next check needed. Continue the lanes with independent dependencies.
4. The coordinator integrates shared foundations and bindings before their consumers. Test affected routes on the integrated SHA. For a FABPay transfer, test channel initiation, FABAPI role and bank scope, Hub processing, native Fineract posting and FAB FLOW exceptions together.
5. Send each reviewable slice with a stable URL, feature and native comparison notes, role cards and clear evidence. Continue development in a separate candidate environment while the owner tests. Use the [release template](../releases/REVIEW_BUILD_TEMPLATE.md).

## Delivery gates

The Bank A Angular staff continuation starts with backend qualification, the native staff entry and a verified owner launcher. Finance and native Reports follow, then BSP evidence and broader native workloads. Apply the [staff architecture decision](../architecture/BANK_A_ANGULAR_STAFF.md). The prior React wave evidence remains available for comparison.

| Gate | Exit evidence |
| --- | --- |
| R0 · Baseline and mapping | Remote and served identity reconciled, native comparison and fixtures scoped, and parallel Studio lanes assigned. |
| R1 · First connected journey | Client 360 and linked accounts, browser deposit and withdrawal for entitled synthetic actors, native outcomes and receipts where qualified, and reconciliation after an uncertain response. Close the equivalent [R1 gap items](../parity/FABCORE_GAP_REGISTER.csv). |
| R2 · Native staff and branch | Native staff/admin coverage across client, deposit, lending, teller, accounting, configuration and reporting. Comparable independent Mifos/V4 fixtures, conditional fields and native role denials. Qualify Finance, Reports and Manage Reports using the installed catalogue and authorized outputs. |
| R3 · Connected Studios and channels | Qualified onboarding, branch/field, integration and case workflows. Synthetic FABPay with native ledger evidence and Apache LOS native origination handoff. Customer web and mobile checks with own-account scope. |
| R4 · Full frontend acceptance | All seven Studios and shared workspaces meet the documented parity scope. Two synthetic banks, device and role checks, exceptions, reconciliation and owner sign-off. Keep open mandatory rows visible. Review the [FABCore and Philippines scope](../parity/FABCORE_COVERAGE_AUDIT.md#how-the-build-closes-these-gaps) with Finance and Compliance before qualifying that release. |
| R5 · SaaS Control Centre Tower | After R4 sign-off, qualify tenant provisioning, branding preview and publish, configuration rollback, operational monitoring and release management without crossing bank data boundaries. |
| R6 · GCP sandbox and distribution | Deploy within the approved GCP project, access, cost and expiry scope with synthetic data and rollback evidence. Treat marketplace and any live services as separately qualified releases. |

The [release policy](../releases/README.md) governs evidence and Git synchronization at every reviewable build.
