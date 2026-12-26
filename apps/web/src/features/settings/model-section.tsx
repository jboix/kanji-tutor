import { useId, useState } from 'react';
import { MODEL_CHOICES, PAID_ONLY_MODELS, PRICES, priceFor } from '../../ai/index.ts';
import { teacherModelOf } from '../../domain/defaults.ts';
import type { Settings } from '../../domain/types.ts';
import type { Formats } from '../../ui/i18n/format.ts';
import { useI18n } from '../../ui/i18n/i18n.tsx';
import type { Translate } from '../../ui/i18n/types.ts';
import { modelName } from '../../ui/use-tutor-setup.ts';
import styles from './settings.module.css';
import type { PatchSettings } from './use-settings.ts';

interface Props {
  settings: Settings;
  onPatch: PatchSettings;
  now?: () => number;
}

/** The last day before an exclusive `until` date, e.g. "2027-01-01" → "2026-12-31". */
const lastDay = (until: string) =>
  new Date(Date.parse(until) - 86_400_000).toISOString().slice(0, 10);

/** "About $0.75 in and $3.75 out per million tokens", plus a dated change when one is ahead. */
export function priceHint(modelId: string, now: number, t: Translate, format: Formats): string {
  const price = priceFor(modelId, now);
  if (!price) return t('settings.priceUnknown');
  const usd = (value: number) => format.cost(value);
  const prices = { input: usd(price.input), output: usd(price.output) };
  const next = PRICES[modelId]?.find((period) => period.until && now < Date.parse(period.until));
  const later = next?.until ? priceFor(modelId, Date.parse(next.until)) : undefined;
  if (!next?.until || !later) return t('settings.price', prices);
  const date = lastDay(next.until);
  return t('settings.priceChange', {
    ...prices,
    date,
    nextInput: usd(later.input),
    nextOutput: usd(later.output),
  });
}

interface SelectProps {
  label: string;
  labelId: string;
  current: string;
  now: number;
  onUse: (model: string) => Promise<void>;
}

/** The option that opens a field for an ID the list does not have. */
const OTHER = 'other';

function OtherModel({ label, current, onUse }: Pick<SelectProps, 'label' | 'current' | 'onUse'>) {
  const { t } = useI18n();
  const [draft, setDraft] = useState(current);
  const model = draft.trim();
  return (
    <div className={styles.row}>
      <input
        className={styles.input}
        aria-label={t('settings.modelIdOf', { label })}
        value={draft}
        spellCheck={false}
        autoCapitalize="none"
        autoComplete="off"
        onChange={(event) => setDraft(event.target.value)}
      />
      <button
        type="button"
        className={styles.button}
        disabled={!model || model === current}
        onClick={() => onUse(model)}
      >
        {t('settings.modelUse')}
      </button>
    </div>
  );
}

function ModelSelect({ label, labelId, current, now, onUse }: SelectProps) {
  const { t, format } = useI18n();
  const [other, setOther] = useState(!MODEL_CHOICES.includes(current));
  const choose = (value: string) => {
    setOther(value === OTHER);
    if (value !== OTHER) void onUse(value);
  };
  return (
    <>
      <select
        className={styles.select}
        aria-labelledby={labelId}
        value={other ? OTHER : current}
        onChange={(event) => choose(event.target.value)}
      >
        {MODEL_CHOICES.map((model) => (
          <option key={model} value={model}>
            {modelName(model)}
          </option>
        ))}
        <option value={OTHER}>{t('settings.modelOther')}</option>
      </select>
      {other && <OtherModel label={label} current={current} onUse={onUse} />}
      <p className={styles.hint}>
        {priceHint(current, now, t, format)}
        {PAID_ONLY_MODELS.includes(current) && ` ${t('settings.modelPaid')}`}
      </p>
    </>
  );
}

interface FieldProps {
  settings: Settings;
  onPatch: PatchSettings;
  now: number;
}

function FastModel({ settings, onPatch, now }: FieldProps) {
  const { t } = useI18n();
  const id = useId();
  const label = t('settings.fastModel');
  return (
    <div className={styles.field}>
      <p id={id} className={styles.label}>
        {label}
      </p>
      <p className={styles.hint}>{t('settings.fastHint')}</p>
      <ModelSelect
        label={label}
        labelId={id}
        current={settings.modelId}
        now={now}
        onUse={(model) => onPatch({ modelId: model })}
      />
    </div>
  );
}

/** The teacher follows the fast model until "Same as the fast model" is unchecked. */
function TeacherModel({ settings, onPatch, now }: FieldProps) {
  const { t } = useI18n();
  const id = useId();
  const label = t('settings.teacherModel');
  const same = !settings.teacherModelId?.trim();
  const follow = (on: boolean) => onPatch({ teacherModelId: on ? '' : settings.modelId });
  return (
    <div className={styles.field}>
      <p id={id} className={styles.label}>
        {label}
      </p>
      <p className={styles.hint}>{t('settings.teacherHint')}</p>
      <label className={styles.choice}>
        <input
          type="checkbox"
          aria-describedby={id}
          checked={same}
          onChange={(event) => void follow(event.target.checked)}
        />
        {t('settings.teacherSame')}
      </label>
      {!same && (
        <ModelSelect
          label={label}
          labelId={id}
          current={teacherModelOf(settings)}
          now={now}
          onUse={(model) => onPatch({ teacherModelId: model })}
        />
      )}
    </div>
  );
}

/** Fast and teacher models: a listed one or any other ID (N3, A12). */
export function ModelSection({ settings, onPatch, now = Date.now }: Props) {
  const at = now();
  const { t } = useI18n();
  return (
    <section className={styles.section} aria-label={t('settings.models')}>
      <FastModel settings={settings} onPatch={onPatch} now={at} />
      <TeacherModel settings={settings} onPatch={onPatch} now={at} />
    </section>
  );
}
