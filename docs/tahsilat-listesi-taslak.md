# Tahsilat Listesi: inceleme taslağı

- Telefon menüsünden ve masaüstü Gösterge Paneli'nden Tahsilat Listesi'ni açın.
- Gecikenler en eski sözden başlar. Bugün ayrı gösterilir. Bu hafta, bugünden sonraki günleri pazar sonuna kadar kapsar.
- Söz verilen tutarı, sözden kalan tutarı ve cari bakiyeyi ayrı görün. Toplamlar para birimine göre ayrılır. Cari tutar gizleme tercihi burada da geçerlidir.
- **Cariyi aç** ilgili karta gider. **Tahsilat gir** mevcut tahsilat formunu müşteri ve kalan söz tutarıyla açar. Tahsilat, kaydetmeden önce onaylanır.
- Bir söz birden fazla tahsilatla tamamlanabilir. 5.000 TL'lik söze 2.000 TL alındığında 3.000 TL kalır. Söz tamamlanınca bekleyen listeden çıkar. Normal cari işlemler sözle otomatik eşleştirilmez.
- Var olan sözler ve önceden elle eşleştirilmiş tahsilatlar okunur. Sözün tarihi veya tutarı düzenlendiğinde bu taslağın kaydettiği bağlantılar korunur. Yeni, bağımsız bir söz için eski takibi kapatıp yeni söz açın.
- Sözle eşleştirmeli kayıt bağlantı ister. Söz, form açıkken başka cihazda değişmişse eski bilgiyle kayıt yapılmaz. Para birimleri farklıysa hızlı tahsilat yerine mevcut cari ekranı kullanılır.
- Bu sürüm taslaktır. Canlıya alınmaz, sürüm numarası artırılmaz ve Firestore kuralları değiştirilmez.

## Yerel sınama

```sh
npm install --ignore-scripts
npm run build
./node_modules/.bin/esbuild tests/collectionList.test.ts --bundle --platform=node --format=cjs --outfile=/tmp/storm-collections-test.cjs
node --test /tmp/storm-collections-test.cjs
```

Ayrı Firebase test ortamında örnek bir carinin tahsilat formu, kısmi ödeme, kapanma, düzenleme, silme ve eski formdan kayıt engeli sınandı. Gerçek müşteri verisi kullanılmadı.
