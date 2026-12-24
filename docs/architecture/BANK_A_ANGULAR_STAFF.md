# Bank A staff on native Angular Mifos

**Status** Owner-approved architecture for the Bank A staff continuation. Individual release and compatibility gates require observed evidence.

## Application and comparison

Build the original OpenMF Angular web app at `eba51e08eac1bd415dd62ac5e556b87c38cd0bef`. Retain its menus, lazy routes, Angular components, forms, validation, native permissions, translations and workflow transitions. Apply Kasturi color roles, density, typography, focus and state treatments through the existing presentation layer. The approved palette uses accent `#0D493B`, interaction `#18624C` and canvas `#F3F7F3`. Bank display name, logo, locale and presentation settings come from approved configuration. Actor permissions and tenant routing remain separately governed.

The OpenMF release declares Fineract 1.14.0 compatibility. Qualify each applicable path against the installed Fineract 1.16.1 target. A separate, matched 1.14.0 comparison can identify an upstream difference. The pinned OpenMF source, frozen dependency lock and theme overlay must reproduce the original and themed artifacts and retain upstream notices.

The historical React staff candidate and its tested routes remain available through [draft PR #15](https://github.com/jayjpa-code/korenxt-fabric-v4/pull/15). Reuse its tests, evidence and qualified scoped integrations where the original native contract matches. Keep the seven Studio scopes and shared workspaces in the [Studio register](../parity/STUDIO_REGISTER.md). Use the [FABCore gap register](../parity/FABCORE_GAP_REGISTER.csv) to locate historical breadth gaps and record Angular source and live outcomes separately.

## Native boundary and owner access

Keep Fineract 1.16.1, PostgreSQL, the tenant registry and native authorization under their existing ownership. A qualified relay must allow only identified operations and preserve the original actor, office, tenant, method, native path or documented routing equivalent, inputs, statuses and response. The presentation overlay does not change banking behavior.

Owner access requires a separate, scoped launcher with one private login, explicit synthetic actor allowlisting, audited switches, stale-session invalidation and an absolute expiry. It grants no independent banking authority. After each switch the new actor's original native session and permissions apply. Verify launcher eligibility, expiry, revocation, independent maker and checker scopes, and the handoff before issuing owner access.

The pinned Angular Basic-authentication implementation uses the native `base64EncodedAuthenticationKey` and persists the authentication response in browser storage. Its OAuth configuration also uses browser storage. The existing Fabric review sessions use a server-held actor and scoped operations with a different response format. Neither configured path qualifies the private owner launcher with server-held actor credentials. Connected owner testing requires an upstream-supported or separately approved session integration that preserves native identity and eliminates actor secrets from browser storage. This gate applies independently of the Angular build and native API verification.

[Pinned staff application](https://github.com/openMF/web-app/tree/eba51e08eac1bd415dd62ac5e556b87c38cd0bef) · [Upstream release compatibility](https://github.com/openMF/web-app/releases/tag/v1.0.0-fineract1.14) · [Pinned native authentication service](https://github.com/openMF/web-app/blob/eba51e08eac1bd415dd62ac5e556b87c38cd0bef/src/app/core/authentication/authentication.service.ts) · [Runtime and design pins](../sources/UPSTREAM.md#runtime-and-design-pins)
