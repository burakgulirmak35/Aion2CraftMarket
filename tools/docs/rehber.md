# Aion2 Craft Market

Aion 2 için craft ağacı ve market fiyat takip uygulaması (Windows, Electron).

## Kurulum
1. `Aion2CraftMarket-win64.zip` dosyasını bir klasöre çıkar.
2. `Aion2 Craft Market-win32-x64\Aion2 Craft Market.exe` dosyasını çalıştır.
   İmzasız olduğu için Windows SmartScreen uyarı verebilir: "Ek bilgi" > "Yine de çalıştır".

## Kullanım
- **Arama (sol üst):** Resmi Aion 2 item sözlüğünde arar. Adlar ve ikonlar buradan gelir.
- **Item'a tıkla:** Item kök olarak açılır. Yanından her yapım yöntemine bir ok çıkar.
  Her yöntemden de malzemelerine oklar gider ve okun üzerinde adet yazar (×2 gibi).
- **Malzemedeki "+" düğmesi:** O malzemenin kendi yapım yöntemlerini açar. Ağaç istediğin kadar derinleşir.
- **Kartların altı:** Seçili server'daki en ucuz market fiyatı, üretim maliyeti ve "En ucuz yol" (satın al / üret) görünür.
  En ucuz yöntem yeşil okla işaretlenir.
- **Çift tıklama:** Bir malzemeyi kök yapar.
- **Sağ panel:** Elle fiyat girme, yapım yöntemi ekleme ve düzenleme, elde etme yolları (drop, NPC, toplama, görev, sandık).
- **Bölge / Server:** Üst çubuktan seçilir. Elle girilen fiyatlar her server için ayrı tutulur.
- **İçe/Dışa aktar:** Tarifleri ve elde etme yollarını JSON olarak paylaşabilirsin.

## Veri kaynakları
- Item adı, ikon, grade, kategori: NCSoft resmi sözlüğü (`api-goats.plaync.com`, ikonlar `assets.playnccdn.com`).
- Fiyatları yenile seçili Server ve ilgili World ilanlarını birlikte Questlog üzerinden günceller. Elle girilen tutarlar önceliklidir.


- Tarifler: Resmi bir tarif API'si yok. v0.2 ile Global client'taki 705 tarifli item ve 1.097 item'ın elde etme yolları
  aion2hub.com sayfalarından derlenip uygulamaya gömüldü (`data/seed.json`). Kendi eklediğin tarifler korunur.
  Veriler: `%APPDATA%\aion2-craft-market\aion2-data.json`.
- Bütün itemler: Uygulama ilk açılışta resmi sözlükten ~12.700 item'ı (ad, ikon, grade) indirir. Ayarlar'dan yeniden indirilebilir.
- Varsayılan server: EU Bakarma (Elyos).

## Geliştirme
```
npm install
npm start        # geliştirme modunda çalıştır
npm test         # maliyet motoru testleri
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
