'use client';

import { EyeOff } from 'lucide-react';
import { setModelActive } from '../actions';
import { ConfirmButton, useAdminAction } from '../_components/client';

/** Takes a model without active packages off the site (after confirmation). */
export function UnpublishModelButton({ id, name }: { id: string; name: string }) {
  const { run } = useAdminAction();
  return (
    <ConfirmButton
      className="fa-btn fa-btn--sm"
      title="Model yayından kaldırılsın mı?"
      description={
        <>
          <strong style={{ color: 'var(--fa-ink)' }}>{name}</strong> sitede listelenmez. Kayıtları silinmez; paket ekledikten sonra model sayfasından tekrar yayına alabilirsiniz.
        </>
      }
      confirmLabel="Yayından kaldır"
      danger={false}
      ariaLabel={`${name} modelini yayından kaldır`}
      onConfirm={() => run(() => setModelActive(id, false), { success: 'Model yayından kaldırıldı' })}
    >
      <EyeOff aria-hidden="true" />
      Yayından kaldır
    </ConfirmButton>
  );
}
