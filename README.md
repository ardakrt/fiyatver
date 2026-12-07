<div align="center">

# FiyatVer

**Türkiye'nin sıfır araç fiyat takip ve piyasa analiz platformu**

42 markanın resmi fiyat listelerini her gün tarar, fiyat geçmişini saklar, kampanyaları ve ÖTV muafiyetini yakalar, 2026 vergi / kredi / toplam sahip olma maliyetini hesaplar.

[![Canlı Site](https://img.shields.io/badge/canlı-fiyatver.ardakaratas.com.tr-10b981?style=for-the-badge)](https://fiyatver.ardakaratas.com.tr)

![Next.js](https://img.shields.io/badge/Next.js-16.5-000?logo=nextdotjs&logoColor=white)
![React](https://img.shields.io/badge/React-19-149eca?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178c6?logo=typescript&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-5-2d3748?logo=prisma&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169e1?logo=postgresql&logoColor=white)
![Python](https://img.shields.io/badge/Python-3.12-3776ab?logo=python&logoColor=white)
![Playwright](https://img.shields.io/badge/Playwright-Scrapling-2ead33?logo=playwright&logoColor=white)
![Oracle Cloud](https://img.shields.io/badge/Oracle_Cloud-self--hosted-f80000?logo=oracle&logoColor=white)

<br/>

<img src="docs/screenshots/home.png" alt="FiyatVer ana sayfa" width="100%"/>

</div>

---

## İçindekiler

- [Ekran Görüntüleri](#ekran-görüntüleri)
- [Özellikler](#özellikler)
- [Mimari](#mimari)
- [Dizin Yapısı](#dizin-yapısı)
- [Yerel Geliştirme](#yerel-geliştirme)
- [Veri Toplama Hattı](#veri-toplama-hattı)
- [Production Kurulumu (Oracle)](#production-kurulumu-oracle)
- [Desteklenen Markalar](#desteklenen-markalar)

---

## Ekran Görüntüleri

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/model.png" alt="Model detay"/><p align="center"><b>Model sayfası</b> — donanımlar, ÖTV muafiyeti, fiyat alarmı</p></td>
    <td width="50%"><img src="docs/screenshots/deals.png" alt="Fırsatlar"/><p align="center"><b>Fırsatlar</b> — resmi kampanyalar ve indirimler</p></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/market.png" alt="Piyasa endeksi"/><p align="center"><b>Piyasa endeksi</b> — yakıt tipi ve bütçe dağılımı</p></td>
    <td><img src="docs/screenshots/tco.png" alt="Maliyet karşılaştırma"/><p align="center"><b>MTV & TCO</b> — elektrikli mi, benzinli mi?</p></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/brands.png" alt="Markalar"/><p align="center"><b>Markalar</b> — 42 marka, binek / hafif ticari</p></td>
    <td><img src="docs/screenshots/changes.png" alt="Fiyat değişimleri"/><p align="center"><b>Fiyat değişimleri</b> — zam ve indirim akışı</p></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/compare.png" alt="Karşılaştır"/><p align="center"><b>Karşılaştır</b> — modelleri yan yana</p></td>
    <td><img src="docs/screenshots/brand.png" alt="Marka sayfası"/><p align="center"><b>Marka fiyat listesi</b></p></td>
  </tr>
</table>

<details>
<summary><b>📱 Mobil görünüm (açık tema)</b></summary>
<br/>
<p align="center">
  <img src="docs/screenshots/mobile-home.png" alt="Mobil ana sayfa" width="260"/>
  &nbsp;&nbsp;
  <img src="docs/screenshots/mobile-model.png" alt="Mobil model" width="260"/>
</p>
</details>

---

## Özellikler

| | |
|---|---|
| 🔄 **Günlük otomatik tarama** | 42 marka günde iki kez (08:30 / 14:30 TRT) paralel taranır; fiyat yalnızca değiştiğinde yeni zaman serisi kaydı oluşur. |
| 🔔 **Fiyat alarmları** | Model bazında hedef fiyat veya genel indirim alarmı; aktarım sırasında düşüş yakalanınca uygulama içi bildirim. |
| 🧾 **2026 ÖTV / KDV motoru** | Matrah ayrıştırması, **%40 yerli katkı şartlı engelli ÖTV muafiyeti** uygunluk kontrolü (`turkey-tax.ts`). |
| 🏦 **BDDK taşıt kredisi** | Tutar/vade limitleri, KKDF + BSMV dahil ödeme planı simülasyonu. |
| ⚡ **Toplam sahip olma maliyeti** | 2026 MTV (elektrikliye %25 avantaj), enerji/yakıt, kasko ve bakım dahil çok yıllık TCO (`turkey-tco.ts`). |
| 📊 **Piyasa endeksi & fırsatlar** | `/piyasa`, `/firsatlar`, `/fiyat-degisimleri`, `/karsilastir`, `/arac-oner` sihirbazı, SEO kategori sayfaları. |
| 🛠️ **Yönetim paneli** | Marka / model / donanım CRUD, kullanıcılar, sistem sağlığı, log görüntüleyici ve SSE tabanlı canlı scraper konsolu (`/admin`). |
| 🖼️ **Stüdyo görselleri** | Araç fotoğrafları arka planı temizlenip 960×540 şeffaf WebP olarak üretilir ve Oracle diskinden nginx ile servis edilir. |

---

## Mimari

```mermaid
flowchart LR
    subgraph Kaynaklar["Resmi distribütör siteleri"]
        S1["HTML / JSON API"]
        S2["XML / PDF fiyat listeleri"]
        S3["Bot korumalı sayfalar"]
    end

    subgraph Oracle["Oracle Cloud sunucusu"]
        T["systemd timer<br/>fiyatver-sync (2x/gün)"]
        P["python_scrapers<br/>run_all.py (42 marka)"]
        J[("data/*.json")]
        I["import-all.ts<br/>tarihsel aktarım + alarmlar"]
        DB[("PostgreSQL 16<br/>podman")]
        W["Next.js 16<br/>fiyatver-web :3001"]
        M["media-server :8001<br/>+ nginx /media"]
        N["nginx + Let's Encrypt"]
    end

    U(("Kullanıcı"))

    T --> P
    S1 & S2 & S3 --> P
    P --> J --> I --> DB
    I -- "revalidate (CRON_SECRET)" --> W
    W <--> DB
    W -- "görsel yükleme" --> M
    N --> W
    N --> M
    U --> N
```

**Teknoloji yığını**

- **Web:** Next.js 16.5 App Router, React 19, TypeScript, Tailwind CSS, Framer Motion, SWR
- **Veri:** PostgreSQL 16 + Prisma 5 (soft-delete eklentisi, `Price` / `OptionPrice` zaman serileri)
- **Kimlik doğrulama:** Kendi oturum sistemi (`Session` tablosu, HttpOnly cookie, `proxy.ts` ile rota koruması, rate-limit)
- **Tarayıcılar:** Python 3.12, Scrapling (Fetcher / StealthyFetcher), Playwright / Patchright, curl_cffi, pdfplumber
- **Altyapı:** Oracle Linux 9, systemd, podman, nginx, Let's Encrypt

---

## Dizin Yapısı

```text
fiyatver/
├── fiyatver-web/                 # Next.js uygulaması
│   ├── prisma/schema.prisma      # Brand, Model, Trim, Price, Option, PriceAlert, Notification, Profile, Session…
│   ├── scripts/
│   │   ├── daily-sync.mjs        # Tarama → aktarım → önbellek yenileme orkestratörü
│   │   ├── import-all.ts         # JSON → PostgreSQL tarihsel aktarım ve alarm motoru
│   │   └── fetch-car-images.mjs  # Model görseli toplayıcı
│   └── src/
│       ├── app/                  # Sayfalar, API uçları, /admin paneli
│       ├── actions/              # Server Actions (auth, favoriler, alarmlar, loglar)
│       ├── components/           # Ortak bileşenler, grafikler, hesaplayıcılar
│       ├── lib/                  # Vergi / kredi / TCO motorları, auth, rate-limit, medya
│       └── proxy.ts              # Rota koruma katmanı
├── python_scrapers/              # 42 marka tarayıcısı + görsel hattı
│   ├── *_scraper.py
│   ├── run_all.py                # ThreadPoolExecutor ile paralel çalıştırıcı
│   ├── utils.py                  # Donanım / motor / yakıt / şanzıman ayrıştırıcı
│   ├── studio_image_pipeline.py  # Şeffaf stüdyo görseli üretimi
│   ├── data/                     # Güncel marka JSON çıktıları
│   └── studio_images/            # İşlenmiş WebP görseller + manifest.json
├── deploy/
│   ├── systemd/                  # fiyatver-web, fiyatver-media, fiyatver-sync (.service/.timer)
│   ├── nginx/                    # HTTPS reverse proxy + medya sunucusu
│   └── media-server/server.py    # İmzalı (X-Media-Secret) görsel yükleme servisi
├── docs/screenshots/             # README görselleri
├── generate_scrapers.py          # Yeni marka için scraper şablonu üretici
├── start-oracle-tunnel.ps1       # Yerel geliştirme için SSH tüneli (5432 + 8000)
└── araclar.md                    # 42 markanın resmi veri kaynakları
```

---

## Yerel Geliştirme

**Gereksinimler:** Node.js 22+, Python 3.12+, Oracle sunucusuna SSH erişimi (`oracle-sunucu` host alias'ı)

```powershell
# 1. Oracle PostgreSQL (5432) ve medya gateway'ini (8000) yerele tünelle
.\start-oracle-tunnel.ps1

# 2. Web uygulaması
cd fiyatver-web
copy .env.example .env      # DATABASE_URL, MEDIA_API_SECRET vb. doldur
npm install
npx prisma generate
npm run dev                 # http://localhost:3001
```

```powershell
# 3. Tarayıcı ortamı
cd python_scrapers
python -m venv .venv
.venv\Scripts\pip install -r requirements.txt
.venv\Scripts\scrapling install   # Playwright tarayıcıları
```

**Ortam değişkenleri (`fiyatver-web/.env`)**

| Değişken | Açıklama |
|---|---|
| `DATABASE_URL` / `DIRECT_URL` | PostgreSQL bağlantısı |
| `ORACLE_MEDIA_INTERNAL_URL` | Medya gateway adresi (`http://127.0.0.1:8000`) |
| `MEDIA_API_SECRET` | Medya yükleme servisi paylaşılan anahtarı |
| `NEXT_PUBLIC_SITE_URL` / `SITE_URL` | Kanonik site adresi |
| `CRON_SECRET` | `/api/internal/revalidate` için bearer token (≥16 karakter) |
| `TRUST_PROXY_IP_HEADERS` | nginx arkasında gerçek istemci IP'si için `true` |

---

## Veri Toplama Hattı

```powershell
# Tüm akış: 42 marka tarama → PostgreSQL aktarımı → ISR önbellek yenileme
cd fiyatver-web
npm run sync:daily

# Adım adım
python ..\python_scrapers\run_all.py          # data/*.json üretir
python ..\python_scrapers\togg_scraper.py     # tek marka testi
npm run import:data                           # aktarım + kaybolan paketleri pasife alma
```

- Her scraper 240 sn zaman aşımıyla izole süreçte çalışır; tek markanın hatası diğerlerini durdurmaz.
- Aktarım, fiyat **yalnızca değiştiğinde** yeni `Price` satırı ekler ve alarm koşullarını değerlendirir.
- `--reconcile-stale`, sağlıklı (≥%70 kapsama) taramalarda listeden kalkan donanımları pasife alır.
- Panelden: `/admin/scraper` sayfası tüm süreci canlı log akışıyla (SSE) başlatır.

Yeni marka şablonu:

```powershell
python generate_scrapers.py --brand yeni_marka --url "https://ornek.com.tr/fiyat-listesi"
```

---

## Production Kurulumu (Oracle)

| Bileşen | Konum / Servis |
|---|---|
| Web uygulaması | `/opt/fiyatver/web` → `fiyatver-web.service` (`127.0.0.1:3001`) |
| Tarayıcılar | `/opt/fiyatver/python_scrapers` (+ `.venv`, tarayıcılar `/opt/fiyatver/browsers`) |
| Otomatik tarama | `fiyatver-sync.timer` → `fiyatver-sync.service` (05:30 / 11:30 UTC) |
| Veritabanı | podman `fiyatver-postgres` (PostgreSQL 16, `127.0.0.1:5432`) |
| Medya | `fiyatver-media.service` (`:8001`) + nginx `/media/` → `/opt/fiyatver/media` |
| Reverse proxy | `deploy/nginx/fiyatver-https.conf` (HTTP/2, HSTS, gzip, hatalı Server Action ID filtresi) |

```bash
# Servis dosyalarını kur
sudo cp deploy/systemd/*.service deploy/systemd/*.timer /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now fiyatver-media fiyatver-web fiyatver-sync.timer

# Güncelleme sonrası yeniden derleme
cd /opt/fiyatver/web
sudo -u fiyatver npm ci && sudo -u fiyatver npm run build
sudo systemctl restart fiyatver-web

# Durum ve loglar
systemctl list-timers fiyatver-sync.timer
journalctl -u fiyatver-sync -n 50
```

---

## Desteklenen Markalar

Alfa Romeo · Alpine · Audi · BMW · BYD · Chery · Citroën · Cupra · Dacia · DS Automobiles · Fiat · Ford · Honda · Hyundai · Isuzu · Jaecoo · Jeep · KGM / SsangYong · Kia · Land Rover · Lexus · Maxus · Mercedes-Benz · MG · Microlino · MINI · Nissan · Omoda · Opel · Peugeot · Porsche · Renault · SEAT · Škoda · Subaru · Suzuki · SWM · Tesla · Togg · Toyota · Volkswagen · Volvo

Her markanın resmi veri kaynağı için bkz. **[araclar.md](araclar.md)**.

---

<div align="center">
<sub>Fiyatlar distribütörlerin tavsiye edilen anahtar teslim liste fiyatlarıdır; bilgilendirme amaçlıdır.</sub>
</div>
