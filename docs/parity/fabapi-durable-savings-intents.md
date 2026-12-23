# Durable savings intents engineering candidate

This engineering slice contributes to API-006, API-007 and CTL-06 for the existing V4 savings deposit and withdrawal commands. It records an intent in a dedicated SQLite file and commits the claim before sending the original authorized native POST. Use the engineering configuration below. No native schemas, methods, headers or transaction bodies change.

| Case | V4 behavior |
| --- | --- |
| First scoped request | Check the current Fineract actor, action grant and linked account. Claim the intent and account atomically, then forward the exact native request and original idempotency key once. |
| Same key and same intent after an accepted response | Reauthenticate the Fineract actor, check the current action and linked account scope, and perform an authorized native savings account read before returning the original projected IDs. Keep the transaction readback requirement. |
| Same key with changed actor, command, account or request field | Return 409 before any native transaction dispatch. JSON member order does not change the comparison. The amount stays an exact decimal string, including its supplied scale. |
| In flight | Return 409 while the original request remains active. Block fresh keys on that account. |
| Unknown or interrupted | Return a reconciliation response for existing and fresh keys on the account. A restart retains the original claim. |
| Native maker-checker without a transaction ID | Return the projected native command ID and retain the account lock pending authorized reconciliation. |
| Definitive native rejection | Preserve the first native rejection status. Retain the key binding and release the account hold so a distinct corrected intent can proceed. |

The store contains keyed fingerprints for bank and tenant scope, the UUID, the account and the canonical request. It records intent state and up to two projected native identifiers. Request fields, exact amounts, notes, references, authorization headers and signing keys stay outside SQLite. The signing key protects fingerprint continuity across restarts. The candidate uses the bank and tenant resolved by the server. The Fineract authentication response supplies the stable native staff ID and current permissions.

## Engineering configuration

Supply `V4_SAVINGS_INTENT_DB` as an absolute path on a dedicated persistent, access-restricted local volume writable by the V4 service user. Supply `V4_SAVINGS_INTENT_KEY` as a protected 32-byte, hex-encoded deployment secret. Keep both the backing file and the same key when restarting. With no store configured, connected savings writes return 503 while reads remain available. An invalid configuration prevents startup.

Use a new isolated synthetic candidate for qualification. Keep backups and restore evidence separate from the native ledger. The operator must preserve the SQLite file and its transaction journals together across process and container restarts. A deployment that loses or rolls back the file loses the protections for those intents. Multi-host storage and availability, retention, protected backup/restore, release migration, key rotation, and authorization of account-hold resolution require separate operational decisions. This candidate intentionally exposes no hold clearance endpoint. Use the original request reference and authorized native activity, approvals and audit for reconciliation before considering another write.

The current flow relies on the installed Fineract HTTP Basic authentication contract and authenticated user IDs. Qualify any change to the authentication mode separately. Cached IDs indicate an accepted native response and carry no independent proof of posting, settlement or approval. Continue to require the native transaction/account readback. [Pinned Fineract authentication implementation](https://github.com/apache/fineract/blob/c643dab306fe29798951591ce825fd5e5272923e/fineract-security/src/main/java/org/apache/fineract/infrastructure/security/api/AuthenticationApiResource.java#L98-L142)

API-007 stays partially covered pending an authorized hold-disposition workflow and isolated native runtime proof.
