# Role-based interface plan

Status: approval draft; no template, CSS or JavaScript changes made.

Note: interface labels in this plan use the application's current English names from the translation catalog (`backend/app/translations.json`). The interface is bilingual; the EN | TR switch shows the Turkish catalog text.

## Shared layout and login

One application, shared components and role-aware server shell. `/login` presents two clear **Account type** choices: **Manager** and **Waiter / Cashier**, followed by **Username**, **Password**, **Sign in**. Selection only chooses the expected role; it does not grant permissions. Generic failure text: **Invalid username, password or account type.** No displayed demo credentials or public sign-up.

Small cream/brown sidebar, restrained orange primary actions, readable type, clear status labels. Top bar: page title, authenticated display name and role, **Sign out**. Remove decorative slogans and redundant charts. All user-facing strings, accessibility names, empty/loading/error messages and confirmations are translated (English and Turkish); technical docs and code identifiers remain English. Reuse safe DOM construction, native dialogs, busy guards and exact decimal money handling. Prices use tr-TR display without changing numeric API/DECIMAL values or Istanbul time rules.

## ADMIN navigation and dashboard

Primary menu: **Overview**, **Sales reports**, **Menu**, **Staff**, **Tables**, **Reservations**, **Orders**, **Payments**. Customer actions are inside reservation forms and an ADMIN-only secondary customer link, not a ninth primary menu.

Dashboard contains exactly the requested six facts: **Daily revenue**, total orders, daily collected payments (**Collected**), active tables, reservation count, and top products (**Top sellers**). Define labels precisely: daily revenue = CLOSED order totals by closed_at today; total orders = all order statuses with a clear scope; daily collected payments = sum Payments.amount by paid_at today (can differ from daily revenue); active tables = is_active; reservations = today's starts_at; top products = closed orders for the selected day. Read existing report APIs and authenticated collections; no invented statistics. If efficient daily payment reporting requires a later ADMIN-only aggregate endpoint, review it separately rather than exposing reports to STAFF. At most one useful report chart, plus a short product list.

Menu: category filter, product cards/list, **Add item**, **Edit**, **Show / Hide** (the **On sale** switch). Name, category and price edits are ADMIN-only. Preserve FK errors for historical product deletion; promote deactivation.

Employees: **Add staff member**, active switch, job dropdown **Manager / Waiter / Cashier / Chef**, details and payment receipt history using existing employee links plus new authenticated-actor attribution. Explain job versus login role. Account provisioning stays a separate secure local process at first; no misleading create-password button.

## STAFF navigation

Exactly **Tables**, **Orders**, **Reservations**, **Payments**. Open directly on Tables. No dashboard/revenue/menu-management/employee controls, graphs or admin URLs. Display authenticated staff identity; role enforcement remains backend-controlled. Both waiter/cashier jobs use these operations under the proposed service eligibility adjustment.

### Tables and order flow

Selectable table cards show **Table 1**, capacity and **Free / Occupied / Reserved / Out of service** with text as well as color. Occupancy comes from OPEN/BILLED orders and seated bookings. Future reservations are shown as upcoming details, not permanent present occupancy; date/time availability is advisory and write transactions recheck it.

1. Select a free active table; occupied cards open the existing bill rather than silently creating another order.
2. Select category, then an available menu product card. Names are never typed; price is read-only.
3. Use labelled **− / +** quantity steppers (1–999) with keyboard-accessible numeric input.
4. Review a small basket and **Create order**; the API/trigger result is the authoritative total. Adding/removing/changing lines always refreshes order details.
5. **Prepare bill** bills a nonempty OPEN order; **Cancel order** is available only where permitted and still checked server-side. Paid/terminal states show an explanation instead of a nonfunctional control.

STAFF order employee selection is fixed to the signed-in employee; ADMIN may choose an eligible active employee. Preserve takeaway as an optional existing ADMIN/operational selector without forcing a table for TAKEAWAY. STAFF does not need to type IDs or receipt references.

### Reservations

Short form sequence: **Existing customer** (searchable selection) or **New customer** (nested form), **Date**, **Start time**, **End time**, **Party size**, then eligible table cards. End time remains explicit because the backend requires an interval; do not assume an undocumented duration. Filter tables by active status/capacity and call availability for the chosen interval. Disable stale selections when time/party changes. Still handle API conflicts from another simultaneous booking: **This table is reserved at that time. Choose another table or time.** No client-only overlap enforcement.

### Payments

Select table or OPEN/BILLED order; show **Total**, **Paid**, **Remaining**. OPEN orders need the existing **Prepare bill** transition before payment; never bypass BILLED requirement. Radio choices **Cash / Card**; amount defaults to remaining balance, optional partial-payment amount with exact decimal checks. Generate the existing unique payment_reference internally per attempt, retaining it for an explicitly retried uncertain request; no manual receipt-ID text box.

**Received by** comes from the authenticated employee-options endpoint: STAFF sees their own active identity selected and cannot change it; ADMIN gets active eligible employee choices. Neither trusts a typed name nor a client-only disabled control. Server rejects forged IDs. **Record payment** is busy-guarded and refreshes balance/history after a confirmed response. Show **The payment cannot exceed the remaining balance.** for excess payment. History shows receiver names and, for ADMIN, authenticated actor versus on-behalf receiver; old entries identify missing historical account audit honestly.

## Acceptance and accessibility

Desktop/tablet/mobile layouts should keep staff actions within a short path, collapse the sidebar and scroll wide history tables without clipping forms. Labels, visible focus, dialog focus return, status text, Enter/Escape handling and screen-reader announcements are mandatory. Network failures do not silently retry mutations or report success. No dummy buttons, artificial data or local-only records.

After implementation test both actual role navigation and direct API/URL bypass. Browser acceptance is currently unavailable under the saved tool setting; retain an owner-executable manual checklist if access remains blocked. Wireframes in this document are plans, not screenshots or passed frontend tests.
