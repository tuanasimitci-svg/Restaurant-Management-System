# Restaurant Management System

Flask REST API, Türkçe HTML/CSS/Vanilla JavaScript arayüzü ve MariaDB veritabanı.
Güncel kurulum yolu: **[Ekip kurulum rehberi](docs/TEAM_SETUP.md)**. Yeni ve mevcut
veritabanı işlemleri bu rehberde ayrıdır. `git pull` migration uygulamaz.

## Kurulum ve çalıştırma

1. Kendi bilgisayarınızda Python sanal ortamını oluşturup
   `backend/requirements.txt` bağımlılıklarını yükleyin.
2. MariaDB hedefini doğrulayın. Yeni kurulumda yalnız boş hedefe temel şema;
   mevcut kurulumda özel yedek ve salt okunur şema kontrolleriyle ilerleyin.
3. 001 ve 002 migration durumlarını inceleyin; yalnız eksik, onaylanan DDL'yi
   uygulayın. Temel MariaDB şeması `image_path` içerir: 003'ü körlemesine çalıştırmayın.
4. `backend/.env.example` üzerinden yalnız size ait, Git dışında tutulan
   `backend/.env` hazırlayın; kısıtlı DB hesabı ve özel SECRET_KEY kullanın.
5. İnteraktif yönetim aracıyla ilk ADMIN'i oluşturun; STAFF için aktif
   WAITER/CASHIER çalışan bağlantısını sağlayın.
6. Windows: `.venv/Scripts/python.exe backend/run.py`;
   Linux/macOS: `.venv/bin/python backend/run.py`. Yerel varsayılan giriş:
   `http://127.0.0.1:5000/login`.

Kesin komutlar, önkoşullar, izinler ve kontrol listesi için
[TEAM_SETUP.md](docs/TEAM_SETUP.md) kullanın. Apache gerekmez. Flask geliştirme
sunucusu genel ağa açılmamalıdır. Node.js yalnız çevrimdışı frontend testleri için
kullanılır; arayüzde npm kurulumu veya build adımı yoktur.

## Masa ve rezervasyon yönetimi

- ADMIN/STAFF aynı okunabilir, mobil uyumlu masa kartlarını kullanır; kapasite,
  durum, kullanım dışı görünüm ve mevcut sipariş eylemleri korunur.
- Rezervasyon tarihi iki ekranda ortak `state.reservationDate` ile paylaşılır.
  Backend günle kesişen aralıkları sayfalamadan önce filtreler; temizleme,
  rezervasyon listesini filtresiz duruma döndürür.
- Masalar ekranında tarih yoksa İstanbul bugünü kullanılır. CONFIRMED/SEATED
  rezervasyonlar yeşil **Rezerve** etiketi üretir; pasif masalar gri kalır.
  Bu günlük gösterge anlık doluluk veya bütün gün kapalı olma anlamına gelmez.
- Masa kartından mevcut rezervasyon formu açılır; masa/tarih hazır gelir ve
  değiştirilebilir. Yalnız açma/iptal kayıt oluşturmaz; çift gönderim engellenir.
- Yalnız ADMIN yeni masa oluşturabilir. STAFF'ın doğrudan POST isteği de reddedilir.
- Mevcut müşteri veya yeni müşteriyle rezervasyon desteklenir; yeni müşteri ve
  rezervasyon tek transaction'da commit edilir, hatada birlikte rollback olur.
- Gezinme, tarih değişimi, başka masa seçimi veya iptal eski form açılışını
  geçersiz kılar. Gecikmiş yanıt daha yeni formu veya buton durumunu değiştiremez.

Ayrıntılar: [API](API_DOCUMENTATION.md), [masa oluşturma](docs/TABLE_CREATION.md),
[rezervasyon müşterileri](docs/RESERVATION_CUSTOMERS.md).

## Şema ve doğrulama sınırı

`database/schema_mariadb.sql`: ilk kurulum için 9 temel tablo, 11 FK, 3 view,
7 trigger; `Menu_Items.image_path` dahil. Migration 001 iki tablo ve üç FK ekler;
002 hesap parola-değiştirme durumunu ekler. Beklenen nihai yapı **11 tablo,
14 FK, 3 view, 7 trigger**. Sayımlar tek başına doğru tanım kanıtı değildir.
Temel şema/seed mevcut veritabanına yeniden uygulanmaz.

MariaDB 10.4.32 referans sürümdür. `database/schema.sql` ayrı MySQL 8 tasarım
kaynağıdır; farklı veritabanı adı kullanır. MySQL/macOS çalışma uyumluluğu bu
belgeyle onaylanmış değildir; MariaDB başka işletim sisteminde de kullanılabilir.

Çevrimdışı regresyon komutları (aktif sanal ortamla, proje kökünde):

```sh
python -B -m unittest discover -s tests/unit
node --test tests/frontend/*.test.mjs
```

Gerçek veritabanına yazan entegrasyon testleri kurulum komutu değildir; ayrı,
onaylı izole ortam gerektirir. Otomatik sahte bağlantı/DOM testleri gerçek MariaDB
kilitlerini veya tarayıcı görselliğini doğrulamaz. Güncel yeniden oluşturulan
özellikler için gerçek tarayıcı/MariaDB kabulü ayrıca yapılmalıdır.

## Diğer proje kaynakları

- [Gereksinimler](PROJECT_REQUIREMENTS.md), [veritabanı tasarımı](DATABASE_DESIGN.md),
  [ilişkisel şema](docs/RELATIONAL_SCHEMA.md), [ER diyagramı](docs/diagrams/ER_DIAGRAM.md).
- [Transaction sözleşmeleri](docs/TRANSACTIONS.md),
  [hesap yönetimi](docs/ACCOUNT_MANAGEMENT.md), [rol politikası](docs/ROLE_AUTH_GUIDE.md).
- [Tarihsel kurulum](DATABASE_SETUP.md), [SQL kataloğu](docs/SQL_QUERY_CATALOG.md),
  [geçmiş doğrulama kayıtları](docs/VALIDATION.md),
  [manuel kabul listesi](docs/MANUAL_FRONTEND_TESTS.md), [katkı kuralları](CONTRIBUTING.md).

Eski belgelerdeki aşama/yerel sunucu bilgileri tarihsel kayıttır; güncel ekip
kurulumunda TEAM_SETUP önceliklidir. Şifre, token, gerçek `.env`, yüklenen görseller
ve SQL yedekleri Git'e eklenmez. SQL yedeği görsel dosyalarını içermez; özel
`backend/app/static/uploads/menu/` yedeğiyle birlikte korunmalıdır.
