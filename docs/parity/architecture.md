# Studio authority and local deployment

The target uses one Kasturi application foundation and per-bank tenant configuration. Only the Bank A staff path is connected in the accepted owner build. Candidate services require their own connection, identity and runtime evidence.

```mermaid
flowchart LR
    Staff["Staff web and responsive staff · AppShell"]
    Customer["Customer web and mobile · PhoneShell where applicable"]
    Field["Field mobile · PhoneShell"]
    Bank["Verified bank profile and channel"]
    Binding["FABAPI · scoped native bindings"]
    CustomerAPI["Qualified customer identity and own-account API"]
    FieldAPI["Qualified field identity and assignments"]
    Core["Fineract 1.16.1 · bank ledger and native audit"]
    DB[("Bank PostgreSQL")]
    Hub["FABPay · qualified Payment Hub candidate"]
    Scheme["Approved synthetic scheme"]
    LOS["FABLend · isolated Apache LOS candidate"]
    Flow["FAB FLOW · qualified coordination"]
    Staff --> Bank --> Binding --> Core --> DB
    Customer -.-> CustomerAPI -.-> Binding
    Field -.-> FieldAPI -.-> Binding
    Binding -.-> Hub -.-> Scheme
    Hub -. "Actual AMS worker" .-> Core
    Binding -.-> LOS -. "Authorized booking" .-> Core
    Binding -.-> Flow
    Hub -. "Scoped exception" .-> Flow
    LOS -. "Scoped referral" .-> Flow
```

Solid paths describe the installed staff banking boundary. Dashed paths are qualification targets. The FABAPI boundary maps a verified channel and actor to an allowed operation on the configured bank endpoint. No browser-supplied tenant or account identifier grants access.

| Workflow | Authority and required handoff proof |
| --- | --- |
| Staff/branch, teller and account servicing | Native staff identity, office and actor permission. Fineract establishes role, application and account status, business date and financial effect. Independently read back the transaction, balance, applicable journal and native audit. |
| Customer own-account journeys | Qualified customer identity and tenant service establish account ownership. The core supplies eligible records through the scoped contract. Verify foreign account, foreign bank and staff-route denial. |
| Field collection and assisted service | The qualified field service applies officer, office and assignment policy independently of device. Confirm native command, actor scope and repayment or visit result. NXTFlow records work handoff separately. |
| Origination to servicing | LOS owns the origination case and configured decision stages. Fineract owns booked loan, approved terms, schedule, disbursement and journal. Match case reference and native loan ID with the real adapter and mocks disabled. |
| Payments and reconciliation | In-core transfers retain their native path. Payment Hub owns orchestration and correlation through its actual configured family. The core establishes posting. A qualified operator supplies settlement evidence. Synthetic scheme acceptance, Hub processing and native posting require independent proof. |
| Workflow and exceptions | The qualified coordinator owns task state and assignment. A native approval, report or posting retains its service authority. Link task, actor and exception to the confirmed native effect. |
| Documents, reporting and policy | Native or approved systems supply financial reports and signed documents. The app presents only approved scope and authentic output. Probe configured report definitions, renderer and download authorization separately. |

The review port serves the fixed Bank A owner image. Engineering uses different Compose project, network, storage and credentials. Run a matched historical Mifos reference on its own synthetic store when required. Each additional bank has independent bank endpoints and tenant data. LOS, Payment Hub and case-coordination stores remain separate from banking data. Tower and cloud stay behind their approval gates.
