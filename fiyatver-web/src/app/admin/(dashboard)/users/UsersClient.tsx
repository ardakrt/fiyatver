'use client';

import { LogOut, ShieldCheck, ShieldOff } from 'lucide-react';
import { revokeUserSessions, setAlertActive, setUserRole } from '../actions';
import { ActiveSwitch, ConfirmButton, useAdminAction } from '../_components/client';

/** Role change + session revoke buttons for one member row. */
export function MemberActions({
  id,
  label,
  isAdmin,
  isSelf,
  activeSessions,
}: {
  id: string;
  label: string;
  isAdmin: boolean;
  isSelf: boolean;
  activeSessions: number;
}) {
  const { run } = useAdminAction();

  if (isSelf) {
    return <span className="fa-cell-sub">Kendi hesabınız</span>;
  }

  return (
    <>
      {activeSessions > 0 ? (
        <ConfirmButton
          className="fa-btn fa-btn--sm"
          title="Oturumları kapatılsın mı?"
          description={
            <>
              <strong>{label}</strong> hesabındaki {activeSessions} açık oturum hemen sonlandırılır. Üye siteye tekrar giriş yapmak zorunda kalır;
              hesabı ve kayıtlı verileri silinmez.
            </>
          }
          confirmLabel="Oturumları kapat"
          onConfirm={() => run(() => revokeUserSessions(id), { success: 'Üyenin tüm oturumları kapatıldı' })}
          ariaLabel={`${label} için tüm oturumları kapat`}
        >
          <LogOut aria-hidden="true" />
          Oturumları kapat
        </ConfirmButton>
      ) : null}
      {isAdmin ? (
        <ConfirmButton
          className="fa-btn fa-btn--sm"
          title="Yönetici yetkisi kaldırılsın mı?"
          description={
            <>
              <strong>{label}</strong> artık yönetim paneline giremez ve standart üye olarak devam eder. Yetkiyi daha sonra yeniden verebilirsiniz.
            </>
          }
          confirmLabel="Yetkiyi kaldır"
          onConfirm={() => run(() => setUserRole(id, 'user'), { success: 'Yönetici yetkisi kaldırıldı' })}
          ariaLabel={`${label} kullanıcısının yönetici yetkisini kaldır`}
        >
          <ShieldOff aria-hidden="true" />
          Yetkiyi kaldır
        </ConfirmButton>
      ) : (
        <ConfirmButton
          danger={false}
          className="fa-btn fa-btn--sm"
          title="Yönetici yapılsın mı?"
          description={
            <>
              <strong>{label}</strong> yönetim paneline tam erişim kazanır: marka, model ve fiyatları düzenleyebilir, üyeleri yönetebilir. Yalnızca güvendiğiniz
              kişilere verin.
            </>
          }
          confirmLabel="Yönetici yap"
          onConfirm={() => run(() => setUserRole(id, 'admin'), { success: 'Üye yönetici yapıldı' })}
          ariaLabel={`${label} kullanıcısını yönetici yap`}
        >
          <ShieldCheck aria-hidden="true" />
          Yönetici yap
        </ConfirmButton>
      )}
    </>
  );
}

/** On/off switch for a price alert. */
export function AlertActiveSwitch({ id, active, label }: { id: string; active: boolean; label: string }) {
  const { run } = useAdminAction();
  return (
    <ActiveSwitch
      checked={active}
      label={active ? `${label} alarmını kapat` : `${label} alarmını aç`}
      onChange={(next) => run(() => setAlertActive(id, next), { success: next ? 'Alarm açıldı' : 'Alarm kapatıldı' })}
    />
  );
}
