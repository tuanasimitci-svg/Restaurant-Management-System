# Turkish role-based interface plan

Status: approval draft; no template, CSS or JavaScript changes made.

## Shared layout and login

One application, shared components and role-aware server shell. `/login` presents two clear selection cards: **Yönetici Girişi** and **Garson / Kasiyer Girişi**, followed by **Kullanıcı adı**, **Şifre**, **Giriş Yap**. Selection only chooses the expected role; it does not grant permissions. Generic failure text: **Kullanıcı adı, şifre veya giriş türü geçersiz.** No displayed demo credentials or public sign-up.

Small cream/brown sidebar, restrained orange primary actions, readable type, clear status labels. Top bar: page title, authenticated display name and role, **Çıkış Yap**. Remove decorative slogans and redundant charts. All user-facing strings, accessibility names, empty/loading/error messages and confirmations are Turkish; technical docs and code identifiers remain English. Reuse safe DOM construction, native dialogs, busy guards and exact decimal money handling. Prices use tr-TR display without changing numeric API/DECIMAL values or Istanbul time rules.

## ADMIN navigation and dashboard

Primary menu: **Genel Bakış**, **Satış Raporları**, **Menü Yönetimi**, **Çalışanlar**, **Masalar**, **Rezervasyonlar**, **Siparişler**, **Ödemeler**. Customer actions are inside reservation forms and an ADMIN-only secondary customer link, not a ninth primary menu.

Dashboard contains exactly the requested six facts: **Günlük Ciro**, **Toplam Sipariş**, **Günlük Ödeme Tutarı**, **Aktif Masa**, **Rezervasyon Sayısı**, **En Çok Satılan Ürünler**. Define labels precisely: daily revenue = CLOSED order totals by closed_at today; total orders = all order statuses with a clear scope; daily collected payments = sum Payments.amount by paid_at today (can differ from daily revenue); active tables = is_active; reservations = today's starts_at; top products = closed orders for the selected day. Read existing report APIs and authenticated collections; no invented statistics. If efficient daily payment reporting requires a later ADMIN-only aggregate endpoint, review it separately rather than exposing reports to STAFF. At most one useful report chart, plus a short product list.

Menu: category filter, product cards/list, **Ürün Ekle**, **Düzenle**, **Satışa Aç / Satıştan Kaldır**. Name, category and price edits are ADMIN-only. Preserve FK errors for historical product deletion; promote deactivation.

Employees: **Çalışan Ekle**, active switch, job dropdown **Yönetici / Garson / Kasiyer / Aşçı**, details and payment receipt history using existing employee links plus new authenticated-actor attribution. Explain job versus login role. Account provisioning stays a separate secure local process at first; no misleading create-password button.

## STAFF navigation

Exactly **Masalar**, **Siparişler**, **Rezervasyonlar**, **Ödemeler**. Open directly on Masalar. No dashboard/revenue/menu-management/employee controls, graphs or admin URLs. Display authenticated staff identity; role enforcement remains backend-controlled. Both waiter/cashier jobs use these operations under the proposed service eligibility adjustment.

### Tables and order flow

Selectable table cards show **Masa 1**, capacity and **Boş / Dolu / Rezerve / Kullanım Dışı** with text as well as color. Occupancy comes from OPEN/BILLED orders and seated bookings. Future reservations are shown as upcoming details, not permanent present occupancy; date/time availability is advisory and write transactions recheck it.

1. Select a free active table; occupied cards open the existing bill rather than silently creating another order.
2. Select category, then an available menu product card. Names are never typed; price is read-only.
3. Use labelled **− / +** quantity steppers (1–999) with keyboard-accessible numeric input.
4. Review a small basket and **Siparişi Kaydet**; the API/trigger result is the authoritative total. Adding/removing/changing lines always refreshes order details.
5. **Hesabı Hazırla** bills a nonempty OPEN order; **Siparişi İptal Et** is available only where permitted and still checked server-side. Paid/terminal states show an explanation instead of a nonfunctional control.

STAFF order employee selection is fixed to the signed-in employee; ADMIN may choose an eligible active employee. Preserve takeaway as an optional existing ADMIN/operational selector without forcing a table for TAKEAWAY. STAFF does not need to type IDs or receipt references.

### Reservations

Short form sequence: **Müşteri Seç** (searchable selection or **Yeni Müşteri** nested form), **Tarih**, **Başlangıç Saati**, **Bitiş Saati**, **Kişi Sayısı**, then eligible table cards. End time remains explicit because the backend requires an interval; do not assume an undocumented duration. Filter tables by active status/capacity and call availability for the chosen interval. Disable stale selections when time/party changes. Still handle API conflicts from another simultaneous booking: **Bu masa seçilen saatlerde rezerve. Başka bir masa veya saat seçin.** No client-only overlap enforcement.

### Payments

Select table or OPEN/BILLED order; show **Toplam**, **Ödenen**, **Kalan**. OPEN orders need the existing **Hesabı Hazırla** transition before payment; never bypass BILLED requirement. Radio choices **Nakit / Kart**; amount defaults to remaining balance, optional partial-payment amount with exact decimal checks. Generate the existing unique payment_reference internally per attempt, retaining it for an explicitly retried uncertain request; no manual receipt-ID text box.

**Ödemeyi Alan Çalışan** comes from the authenticated employee-options endpoint: STAFF sees their own active identity selected and cannot change it; ADMIN gets active eligible employee choices. Neither trusts a typed name nor a client-only disabled control. Server rejects forged IDs. **Ödemeyi Tamamla** is busy-guarded and refreshes balance/history after a confirmed response. Show **Ödeme tutarı kalan borcu aşamaz.** for excess payment. History shows receiver names and, for ADMIN, authenticated actor versus on-behalf receiver; old entries identify missing historical account audit honestly.

## Acceptance and accessibility

Desktop/tablet/mobile layouts should keep staff actions within a short path, collapse the sidebar and scroll wide history tables without clipping forms. Labels, visible focus, dialog focus return, status text, Enter/Escape handling and screen-reader announcements are mandatory. Network failures do not silently retry mutations or report success. No dummy buttons, artificial data or local-only records.

After implementation test both actual role navigation and direct API/URL bypass. Browser acceptance is currently unavailable under the saved tool setting; retain an owner-executable manual checklist if access remains blocked. Wireframes in this document are plans, not screenshots or passed frontend tests.
