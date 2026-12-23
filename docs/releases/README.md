# Fabric V4 release records

## Verified baseline

Verified against public GitHub on 23 December 2026. This is a repository and CI snapshot. Match the running review URL and image separately before using them as test evidence.

| Evidence | What it establishes |
| --- | --- |
| [Main f0a71e27](https://github.com/jayjpa-code/korenxt-fabric-v4/commit/f0a71e27afe8be24093484192843fa1eb803294e) and [main CI](https://github.com/jayjpa-code/korenxt-fabric-v4/actions/runs/51331817446) | The published Kasturi staff baseline and build/test result. The baseline covers sign-in, directory, Client 360 and linked-account reads in the synthetic workflow. |
| [Tagged staff review](https://github.com/jayjpa-code/korenxt-fabric-v4/tree/v0.1.1-r1-kasturi) at `d97330ca8308fdc905a6457a4fff9facd3dd0a81` | The exact prior review source. |
| [Draft PR #2](https://github.com/jayjpa-code/korenxt-fabric-v4/pull/2) at `91b69fc203fc0db802ec67413cb1c743cf66e40a` and [candidate CI](https://github.com/jayjpa-code/korenxt-fabric-v4/actions/runs/51336290246) | The draft adds scoped savings actions. Build/test and preview image checks passed. It remains draft and unmerged. Connected browser posting, native receipt and interrupted-request reconciliation are open acceptance items. |

**23 December follow-up.** Draft PR #2 advanced to `8a02f81349a3954c1d1ba8471fd18d02c4678678`. Its update reports a connected synthetic browser deposit with native transaction, journal and actor evidence. [CI](https://github.com/jayjpa-code/korenxt-fabric-v4/actions/runs/51381511627) passed. The draft's binding ledger still marks connected evidence pending. The native PDF receipt and separate connected withdrawal, pending approval and interrupted-response checks remain open. See the [FABCore audit](../parity/FABCORE_COVERAGE_AUDIT.md#what-the-reviewed-builds-cover).

## Candidate and promotion rules

1. Use the existing public GitHub Free project. Before reporting each distinct reviewable candidate, push a sanitized, atomic commit, update its PR and verify the exact remote SHA. Keep developer work and failed candidates on their branches.
2. Record the same revision in the candidate artifact and runtime metadata. Match the exact CI run to its source. Capture the image registry/architecture and OCI digest or label the local image ID explicitly. Record a rebuild's distinct artifact identity if its source is unchanged.
3. Verify the served candidate where available. Record environment, synthetic bank alias, evidence type and known gaps. Keep fixture preview, simulated scheme, connected posting and qualified external settlement separate. The [existing checks](../../.github/workflows/checks.yml) provide build/test evidence. Any native or shipped-image claim needs its corresponding run and scope.
4. Supply the stable owner URL and role-specific test cards. Continue the next wave on isolated infrastructure during owner testing. Merge, tag or promote only after the applicable checks and review. Record the deployment and rollback reference. Keep public evidence sanitized and publish summaries separately from restricted material.

Use the [review build template](REVIEW_BUILD_TEMPLATE.md) for each candidate and update affected [parity entries](../parity/STUDIO_REGISTER.md).

## Review candidates

- [FABCore Finance review 01](FABCORE_FINANCE_REVIEW_01.md) covers Kasturi navigation, sample accounting, the native report reference catalogue and BSP preparation. Keep connected journal, report execution and filing evidence open.
- [FABCore connected Finance review 02](FABCORE_FINANCE_CONNECTED_02.md) adds scoped native journal, chart, selected Mifos report reads, CSV, and BSP evidence preparation. Owner validation on an installed native bank remains open.
