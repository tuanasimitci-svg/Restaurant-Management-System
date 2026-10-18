# Mevcut veya yeni müşteriyle rezervasyon

ADMIN ve STAFF aynı rezervasyon oluşturma formunda iki müşteri yönteminden birini
seçebilir. Masa kartından açılışta mevcut masa ve tarih aktarımı korunur. Düzenleme
formu mevcut müşteriyi kullanmaya devam eder; PATCH ile yeni müşteri oluşturulmaz.

## Arayüz

- **Mevcut müşteriyi seç:** Müşteri seçimi zorunludur; yeni müşteri alanları gizli ve
  devre dışıdır. Yalnız `customer_id` gönderilir.
- **Yeni müşteri oluştur:** Yalnız ad, soyad ve telefon gösterilir; ad ve soyad
  zorunlu, telefon isteğe bağlıdır. Rezervasyon oluşturma/düzenleme formunda
  e-posta alanı bulunmaz ve yeni müşteri payload'ına e-posta eklenmez.
  Mevcut müşteri seçimi gizlenir/devre dışı kalır. Yalnız `new_customer` gönderilir.
- Mod değiştirmek tek başına kayıt oluşturmaz. Diğer modun girilmiş değerleri
  gönderilen payload'a eklenmez. Boş isteğe bağlı alanlar null'a çevrilir.
- Masa, kişi sayısı, başlangıç/bitiş tarihi ve saatleri korunur. Mevcut uygunluk
  sorguları yalnız danışma amaçlıdır; backend kontrollerinin yerine geçmez.
- Vazgeç kayıt göndermez. Kaydet sürerken ortak form yardımcısı çift gönderimi
  engeller. Hata halinde mesaj formda kalır ve kontroller tekrar açılır.
- Başarıda mevcut ekran yeniden yüklenir. Müşteri listeleri açıldıklarında yeniden
  API'den okunur; eski formdaki müşteri listesi kalıcı bir cache olarak kullanılmaz.

## İstek sözleşmesi

`POST /api/reservations`, geçerli oturum ve `X-CSRF-Token` gerektirir. Müşteri
seçeneklerinden tam olarak biri bulunmalıdır; ikisi birlikte veya ikisi de yoksa
422 döner. `customer_id` pozitif tamsayı olmalıdır. `new_customer` bir JSON nesnesidir:

| Alan | Kural |
| --- | --- |
| `first_name` | Zorunlu, kırpıldıktan sonra boş olmayan metin, en fazla 80 karakter |
| `last_name` | Zorunlu, kırpıldıktan sonra boş olmayan metin, en fazla 80 karakter |
| `phone` | İsteğe bağlı; null veya boş olmayan metin, en fazla 25 karakter |
| `email` | İsteğe bağlı; null veya geçerli adres, en fazla 254 karakter |

Bu tablo API sözleşmesidir. Rezervasyon arayüzü `email` göndermez; backend mevcut
varsayılanıyla NULL saklar. Ayrı müşteri yönetimi ekranının e-posta alanı ve
`Customers.email` sütunu korunur.

Bilinmeyen alanlar reddedilir. Müşteri seçeneği dışındaki ortak alanlar:
`table_id`, `starts_at`, `ends_at`, `party_size`; isteğe bağlı `notes`.
Zamanlar offsetsiz, tam saniyeli Europe/Istanbul yerel DATETIME anlamındadır.
Örnekler ve hata sözleşmesi için [API belgesine](../API_DOCUMENTATION.md) bakın.

## Tek transaction

Mevcut dekoratör transaction'ı açar; oturum/yetki kontrolü ve route doğrulaması
INSERT'lerden önce aynı istek içinde tamamlanır. Servis sırası:

1. Yeni müşteri seçilmişse Customers INSERT; mevcut müşteri yönteminde atlanır.
2. Hedef Restaurant_Tables satırını SELECT ... FOR UPDATE ile kilitleme.
3. Bitiş > başlangıç, aktif masa, kapasite, müşteri ve zaman çakışması kontrolü.
4. Reservations INSERT ve oluşan rezervasyon kaydını okuma.
5. Dekoratörde tek commit; herhangi bir hata halinde tam rollback.

CONFIRMED/SEATED aralıkları çakışmayı engeller, CANCELLED engellemez. Zaman
aralıkları yarı açıktır; birinin bittiği anda başlayan diğeri çakışmaz. Yeni müşteri
INSERT edilmiş olsa bile kapasite/pasif masa/çakışma/sonraki hata müşteri ve
rezervasyonu birlikte geri alır. AUTO_INCREMENT boşlukları rollback sonrası normaldir.

Mevcut en fazla üç denemelik 1205/1213 transaction retry davranışı değiştirilmedi.
Retry tüm transaction'ı yeniden çalıştırır; yarım müşteri kaydı korunmaz. Bu,
ağ yanıtı kaybolduktan sonraki bağımsız HTTP tekrarları için idempotency garantisi
değildir. Tamamlanması belirsiz isteği otomatik tekrar göndermeyin; önce listeyi
kontrol edin. UNIQUE e-posta çakışması 409'dur; müşteri otomatik eşleştirilmez.

## Yetki ve doğrulama sınırı

ADMIN/STAFF politikaları, CSRF, oturum kontrolleri ve hata sözleşmesi korunur.
Bu özellik şema/migration veya veritabanı izni değişikliği yapmaz. Çalışma hesabının
mevcut kimlik doğrulama ve listeleme izinlerine ek olarak Customers/Reservations
INSERT ile masa/müşteri/rezervasyon kontrollerinin gerekli SELECT izinlerine sahip
olması gerekir. Gerçek hesap/host doğrulaması ve eksik izinlerin değerlendirilmesi
ayrı, yetkili bir kurulum işlemidir; global yetki verilmez.

Unit testleri sahte SQL bağlantılarıyla transaction sırasını, rollback'i ve sınırlı
retry'ı; frontend testleri sentetik DOM/fetch ile müşteri modlarını ve çift gönderimi
kontrol eder. Gerçek MariaDB kilitleri, eşzamanlı istekler, gerçek izinler ve gerçek
tarayıcı davranışı bu testlerle doğrulanmış sayılmaz. Bunlar ayrıca onaylanmış izole
ortamda test edilmelidir. İş verileri veya gerçek yedekler test fixture'ı değildir.

## Ortak tarih ve asenkron form açılışı

Masa/rezervasyon ekranları aynı `state.reservationDate` değerini kullanır. Tarih
seçilmemişse masa kartından açılan form Europe/Istanbul bugünüyle hazırlanır;
masa, tarih ve saatler sonradan değiştirilebilir. Rezervasyon listesindeki filtreyi
temizlemek tarih parametresini kaldırır. Günlük yeşil Rezerve etiketi yalnız
CONFIRMED/SEATED kayıtlarına dayanır ve bütün gün doluluk anlamına gelmez.

`reserveTable()` açılış kimliği, ekran, tarih ve render sürümünü kaydeder. Gezinme,
tarih değiştirme/temizleme, başka masa seçimi veya açık iptal/Escape eski açılışı
geçersiz kılar. Aynı masaya çift tıklama yeni açılış başlatmaz; daha yeni masa
seçimi eski isteğin yerini alır. Eski yanıt/hata/finally yeni formu veya butonunu
etkilemez. Başarısızlık/iptal sonrasında tekrar açılabilir. İptal mantıksaldır:
başlamış GET istekleri tamamlanabilir, sonuçları form açamaz; iptal veri yazmaz.
Mevcut rezervasyon düzenleme ve çift gönderim korumaları devam eder.

[TEAM_SETUP](TEAM_SETUP.md) özel ayarlar, hesap/host izinleri ve koşullu migration
kontrollerinin güncel kaynağıdır. Yeni müşteri işlemi ayrı POST /customers değil,
tek POST /reservations kullanır; bu atomiklik ağ tekrarı için idempotency değildir.
Çok sayfalı OFFSET okumaları ortak snapshot sağlamaz. Nihai uygunluğu masa kilidi
altındaki servis belirler; arayüz göstergesine güvenerek backend atlanamaz.
