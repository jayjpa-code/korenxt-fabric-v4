# Fabric V4 system blueprint

## Observed baseline

[Compose](../../compose.yaml) defines a V4 web service, Apache Fineract 1.16.1 and PostgreSQL on isolated networks. The app publishes loopback port 47000, with Fineract and the database internal to the Docker project. The current source is described by the [runtime pins](../sources/UPSTREAM.md#runtime-and-design-pins) and [release baseline](../releases/README.md#verified-baseline).

## Target service boundaries

The optional service nodes indicate where dedicated synthetic qualification occurs. They become reviewable only after the respective path has evidence.

```mermaid
flowchart TD
    SUI["Bank A staff"] --> U["Native Angular Mifos with Kasturi styling"]
    C["Customer and field channels"] --> A["Scoped FABAPI bindings"]
    U --> A
    A --> F["Apache Fineract"]
    A --> P["Payment Hub"]
    A --> L["Apache LOS"]
    P --> F
    P --> S["Qualified scheme or synthetic operator"]
    L --> F
    F --> D["Native tenant data"]
    L --> K["Origination case store"]
```

| Boundary | Contract |
| --- | --- |
| Bank A staff | The pinned Angular code owns the staff surface. The presentation overlay changes theme and bank branding. Qualify its native operations against Fineract 1.16.1 before opening the corresponding ingress. See the [staff architecture decision](BANK_A_ANGULAR_STAFF.md). |
| Browser to FABAPI | Resolve the tenant server-side and preserve authenticated actor, role, office and customer ownership. Use explicit allow-listed operations with verified input and output. |
| FABAPI to Fineract | The deployed native engine and API contracts stay unchanged. Use the original authorized actor for staff actions. Validate status and financial outcomes by exact native readback. |
| Payment Hub | Select one compatible legacy or v2 deployment family. Pin channel connector, workflow engine and definitions, MifosX AMS, event/read services and operations BFF as applicable. Validate the actual AMS path against 1.16.1. |
| Apache LOS | Qualify the pinned proof of concept in a separate synthetic deployment and workflow store for each bank using the adapter. Keep staff and customer identity scope distinct. Verify unsupported products and reconciliation before opening the related journey for review. |
| Tenant and hosting | Isolate bank profiles, configuration, synthetic databases, sessions and operational evidence. Owner review, engineering and native comparison use distinct state and runtime identities. Use private dependencies and restricted evidence storage. |

## Architecture decisions

1. **Source of authority.** Fineract owns formal accounting and native permissions. Payment Hub owns orchestration state and correlation. A qualified scheme/operator owns independent settlement proof. LOS owns origination case state. FAB FLOW surfaces work and exceptions through authorized actions.
2. **Scope of adaptation.** V4 uses explicit scoped FABAPI routes for qualified native capabilities. Keep authoritative banking actions, lifecycle decisions and validation in the owning upstream service. Preserve native fields, payment precision and approved references. Keep names, logos, theme, localization and display separate from authorization.
3. **Payments qualification.** Keep native transfers on their verified native path. For Hub-routed flows, prove workflow status, native posting and settlement independently. Development stubs can appear successful without a native financial result. Start with one simulated scheme, then assess partner and rail acceptance individually. No live InstaPay or PESONet capability is claimed.
4. **Origination qualification.** Treat the reviewed Apache LOS pin as a synthetic proof of concept. Qualify the real native adapter and stage authorization. Track approved terms and the native loan/transaction IDs. Confirm creation, approval, disbursement and readback before marking the end-to-end journey disbursed.
5. **Release boundaries.** Keep Fineract and related state private to approved connections. Qualify Bank A first. Owner acceptance gates private Bank B reuse, then full frontend approval gates Tower and approved GCP work. Production rails and production LOS require their own acceptance.

See [business capability ownership](BUSINESS_BLUEPRINT.md), [release gates](../execution/PLAYBOOK.md#delivery-gates) and the [evaluation references](../sources/UPSTREAM.md#evaluation-references).
