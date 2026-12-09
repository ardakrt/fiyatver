import { CustomSelect } from '@/components/ui/custom-select';
import { FUEL_OPTIONS, GEAR_OPTIONS } from './spec';

export interface TrimFormDefaults {
  name?: string;
  engine?: string | null;
  fuel?: string | null;
  gear?: string | null;
  powerHp?: number | null;
  engineCc?: number | null;
  wltpRangeKm?: number | null;
  batteryKwh?: number | null;
  dcChargeKw?: number | null;
  fuelConsumption?: number | null;
  acceleration0to100?: number | null;
}

const num = (v: number | null | undefined) => (v === null || v === undefined ? '' : String(v).replace('.', ','));

/** Paket adı, motor, yakıt, vites. Field names match createTrim / updateTrim. */
export function TrimBasicFields({ d = {}, idPrefix }: { d?: TrimFormDefaults; idPrefix: string }) {
  return (
    <>
      <div className="fa-field">
        <label className="fa-field__label" htmlFor={`${idPrefix}-name`}>
          Paket adı
        </label>
        <input id={`${idPrefix}-name`} className="fa-input" name="name" required maxLength={160} defaultValue={d.name ?? ''} placeholder="Örn. 1.5 TSI Elegance DSG" />
      </div>
      <div className="fa-field">
        <label className="fa-field__label" htmlFor={`${idPrefix}-engine`}>
          Motor
        </label>
        <input id={`${idPrefix}-engine`} className="fa-input" name="engine" maxLength={160} defaultValue={d.engine ?? ''} placeholder="Örn. 1.5 TSI 150 PS" />
      </div>
      <div className="fa-form__row">
        <div className="fa-field">
          <label className="fa-field__label" htmlFor={`${idPrefix}-fuel`}>
            Yakıt
          </label>
          <CustomSelect
            id={`${idPrefix}-fuel`}
            name="fuel"
            variant="admin"
            fullWidth
            align="stretch"
            searchable={false}
            ariaLabel="Yakıt"
            defaultValue={d.fuel ?? ''}
            options={[
              { value: '', label: 'Belirtilmemiş' },
              ...FUEL_OPTIONS.map((o) => ({ value: o.value, label: o.label })),
            ]}
          />
        </div>
        <div className="fa-field">
          <label className="fa-field__label" htmlFor={`${idPrefix}-gear`}>
            Vites
          </label>
          <CustomSelect
            id={`${idPrefix}-gear`}
            name="gear"
            variant="admin"
            fullWidth
            align="stretch"
            searchable={false}
            ariaLabel="Vites"
            defaultValue={d.gear ?? ''}
            options={[
              { value: '', label: 'Belirtilmemiş' },
              ...GEAR_OPTIONS.map((o) => ({ value: o.value, label: o.label })),
            ]}
          />
        </div>
      </div>
    </>
  );
}

const TECH_FIELDS: Array<{ name: keyof TrimFormDefaults; label: string; hint?: string; decimal?: boolean }> = [
  { name: 'powerHp', label: 'Motor gücü (hp)' },
  { name: 'engineCc', label: 'Motor hacmi (cc)' },
  { name: 'acceleration0to100', label: '0-100 km/s (sn)', decimal: true },
  { name: 'fuelConsumption', label: 'Tüketim', hint: 'L/100 km veya elektrikte kWh/100 km', decimal: true },
  { name: 'wltpRangeKm', label: 'Menzil (km)', hint: 'Elektrikli araçlar için' },
  { name: 'batteryKwh', label: 'Batarya (kWh)', decimal: true },
  { name: 'dcChargeKw', label: 'DC şarj (kW)' },
];

/** Numeric specs. Empty fields are saved as "bilinmiyor". */
export function TrimTechFields({ d = {}, idPrefix }: { d?: TrimFormDefaults; idPrefix: string }) {
  const rows: Array<typeof TECH_FIELDS> = [];
  for (let i = 0; i < TECH_FIELDS.length; i += 2) rows.push(TECH_FIELDS.slice(i, i + 2));
  return (
    <>
      {rows.map((row) => (
        <div className="fa-form__row" key={row.map((f) => f.name).join('-')}>
          {row.map((f) => (
            <div className="fa-field" key={f.name}>
              <label className="fa-field__label" htmlFor={`${idPrefix}-${f.name}`}>
                {f.label}
              </label>
              <input
                id={`${idPrefix}-${f.name}`}
                className="fa-input"
                name={f.name}
                inputMode={f.decimal ? 'decimal' : 'numeric'}
                autoComplete="off"
                defaultValue={num(d[f.name] as number | null | undefined)}
              />
              {f.hint ? <span className="fa-field__hint">{f.hint}</span> : null}
            </div>
          ))}
        </div>
      ))}
    </>
  );
}
