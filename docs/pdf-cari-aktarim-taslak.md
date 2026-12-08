# Akıllı PDF Aktarım (taslak)

Cariler → Akıllı PDF Aktarım. PDF cihazda okunur; dosya, müşteri adları ve tutarlar yapay zekâ hizmetine gönderilmez. İlk taslak metin seçilebilir, şifresiz bakiye tablolarını destekler. En fazla 25 MB, 100 sayfa ve 5.000 okunabilir cari.

Örnek başlıklar: **Cari Adı | Borç | Alacak | Para Birimi** veya **Cari Adı | Bakiye (TL) | Yön** (B / A). Her sayfada başlık aranır. USD, EUR ve TL desteklenir. Borç pozitif, alacak negatif açılış bakiyesine eşlenir (cari bize borçluysa pozitif). İşaretli net bakiye de kabul edilir. Belirsiz yön, uyuşmayan para birimi, tekrar, toplam satırı ve tanınmayan sayfa içeriği aktarılmaz.

Önizlemede kayıtlar tek tek seçilebilir. Onaylanmadan hiçbir kayıt yazılmaz. Sunucudaki mevcut adlar tekrar kontrol edilir, yeni kayıtlar güvenli gruplarda yazılır; bir kesintiden sonra tekrar denendiğinde aynı kartlar çoğaltılmaz. Aktarım var olan bir cari kartını yenilemez ve satış, alış veya tahsilat kaydı üretmez; yeni carinin açılış ve güncel bakiyesini oluşturur.

Taranmış PDF/OCR ve gerçek kullanıcı belge biçimleri henüz doğrulanmadı. Yayım için anonim bir gerçek biçimle ek test önerilir.

**Bakiyeler Listesi uyumluluğu:** Başlıkta Cari Kodu, Adı Soyadı/Ticari Unvanı, KPB Bakiyesi ve Döviz Bakiyesi olduğunda aynı carinin ikinci satırındaki para birimiyle eşleştirilir. TL karşılıkları çifte kaydedilmez. Açıkça işaretlenmiş döviz sütunu kendi para birimiyle alınır; farklı iki tutarın para birimi belirsizse kayıt atlanır.

Tanınmayan tablolar için, varsa Ayarlar’daki Google Gemini anahtarıyla yalnızca izin listesindeki sütun başlıklarından eşleştirme önerisi alınır. Gemini müşteri adını, tutarı veya yönü tahmin etmez; öneri bilinen sütun anlamlarıyla doğrulanmazsa kullanılmaz. Bilinen raporlarda API çağrısı yapılmaz.

**Uzun raporlar:** Tek dosyada sayfa ilerlemesi ve gruplu yazma ilerlemesi gösterilir. Okunan ve incelenecek satırlar ayrı, sayfalı listelerde gösterilir. Eksik okunan dosyalarda kısmi aktarım ayrıca onaylanır. İndirilebilir sorun özetinde cari adı, kodu, dosya adı ve bakiye bulunmaz.

TL/TRY/Türk Lirası, USD/ABD Doları/Dolar ve EUR/Euro/Avro yazımları ayrılır. Açıkça yazılmış Döviz Cinsi alanı orijinal bakiyeyi belirleyebilir. Çelişen para biriminde kayıt atlanır; TL karşılığına dönüştürme ve otomatik kur hesabı yapılmaz. Seçilen cari sayısı önizlemede üç para birimi için ayrı ayrı gösterilir.

**Elle düzeltme:** Okunan veya incelenecek bir satırda Düzelt düğmesi adı, tutarı, yönü ve para birimini yalnızca önizlemede değiştirir. Onaya kadar hiçbir cari yazılmaz.
