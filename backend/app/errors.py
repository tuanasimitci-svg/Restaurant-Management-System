import pymysql
from flask import jsonify
from werkzeug.exceptions import HTTPException


class APIError(Exception):
    def __init__(self, message, status=422, code="validation_error"):
        self.message, self.status, self.code = message, status, code


def register_errors(app):
    @app.errorhandler(APIError)
    def business_error(error):
        translations = {
            "Reservation overlaps an active booking": "Bu masa seçilen saatlerde rezerve. Başka bir masa veya saat seçin.",
            "Party size exceeds table capacity": "Kişi sayısı masa kapasitesini aşıyor.",
            "Payment exceeds the outstanding balance": "Ödeme tutarı kalan borcu aşamaz.",
            "Table already has a live order": "Bu masanın açık bir siparişi var.",
            "Table already has a seated reservation": "Bu masada bir rezervasyon oturuyor.",
            "Table is inactive": "Bu masa kullanım dışı.",
            "Only OPEN orders accept item changes": "Yalnızca açık siparişlerin ürünleri değiştirilebilir.",
            "Only OPEN orders can be billed": "Yalnızca açık siparişler ödeme için hazırlanabilir.",
            "Billing requires items and a reconciled total": "Hesap için ürün ekleyin; toplam tutar doğrulanmalı.",
            "Terminal orders cannot be cancelled": "Tamamlanmış veya iptal edilmiş sipariş değiştirilemez.",
            "Paid orders require a refund workflow; cancellation is prohibited": "Ödeme alınmış sipariş iptal edilemez. İade işlemi bu sistemde desteklenmiyor.",
            "Payments require a BILLED order": "Ödeme almadan önce hesabı hazırlayın.",
            "Payment reference was used with a different payload": "Ödeme referansı farklı bir işlemde kullanılmış.",
            "Only confirmed, unfulfilled reservations can be edited or cancelled": "Yalnızca onaylı ve kullanılmamış rezervasyon değiştirilebilir.",
            "Linked reservation must be managed through its order": "Bu rezervasyonu bağlı sipariş üzerinden yönetin.",
            "Active employee with an appropriate role required": "Aktif ve uygun görevde bir çalışan seçin.",
            "Cannot deactivate a table with active commitments": "Aktif sipariş veya rezervasyonu olan masa kapatılamaz.",
            "Cannot reduce capacity below existing commitments": "Masa kapasitesi mevcut rezervasyonun altına düşürülemez.",
            "Reservation must be confirmed and match the order customer/table": "Rezervasyonun müşterisi ve masası siparişle eşleşmeli.",
            "Reservation is already fulfilled": "Rezervasyon zaten kullanılmış.",
            "ends_at must be later than starts_at": "Bitiş saati başlangıçtan sonra olmalı.",
        }
        message = translations.get(error.message)
        if message is None:
            # New security messages are already Turkish; avoid exposing English SQL/field diagnostics.
            message = error.message if any(ch in error.message for ch in "çğıöşüÇĞİÖŞÜ") else (
                "Kayıt bulunamadı." if error.status == 404 else
                "İşlem mevcut kayıtların durumuyla çakışıyor." if error.status == 409 else
                "Form alanlarını kontrol edin." if error.status == 422 else "İşlem gerçekleştirilemedi.")
        return jsonify(error={"code": error.code, "message": message}), error.status

    @app.errorhandler(HTTPException)
    def http_error(error):
        messages = {400: "İstek verisi geçersiz.", 404: "Sayfa veya kayıt bulunamadı.", 405: "Bu işlem desteklenmiyor."}
        return jsonify(error={"code": "http_error", "message": messages.get(error.code, "İstek gerçekleştirilemedi.")}), error.code

    @app.errorhandler(pymysql.MySQLError)
    def database_error(error):
        number = error.args[0] if error.args else 0
        if number in (1062, 1451):
            status, code, message = 409, "conflict", "Duplicate value or referenced historical record"
        elif number in (1452, 1048, 4025, 1644, 1406, 1264):
            status, code, message = 422, "database_constraint", "Database rejected invalid data"
        elif number in (1267, 1270, 1271):
            status, code, message = 500, "database_query_error", "Report query could not be processed"
        elif number in (1205, 1213):
            status, code, message = 503, "transaction_busy", "Transaction busy; retry the complete request"
        else:
            status, code, message = 503, "database_unavailable", "Database operation unavailable"
        # Never log exception payloads: they can contain data or connection credentials.
        app.logger.warning("Database request failed; error code %s", number)
        translated = {"conflict": "Kayıt zaten var veya geçmiş işlemler tarafından kullanılıyor.",
                      "database_constraint": "Veritabanı geçersiz veriyi reddetti.",
                      "transaction_busy": "İşlem yoğun. Biraz sonra yeniden deneyin.",
                      "database_query_error": "Rapor sorgusu işlenemedi. Yöneticiye bildirin.",
                      "database_unavailable": "Veritabanına erişilemiyor."}
        return jsonify(error={"code": code, "message": translated[code]}), status

    @app.errorhandler(Exception)
    def unexpected_error(error):
        app.logger.error("Unexpected request failure: %s", type(error).__name__)
        return jsonify(error={"code": "internal_error", "message": "Beklenmeyen sunucu hatası."}), 500
