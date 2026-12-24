# Kasturi and tenant design blueprint

## Framework

Bank A staff uses the original OpenMF Angular Mifos shell and native controls. Apply the visual roles, density, typography and state treatments from the pinned Kasturi 0.2.0 and Astryx 0.7.18 reference through a small Angular theme layer. Use Angular's existing theming entry points and public configuration for approved bank display identity and logo. Preserve native control order, accessible names, landmarks, focus, navigation and localized behavior. See the [staff architecture decision](../architecture/BANK_A_ANGULAR_STAFF.md).

The historical React staff comparator uses the genuine Kasturi AppShell. Preserve its published source and [vendor provenance](../../web/vendor/README.md) for comparisons. Use PhoneShell and upstream channel patterns where approved on customer and field web surfaces. Pinned native mobile sources govern device-specific workflows. Trace each affected native route, field, state and output in the [parity register](../parity/STUDIO_REGISTER.md).

## Theme and white label

The current emerald reference uses `#0D493B` for accent, `#18624C` for interaction, and `#F3F7F3` for the canvas. The second synthetic profile provides a distinct tenant theme. Use the approved bank name, logo, token overrides and authorized attribution through the shared profile, preserving accessible contrast, typography, spacing and financial semantics. Constrain branding to presentation. Keep tenant identity, roles, feature flags and localization as explicit separate inputs. Use PHP, en-PH and Asia/Manila defaults and obtain the native business date for financial operations.

Use the same design contracts across Studios. Distinguish signed values, pending approvals, unknown outcomes, settled items and errors through status and text as well as color. A missing entitlement or dependency gets the documented unavailable or denied state. Preserve keyboard and screen-reader behavior.

## Review checklist

- Verify the pinned Angular build, corresponding source and shipped stylesheet. Compare the clean and themed artifacts at equivalent role, feature settings, data and viewport. Verify genuine component mounts for the React comparator and applicable React channels.
- Check desktop and phone width, keyboard navigation, visible focus, menus/drawers, form errors, tables and currency rendering.
- Test corresponding staff, customer and field journeys against the relevant native role and channel reference.
- Qualify Bank A first. After owner acceptance compare the same reviewed artifact on the private Bank B isolation fixture.
- Keep approved brand assets in restricted project files and refer to the approved profile revision in review evidence.

[Business blueprint](../architecture/BUSINESS_BLUEPRINT.md) · [Source pins](../sources/UPSTREAM.md#runtime-and-design-pins)
