# Kasturi design system

`mifos-kasturi-0.2.0.tgz` is the unchanged output of `npm pack` from the public Mifos Initiative Kasturi repository at commit `8801c3de7290431e65c09d626a6ef0c4e9186825`. It includes the upstream `LICENSE` and `NOTICE`. Kasturi's covered source is available under the Mozilla Public License 2.0 at the same revision. [Exact source revision](https://github.com/openMF/mifos-x-design-system/tree/8801c3de7290431e65c09d626a6ef0c4e9186825)

The package contains the built library, theme and stylesheet files, package documentation and notices. It contains no KoreNXT owner assets or private source material.

To rebuild, extract the pinned GitHub source archive and run the following commands with Node 24.24.0 and npm 11.9.0.

```sh
npm ci --no-audit --no-fund
npm run build
npm run check
npm pack
```

- [Pinned source archive](https://codeload.github.com/openMF/mifos-x-design-system/tar.gz/8801c3de7290431e65c09d626a6ef0c4e9186825) with SHA-256 `9ee989a07b4e54701958f7131ad4c106bfabb47271c56f786a8c5b416073f6e9`.
- Packed artifact SHA-256 `3d288e19efc3a9e4981db9ce31aec0b6f3072b93a6c2f94cccb3608803d154de`.
