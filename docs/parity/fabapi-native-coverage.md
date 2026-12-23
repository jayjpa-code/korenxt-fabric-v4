# FABAPI installed operations inventory

The coverage script compares the existing approved staff binding register with an OpenAPI export from the qualified engineering Fineract instance. The installed 1.16.1 export uses explicit `/v1` paths. The comparison recognizes the relative approved paths, `/v1` and the two conventional v1 API base-path spellings. It preserves the original observed path in the output. Other versions, unrelated prefixes and unregistered methods remain separate.

| Fineract 1.16.1 engineering export | Count |
| --- | ---: |
| Declared paths | 603 |
| Declared method/path pairs | 968 |
| Method/path pairs matched by the existing V4 register | 7 |
| Method/path pairs without a registered match | 961 |
| Scoped registered bindings matched | 8 |
| Matched bindings with explicit command | 2 |

Savings deposit and withdrawal share one native POST path and remain separately named command bindings. These counts measure contract discovery. Field and action parity, native effects, exact command payloads and role eligibility each require their own evidence.

## Reproduce against the installed API

From an authorized private engineering client, ask the Docker operator to retrieve `/fineract-provider/fineract.json` from the isolated Fineract service. Keep the endpoint private. Record the actual runtime version, OpenAPI version, image identity and local file hash. Keep the raw snapshot and any full diagnostic output in the owner evidence lane. Use an export from the exact bank runtime in scope.

```sh
node scripts/report-native-api-coverage.mjs /path/to/private/fineract-openapi.json
```

A missing registered operation gives a nonzero exit status. Review the exact command schema and the authorized native scope separately from the operation report. Live payments, customer and field contracts, approvals, and receipts keep their independent qualification.

The restricted operator catalogue still needs an authorized operator identity and bank/channel entitlements, redacted diagnostics, and positive/negative role evidence on an approved review build. The report is an engineering tool outside the runtime request path.
