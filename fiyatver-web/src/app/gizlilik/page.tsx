import type { Metadata } from 'next';
import Link from 'next/link';
import '@/app/seo-pages.css';
import '@/app/legal.css';

export const metadata: Metadata = {
  title: 'Gizlilik Politikası - FiyatVer',
  description:
    'FiyatVer hangi kişisel verileri topluyor, nasıl işliyor ve saklıyor? KVKK kapsamındaki haklarınız ve Google ile giriş hakkında bilgiler.',
  alternates: { canonical: '/gizlilik' },
};

const CONTACT_EMAIL = 'ardakarataskisisel@gmail.com';
const LAST_UPDATED = '7 Aralık 2026';

export default function PrivacyPage() {
  return (
    <main className="seo-wrap">
      <nav className="seo-crumbs" aria-label="Sayfa konumu">
        <Link href="/">Ana Sayfa</Link>
        <span aria-hidden="true">/</span>
        <span>Gizlilik Politikası</span>
      </nav>

      <header>
        <h1 className="seo-title">Gizlilik Politikası</h1>
        <p className="seo-lead">
          FiyatVer, Türkiye&apos;deki sıfır araç fiyatlarını takip etmenizi sağlayan bir bilgi platformudur. Bu
          metin, hesabınızla ilgili hangi verileri işlediğimizi ve 6698 sayılı Kişisel Verilerin Korunması Kanunu
          (KVKK) kapsamındaki haklarınızı açıklar.
        </p>
        <p className="legal-meta">Son güncelleme: {LAST_UPDATED}</p>
      </header>

      <article className="legal-body">
        <h2>1. Veri sorumlusu</h2>
        <p>
          FiyatVer (<a href="https://fiyatver.ardakaratas.com.tr">fiyatver.ardakaratas.com.tr</a>) bireysel olarak
          işletilmektedir. Gizlilikle ilgili tüm talepleriniz için{' '}
          <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> adresine yazabilirsiniz.
        </p>

        <h2>2. Topladığımız veriler</h2>
        <p>Siteyi hesap açmadan kullanabilirsiniz. Yalnızca hesap oluşturduğunuzda şu veriler işlenir:</p>
        <ul>
          <li>
            <strong>Hesap bilgileri:</strong> e-posta adresi, ad-soyad (isteğe bağlı) ve profil görseli.
          </li>
          <li>
            <strong>Şifre:</strong> e-posta ile kayıt olduysanız şifreniz yalnızca geri döndürülemez şekilde
            (scrypt özeti) saklanır; düz metin şifreniz hiçbir zaman kaydedilmez.
          </li>
          <li>
            <strong>Google ile giriş:</strong> Google hesabınızla giriş yaptığınızda Google&apos;dan yalnızca
            e-posta adresiniz, e-postanın doğrulanmış olup olmadığı, adınız ve hesabınıza özel bir kimlik numarası
            (<code>sub</code>) alınır. Google şifrenize, kişilerinize, Gmail veya Drive içeriğinize erişmeyiz.
          </li>
          <li>
            <strong>Kullanım verileri:</strong> favori araçlarınız, kurduğunuz fiyat alarmları ve uygulama içi
            bildirimleriniz.
          </li>
          <li>
            <strong>Oturum bilgileri:</strong> aktif oturumlarınızı yönetebilmeniz için oturum başlangıç/bitiş
            zamanı ve tarayıcı bilgisi (user-agent).
          </li>
          <li>
            <strong>Teknik veriler:</strong> kötüye kullanımı (ör. kaba kuvvet giriş denemeleri) önlemek için IP
            adresiniz kısa süreli olarak bellekte tutulur ve sunucu erişim kayıtlarında yer alabilir.
          </li>
        </ul>

        <h2>3. Verileri hangi amaçla işliyoruz</h2>
        <ul>
          <li>Hesabınızı oluşturmak, kimliğinizi doğrulamak ve oturumunuzu açık tutmak,</li>
          <li>Favorilerinizi saklamak ve fiyat alarmı koşulu gerçekleştiğinde size bildirim göstermek,</li>
          <li>Hizmetin güvenliğini sağlamak, hataları ve kötüye kullanımı tespit etmek.</li>
        </ul>
        <p>
          Verileriniz reklam, profilleme veya pazarlama amacıyla kullanılmaz ve üçüncü kişilere satılmaz. İşlemenin
          hukuki sebebi, KVKK m.5/2-c uyarınca sizinle kurulan üyelik ilişkisinin ifası ve m.5/2-f uyarınca hizmet
          güvenliğine ilişkin meşru menfaattir.
        </p>

        <h2>4. Çerezler ve yerel depolama</h2>
        <table className="legal-table">
          <thead>
            <tr>
              <th>Ad</th>
              <th>Amaç</th>
              <th>Süre</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td><code>fv_session</code></td>
              <td>Oturumunuzu açık tutar (HttpOnly, zorunlu).</td>
              <td>7–30 gün</td>
            </tr>
            <tr>
              <td><code>fv_google_oauth</code></td>
              <td>Google ile giriş sırasında güvenlik doğrulaması (state/PKCE) için kullanılır.</td>
              <td>10 dakika</td>
            </tr>
            <tr>
              <td>Yerel depolama</td>
              <td>Tema tercihiniz ve giriş yapmadan eklediğiniz favoriler tarayıcınızda tutulur.</td>
              <td>Siz silene kadar</td>
            </tr>
          </tbody>
        </table>
        <p>Analitik veya reklam çerezi kullanılmaz.</p>

        <h2>5. Verilerin saklandığı yer ve aktarım</h2>
        <p>
          Veriler, FiyatVer&apos;in kendi yönettiği Oracle Cloud sunucusundaki PostgreSQL veritabanında saklanır.
          Aşağıdaki hizmet sağlayıcılar yalnızca belirtilen amaçla devreye girer:
        </p>
        <ul>
          <li>
            <strong>Google LLC</strong> – yalnızca &quot;Google ile giriş&quot; seçeneğini kullandığınızda kimlik
            doğrulaması için.
          </li>
          <li>
            <strong>ui-avatars.com</strong> – profil görseli yüklemediyseniz adınızın baş harflerinden varsayılan
            avatar oluşturmak için.
          </li>
        </ul>
        <p>
          Bu sağlayıcılar yurt dışında bulunabileceğinden, ilgili özellikleri kullanmanız KVKK m.9 kapsamındaki
          aktarıma onay verdiğiniz anlamına gelir.
        </p>

        <h2>6. Saklama süresi</h2>
        <p>
          Hesap verileriniz hesabınız açık olduğu sürece saklanır. Hesabınızın silinmesini talep ettiğinizde
          profiliniz, oturumlarınız, favorileriniz, alarmlarınız ve bildirimleriniz kalıcı olarak silinir. Süresi
          dolan oturum kayıtları otomatik olarak temizlenir.
        </p>

        <h2>7. KVKK kapsamındaki haklarınız</h2>
        <p>KVKK m.11 uyarınca dilediğiniz zaman:</p>
        <ul>
          <li>Kişisel verilerinizin işlenip işlenmediğini öğrenme ve bilgi talep etme,</li>
          <li>Eksik veya yanlış işlenmiş verilerin düzeltilmesini isteme,</li>
          <li>Verilerinizin silinmesini veya yok edilmesini isteme,</li>
          <li>İşlemenin amacını ve verilerin aktarıldığı üçüncü kişileri öğrenme,</li>
          <li>Kanuna aykırı işleme nedeniyle zarara uğramanız hâlinde zararın giderilmesini talep etme</li>
        </ul>
        <p>
          haklarına sahipsiniz. Talebinizi <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> adresine
          iletebilirsiniz; en geç 30 gün içinde yanıtlanır. Google bağlantısını ayrıca{' '}
          <a href="https://myaccount.google.com/connections" target="_blank" rel="noopener noreferrer">
            Google hesap ayarlarınızdan
          </a>{' '}
          kaldırabilirsiniz.
        </p>

        <h2>8. Güvenlik</h2>
        <p>
          Tüm trafik HTTPS ile şifrelenir. Oturum çerezleri HttpOnly ve SameSite korumalıdır, veritabanında
          oturum anahtarlarının yalnızca özetleri tutulur, giriş uç noktaları hız sınırlamasıyla korunur.
        </p>

        <h2>9. Değişiklikler</h2>
        <p>
          Bu politika güncellendiğinde yeni sürüm bu sayfada yayımlanır ve yukarıdaki &quot;Son güncelleme&quot;
          tarihi değişir. İlgili diğer metin: <Link href="/kullanim-kosullari">Kullanım Koşulları</Link>.
        </p>
      </article>
    </main>
  );
}
