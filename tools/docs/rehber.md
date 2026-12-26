# Aion2 Craft Market

Aion 2 için craft ağacı ve market fiyat takip uygulaması (Windows, Electron).

## Kurulum
1. [Son sürüm sayfasından](https://github.com/burakgulirmak35/Aion2CraftMarket/releases/latest) `Aion2CraftMarket-Setup-…-x64.exe` dosyasını indir ve çalıştır.
   İmzasız olduğu için Windows SmartScreen uyarı verebilir: "Ek bilgi" > "Yine de çalıştır".
2. Sonraki sürümler uygulama açılırken otomatik kurulur.

## Kullanım
- **GearCraft / ItemCraft (üst çubuk):** Kategoriyi, sonra itemi seç ya da adını yazıp ara. Seçtiğin item kök olarak açılır.
  GearCraft ekipmanları (yanma dahil), ItemCraft diğer craftları açar.
- **Ağaç:** Itemin yanından her yapım yöntemine bir ok çıkar, yöntemden de malzemelerine oklar gider (okun üzerinde adet yazar).
  Malzemedeki "+" düğmesi o malzemenin kendi yöntemlerini açar. Çift tıklama bir malzemeyi kök yapar.
- **Kartların altı:** Seçili server'daki Local ve World fiyatı, üretim maliyeti ve "En ucuz yol" (satın al / üret / Morph).
  Ekipmanlarda "%20 başarı ile · 5 deneme" satırı yanmanın maliyete dahil olduğunu gösterir.
- **Yıldız:** Kartın sağ üstündeki yıldız itemi "Seçtiklerim"e ekler.
- **Sağ panel:** Fiyat geçmişi grafiği, elle fiyat girme, yapım yöntemi ekleme ve düzenleme, elde etme yolları.
- **Bölge / Server:** Üst çubuktan seçilir. Refresh fiyatları Questlog'dan yeniler. Elle girilen fiyatlar her server için ayrı tutulur.
- **Ayarlar (⚙):** Arayüz ve item dili, fiyat önbelleği, otomatik yenileme, ekipman craft başarı oranı.
- **İçe/Dışa aktar:** Tarifleri ve elde etme yollarını JSON olarak paylaşabilirsin.

## Veri kaynakları
- Item adı, ikon, grade, kategori: NCSoft resmi sözlüğü (`api-goats.plaync.com`, ikonlar `assets.playnccdn.com`).
  Sözlükte olmayan itemler için Questlog item veritabanı.
- Fiyatlar: Local ve World ilanları Questlog'dan. Elle girilen tutarlar önceliklidir.
- Tarifler: Resmi bir tarif API'si yok. Tarifler ve elde etme yolları aion2hub.com sayfalarından derlenip uygulamaya gömüldü
  (`data/seed.json`). Morph yolları Questlog'dan (`data/morph.json`). Kendi eklediğin tarifler korunur.
- Veriler: `%APPDATA%\Aion2 Craft Market\aion2-data.json`.
- Varsayılan server: EU Bakarma (Elyos).

## Geliştirme
```
npm install
npm start        # geliştirme modunda çalıştır
npm test         # birim testleri (smoke testleri: test/smoke-*.js, Electron ile)
npm run pack:win # Windows paketi
```

## 0.8.3 · Questlog
Üst çubukta Questlog ile EU Bakarma ilk 50 tarifini getir. Yenile ile yeniden al.
Mavi tarif adları yerel üretim ağacını açar. Ağaçta uygulamanın seçili sunucusu geçerlidir.
Kesinti sonrası satış ve başarı oranına dayalı sonuçlar ayrı tutulur. World fiyatları elle de girilebilir.
Ekran taraması yoktur. Bağlantı kesilirse varsa son başarılı tablo tarihiyle gösterilir.

## 0.8.4 · Server ve World ilanları
Fiyat kaynağı varsayılan olarak Questlog. Sadece elle giriş tercihi korunur.
Malzemeler düğmesi tariflerdeki her malzemenin fiyatını ve hangi pazardan alınacağını gösterir.
İlanlar seçili sunucu, bölge, ırk ve item ID ile eşleşir. Aynı isimli farklı ürünler birleştirilmez.
Fiyatları yenile iki pazarı birlikte günceller. Kaynak verisinin zamanını görmek için fiyatın üzerinde bekle.
Elle girilen tutar ilgili pazarın otomatik fiyatını geçersiz kılar. Boş bırakarak geri al.
Questlog düğmesindeki Bakarma ilk 50 ayrı bir listedir. Yerel maliyet motoru ham ilan fiyatlarını kullanır.

## 0.9.7 · Otomatik öneriler
- **Dil:** Ayarlar bölümündeki "Arayüz dili" ile arayüz Türkçe veya İngilizce olur. Bütün yeni metinler ve hata mesajları iki dilde.
- **Son 24 saat:** Detay panelinde, Kâr Sıralaması'nda ve Al-Sat Fırsatları'nda itemin son 24 saatteki en düşük ve en yüksek
  Local fiyatı görünür. Kaynak Aion2.exchange'in saatlik en ucuz ilan kayıtlarıdır (oyun tamamlanan satışları yayınlamıyor).
- **5 dakikada bir yenileme:** Fiyatlar 5 dakikada bir kendiliğinden yenilenir ve sağ altta 2 al-sat, 2 craft önerisi çıkar.
  7 günlük ortalamasının iki katından pahalı tek tük ilanlar öneriye alınmaz. Ayarlar'dan kapatılabilir.
- **Kâr Sıralaması:** Ad/ID araması, kategori seçimi ve sayfalama eklendi. Silah, zırh ve aksesuarlar dahil bütün craft itemleri listelenir.
- **Kurulum dosyası:** `npm run pack:win`, ardından `installer` klasöründe `build.ps1` ve `verify.ps1`
  (NSIS `installer/nsis` altında beklenir, git'e girmez).
