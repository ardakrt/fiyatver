import Link from 'next/link';
import { ChevronLeft, Info } from 'lucide-react';
import { Topbar } from '../../_components/AdminShell';
import { BrandForm } from '../BrandParts';

export default function NewBrandPage() {
  return (
    <>
      <Topbar title="Yeni marka" meta="Kataloğa marka ekle" />
      <div className="fa-canvas">
        <Link href="/admin/brands" className="fa-backlink">
          <ChevronLeft aria-hidden="true" />
          Markalar
        </Link>
        <div className="fa-grid-form">
          <BrandForm initial={{ name: '', slug: '', isActive: true }} />
          <div className="fa-notice">
            <Info aria-hidden="true" />
            <span>Markayı kaydettikten sonra ayarlar sayfasından modellerini ekleyebilirsiniz.</span>
          </div>
        </div>
      </div>
    </>
  );
}
