export interface PriceAlertPayload {
  toEmail?: string | null;
  carName: string;
  brandSlug: string;
  modelSlug: string;
  previousPrice: number;
  currentPrice: number;
  targetPrice: number | null;
  hitTarget: boolean;
}

export interface AnomalyAlertPayload {
  brandFile: string;
  reason: string;
  details?: string;
}

const TL_FMT = new Intl.NumberFormat('tr-TR', {
  style: 'currency',
  currency: 'TRY',
  maximumFractionDigits: 0,
});

function getPublicSiteUrl(): string {
  const raw = (process.env.NEXT_PUBLIC_SITE_URL || process.env.SITE_URL || 'https://fiyatver.com').trim();
  return raw.replace(/\/+$/, '');
}

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Sends a price-drop or target-hit email via Resend HTTP API when RESEND_API_KEY is configured.
 * Safe no-op (returns false) when credentials are absent or recipient uses a synthetic .local address.
 */
export async function sendPriceAlertEmail(payload: PriceAlertPayload): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const to = payload.toEmail?.trim();
  if (!apiKey || !to || to.endsWith('.local')) {
    return false;
  }

  const from = process.env.EMAIL_FROM?.trim() || 'FiyatVer Alarm <alarm@fiyatver.com>';
  const url = `${getPublicSiteUrl()}/fiyatlar/${payload.brandSlug}/${payload.modelSlug}`;
  const diff = Math.max(0, payload.previousPrice - payload.currentPrice);
  const subject = payload.hitTarget
    ? `🎯 ${payload.carName} hedef fiyatınıza ulaştı (${TL_FMT.format(payload.currentPrice)})`
    : `📉 ${payload.carName} fiyatı ${TL_FMT.format(diff)} düştü!`;

  const safeCar = escapeHtml(payload.carName);
  const html = `
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:540px;margin:0 auto;padding:28px;background:#0d0d0f;color:#f4f4f5;border-radius:16px;border:1px solid #27272a">
      <div style="font-size:13px;font-weight:700;letter-spacing:0.06em;color:#34d399;text-transform:uppercase;margin-bottom:8px">
        FiyatVer · Fiyat Alarmı
      </div>
      <h1 style="font-size:22px;margin:0 0 14px;color:#ffffff">${safeCar}</h1>
      <p style="font-size:15px;line-height:1.55;color:#d4d4d8;margin:0 0 20px">
        ${
          payload.hitTarget && payload.targetPrice
            ? `Belirlediğiniz <strong>${TL_FMT.format(payload.targetPrice)}</strong> hedef fiyatına ulaşıldı.`
            : `Takip ettiğiniz modelin başlangıç fiyatı <strong>${TL_FMT.format(diff)}</strong> indirimle güncellendi.`
        }
      </p>
      <div style="padding:16px;border-radius:12px;background:#16161a;border:1px solid #27272a;margin-bottom:22px">
        <div style="font-size:12px;color:#a1a1aa">Güncel Başlangıç Fiyatı</div>
        <div style="font-size:26px;font-weight:800;color:#34d399;margin-top:4px">${TL_FMT.format(payload.currentPrice)}</div>
        ${
          payload.previousPrice > payload.currentPrice
            ? `<div style="font-size:13px;color:#71717a;text-decoration:line-through;margin-top:4px">Önceki: ${TL_FMT.format(payload.previousPrice)}</div>`
            : ''
        }
      </div>
      <a href="${escapeHtml(url)}" style="display:inline-block;padding:12px 20px;border-radius:10px;background:#ffffff;color:#09090b;font-weight:700;font-size:14px;text-decoration:none">
        Güncel Fiyat Listesini İncele →
      </a>
    </div>
  `;

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [to],
        subject,
        html,
      }),
      signal: AbortSignal.timeout(8000),
    });
    return res.ok;
  } catch (err) {
    console.error('[notifications] Resend email failed:', err);
    return false;
  }
}

/**
 * Broadcasts notable price drops or campaign updates to a public/private Telegram channel when configured.
 */
export async function sendTelegramPriceDrop(payload: PriceAlertPayload): Promise<boolean> {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const chatId = process.env.TELEGRAM_CHAT_ID?.trim();
  if (!token || !chatId) return false;

  const url = `${getPublicSiteUrl()}/fiyatlar/${payload.brandSlug}/${payload.modelSlug}`;
  const diff = Math.max(0, payload.previousPrice - payload.currentPrice);
  const pct =
    payload.previousPrice > 0 ? ((diff / payload.previousPrice) * 100).toFixed(1) : '0.0';

  const text = [
    `📉 <b>Fiyat Düşüşü Yakalandı</b>`,
    `🚗 <b>${escapeHtml(payload.carName)}</b>`,
    `💰 Yeni Fiyat: <b>${escapeHtml(TL_FMT.format(payload.currentPrice))}</b>`,
    diff > 0 ? `🔻 İndirim: <b>-${escapeHtml(TL_FMT.format(diff))} (%${pct})</b>` : null,
    `🔗 <a href="${escapeHtml(url)}">Fiyat Listesini Gör</a>`,
  ]
    .filter(Boolean)
    .join('\n');

  return postTelegramMessage(token, chatId, text);
}

/**
 * Sends scraper / data circuit-breaker quarantine alerts to the admin Telegram chat or generic webhook.
 */
export async function sendAdminAnomalyAlert(payload: AnomalyAlertPayload): Promise<void> {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const adminChatId = (process.env.TELEGRAM_ADMIN_CHAT_ID || process.env.TELEGRAM_CHAT_ID || '').trim();

  const message = [
    `⚠️ <b>FiyatVer Veri Karantinası (Anomali)</b>`,
    `📁 Dosya/Marka: <code>${escapeHtml(payload.brandFile)}</code>`,
    `🛑 Neden: ${escapeHtml(payload.reason)}`,
    payload.details ? `ℹ️ Detay: ${escapeHtml(payload.details)}` : null,
  ]
    .filter(Boolean)
    .join('\n');

  if (token && adminChatId) {
    await postTelegramMessage(token, adminChatId, message);
  }

  const webhook = process.env.ALERT_WEBHOOK_URL?.trim();
  if (webhook) {
    try {
      await fetch(webhook, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'scraper_anomaly', ...payload, timestamp: new Date().toISOString() }),
        signal: AbortSignal.timeout(6000),
      });
    } catch {
      // ignore webhook failure
    }
  }
}

async function postTelegramMessage(token: string, chatId: string, text: string): Promise<boolean> {
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        parse_mode: 'HTML',
        disable_web_page_preview: true,
      }),
      signal: AbortSignal.timeout(8000),
    });
    return res.ok;
  } catch (err) {
    console.error('[notifications] Telegram send failed:', err);
    return false;
  }
}
