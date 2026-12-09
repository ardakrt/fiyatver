/**
 * Wikipedia REST API ile araç görseli indirme scripti
 *
 * Kullanım:
 *   node scripts/fetch-car-images.mjs
 *
 * - Kaldığı yerden devam eder (progress.json)
 * - Görseller: car-images/ klasörüne kaydedilir
 */

import { PrismaClient } from '@prisma/client'
import { createWriteStream, existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'
import https from 'https'
import http from 'http'

const __dirname = dirname(fileURLToPath(import.meta.url))

// ─── Ayarlar ──────────────────────────────────────────────────────────────────
const DELAY_MS      = 400                 // İstekler arası bekleme (rate limit için)
const OUTPUT_DIR    = join(__dirname, '..', 'car-images')
const PROGRESS_FILE = join(__dirname, 'progress.json')
// ─────────────────────────────────────────────────────────────────────────────

const prisma = new PrismaClient()

let progress = {}
if (existsSync(PROGRESS_FILE)) {
  try { progress = JSON.parse(readFileSync(PROGRESS_FILE, 'utf-8')) }
  catch { progress = {} }
}

if (!existsSync(OUTPUT_DIR)) mkdirSync(OUTPUT_DIR, { recursive: true })

function saveProgress() {
  writeFileSync(PROGRESS_FILE, JSON.stringify(progress, null, 2))
}

function sleep(ms) {
  return new Promise(r => setTimeout(r, ms))
}

/**
 * Wikipedia üzerinden araç görseli ara
 */
async function searchWikipediaImage(brandName, modelName) {
  const titles = [
    `${brandName}_${modelName}`.replace(/\s+/g, '_'),
    modelName.replace(/\s+/g, '_'),
    `${brandName}_${modelName}_automobile`.replace(/\s+/g, '_'),
  ]

  for (const title of titles) {
    const url = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': 'fiyatver-car-fetcher/1.0' },
        signal: AbortSignal.timeout(8000),
      })
      if (!res.ok) continue
      const data = await res.json()
      if (data.thumbnail?.source) {
        const bigUrl = data.thumbnail.source.replace(/\/\d+px-/, '/800px-')
        return { url: bigUrl, source: 'wikipedia', title }
      }
    } catch { /* devam */ }
    await sleep(100)
  }
  return null
}

/**
 * URL'den dosya indir (redirect takip eder)
 */
async function downloadImage(imageUrl, filepath, redirectCount = 0) {
  if (redirectCount > 5) throw new Error('Çok fazla redirect')

  return new Promise((resolve, reject) => {
    const protocol = imageUrl.startsWith('https') ? https : http

    const req = protocol.get(imageUrl, {
      timeout: 20000,
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; car-image-fetcher/1.0)' }
    }, (res) => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
        req.destroy()
        downloadImage(res.headers.location, filepath, redirectCount + 1)
          .then(resolve).catch(reject)
        return
      }
      if (res.statusCode !== 200) {
        reject(new Error(`HTTP ${res.statusCode}`))
        return
      }
      const file = createWriteStream(filepath)
      res.pipe(file)
      file.on('finish', () => file.close(resolve))
      file.on('error', reject)
    })

    req.on('error', reject)
    req.on('timeout', () => { req.destroy(); reject(new Error('Timeout')) })
  })
}

async function main() {
  console.log('🚗 Araç Görsel İndirici (Wikipedia)\n')

  const brands = await prisma.brand.findMany({
    include: { models: { orderBy: { name: 'asc' } } },
    orderBy: { name: 'asc' },
  })

  const allModels = brands.flatMap(b =>
    b.models.map(m => ({
      key:       `${b.slug}--${m.slug}`,
      brandName: b.name,
      modelName: m.name,
    }))
  )

  const pending  = allModels.filter(m => !progress[m.key] || progress[m.key].status === 'error')
  const done     = allModels.filter(m => progress[m.key]?.status === 'done').length
  const notFound = allModels.filter(m => progress[m.key]?.status === 'not_found').length

  console.log(`📊 Toplam model   : ${allModels.length}`)
  console.log(`✅ Tamamlandı     : ${done}`)
  console.log(`⚠️  Bulunamadı    : ${notFound}`)
  console.log(`⏳ Bekleyen       : ${pending.length}`)
  console.log(`📁 Çıktı          : car-images/\n`)

  if (pending.length === 0) {
    console.log('🎉 Tüm modeller işlendi!')
    await prisma.$disconnect()
    return
  }

  let successCount = 0
  let failCount    = 0

  for (let i = 0; i < pending.length; i++) {
    const item = pending[i]
    const label = `[${String(i + 1).padStart(3, ' ')}/${pending.length}]`
    process.stdout.write(`${label} ${item.brandName} ${item.modelName} ... `)

    try {
      const result = await searchWikipediaImage(item.brandName, item.modelName)

      if (!result) {
        console.log('⚠️  Görsel bulunamadı')
        progress[item.key] = { status: 'not_found', at: new Date().toISOString() }
        failCount++
      } else {
        const ext = result.url.match(/\.(jpe?g|png|webp|gif)/i)?.[1]?.replace('jpeg','jpg') || 'jpg'
        const filename = `${item.key}.${ext}`
        const filepath = join(OUTPUT_DIR, filename)

        await downloadImage(result.url, filepath)

        console.log(`✅  [${result.source}] ${filename}`)
        progress[item.key] = {
          status: 'done',
          file: filename,
          url: result.url,
          source: result.source,
          at: new Date().toISOString(),
        }
        successCount++
      }
    } catch (err) {
      const msg = err.message || String(err)
      console.log(`❌  ${msg}`)
      progress[item.key] = { status: 'error', error: msg, at: new Date().toISOString() }
      failCount++
    }

    saveProgress()
    await sleep(DELAY_MS)
  }

  console.log('\n─────────────────────────────────────')
  console.log(`✅ Başarılı   : ${successCount}`)
  console.log(`❌ Başarısız  : ${failCount}`)
  console.log(`📁 Görseller  : ${OUTPUT_DIR}`)
  console.log('─────────────────────────────────────')

  await prisma.$disconnect()
}

main().catch(async (err) => {
  console.error('\n💥 Kritik hata:', err.message)
  saveProgress()
  await prisma.$disconnect()
  process.exit(1)
})
