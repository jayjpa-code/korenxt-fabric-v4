# OpenMF Angular staff build

Bank A staff review uses the pinned [OpenMF Mifos X Angular web application](https://github.com/openMF/web-app/tree/eba51e08eac1bd415dd62ac5e556b87c38cd0bef). The [source and build lock](upstream.lock.json) identifies the official release and unchanged package-lock, and records the Kasturi design reference and typography source. The official release declares Fineract 1.14.0 compatibility. Connected target acceptance against Fineract 1.16.1 requires matching native responses and authorization evidence.

## Build

Use Node 22.12.0 and the npm 10.9.0 bundled with that release. Run each build into an empty directory.

```bash
bash angular/build.sh original ./angular-original-output
bash angular/build.sh themed ./angular-themed-output
```

The build fetches the public release tag, checks its commit and npm lock, and invokes the original production CLI through the upstream build script. The native version generator stamps its version date. The build skips local Git hooks and test-browser downloads. The source lock and build provenance document the inputs behind the production artifacts.

Each output has a `browser` document root, `build-provenance.json`, `browser-sha256.txt`, and the Angular-generated dependency license report. The provenance records the exact Fabric checkout, upstream commit, build inputs, document and asset manifest hashes and toolchain. The original artifact is the unskinned comparison and the themed artifact is the Bank A candidate. Serve either artifact at an isolated root origin using the approved review runtime.

## Presentation layer

The [presentation patch](overlay/presentation.patch) adds stylesheets to the native document and binds the configured brand name and logo to existing identity elements on sign-in and the sidebar. It uses the native login logo hook and retains the original Mifos attribution, fallback logo, theme choice, locale and navigation. The stylesheet styles the current Angular Material controls, default density, tables and rails through presentation selectors. App routing, forms, components, auth, validators, workflow and native API calls inherit the pinned app.

| Kasturi role | Angular use |
| --- | --- |
| Emerald accent `#0D493B` | Toolbar and native login cover |
| Interaction `#18624C` | Primary Material controls and keyboard focus |
| Canvas `#F3F7F3` | Workspace background |
| Text, borders and radii | Native tables, form outlines, buttons, sidebar and dialog surfaces |
| IBM Plex Sans | Native Latin copy through the licensed Fontsource 5.3.1 subset. Existing typography fallbacks retain other scripts. |

Provide the approved brand name as `window.env.korenxtBrandName` and a same-origin absolute asset path through native `window.env.tenantLogoUrl`. The [bank token stylesheet](overlay/assets/korenxt/bank-tokens.css) is the deployment skin hook for approved bank-specific palette overrides. The deployment provides public presentation configuration and the allowed API origin through the existing runtime environment. Provisioning and role secrets belong to the isolated review boundary.

## Distribution

The output includes the upstream MPL-2.0 license, generated dependency notices and font OFL. The corresponding source consists of the upstream commit and the presentation overlay in the verified Fabric checkout. The Kasturi reference comes from the pinned [Mifos design system](https://github.com/openMF/mifos-x-design-system/tree/8801c3de7290431e65c09d626a6ef0c4e9186825). Angular has no React dependency for this skin.
