# Working on Fabric V4

Read [Fabric context](FABRIC_CONTEXT.md), the [execution playbook](docs/execution/PLAYBOOK.md) and the register for the affected Studio before editing. Use the [architecture decisions](docs/architecture/SYSTEM_BLUEPRINT.md#architecture-decisions) and [design rules](docs/design/KASTURI_AND_TENANTS.md) as shared contracts.

- Register one use case per assignment, with one implementation owner and one independent QA owner. Use separate branches and worktrees for writing agents. Assign shared routes, types, components, manifests and seed files to a single integrator. Coordinate changes to dependencies before their consumers are merged.
- Base each journey on pinned upstream sources and the native contract. Preserve Fineract behavior and caller permissions. Verify installed Kasturi components on the actual route. Use the approved scoped FABAPI bindings and native readback for connected outcomes.
- Keep synthetic bank environments separate and the owner review build stable. Read the runtime identity before using it as evidence. Never publish credentials, owner-only records or private source links to this public repository.
- Run the relevant automated checks and record connected, scheme-simulated and fixture evidence distinctly. Update the parity register and the candidate's release record. Verify the exact pushed commit and identify the artifact used in testing.
- Use the existing GitHub review flow. Record decisions that change scope or contracts in the same PR. Follow the [release gates](docs/releases/README.md#candidate-and-promotion-rules) for merge and owner review.
