# Phase 4 Frontend Guide

## Implementation

Flask serves one template for nine routed views. Local CSS and native ES modules implement the dashboard without React, Next.js, chart libraries, CDN fonts or added packages. Refresh/deep links work because Flask serves the same shell for every explicit page path. Same-origin fetch requests use the existing /api namespace; no business record is stored only in the browser. Client navigation uses the History API, real anchors and page-state guards against obsolete loads.

| Screen | URL | Existing API connections |
|---|---|---|
| Overview | / or /dashboard | GET health, orders, reservations, tables, customers, daily-sales, revenue, top-items |
| Customers | /customers | GET list/detail, POST, PATCH, DELETE customers |
| Floor | /tables | GET tables/reservations/customers, PATCH table, GET table availability |
| Reservations | /reservations | GET reservations/customers/tables, POST/PATCH booking, POST cancel |
| Menu collection | /menu | GET list/detail, POST/PATCH/DELETE menu-items |
| Order workspace | /orders | GET orders/detail/customers/tables/employees/menu-items/reservations; POST order/items/bill/cancel, PATCH quantity, DELETE line |
| Payments | /payments | GET orders/detail/employees/payments (including order filter), POST payment |
| Team | /employees | GET list/detail, POST/PATCH/DELETE employees |
| Sales reports | /reports | GET daily-sales/revenue/top-items with date bounds |

All 36 method/path API operations have frontend call sites. Backend route definitions and business services were not altered. Only app-factory registration of a UI blueprint was added; schema/seed files were untouched.

## Data semantics

- Overview uses the current Europe/Istanbul calendar date; orders count all retrieved orders. Revenue uses CLOSED bills for today, not all payments. Current availability excludes inactive/occupied/seated tables and bookings blocking the present time.
- Floor cards show occupied, inactive, reserved (including future commitments), or available. A reserved card is not proof of present occupancy; its booking details and interval availability check make the distinction explicit.
- Collections fetch successive API pages of 500 until exhausted. Local search/category/status filtering uses that complete fetched collection, not the first page. This is suitable for the course dataset; very large production collections would need additional server-side filter/summary APIs.
- Sales charts use actual API aggregates. Overview fills missing dates with zero only for the requested seven-day reporting interval. Reports accept inclusive dates and send an exclusive next-day end timestamp. Chart data also has an accessible text table.
- Order prices/line totals/total/balance are returned by the server. Frontend never writes total_amount or unit_price. Menu price edits do not recalculate historical lines.
- Client money parsing/comparison uses BigInt cents, preserving DECIMAL precision. Number is used only for chart coordinates and counts, never payment amounts sent to the server.
- Only BILLED orders can be selected for payment. Positive amount <= last retrieved balance is checked locally; the backend still checks current state under a lock. Receipt reference is retained if a failed connection leaves commit outcome uncertain. Requests are not automatically retried for mutations.

## UX, safety and access

Cream/brown/orange design includes a sidebar, header, cards, searchable tables, visual floor/menu cards, loading skeletons, empty/error views, inline form errors and dismissible notifications. Mobile/tablet breakpoints are 700/900/1150 px. Table overflow stays in a scroll wrapper. Reduced-motion preferences are respected.

Native dialog forms provide explicit labels, HTML validation, keyboard close/focus behavior, alert errors and a busy submission guard. Busy dialogs cannot be closed during save; payment selectors and submit controls are disabled while pending. A mobile drawer makes hidden navigation inert and the covered main region inert while open. Skip link, aria-current, aria-busy/live statuses and chart-data tables support keyboard/screen-reader use. Actual accessibility and viewport behavior still require browser verification.

All API text enters document.createTextNode, textContent, or form value properties. SVG elements are created via createElementNS with text nodes. No innerHTML, insertAdjacentHTML or document.write is used. No database config/secrets are embedded in HTML/JavaScript. Fetch failures retain drafts where possible and report that mutations may have completed before asking for a retry. Delete/cancel/bill actions require an in-app confirmation dialog; referenced history is protected by the unchanged backend.

## Supported limits

No sign-in/user profile system exists; the header says Local operator/No sign-in configured. No table creation endpoint exists, so floor management changes capacity/active state only. No refunds/payment deletion or terminal order reopening is exposed. Seating occurs through matching reservation/order creation; independent NO_SHOW or arbitrary status changes are unsupported. No fabricated growth percentages, comparisons, customer records or chart figures are shown. These features are not represented by inactive placeholder buttons.

## Actual tests and browser gate

Executed results are in docs/VALIDATION.md and docs/frontend_test_results. Nine page paths plus root serve successfully over actual HTTP. Five delivery/source/contract checks, nine offline JavaScript unit tests, four real HTTP API workflow tests and the existing 23 backend tests passed. Workflow fixtures were newly created and cleaned under the user's previous explicit approval; existing content fingerprints remained unchanged. Unit-test API doubles are confined to the test file and are not application data.

Browser access to 127.0.0.1:5000 was rejected by the browser security policy because permission was declined. No alternate browser or indirect browser control was attempted. HTTP tests do not substitute for a browser form/rendering test. Visual/responsive, keyboard navigation, UI submit clicks and screenshot checks are **not executed** pending browser permission. The frontend implementation is delivered; Phase 4's complete browser acceptance gate remains open.

Once browser access is authorized, verify:

1. Every page loads its actual data with no console errors, at desktop (1440 px), tablet (768 px), mobile (390 px), and keyboard-only navigation.
2. Create/edit/search/delete an unreferenced temporary customer; use a harmless markup-like name to confirm literal rendering.
3. Create a temporary menu item/employee, edit attributes, delete only unreferenced test records; observe a protected-delete error on referenced owned fixtures.
4. Create/update/cancel an isolated booking; submit an overlapping request and an oversized party. Confirm clear errors and unchanged failed-request state.
5. Create an owned order, add/update/remove lines, observe trigger totals, bill and attempt frozen-item edit. Never mutate seeded orders for acceptance tests.
6. Make partial/final fixture payments, try excess amount, inspect payment history and closed state. Preserve receipt reference during network-error retry tests.
7. Check date filters/charts/empty periods, loading/error state, mobile drawer/focus and table overflow. Record actual screenshots/results only after execution.

Any additional fixture lifecycle beyond the already approved owned records, schema reset or seed mutation needs explicit approval. Phase 5 report/presentation work has not started.
