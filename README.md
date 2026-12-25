# Aion2 Craft Market

**Craft ağacı · Pazar fiyatları · Kâr hesabı**　 [Kurulum ve kullanım](tools/docs/rehber.md)

[![Superior Life Potion üretim ağacı ve fiyat karşılaştırması](tools/docs/craft.png)](tools/docs/craft.png)

| Kategoriler | Arama |
| :---: | :---: |
| [![Kategoriler](tools/docs/categories.png)](tools/docs/categories.png) | [![Arama](tools/docs/search.png)](tools/docs/search.png) |

| Malzeme fiyatları | Al-Sat Fırsatları |
| :---: | :---: |
| [![Malzeme fiyatları](tools/docs/materials.png)](tools/docs/materials.png) | [![Al-Sat Fırsatları](tools/docs/trades.png)](tools/docs/trades.png) |

| Kâr Sıralaması | Maliyet dökümü |
| :---: | :---: |
| [![Kâr Sıralaması](tools/docs/profit.png)](tools/docs/profit.png) | [![Maliyet dökümü](tools/docs/profit-detail.png)](tools/docs/profit-detail.png) |

| Öner bana | Otomatik öneriler |
| :---: | :---: |
| [![Öner bana](tools/docs/top.png)](tools/docs/top.png) | [![Otomatik öneriler](tools/docs/suggestions.png)](tools/docs/suggestions.png) |

## Questlog · Bakarma

[![Çevrimiçi tarifler ve net satış tutarları](tools/docs/questlog.png)](tools/docs/questlog.png)

| Yöntem ekle | Malzeme seç |
| :---: | :---: |
| [![Yöntem ekle](tools/docs/method-add.png)](tools/docs/method-add.png) | [![Malzeme seç](tools/docs/picker.png)](tools/docs/picker.png) |

| Yöntemi düzenle | Elde etme yolu ekle |
| :---: | :---: |
| [![Yöntemi düzenle](tools/docs/method-edit.png)](tools/docs/method-edit.png) | [![Elde etme yolu ekle](tools/docs/source.png)](tools/docs/source.png) |

| Ayarlar | Dil seç |
| :---: | :---: |
| [![Ayarlar](tools/docs/settings.png)](tools/docs/settings.png) | [![Dil seç](tools/docs/language.png)](tools/docs/language.png) |

| Form uyarısı | Oyun verisi önizlemesi |
| :---: | :---: |
| [![Form uyarısı](tools/docs/notification.png)](tools/docs/notification.png) | [![Oyun verisi önizlemesi](tools/docs/loading.png)](tools/docs/loading.png) |

*Burak Gülırmak tarafından yapıldı.*

## Windows otomatik güncelleme

0.9.8 ile birlikte kurulu x64 uygulama her açılışta GitHub Releases üzerindeki son kararlı sürümü kontrol eder. İlk geçişte 0.9.8 kurulumunu bir kez çalıştırın. Geliştirme kopyası ve özel klasördeki test kurulumları kendini güncellemez.

1. Sürümü package.json ve package-lock.json içinde artırın. Örneğin `npm version 0.9.9 --no-git-tag-version` kullanabilirsiniz.
2. `npm run pack:win` çalıştırın. installer klasöründe `./build.ps1` ve `./verify.ps1` çalıştırın.
3. İlgili commit için GitHub'da örneğin `v0.9.9` etiketli taslak Release oluşturun. `Aion2CraftMarket-Setup-0.9.9-x64.exe` dosyasını adı değişmeden yükleyin. Sürümü kararlı ve en son sürüm olarak yayımlayın.

Uygulama GitHub'ın dosya boyutunu ve SHA-256 özetini doğrular. Doğrulama geçerse sessiz kurulum başlar ve uygulama yeniden açılır. İndirme veya doğrulama hatasında mevcut sürüm açık kalır. Yayın yetkisi olan kişiler istemcilere kod dağıtabildiğinden depo erişimini koruyun.

## 0.13.1 · Tek public repo

- Kod reposu public. Kurulum dosyaları ve otomatik güncelleme artık doğrudan **burakgulirmak35/Aion2CraftMarket** release'lerinden gelir. 0.13.1 eski Releases reposuna da konur ki eski kurulumlar yeni adrese geçsin.

## 0.12.2 · Odyle önerileri

- Üstteki "💎 Odyle önerileri" düğmesi: Odyle, Fine, Pure ve Radiant Odyle sırayla, her birinin alış fiyatı, morph ile neler yapıldığı, malzemeyi almak yerine Odyle ile yapmanın kazancı ve satılsaydı kâr/zarar. Odyle ile yapılanlar bağlı olduğu için almaktan kazanca göre sıralanır.

## 0.12.1 · Bütün morph yolları

- Morph yolları artık Questlog item veritabanından geliyor: 3 yerine 63 yol (Odyle ile kütük, maden, taş, bitki; Fine/Pure/Radiant malzemeden alt seviyeye). Yenilemek için: `node tools/build-morph.js`. Elle eklenen yollar (`source` alanı olanlar) korunur.

## 0.11.6 · İsimsiz itemler

- Resmi Aion 2 sözlüğünde olmayan ama markette satılan itemler (yeni Wrathful artwork'ler, Sealed kanatlar) artık "Ürün #..." yerine isim ve ikonla görünür. İsim ve ikon Questlog item veritabanından alınır; ikonu olmayan artwork'ler temel artwork'ün ikonunu kullanır.

## 0.11.2 · Güncellemeler ayrı repodan

- (0.13.1 ile değişti) Kurulum dosyaları ayrı Aion2CraftMarket-Releases reposundaydı.

## 0.11.1 · Karşılama kartı

- Uygulama açılırken Burak Gülırmak'tan bir merhaba kartı çıkar ("Thank you!" düğmesine basmadan uygulama başlamaz).

## 0.11.0 · Planlama araçları

- **Alışveriş listesi (🛒):** Craft edeceğin ürünleri ve adetlerini ekle. Bütün malzemeler, adetler, nereden alınacağı (Server, World, NPC) ve toplam maliyet tek listede çıkar. Daha ucuzsa alt malzemeler de craft edilir ve craft sırası gösterilir. Aldıklarını işaretle, istersen kâr takibine alış olarak yaz.
- **Toplu craft:** Ürün detayında adet gir (örn. 10). Maliyet, vergi sonrası satış ve kâr o adede göre hesaplanır. Gereken adet ilan sayısından fazlaysa fazlası 7 günlük medyan fiyattan tahmin edilir ve uyarı çıkar.
- **Fiyat alarmı (🔔):** "Targena Local 3.000 altına düşerse" gibi alarm kur. Fiyatlar her yenilendiğinde kontrol edilir; tetiklenince ekranda kart ve Windows bildirimi çıkar.
- **Fiyat geçmişi:** Ürün detayında 24 saat, 7 gün ve 30 günlük Local ve World fiyat grafiği, en ucuz saat önerisi. Aşırı uç ilanlar (yanlış fiyat, olası RMT) istatistiklere katılmaz.
- **Kâr takibi (📒):** Alım ve satımlarını kaydet. Bugün, bu hafta ve toplam kâr ile günlük ve haftalık tablo gösterilir. Satışlarda Local %10, World %20 vergi düşülür.
- **Odyle düğmesi:** Son 7 günün en düşük, en yüksek, ortanca fiyatı ve şu anki fiyat. Fiyat son 7 günün en ucuz %10'una girince "Odyle almalısın, şu an çok ucuz" kartı ve bildirimi çıkar.
- Server ile World arası al-sat listesi zaten **Al-Sat Fırsatları** panelinde.

## 0.10.2 · Craft ağacında zoom

- Ctrl + fare tekerleği imlecin olduğu yere yakınlaştırır/uzaklaştırır (%30 – %200). Ctrl + / Ctrl − / Ctrl 0 klavyeden de çalışır.
- Sağ alttaki çubukta −, %100 (sıfırla), + ve ⤢ (ağacı ekrana sığdır) düğmeleri var. Seçilen zoom kaydedilir.

## 0.10.0 · Morph ve olası RMT
- **Morph önerisi:** Craft ağacında morph yolları itemin sağında oklarla açılır (0.10.1), detay panelinde özet kart çıkar: "Doğrudan Targena al" ya da
  "Fresh Targena al ve Morph yap". Adet başı fiyatlar karşılaştırılır (1 Fresh Targena → 3 Targena gibi), fiyat eksikse de kart görünür.
  Morph yolları maliyet hesabına, "En ucuz yol"a ve Kâr Sıralaması'ndaki en ucuz üretim yoluna dahildir.
  Yeni yollar `data/morph.json` dosyasına eklenir.
- **Olası RMT uyarısı:** En fazla 2 ilanı olan ve beklenen fiyatın (7 günlük ortalama, diğer pazar, son 24 saat, üretim maliyeti)
  en az 3 katına listelenen itemlerde "⚠ Olası RMT" işareti çıkar. Bu fiyatlar öneri popup'ına alınmaz.
