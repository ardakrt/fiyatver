# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Site Sahibi / Katalog Editörü (Yönetim Stüdyosu — `/admin`):** Türkiye'deki sıfır binek otomobil, hafif ticari araç ve motosiklet fiyat listelerini, resmi distribütör kampanyalarını, fabrika opsiyonlarını ve veri kalitesini teknik kod/sunucu terimleriyle boğulmadan tek bakışta görmek, denetlemek ve güncellemek isteyen ürün yöneticisi.
- **Araç Alıcıları (Genel Platform):** 42+ markanın güncel anahtar teslim sıfır araç fiyatlarını, resmi kampanyalarını, fiyat değişim geçmişini, 2026 ÖTV/KDV dilimlerini, BDDK taşıt kredisi limitlerini ve sahip olma maliyetini karşılaştıran son kullanıcılar.

## Product Purpose

FiyatVer, Türkiye sıfır araç pazarındaki resmi distribütör fiyat listelerini, kampanya indirimlerini, opsiyonların ÖTV matrah etkisini ve tarihsel zam/indirim hareketlerini tek merkezde toplayan, doğrulayan ve karşılaştırılabilir hale getiren otomotiv fiyat ve analiz platformudur. Yönetim panelinin amacı, bu kataloğu soğuk bir sunucu konsolu gibi değil, zengin detaylı bir otomotiv yayın ve fiyat masası gibi yönetilebilir kılmaktır.

## Positioning

Resmi distribütör verilerini anomali korumalı günlük senkronizasyonla takip eder; yalnızca liste fiyatını değil kampanya farklarını, geçmiş fiyat değişimlerini, fabrika opsiyonlarının 2026 ÖTV dilimi sıçramalarını ve binek/ticari/motosiklet teknik verilerini bir arada sunar.

## Operating Context

- Masaüstü ve mobil web tarayıcılarında hem aydınlık stüdyo hem koyu grafit çalışma ortamında kullanılır.
- Yönetim akışı: güncel zam/indirim hareketlerini ve aktif kampanyaları inceleme, marka/model bazlı fiyat aralıklarını ve eksik görselleri denetleme, satır içi hızlı fiyat düzenleme ve marka bazlı resmi fiyat listesi çekme.

## Capabilities and Constraints

- Next.js App Router, TypeScript, Prisma ve PostgreSQL (RLS aktif, tüm erişim sunucu tarafı Prisma üzerinden) mimarisi üzerinde çalışır.
- Üç ana araç sınıfını destekler: `Binek`, `Ticari` (Hafif Ticari) ve `Motosiklet`.
- Yönetim paneli kimlik doğrulaması `Profile.role === 'admin'` yetkisine ve `fv_session` oturumuna bağlıdır.
- Yönetim arayüzü geliştirici jargonu (`slug`, `ISR`, `ORM`, `RLS`, ham log dosyası yolları) yerine sade, anlaşılır Türkçe editöryel dil ve zengin katalog/piyasa detayı sunmalıdır.

## Brand Commitments

- **İsim:** FiyatVer
- **Dil:** Türkçe (`tr-TR`), para birimi `₺` (`TRY`), tüm sayılarda ve fiyatlarda `tabular-nums`.
- **Görsel Kimlik:** Mimari porselen/taş aydınlık stüdyo (`#f3f2ee` / `#ffffff` / `#141412`) ve sıcak grafit koyu tema (`#111214` / `#181a1e`), tekil zümrüt (`#059669` / `#10b981`) vurgu rengi, keskin `1px` kenarlıklar, cam bulanıklığı veya gökkuşağı ikon karmaşasından arındırılmış net hiyerarşi.

## Evidence on Hand

- Canlı PostgreSQL kataloğu: 42+ aktif marka, binek/hafif ticari/motosiklet modelleri, donanım paketleri, tarihsel fiyat kayıtları, 1.562 fabrika opsiyonu, kullanıcı favorileri, fiyat alarmları ve yönetici işlem kayıtları (`ActivityLog`).
- Marka logoları (`BrandLogo`) ve model stüdyo görselleri (`Model.imageUrl`).

## Product Principles

1. **Teknik Jargon Yerine Editöryel Netlik:** Her ekran geliştiriciye değil, otomotiv platformunun sahibine konuşur; sistem terimleri yerine işlev ve sonuç anlatılır.
2. **Sayı Değil Bağlam Göster:** Kuru toplam sayılar yerine fiyat bantları, son zam/indirim farkları, kampanya oranları, yakıt/gövde dağılımı ve veri eksikleri doğrudan görünür olur.
3. **Tutarlı Mimari Yüzey:** Tüm yönetim ekranları, tablolar ve formlar aynı tipografi, kenarlık, buton ve durum dilini paylaşır.
4. **Tek Tıkla Aksiyon:** Tespit edilen her veri eksiği veya fiyat hareketi, doğrudan ilgili model/paket düzenleme veya marka güncelleme adımına bağlanır.
