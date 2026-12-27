# <img src="build/icon.png" width="40" align="top"> Aion2 Craft Market

**Craft ağacı · Pazar fiyatları · Kâr hesabı** · Aion 2 için Windows uygulaması

**[⬇ Son sürümü indir](https://github.com/burakgulirmak35/Aion2CraftMarket/releases/latest)** · Sayfadaki `Aion2CraftMarket-Setup-…-x64.exe` dosyasını indirip kur. Sonraki güncellemeler otomatik gelir. Windows "bilinmeyen uygulama" uyarısı verirse "Ek bilgi" > "Yine de çalıştır".

[![Splendent True Dragon Lord Guard craft ağacı, yanma dahil maliyet](tools/docs/craft.png)](tools/docs/craft.png)

## Neler yapar?

- **Craft ağacı:** Bir item seçince yapım yöntemleri ve malzemeleri oklarla açılır. Her kartta Server ve World fiyatı, üretim maliyeti ve en ucuz yol (satın al, üret ya da Morph) görünür. "En iyi yolu göster" sadece en ucuz yolu, "Bütün yolu göster" bütün yöntemleri gösterir. Ctrl + tekerlek ile yakınlaştırılır.
- **GearCraft ve ItemCraft:** Üst çubuktaki iki düğme. GearCraft silah, zırh, guard ve aksesuar craftlarını, ItemCraft malzeme, iksir, yemek ve diğer craftları açar. Kategoriler ikonlarıyla gelir, kategoriye basınca itemler listelenir; istersen adını yazıp doğrudan seçersin.
- **Yanma hesabı:** Ekipman craftları yanabilir ve yanınca bütün malzemeler gider. Varsayılan %20 başarı (4 kez yanar, 5. denemede tutar), yani maliyet 5 denemenin toplamıdır. Oran Ayarlar'dan değişir. Malzeme ve tüketim craftlarında yanma hesaplanmaz.
- **Morph:** Odyle'dan ve büyük malzemeden küçüğe bütün Substance Morph yolları (Questlog item veritabanından) maliyet hesabına girer. "Fresh Targena al ve Morph yap" gibi öneriler ağaçta ve detay panelinde görünür. Çıktı adetleri de hesaba katılır (1 Ruby → 3 Ruby Powder gibi).
- **MustTrade:** Local'den alıp World'de satınca vergi sonrası kâr eden itemler, büyük ikonlu kartlarda. Getirisi %20 veya daha fazla olanlar yıldızlı; kategori, sıralama, adet ve arama var. World'de o an ilanı olmayanlar son 7 günün fiyatıyla işaretli gelir. Karta basınca son 24 saatin fiyatları ve 1 haftalık grafik açılır; craft edilebilen itemlerde oradaki "🌳 Nasıl craftlanır" düğmesi craft ağacını açar.
- **MustBuy:** Bütün itemler haftalık fiyatına göre en uygundan en pahalıya, büyük ikonlu kartlarda. Haftalık fiyatın %10 altındakiler yıldızlı. Ekipman bir kutucukla gösterilir ya da gizlenir.
- **MustCraft:** Craft edip satınca kâr eden bütün itemler, en kârlıdan (vergi sonrası, ekipmanda yanma dahil). Maliyetinin %20'si veya daha fazlası kadar kâr edenler yıldızlı. Ekipman bir kutucukla gösterilir; iteme basınca 1 haftalık grafik, Ağaç düğmesiyle craft ağacı açılır.
- **Kâr Sıralaması:** Bütün craftların maliyet ve kâr tablosu.
- **Otomatik öneriler:** Otomatik yenilemede Al-Sat ve Craft için yan yana iki öneri kartı (5'er item) çıkar; – ile sağ altta küçük bir düğmeye küçülür. World'de o an ilanı olmayan itemler son 7 günün World fiyatıyla, işaretli olarak önerilir.
- **Gathering:** Toplanan malzemelerin Local ve World fiyatları. Bir malzemeye basınca onu elde etmenin bütün yolları (doğrudan al, Odyle'dan ya da büyük malzemeden çevir) ucuzdan pahalıya sıralanır.
- **Odyle önerileri:** Odyle türlerinin fiyatı, morph ile neler yapıldığı ve malzemeyi almak yerine Odyle ile yapmanın kazancı.
- **Seçtiklerim:** Kartlardaki yıldızla takibe alınan itemler; fiyat ucuzlayınca uyarı gelir. İstersen oyun açıkken ekranın sağ altında küçük bir kartta görünür (oyun Pencereli ya da Kenarlıksız pencere modunda olmalı; uygulama oyuna dokunmaz).
- **Statlar:** Main Stats ekranındaki 6 ana statın ve 10 tanrı statının ne verdiği.
- **Olası RMT uyarısı:** Fiyatı 10.000.000 Kinah'ın üstünde olan, en fazla 2 ilanı bulunan ve o pazardaki haftalık ortalamasından en az %50 pahalı listelenen itemler işaretlenir ve önerilere, yıldızlara ve bildirimlere alınmaz.
- **Craft hedefi:** Bir itemi hedef yapınca gereken malzemeler ve toplam maliyet takip edilir.
- **Ay maskotu:** Uygulamanın ikonu olan ay sol üstte yaşar: açılıştan birkaç saniye sonra ve sonra 10–20 saniyede bir göz kırpar, yan bakar, kaş kaldırır, başını eğer ya da iç çeker. Boşta kalınca uyuklar, tıklayınca döner, fiyatlar yenilenince zıplar. Ayarlar'dan kapatılabilir. MustBuy, MustCraft ve MustTrade düğmelerinin kenarı parlar.
- **Sistem tepsisi:** Pencerenin çarpısı uygulamayı kapatmaz, sağ alttaki tepsiye ay simgesi olarak indirir; fiyatlar ve oyun içi panel çalışmaya devam eder. Simgeye tıklayınca pencere geri gelir, sağ tıklayıp Çıkış deyince uygulama kapanır.
- **Tahmini satış süresi:** MustBuy, MustCraft ve MustTrade kartlarının en altında mavi yazıyla (örneğin "⏱ Tahmini satış: ~3 saat"). Questlog son 7 günün her saati için o pazardaki ilan sayısını kaydeder; uygulama ilan sayısının her düşüşünü ve en ucuz fiyatın yükselmesini "bir ilan gitti" sayar ve kaç saatte bir ilan gittiğini hesaplar. En ucuz fiyattan koyduğun 1 adetin sıradaki alıcıya gideceği varsayılır. Oyun gerçekleşen satışları yayınlamadığı için iptal veya süresi dolan ilanlar da sayılır, yani gerçek süre biraz daha uzun olabilir. 48 saatten az veri varsa "veri yetersiz" yazar.
- **Fırsat bildirimi:** Fiyatlar her yenilendiğinde (uygulama tepsideyken de) yeni yıldızlı bir MustBuy, MustCraft veya MustTrade çıktıysa Windows bildirimi gelir. Alt sınır Ayarlar'da (varsayılan %30): MustCraft ve MustTrade için kâr yüzdesi, MustBuy için haftalık fiyatın ne kadar altında olduğu. Bildirime tıklayınca ilgili liste açılır.
- Arayüz Türkçe ve İngilizce. Fiyatlar her server için ayrı tutulur. Local fiyatlar elle girilebilir, World fiyatları her zaman Questlog'dan gelir.

| GearCraft | Guard listesi |
| :---: | :---: |
| [![GearCraft kategorileri](tools/docs/gearcraft.png)](tools/docs/gearcraft.png) | [![Guard listesi](tools/docs/gearcraft-list.png)](tools/docs/gearcraft-list.png) |

| ItemCraft | Morph ve seçtiklerim |
| :---: | :---: |
| [![ItemCraft kategorileri](tools/docs/itemcraft.png)](tools/docs/itemcraft.png) | [![Targena morph yolları ve seçtiklerim](tools/docs/watch.png)](tools/docs/watch.png) |

| MustTrade | 1 haftalık grafik |
| :---: | :---: |
| [![MustTrade](tools/docs/trades.png)](tools/docs/trades.png) | [![1 haftalık grafik](tools/docs/trade-chart.png)](tools/docs/trade-chart.png) |

| MustBuy | MustCraft |
| :---: | :---: |
| [![MustBuy](tools/docs/mustbuy.png)](tools/docs/mustbuy.png) | [![MustCraft](tools/docs/mustcraft.png)](tools/docs/mustcraft.png) |

| Gathering | En ucuz elde etme yolu |
| :---: | :---: |
| [![Gathering](tools/docs/gathering.png)](tools/docs/gathering.png) | [![En ucuz elde etme yolu](tools/docs/acquisition.png)](tools/docs/acquisition.png) |

| Odyle önerileri | Statlar |
| :---: | :---: |
| [![Odyle önerileri](tools/docs/odyle.png)](tools/docs/odyle.png) | [![Statlar](tools/docs/stats.png)](tools/docs/stats.png) |

| Otomatik öneriler |
| :---: |
| [![Al-Sat ve Craft önerileri](tools/docs/suggestions.png)](tools/docs/suggestions.png) |

## Veri kaynakları

- **Fiyatlar:** Local ve World ilanları [Questlog](https://questlog.gg/aion-2)'dan alınır (Refresh düğmesi). Oyun gerçekleşen satışları yayınlamadığı için geçmiş fiyatlar en ucuz ilan fiyatlarıdır.
- **Item adı, ikon, kategori:** NCSoft'un resmi Aion 2 sözlüğü. Sözlükte olmayan itemlerin adı ve ikonu Questlog item veritabanından gelir.
- **Tarifler:** aion2hub.com'dan derlenip uygulamaya gömüldü (`data/seed.json`). Morph yolları `data/morph.json` dosyasında.
- **Stat açıklamaları:** aion2data.com ve lum.gg.
- **Kullanıcı verisi:** `%APPDATA%\Aion2 Craft Market\aion2-data.json`. İçe/Dışa aktar ile tarifler paylaşılabilir.

Daha fazla ayrıntı: [Kurulum ve kullanım rehberi](tools/docs/rehber.md)

## Geliştirme

```
npm install
npm start                                                   # geliştirme modunda çalıştır
npm run pack:win                                            # Windows paketi
node test/cost.test.js                                      # birim testleri: test/*.test.js
node_modules/electron/dist/electron.exe test/smoke-tools.js # Electron smoke testleri: test/smoke-*.js
node tools/build-morph.js                                   # morph yollarını Questlog'dan yenile
```

## Sürüm yayınlama ve otomatik güncelleme

Kurulu uygulama her açılışta bu reponun Releases sayfasındaki son kararlı sürümü kontrol eder.

1. Sürümü `package.json` ve `package-lock.json` içinde artır (örn. `npm version 0.13.8 --no-git-tag-version`).
2. `npm run pack:win` çalıştır, sonra `installer` klasöründe `./build.ps1` ve `./verify.ps1`.
3. Bu repoda `v0.13.8` etiketli bir Release aç, `Aion2CraftMarket-Setup-0.13.8-x64.exe` dosyasını adı değişmeden yükle ve en son sürüm olarak yayımla.

Uygulama dosya boyutunu ve SHA-256 özetini doğrular. Doğrulama geçerse sessiz kurulum başlar ve uygulama yeniden açılır. Hata olursa mevcut sürüm açık kalır. 0.13.0 ve öncesi güncellemeleri eski Aion2CraftMarket-Releases reposundan alıyordu; 0.13.1'den beri bu repo kullanılıyor.

## Son sürümler

- **0.13.17:** Olası RMT uyarısı sadece 10M üstü ve haftalık ortalamadan en az %50 pahalı itemlerde.
- **0.13.16:** Kartların altında tahmini satış süresi; yeni yıldızlı fırsatlarda Windows bildirimi (alt sınır ayarlanabilir).
- **0.13.15:** Çarpı uygulamayı kapatmak yerine sağ alttaki sistem tepsisine indirir; tepsideki aydan açılır, sağ tık Çıkış ile kapanır.
- **0.13.14:** Fiyat grafiği penceresinde craft edilebilen itemler için "🌳 Nasıl craftlanır" düğmesi.
- **0.13.13:** Al-Sat Fırsatları artık MustTrade kartları; maskot daha sık ve Windows animasyon ayarından bağımsız oynuyor; kısayollar ay ikonunu ayrı dosyadan alıyor.
- **0.13.12:** Üst çubukta ay maskotu: ara sıra göz kırpar, yan bakar, kaş kaldırır, boşta uyuklar.
- **0.13.11:** MustBuy ve MustCraft büyük ikonlu kartlar; öneri kartları küçültülebiliyor.
- **0.13.10:** Yeni ay ikonu; World fiyatları sadece Questlog'dan (elle giriş kaldırıldı).
- **0.13.9:** Öner bana yerine MustCraft; MustBuy ve MustCraft düğmeleri parlıyor.
- **0.13.8:** MustBuy, Odyle ile yapılabilen malzemeleri göstermez.
- **0.13.7:** MustBuy'da "Ekipmanı göster" kutucuğu.
- **0.13.6:** GearCraft ve ItemCraft düğmeleri; sol panel kaldırıldı, Craft hedefi üst çubukta.
- **0.13.5:** Ekipman craftlarında yanma hesabı (varsayılan %20 başarı).
- **0.13.4:** MustBuy'da fiyatlar ortalı, iteme basınca 1 haftalık grafik.
- **0.13.3:** Oyun açıkken sağ altta seçtiklerim, Statlar düğmesi, World ilanı olmayan itemlerin önerilmesi.
- **0.13.2:** Al-Sat penceresinde 1 haftalık grafik.
- **0.13.1:** Kod, kurulum ve güncellemeler tek public repoda.
- **0.13.0:** Tek Refresh düğmesi (sadece Questlog), en ucuz elde etme yolu, MustBuy, yan yana öneri kartları.
- **0.12.9 – 0.13.0:** Alışveriş listesi, fiyat alarmları, kâr takibi ve Aion2.exchange kaynağı kaldırıldı.

*Burak Gülırmak tarafından yapıldı.*
