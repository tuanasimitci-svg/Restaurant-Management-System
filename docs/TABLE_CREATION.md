# ADMIN ile yeni masa oluşturma

Masalar ekranındaki **Yeni Masa Ekle** eylemi yalnız ADMIN'e gösterilir.
Form; masa numarası, kapasite ve aktiflik durumunu alır. Kapasite varsayılanı
4, aktiflik varsayılanı açıktır. Başarıdan sonra mevcut masa ekranı yeniden yüklenir.
Vazgeç işlemi istek göndermez. Kaydet sürerken mevcut ortak form yardımcısı ikinci
gönderimi engeller; hata formda gösterilir ve kontroller tekrar kullanılabilir olur.
STAFF mevcut masa, sipariş ve rezervasyon eylemlerini kullanmaya devam eder.

## API sözleşmesi

`POST /api/tables` oturum ve geçerli `X-CSRF-Token` gerektirir. Yalnız ADMIN
izinlidir; doğrudan STAFF isteği de 403 ile reddedilir.

Örnek JSON (sentetik değerler):

```json
{"table_number": 12, "capacity": 4, "is_active": true}
```

| Alan | Kural |
| --- | --- |
| `table_number` | Zorunlu tamsayı, 1–65535; boolean ve sayısal metin kabul edilmez |
| `capacity` | Zorunlu tamsayı, 1–100 |
| `is_active` | İsteğe bağlı JSON boolean; varsayılan `true` |
| `table_id` | İstekte kabul edilmez; mevcut AUTO_INCREMENT üretir |

Başarı: 201 ve `{"data": {"table_id": ..., "table_number": 12, "capacity": 4,
"is_active": 1}}`. `is_active` cevapta veritabanının sayısal boolean değeri olabilir.
Hatalı/eksik/bilinmeyen alanlar: 422 `validation_error`.
Mükerrer masa numarası: 409 `conflict`, Türkçe kullanıcı mesajı.
Anonim business isteği CSRF kontrolünden önce 401 alır. Oturum varsa CSRF
yok/geçersiz ise 403; STAFF rol reddini test etmek için geçerli CSRF gerekir.

## Transaction ve UNIQUE

Yeni endpoint mevcut transaction dekoratörünü kullanır: yetkilendirme, INSERT,
oluşan kaydı okuma ve commit aynı transaction içindedir. İşlem başarısızsa rollback
çalışır. Başarıya karar vermek için yalnız numara ön sorgusu kullanılmaz;
`uq_restaurant_tables_number` UNIQUE kısıtı hakemdir. INSERT'in 1062 hatası 409'a
çevrilir. Diğer veritabanı hataları mevcut merkezi hata sözleşmesinden geçer.
Rollback sonrasında AUTO_INCREMENT aralıklarında boşluk oluşması mümkündür.

Bu özellik şema değişikliği veya migration gerektirmez. Kullanılan mevcut
`database/schema_mariadb.sql`, `Restaurant_Tables.table_id` için AUTO_INCREMENT ve
`table_number` için UNIQUE içerir. Gerçek kurulumun aynı kısıtlara sahip olduğu
ayrıca doğrulanmalıdır; bu belge migration çalıştırma talimatı değildir.

## Uygulama hesabı izinleri

Bu aşamada hiçbir veritabanı hesabının izni değiştirilmez. Oluşturma akışı için
uygulama hesabında `Restaurant_Tables` üzerinde SELECT ve INSERT gerekir.
Mevcut listeleme ayrıca `Orders` ve `Reservations` üzerinden salt okunur doluluk
bilgisi kullanır; bu mevcut SELECT gereksinimleri korunmalıdır. Oturum doğrulamanın
`User_Accounts`/`Employees` izinleri bu özellikle genişletilmez.

Dağıtımdan önce veritabanı yöneticisi doğru hedefi ve gerçek hesap/host eşleşmesini
kontrol etmelidir. Salt okunur kimlik kontrolü örneği:

```sql
SELECT CURRENT_USER(), USER(), DATABASE(), @@port;
```

Gerekirse hesabın mevcut grant'leri yalnız yetkili kişi tarafından incelenmelidir;
kimlik doğrulama hash'i içerebilecek tam çıktılar paylaşılmamalıdır. Eksik INSERT
izni yalnız doğrulanan uygulama hesabına, ilgili tablo kapsamında yetkili yönetici
tarafından sağlanmalıdır. Global yetki, GRANT OPTION veya root uygulama hesabı
önerilmez. Bu belgede GRANT uygulanmaz ve izin hatasında otomatik yetki verilmez.

## Doğrulama sınırı

`tests/unit/test_table_creation.py` sahte bağlantıyla API, yetki, doğrulama,
UNIQUE hata dönüşümü ve rollback akışını test eder. Frontend testi sentetik DOM ve
fetch kullanır. Bunlar gerçek MariaDB kilit/eşzamanlılık, gerçek hesap izinleri veya
gerçek tarayıcı davranışı için kanıt değildir. Bu kontroller ayrıca onaylanmış,
izole bir test ortamında yapılmalıdır; mevcut iş verilerine test kaydı eklenmemelidir.

## Ekip kurulumu ve regresyon

Güncel [ekip rehberi](TEAM_SETUP.md) yeni ve mevcut kurulumları ayırır.
Bu özellik yeni DDL gerektirmez; temel şemadaki AUTO_INCREMENT ve UNIQUE korunur.
003 menü görseli migration'ı masa oluşturmanın parçası değildir; var olan
image_path sütununa tekrar uygulanmaz. `git pull` izin veya şema güncellemez.

ADMIN/STAFF aynı masa kartlarını kullanır; yalnız ADMIN oluşturma/ayar eylemlerini
görür. Günlük yeşil rezervasyon etiketi anlık doluluktan ayrıdır. Bekleyen masa
rezervasyon formu açılışı sırasında ADMIN yeni masa/ayar formu açarsa eski yanıt
bu formu değiştiremez. Gerçek tarayıcı ve MariaDB kabulü ayrıca gereklidir.
