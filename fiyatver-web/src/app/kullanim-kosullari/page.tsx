import type { Metadata } from 'next';
import Link from 'next/link';
import '@/app/seo-pages.css';
import '@/app/legal.css';

export const metadata: Metadata = {
  title: 'Kullanım Koşulları - FiyatVer',
  description:
    'FiyatVer sıfır araç fiyat takip platformunun kullanım koşulları: hizmetin kapsamı, fiyat bilgilerinin niteliği, hesap kuralları ve sorumluluk sınırları.',
  alternates: { canonical: '/kullanim-kosullari' },
};

const CONTACT_EMAIL = 'ardakarataskisisel@gmail.com';
const LAST_UPDATED = '7 Aralık 2026';

export default function TermsPage() {
  return (
    <main className="seo-wrap">
      <nav className="seo-crumbs" aria-label="Sayfa konumu">
        <Link href="/">Ana Sayfa</Link>
        <span aria-hidden="true">/</span>
        <span>Kullanım Koşulları</span>
      </nav>

      <header>
        <h1 className="seo-title">Kullanım Koşulları</h1>
        <p className="seo-lead">
          FiyatVer&apos;i (<a href="https://fiyatver.ardakaratas.com.tr">fiyatver.ardakaratas.com.tr</a>)
          kullanarak veya hesap oluşturarak aşağıdaki koşulları kabul etmiş olursunuz.
        </p>
        <p className="legal-meta">Son güncelleme: {LAST_UPDATED}</p>
      </header>

      <article className="legal-body">
        <h2>1. Hizmetin kapsamı</h2>
        <p>
          FiyatVer; Türkiye&apos;deki yetkili distribütörlerin kamuya açık sıfır araç fiyat listelerini ve
          kampanyalarını derleyen, fiyat geçmişini gösteren, fiyat alarmı ile vergi, kredi ve sahip olma maliyeti
          hesaplama araçları sunan ücretsiz bir bilgi platformudur. FiyatVer araç satışı yapmaz ve herhangi bir
          marka veya bayi ile bağlantılı değildir.
        </p>

        <h2>2. Fiyat ve hesaplamaların niteliği</h2>
        <ul>
          <li>
            Gösterilen fiyatlar distribütörlerin <strong>tavsiye edilen anahtar teslim liste fiyatlarıdır</strong>;
            bayi fiyatları, stok durumu ve kampanya koşulları farklılık gösterebilir.
          </li>
          <li>
            Veriler otomatik olarak toplanır ve gecikmeli, eksik veya hatalı olabilir. Satın alma kararı vermeden
            önce güncel fiyatı mutlaka yetkili satıcıdan teyit edin.
          </li>
          <li>
            ÖTV, KDV, MTV, kredi ve toplam sahip olma maliyeti hesaplamaları yürürlükteki mevzuata dayanan
            <strong> tahminlerdir</strong>; vergi, hukuk veya finans danışmanlığı yerine geçmez.
          </li>
        </ul>

        <h2>3. Hesap</h2>
        <ul>
          <li>Hesabı e-posta ve şifreyle veya Google hesabınızla oluşturabilirsiniz.</li>
          <li>Hesap bilgilerinizin doğruluğundan ve oturumunuzun güvenliğinden siz sorumlusunuz.</li>
          <li>
            Hesabınızı dilediğiniz zaman <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> adresine
            yazarak sildirebilirsiniz.
          </li>
        </ul>

        <h2>4. Kabul edilemez kullanım</h2>
        <p>Aşağıdakiler yasaktır ve hesabın kapatılmasına yol açabilir:</p>
        <ul>
          <li>Siteyi veya API uç noktalarını otomatik araçlarla toplu şekilde taramak ya da aşırı yüklemek,</li>
          <li>Güvenlik önlemlerini aşmaya, başkasının hesabına erişmeye çalışmak,</li>
          <li>Hizmeti hukuka aykırı amaçlarla veya üçüncü kişilerin haklarını ihlal edecek şekilde kullanmak.</li>
        </ul>

        <h2>5. Fikri mülkiyet</h2>
        <p>
          Sitenin tasarımı, yazılımı ve derlenmiş veri yapısı FiyatVer&apos;e aittir. Marka adları ve logolar ilgili
          sahiplerinin tescilli markalarıdır ve yalnızca tanımlama amacıyla kullanılır.
        </p>

        <h2>6. Sorumluluğun sınırlandırılması</h2>
        <p>
          Hizmet &quot;olduğu gibi&quot; sunulur. FiyatVer, verilerin doğruluğu, kesintisiz erişim veya fiyat
          alarmlarının zamanında iletilmesi konusunda garanti vermez; sitedeki bilgilere dayanılarak verilen
          kararlardan doğan doğrudan veya dolaylı zararlardan, yürürlükteki mevzuatın izin verdiği ölçüde sorumlu
          tutulamaz.
        </p>

        <h2>7. Kişisel veriler</h2>
        <p>
          Kişisel verilerinizin nasıl işlendiği <Link href="/gizlilik">Gizlilik Politikası</Link>&apos;nda
          açıklanmıştır.
        </p>

        <h2>8. Değişiklikler ve uygulanacak hukuk</h2>
        <p>
          Bu koşullar güncellenebilir; güncel sürüm her zaman bu sayfadadır. Koşullar Türkiye Cumhuriyeti
          hukukuna tabidir. Sorularınız için: <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
        </p>
      </article>
    </main>
  );
}
