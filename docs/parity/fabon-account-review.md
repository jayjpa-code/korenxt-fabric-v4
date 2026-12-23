# FABON customer account review candidate

The R3 account-review slice uses the Apache Fineract Consumer-Facing BFF at `3afe0a5fea535ddd1122b95d016b22ffd9b7b1a6` and its qualified own-account contract. Fineract 1.16.1 owns accounts, postings and balances. The BFF owns customer authentication and validates account ownership. The native Mifos Mobile Home and account views inform the customer navigation. The app renders the pinned Kasturi 0.2.0 and Astryx 0.7.18 with the assigned Fabric Demo Bank A or B theme and PHP, en-PH and Asia/Manila defaults. Customer web uses AppShell. Customer phone web uses PhoneShell. [Apache BFF source](https://github.com/apache/fineract-consumer-facing/tree/3afe0a5fea535ddd1122b95d016b22ffd9b7b1a6)

| Screen | Authorized BFF operation | Customer fields and behavior |
| --- | --- | --- |
| Sign in | `POST /api/v1/authentication/login` then `POST /api/v1/authentication/2fa` | Email, password, then verification code. The challenge token stays in memory and the BFF provides the masked destination. The user opens Accounts after a verified session. |
| Profile | `GET /api/v1/user/profile` | Name (`displayName`), customer account number (`accountNo`), member since (`memberSince`), masked email (`maskedEmail`) and masked mobile (`maskedMobile`). |
| Accounts | `GET /api/v1/summary/accounts` | Savings and loans in separate lists. Product (`productName`), account number (`accountNo`), native status (`status`) and balance (`accountBalance` or `loanBalance`) with its `currency`. Missing amounts are unavailable. |
| Savings account | `GET /api/v1/savings/{id}` | Product, account number and status, then ledger balance (`balance`) and available balance (`availableBalance`) in the native currency. A supplied zero is distinct from an unavailable amount. |
| Loan account | `GET /api/v1/loans/{id}` | Product, account number and status, then outstanding balance (`totalOutstanding`), next due date (`nextDueDate`) and next due amount (`nextDueAmount`). Due fields can be absent on an undisbursed loan. |
| Recent activity | `GET /api/v1/savings/{id}/transactions` or `GET /api/v1/loans/{id}/transactions` | The first upstream page with native transaction type, date, amount and currency. A multi-page response is identified in the view. Empty and denied outcomes have distinct displays. |
| Session | `POST /api/v1/authentication/refresh` and `POST /api/v1/authentication/logout` | Read requests retry once after an authorized refresh. Logout revokes the BFF session and returns to customer sign-in. |

Each synthetic review uses a separate process of the same customer image. `FABON_ORIGIN` and `FABON_BFF_ORIGIN` must match the approved binding before the gateway starts.

| Review origin | Profile | Private BFF peer |
| --- | --- | --- |
| `http://fabon-a.localhost:47008` | Fabric Demo Bank A | `http://fabon-bff:8080` |
| `http://fabon-b.localhost:47018` | Fabric Demo Bank B | `http://fabon-b-bff:8080` |

Each BFF peer belongs to its bank's private network and owns the bank's customer sessions and native tenant binding. The gateway selects the theme from its approved host and port, enforces the configured `Host` and `Origin`, and forwards only the listed methods and paths. Upstream host-only cookies retain their `HttpOnly`, `SameSite`, `Path` and `Secure` attributes. An HTTPS front end requires `Secure`. Staff and customer review use separate origins. The browser supplies the customer device reference and the BFF session cookie. Profile and native tenant authority stay on the server.

For browser review, use each bank's pre-authorized customer aliases and its private synthetic mail fixture. Verify an invalid code, a valid code, owned savings and loans with native status, activity or its empty state, and the masked profile. Verify a denial for another customer's account and confirm that each bank's session belongs to its own hostname. Sign out and confirm the previous session receives 401. Repeat on desktop and phone with both bank themes. Record the exact artifact, live fixture aliases and observed native results in the private handover record.

Unit tests use separate loopback BFF fixtures and cover origin and session isolation, approved peers, unsupported paths, preserved upstream responses and cookie attributes, session lifecycle and denied ownership. Source checks verify both entrypoints use the pinned styles and mount genuine components. Connected acceptance is recorded per synthetic bank and artifact. Full field parity, onboarding and consent, documents and statements, transfers, payments, booked loan schedules and configuration-specific products remain open.
