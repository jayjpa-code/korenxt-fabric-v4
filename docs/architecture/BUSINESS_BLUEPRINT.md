# Business and Studio blueprint

This describes the target operating scope. For implementation and proof see the [parity register](../parity/STUDIO_REGISTER.md) and [release baseline](../releases/README.md#verified-baseline).

| Studio | Business responsibilities | Key handoff |
| --- | --- | --- |
| FABCore | Clients and Client 360, groups and centers, savings and deposits, shares, lending and servicing, offices, journals, accounting, reports and native staff/admin workflows. | Fineract owns native financial results and staff permissions. |
| FABON | Staff-assisted and customer onboarding, applications, localization, identity evidence and customer channel handoffs. | Hands off verified client/account/application context to the entitled native action or origination service. |
| FABAPI | Scoped integration bindings, contract inventory, partner qualification and operations visibility. | Validates bank, role and purpose before an approved native or partner call. |
| FABLend | Staff/customer origination, draft and review, referral, approval and disbursement, followed by core servicing. | Apache LOS owns cases. Fineract owns the native loan and ledger. |
| FABranch | Branch/teller and cash operations, field officer, approved assisted flows and NXTFlow branch handoffs where present. | Native office and teller authority governs actions. Escalate exceptions through FAB FLOW. |
| FAB FLOW | Case routing, work queues, handoffs, exception management and decision evidence across Studios. | Native authority governs approvals or financial actions surfaced through a workflow. |
| FABPay | Payment initiation and status across channels, beneficiaries, batch and transfer operations, exceptions and reconciliation. | Payment Hub owns workflow status, Fineract owns the bank book, and the qualified operator provides external settlement evidence. |

## Shared workspaces and channels

Configuration Studio, Product Studio, Shared Channel Control, Documents & Evidence (including DocuWiz where qualified), Compliance & Risk, Reporting & Accounting, and approved Conditional Integrations remain in scope through their owning Studios. Use existing Fabric routes and product names where applicable. Record feature flags and role scope. Assign operations, reporting and audit views to the relevant business owner.

Staff web and responsive staff share the allowed fields and actions of the same role. Customer web and mobile expose only verified customer functions and own-account access. Field surfaces follow native or qualified assigned-client, group and office scope. Profile overlays cover bank branding, locale and deployment configuration. They preserve native financial semantics.

## Business handoffs

- **Savings deposit or withdrawal.** Authorized staff uses the native template and payment options. Fineract returns the transaction and authoritative balance, journal, audit and receipt evidence where configured.
- **Hub-routed transfer.** An approved channel submits the payment through the scoped FABAPI path. FABPay tracks workflow and correlation. Native entries and applicable external settlement remain distinct, with exceptions routed to entitled operators.
- **Origination.** FABON or FABLend creates and submits an authorized case. LOS coordinates review and approval. Its qualified core handoff creates, approves and disburses the native loan. FABCore services the resulting loan.
- **SaaS management.** The later Tower provisions and manages bank profiles, releases and operations controls after frontend sign-off. It has no authority to make bank financial decisions.

See the [technical handoffs and boundaries](SYSTEM_BLUEPRINT.md) and the [release gates](../execution/PLAYBOOK.md#delivery-gates).
