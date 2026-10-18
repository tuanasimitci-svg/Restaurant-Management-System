# Ekip kurulumu ve güvenli güncelleme

Bu rehber mevcut kaynak dosyalarına dayanır; komutlar bu belge hazırlanırken
çalıştırılmamıştır. Veritabanı kurulumu ve hesap oluşturma yazma işlemleridir;
yalnız kendi onaylı hedefinizde uygulayın. Hata veya kısmi migration varsa durun;
reset, yeniden seed, DROP veya hatayı yok sayarak devam etmeyin.

## Araçlar ve ortak Python hazırlığı

MariaDB 10.4.32 referans sürümdür; uygun sunucu ve `mariadb`/`mysql` istemcisi
kurulu olmalıdır. Sunucu kurulumu işletim sistemine bağlıdır; Workbench bir
sunucu değildir. MySQL 8 ayrı doğrulama gerektirir: `database/schema.sql` farklı
`restaurant_management` adını kullanır, uygulama yalnız `restaurant_management_db`
kabul eder. MySQL dosyasını MariaDB kurulum yoluyla karıştırmayın.

Python 3.13 kayıtlı geliştirme sürümüdür; bağımlılıkların desteklediği Python 3
kullanın. Node.js'in yerleşik test runner'ı gerekir (bu ortamda Node 24);
Node uygulamanın çalışması için gerekli değildir. npm/build adımı yoktur.
GitHub'dan doğru ekip branch'ini alın; mevcut yerel değişiklikleri koruyun,
önce `git status` ile inceleyin. Git kod güncellemesi veritabanını güncellemez.

Proje kökünde, yeni sanal ortam için:

```powershell
# Windows PowerShell
py -3 -m venv .venv
.venv/Scripts/python.exe -m pip install -r backend/requirements.txt
if (!(Test-Path backend/.env)) { Copy-Item backend/.env.example backend/.env }
```

```sh
# Linux/macOS
python3 -m venv .venv
.venv/bin/python -m pip install -r backend/requirements.txt
test -e backend/.env || cp backend/.env.example backend/.env
```

Var olan sanal ortamı yeniden oluşturmayın; gerekliyse bağımlılık güncellemesini
ayrı inceleyin. requirements: Flask, PyMySQL, python-dotenv, Pillow (sürümleri
dosyada sabit). İlerideki `python` komutlarını sanal ortamı etkinleştirerek veya
Windows `.venv/Scripts/python.exe`, Unix `.venv/bin/python` ile çalıştırın.

## A — Yeni, boş MariaDB kurulumu

1. Yönetici bağlantısında gerçek host/port, sürüm ve hedefin henüz bulunmadığını
   doğrulayın. Var olan `restaurant_management_db` varsa bu yolu kullanmayın.
2. SQL istemcisinde yalnız `database/schema_mariadb.sql` dosyasını ilk kez
   çalıştırın; istemci DELIMITER komutlarını desteklemelidir. Dosya CREATE DATABASE
   ve USE içerir. İlk hatada durun; DDL bütünü transaction ile geri alınamaz.
3. Temel kontrol: 9 tablo / 11 FK / 3 view / 7 trigger; InnoDB,
   utf8mb4/utf8mb4_unicode_ci. `Menu_Items.image_path` zaten vardır.
4. Aşağıdaki migration kapılarını kullanın: 001 durum/preflight, gerekiyorsa 001;
   ardından 002 durum, gerekiyorsa 002. 003 için sütun eşdeğerliğini inceleyin;
   güncel temel şema eşdeğer hedefi içerdiği için yeniden ADD COLUMN yapılmaz.
5. Son yapı ve kısıtları doğrulayın. `database/seed.sql` zorunlu değildir;
   demo/test kayıtları içerir, hesap içermez. Yalnız ayrı, açıkça onaylı boş demo
   kurulumunda bir kez değerlendirilebilir; gerçek ekip verilerine uygulanmaz.
6. Sınırlı çalışma hesabını ve özel ortam ayarlarını hazırlayın. İlk ADMIN'i
   interaktif araçla oluşturun; çalışanları ve STAFF hesaplarını ADMIN üzerinden
   hazırlayın. Hazır/default giriş bilgisi yoktur.

## B — Mevcut veriyi koruyarak güncelleme

1. Güncelleme öncesi uygulama veritabanı ve yüklenen görsellerin ayrı özel
   yedeklerini koruyun; SQL yedeğinin mümkünse izole geri yüklemesini doğrulayın.
   Mevcut tablo satır sayılarını/içerik özetlerini güvenli yerde kaydedin.
2. Doğru sunucu, port ve veritabanında salt okunur durum/tanım kontrolleri yapın.
   Temel şemayı veya seed'i yeniden içe aktarmayın. Önceki hesapları kopyalamayın.
3. Aşağıdaki sırada yalnız eksik ve onaylı migration'ı değerlendirin. Var olan
   nesne eşdeğer değilse hiçbir DDL uygulamadan incelemeye bırakın.
4. Son tanımları, satırların korunmasını ve toplam denetimini doğrulayın.
   Kod dağıtımı ile DDL ayrı işlemlerdir; `git pull` ve Flask başlatma otomatik
   migration yapmaz. İzin güncellemesi de ayrı yetkili yönetici işlemidir.

## Migration kapıları ve 003 kararı

Dosyalar `database/migrations/` altındadır; aşağıdaki liste toplu çalıştırma
betiği değildir. İstemcide hedefi açıkça `restaurant_management_db` seçin.

| Sıra | Kontrol ve koşullu işlem |
| --- | --- |
| 001 | `001_status.sql`: iki hesap/actor nesnesi yoksa `001_preflight.sql`; ebeveynler InnoDB/BIGINT UNSIGNED ve beklenen temel yapıysa yedek/onay sonrası `001_user_accounts_payment_actors.sql` bir kez; sonra `001_verify.sql` |
| 001 mevcut | İki tablo varsa DDL'yi tekrarlamayın; sütun, FK, UNIQUE ve CHECK tanımlarını karşılaştırın. Kısmi varlıkta durun. |
| 002 | 001 doğrulandıktan sonra `002_status.sql`; sütun ve CHECK yoksa onaylı `002_required_password_change.sql` bir kez; varsa ALTER atlanır ve tam tanım incelenir. |
| 003 | `003_menu_item_image_path_status.sql` yalnız varlık/tip/NULL ön kontrolüdür. Tam eşdeğerlik incelemesi aşağıdadır. |

001 `User_Accounts` ve `Payment_Actors` oluşturur, toplam üç FK ekler. 002
`must_change_password BOOLEAN NOT NULL DEFAULT FALSE` ve
`ck_user_accounts_password_change` CHECK ekler. Nihai User_Accounts 11 sütun,
7 CHECK içerir. Toplam 11 tablo / 14 FK / 3 view / 7 trigger beklenir.

**003'ün tam ileri işlemi:** `Menu_Items` tablosunda `category` sonrasına
`image_path VARCHAR(255) NULL` ekler; satır UPDATE, indeks veya başka kısıt eklemez.
Açık DEFAULT belirtmez; nullable sütunda beklenen etkin varsayılan NULL'dır.
Temel MariaDB şeması aynı tanımı zaten `category` sonrasında içerir; bu sütuna
özel indeks/CHECK/FK tanımlamaz. Sunucudaki tanımı yalnız varlığa göre onaylamayın:

```sql
SELECT DATABASE(), VERSION(), @@port, CURRENT_USER();
SHOW CREATE TABLE Menu_Items;
SELECT COLUMN_TYPE, CHARACTER_MAXIMUM_LENGTH, IS_NULLABLE, COLUMN_DEFAULT,
       CHARACTER_SET_NAME, COLLATION_NAME, ORDINAL_POSITION, EXTRA
FROM information_schema.COLUMNS
WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='Menu_Items' AND COLUMN_NAME='image_path';
SHOW INDEX FROM Menu_Items;
```

Tablo/sütun karakter seti ve kısıtları dahil tanım eşdeğerse **003 atlanır**;
uygulanmış gibi kayıt düşülmez, “temel şemada eşdeğer, DDL atlandı” diye not alınır.
Sütun yoksa yalnız doğru hedef/yedek/onay sonrasında ileri 003 değerlendirilebilir.
Farklı tanım veya belirsizlikte durun. `003_menu_item_image_path_rollback.sql`
sütunu düşürüp referansları kaybettirir; kurulum/güncelleme adımı değildir.

Son kontrolde `SHOW CREATE TABLE` ile Restaurant_Tables, Customers, Reservations
ve iki hesap tablosunu inceleyin. Kimlikler AUTO_INCREMENT; table_number, müşteri
email'i, hesap username/employee_id alanları ilgili UNIQUE kısıtlarını korumalıdır.
FK/CHECK tanımları kaynaklarla karşılaştırılmalıdır. `v_order_total_audit` içinde
`difference <> 0` sonucu boş olmalıdır. Sayımlar tek başına yeterli değildir.

## Özel ortam, hesaplar ve minimum izinler

`backend/.env` yalnız yerelde tutulur. DB_HOST/DB_PORT kendi sunucunuzun açık
hedefidir; DB_NAME tam olarak `restaurant_management_db`. DB_USER/DB_PASSWORD
kendi kısıtlı hesabınız olmalı. Şablondaki root istisnasını ekip varsayılanı
saymayın: kısıtlı hesapla `ALLOW_ROOT_DB=false` kullanın. FLASK_HOST loopback,
FLASK_PORT boş bir yerel port; DB_CONNECT_TIMEOUT/DB_LOCK_TIMEOUT yerel ihtiyaca
göre. OS ortam değişkenleri `.env` değerlerinin önüne geçer; yanlış hedefe işaret
eden eski değişkenleri özel olarak kontrol edin, değerlerini paylaşmayın.

SECRET_KEY makineye özel ve en az 32 karakter olmalıdır. Şablon kopyalandıktan
sonra `python backend/manage.py generate-secret` boş anahtarı özel dosyaya üretir;
mevcut dolu anahtarı korur. Bu komut `.env` yazar; bilinçli ilk kurulum adımıdır.
SESSION_COOKIE_SECURE yalnız loopback HTTP'de false; HTTPS'de true.

Gerçek çalışma hesabıyla `SELECT CURRENT_USER(), USER(), DATABASE(), @@port;`
ve `SHOW GRANTS FOR CURRENT_USER;` sonuçlarını özel olarak inceleyin. CURRENT_USER
kimlik doğrulanan kullanıcı/host eşleşmesidir; yalnız yapılandırmadaki kullanıcı
adına bakmak yeterli değildir. Grant çıktısını/hash/kimlik bilgisini paylaşmayın.

Aşağıdakiler **bu akışların minimum ihtiyaçlarıdır**, bütün uygulamanın eksiksiz
yetki matrisi değildir. Aynı DB hesabı iki HTTP rolüne hizmet eder; HTTP yetkisini
Flask uygular.

| Tablo | Gerekli işlemler ve neden |
| --- | --- |
| Restaurant_Tables | SELECT, INSERT (ADMIN oluşturma), UPDATE (mevcut ADMIN ayarları); DELETE gerekmez |
| Customers | SELECT, INSERT (iki rolün yeni müşteri akışı), UPDATE/DELETE yalnız mevcut ADMIN yönetimi kullanılıyorsa |
| Reservations | SELECT, INSERT, UPDATE (düzenleme/iptal ve sipariş yaşam döngüsü); DELETE gerekmez |
| User_Accounts | SELECT, UPDATE (giriş/oturum/parola), INSERT (ADMIN hesap oluşturma); DELETE gerekmez |
| Employees | SELECT (kimlik/rol); INSERT/UPDATE ve yalnız desteklenen ADMIN silme için DELETE |

Listeleme/doluluk için Orders SELECT; menü için Menu_Items SELECT gerekir.
Sipariş, ödeme, actor ve rapor akışlarının diğer tablo/view izinleri ilgili kaynak
kod ve [transaction rehberi](TRANSACTIONS.md) üzerinden ayrıca çıkarılmalıdır.
Kilitli SELECT ve trigger/view DEFINER izinlerini hedef sunucuda ayrıca doğrulayın;
yalnız listeleme başarısı tüm yazma izinlerinin yeterliliğini kanıtlamaz.
Eksik izin varsa yönetici yalnız doğrulanan tablo ve gerçek hesap/host'a vermelidir;
global yetki, ALL PRIVILEGES, GRANT OPTION veya çalışma hesabına DDL önerilmez.
Bu belge hiçbir GRANT komutunu otomatik uygulamaz.

İlk ADMIN için özel username ve gizli parola istemleriyle:

```sh
python backend/manage.py create-account --role ADMIN
```

12–256 karakter parola gerekir; hash scrypt'tir. ADMIN çalışan bağlantısı olmadan
kurulabilir. Sonra ADMIN çalışan ekranında aktif WAITER/CASHIER oluşturun ve hesap
eyleminden STAFF tanımlayın; geçici parola ilk girişte değiştirilir. Alternatif
CLI: `python backend/manage.py create-account --role STAFF --employee-id <EMPLOYEE_ID>`
(yer tutucuyu gerçek aktif çalışan ID'siyle değiştirin). Çalışan bağlantılı ADMIN
aktif MANAGER gerektirir. Ayrıntılar [ACCOUNT_MANAGEMENT.md](ACCOUNT_MANAGEMENT.md).

## Başlatma ve teslim kontrol listesi

- Doğru kod/branch alındı; yerel değişiklikler ve özel yedekler korundu.
- Yeni/mevcut kurulum yolu seçildi; şema/migration tanımları ve hedef doğrulandı.
- Kendi `.env`, özel secret, DB hesabı/host ve tablo izinleri kontrol edildi.
- `python backend/run.py` başlatıldı; `/login` üzerinden ADMIN/STAFF girişleri ayrı
  oturumlarda denendi. `/api/health` giriş gerektirir; server_version/database
  meta verisini inceleyin, hassas değerleri paylaşmayın.
- STAFF yalnız Masalar/Rezervasyonlar/Siparişler/Ödemeler sayfalarına erişir;
  dashboard, menü yönetimi, çalışanlar, müşteri yönetimi ve raporlar yasaktır.
  Rezervasyonda müşteri okuma/oluşturma ve menü okuma API'leri STAFF'a açıktır.
- Masa kartları, tarih temizleme/gece yarısı kesişimi, yeşil etiket, form masa/tarih
  aktarımı ve eski yanıtın iptali iki rolle kontrol edildi.
- ADMIN masa oluşturma, STAFF 403, müşteri rollback ve eşzamanlılık kontrolleri
  yalnız onaylı izole test verisiyle yapıldı; iş verileri test fixture'ı olmadı.
- Çevrimdışı regresyonlar çalıştırıldı (proje kökü, aktif sanal ortam):

```sh
python -B -m unittest discover -s tests/unit
node --test tests/frontend/*.test.mjs
git diff --check
```

Node glob'u destekleyen kabuk kullanın; kabuk genişletmiyorsa `.test.mjs`
dosyalarını açıkça listeleyin. Testler için Node kuruludur varsayılmaz.
Gerçek entegrasyon suite'leri ayrı izin gerektirir; burada otomatik çalıştırılmaz.
Sahte bağlantı/DOM testleri gerçek tarayıcı, MariaDB kilitleri veya OS kurulumunun
kanıtı değildir. Eski DATABASE_SETUP/migration notlarındaki tarihsel makine
bilgileri güncel sunucu varsayımı değildir; bu rehberin koşullu kapılarını izleyin.
