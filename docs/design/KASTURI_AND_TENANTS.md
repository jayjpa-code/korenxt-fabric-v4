# Kasturi and tenant design blueprint

## Framework

Use the genuine Kasturi 0.2.0 library and its Astryx 0.7.18 dependency. Preserve the import order, providers and package integrity in [vendor provenance](../../web/vendor/README.md). The approved staff layout uses AppShell and the upstream staff workspace patterns. Use PhoneShell and the upstream channel patterns on applicable customer and field web surfaces. Use pinned native mobile contracts for the device-specific workflows.

Prefer the upstream forms, sections, ledgers, financial amounts, status chips and teller components. Compose missing UI from the supplied primitives. Trace each affected route to exact components in the [parity register](../parity/STUDIO_REGISTER.md). Preserve native field names, sequence, conditional visibility, financial precision, business date, lifecycle states and available actions. Record and review any exception against its native behavior.

## Theme and white label

The current emerald reference uses `#0D493B` for accent, `#18624C` for interaction, and `#F3F7F3` for the canvas. The second synthetic profile provides a distinct tenant theme. Use the approved bank name, logo, token overrides and authorized attribution through the shared profile, preserving accessible contrast, typography, spacing and financial semantics. Constrain branding to presentation. Keep tenant identity, roles, feature flags and localization as explicit separate inputs. Use PHP, en-PH and Asia/Manila defaults and obtain the native business date for financial operations.

Use the same design contracts across Studios. Distinguish signed values, pending approvals, unknown outcomes, settled items and errors through status and text as well as color. A missing entitlement or dependency gets the documented unavailable or denied state. Preserve keyboard and screen-reader behavior.

## Review checklist

- Verify vendor checks and actual Kasturi component mounts in the shipped image.
- Check desktop and phone width, keyboard navigation, visible focus, menus/drawers, form errors, tables and currency rendering.
- Test corresponding staff, customer and field journeys against the relevant native role and channel reference.
- Compare two synthetic bank profiles for branding, allowed data and role/tenant denial.
- Keep approved brand assets in restricted project files and refer to the approved profile revision in review evidence.

[Business blueprint](../architecture/BUSINESS_BLUEPRINT.md) · [Source pins](../sources/UPSTREAM.md#runtime-and-design-pins)
