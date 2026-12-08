# Akıllı PDF Aktarım (taslak)

Cariler → Akıllı PDF Aktarım. PDF’nin metni cihazda okunur; dosya yapay zekâ hizmetine veya Firebase’e gönderilmez. İlk taslak metin seçilebilir, şifresiz bakiye tablolarını destekler. En fazla 5 MB, 30 sayfa, 100 cari.

Örnek başlıklar: **Cari Adı | Borç | Alacak | Para Birimi** veya **Cari Adı | Bakiye (TL) | Yön** (B / A). Her sayfada başlık aranır. USD, EUR ve TL desteklenir. Borç pozitif, alacak negatif açılış bakiyesine eşlenir (cari bize borçluysa pozitif). İşaretli net bakiye de kabul edilir. Belirsiz yön, uyuşmayan para birimi, tekrar, toplam satırı ve tanınmayan sayfa içeriği aktarılmaz.

Önizlemede kayıtlar tek tek seçilebilir. Onaylanmadan hiçbir kayıt yazılmaz. Sunucudaki mevcut adlar tekrar kontrol edilir, yeni kayıtlar tek işlemde yazılır. Aktarım var olan bir cari kartını yenilemez ve satış, alış veya tahsilat kaydı üretmez; yeni carinin açılış ve güncel bakiyesini oluşturur.

Taranmış PDF/OCR ve gerçek kullanıcı belge biçimleri henüz doğrulanmadı. Yayım için anonim bir gerçek biçimle ek test önerilir.
