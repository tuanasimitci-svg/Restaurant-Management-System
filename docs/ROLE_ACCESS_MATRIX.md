# Proposed access matrix

Status: approval draft; not enforced yet. `A` = ADMIN; `S` = authenticated STAFF with active eligible employee; `—` = deny. All 36 existing operations are enumerated below. Implicit HEAD uses the GET policy; OPTIONS must not expose protected data or enable permissive CORS. Every mutating operation also requires CSRF and the existing database rules.

| # | Method and existing path | Anonymous | ADMIN | STAFF |
|---|---|---|---|---|
| 1 | GET /api/health | — | A: current diagnostics | S: sanitized status only, omit DB/version/isolation |
| 2 | GET /api/customers | — | A | S: operational lookup, not bulk export UI |
| 3 | POST /api/customers | — | A | S: new booking customer |
| 4 | GET /api/customers/<id> | — | A | S: operational details |
| 5 | PATCH /api/customers/<id> | — | A | — |
| 6 | DELETE /api/customers/<id> | — | A: FK rules apply | — |
| 7 | GET /api/menu-items | — | A | S: read-only menu |
| 8 | POST /api/menu-items | — | A | — |
| 9 | GET /api/menu-items/<id> | — | A | S: read-only menu |
| 10 | PATCH /api/menu-items/<id> | — | A | — |
| 11 | DELETE /api/menu-items/<id> | — | A: prefer deactivate if referenced | — |
| 12 | GET /api/employees | — | A | — |
| 13 | POST /api/employees | — | A | — |
| 14 | GET /api/employees/<id> | — | A | — |
| 15 | PATCH /api/employees/<id> | — | A | — |
| 16 | DELETE /api/employees/<id> | — | A: FK history/account restrictions | — |
| 17 | GET /api/tables | — | A | S: floor operation |
| 18 | PATCH /api/tables/<id> | — | A | — |
| 19 | GET /api/tables/<id>/availability | — | A | S: advisory; write rechecks under lock |
| 20 | GET /api/reservations | — | A | S |
| 21 | POST /api/reservations | — | A | S |
| 22 | PATCH /api/reservations/<id> | — | A | S: same integrity/lifecycle rules |
| 23 | POST /api/reservations/<id>/cancel | — | A | S: same lifecycle rules |
| 24 | GET /api/orders | — | A | S: operational bills, no aggregate sales reports |
| 25 | POST /api/orders | — | A: eligible employee selection | S: employee must match account |
| 26 | GET /api/orders/<id> | — | A | S: items/balance/receipt detail |
| 27 | POST /api/orders/<id>/items | — | A | S: OPEN only |
| 28 | PATCH /api/orders/<id>/items/<line> | — | A | S: OPEN only |
| 29 | DELETE /api/orders/<id>/items/<line> | — | A | S: OPEN only |
| 30 | POST /api/orders/<id>/bill | — | A | S: reconciled nonempty OPEN order |
| 31 | POST /api/orders/<id>/cancel | — | A | S: unpaid OPEN/BILLED only |
| 32 | POST /api/payments | — | A: eligible receiver, actor audited | S: linked employee only; CASH/CARD |
| 33 | GET /api/payments | — | A: full history | S: require order_id; per-bill receipt history |
| 34 | GET /api/reports/daily-sales | — | A | — |
| 35 | GET /api/reports/revenue | — | A | — |
| 36 | GET /api/reports/top-items | — | A | — |

The staff role needs order values and per-bill history to serve/pay guests; these necessarily reveal individual amounts. Blocking aggregate reports does not prevent a trusted operational employee from inferring some revenue from visible orders. A stricter confidentiality requirement would need separate shift/ownership scopes and business rules, outside this draft.

ADMIN retains the existing BANK_TRANSFER API method for compatibility; the simplified UI presents only Nakit/Kart. STAFF cannot select BANK_TRANSFER or forge another employee. STAFF must not read complete employee records just to fill a dropdown.

## Planned additional endpoints

- GET `/login` and GET `/api/auth/csrf`: public login form/pre-login token, no operational data.
- POST `/api/auth/login`: public but CSRF-protected, throttled; verify stored role against chosen entry path.
- GET `/api/auth/me`: authenticated minimal identity and effective capabilities; never password hash.
- POST `/api/auth/logout`: authenticated + CSRF, revoke account sessions and clear cookie.
- GET `/api/employee-options`: ADMIN sees eligible active receivers/order staff with IDs/display names/job only; STAFF receives only their linked active employee for receiver selection.
- GET `/api/payments/<id>/attribution`: ADMIN can inspect authenticated actor and receiver; STAFF only minimal receiver information needed for the selected bill. Legacy entries explicitly show unverified account attribution.

Account creation/reset/deactivation initially uses an audited local interactive administrator CLI, not public registration. Employee records and login accounts are separate; adding an employee does not silently create an account or a password. Any later account-management API must be explicitly ADMIN-only, CSRF-protected and added to the allowlist.

## Screen routing

Anonymous root redirects to login. ADMIN root redirects to Dashboard; STAFF root redirects to Tables. ADMIN: Dashboard, Reports, Menu, Employees, Tables, Reservations, Orders, Payments; customer management is secondary. STAFF: Tables, Orders, Reservations, Payments only. Existing customer route is ADMIN-only; existing menu/employee/report/dashboard routes reject STAFF even when manually entered. Read-only menu choices remain embedded inside the STAFF order page. Protect Flask page routes independently of menu visibility.
