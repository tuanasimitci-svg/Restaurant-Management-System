# Pending manual browser acceptance

All tests below are **NOT EXECUTED in the browser by the agent**. A saved browser permission setting blocked the local application even after conversational approval. No alternate browser, indirect automation or policy workaround was used. HTTP checks do not certify browser rendering. Screenshots were not captured.

Open `http://127.0.0.1:5000/` manually while Flask and MariaDB are running. First perform read-only viewing and open/cancel forms. Do not edit or delete existing sample records.

| Screen | Manual checks |
|---|---|
| Dashboard | Cards/charts load from API; numbers readable; loading/empty/error messages sensible |
| Customers | Search, list columns, add/edit dialog labels; cancel without saving |
| Tables | Capacity/status cards, reservation details, readable status labels |
| Reservations | Customer/table selection, dates, party size, edit/cancel dialogs |
| Menu | Categories, price/availability, add/edit dialog and delete confirmation |
| Orders | Table selection, item controls, details/status and trigger-derived total |
| Payments | Order balance, method selection, payment history and error text |
| Employees | Details, management forms and referenced-deletion explanation |
| Sales Reports | Date filtering, real daily revenue/product charts and empty range |

Repeat at desktop 1440x900, tablet 768x1024 and mobile 390x844 (and actual devices if available). Check horizontal overflow, sidebar opening/closing, table scrolling, dialog fit, touch targets, chart labels and text contrast. Use Tab/Shift+Tab/Enter/Escape: focus must remain visible, dialogs should be usable and closing should restore focus. Check native labels and error association. Loading and network-error UI must be tested deliberately in the browser, not inferred from source.

## Controlled write scenarios: only owned temporary data

These are pending manual acceptance scenarios, not instructions to modify current sample rows. Arrange a fixture session first and record every new ID with a unique test marker. Existing employee/table references may be read, but must not be edited. Do not alter existing table capacities or menu prices. The API does not offer arbitrary deletion of terminal orders/payments; agree exact owned-fixture cleanup before creating those records. Never use a database reset as cleanup.

1. Add a temporary customer and menu item, edit only those records, verify success notification and resulting API list. Record their IDs.
2. Create a future booking for the temporary customer and an active table. Try a overlapping booking: expect a readable conflict message and no duplicate booking. Try party size above that table's capacity: expect rejection. Edit/cancel only the test booking.
3. Create an order owned by the test customer. Add the temporary menu item, change quantity, remove/reinsert it and verify totals against actual API details after each change. Bill the test order using supported status transitions.
4. Try payment above remaining balance, then a valid test payment: readable rejection first, correct remaining balance/history after success. Do not pay an existing sample order.
5. Double-click a save button; verify duplicate-submission guard. Try malformed/empty fields and a network interruption; verify recoverable error messages and controls.
6. Clean only approved owned IDs in dependency order using the established fixture procedure; confirm the original 58-row content fingerprint is unchanged. Record successful, expected-negative and failed cases separately.

If appropriate, save nine screenshots under `docs/screenshots/`, after excluding credentials and private information. No screenshots are currently claimed. Attach actual viewport, steps, result and remaining defects to `docs/VALIDATION.md` when these tests are completed.
