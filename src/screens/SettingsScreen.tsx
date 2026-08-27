import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';

import { Action, Field, Group, NumberWell, TextWell } from '../components/FormKit';
import { FloatingKeypad } from '../components/FloatingKeypad';
import {
  getDataDirectory,
  getSettings,
  isPosError,
  listBackups,
  runBackup,
  setSetting,
} from '../lib/ipc';
import type { BackupFile, LicenceState, Settings } from '../lib/ipc';
import { Ltr } from '../components/Amount';
import { LicenceSection } from '../components/LicenceSection';

/*
 * The settings screen (FR-007, FR-008).
 * design-plan-002.md §A.1.6 — Pass A, APPROVED 2026-08-15.
 *
 * §A.1 named this "the screen most likely to end up looking like a preferences
 * dialog from another product". Three decisions answer that, and all three come
 * from the approved plan rather than from taste:
 *
 * 1. **It is the form pattern, not a new pattern.** Same wells, same
 *    labels, same keypad on numeric fields as every other administrative
 *    screen. Critically it is ONE long form — not a two-pane navigator with a
 *    category list down one side, which is the borrowed vocabulary.
 *
 * 2. **Grouped by *when you would change it*, not by data type.** `المطعم` is
 *    set once; `الطابعة` is set when the hardware changes; `النسخ الاحتياطي` is
 *    set when the drive changes. The discount threshold sits with `المطعم`
 *    because it is a policy the owner sets, not a device setting.
 *
 * 3. **Groups are a heading and space — no boxes** (§A.3, Change 3). A boxed
 *    group on a light ground is a card, and a card is the dashboard.
 *
 * **No toggle switches.** An on/off setting is a two-button text pair, because
 * a switch is an icon-only control wearing a different hat (FR-098, SC-029).
 *
 * The data directory is shown at the block-end: step 2 of the restore
 * procedure asks the operator to locate it (quickstart.md, FR-012), and a
 * procedure opening with "find a directory we never told you about" is not one.
 */

/*
 * The sheet is RAISED, and that is not decoration — it is what makes the
 * fields visible at all.
 *
 * §A.1.2 specifies "a filled well inset into the raised ground". The first
 * build put the sheet on --color-surface, which is the same value the wells
 * use, so every field rendered as invisible: the label and the value showed,
 * the field did not. Caught in the §A.4 screenshot, not by reading the CSS,
 * because surface-on-surface is a perfectly reasonable-looking pair of token
 * names.
 *
 * The sheet fills its region rather than hugging one edge. A single narrow
 * column against a wide band of bare counter reads as an unfinished screen,
 * not as a deliberate measure — the till earns its empty space by having a
 * panel and a grid in it, and this screen has neither.
 */
const SCREEN: CSSProperties = {
  backgroundColor: 'var(--color-surface-raised)',
};

const FORM: CSSProperties = {
  paddingInline: 'var(--space-7)',
  paddingBlockEnd: 'var(--space-8)',
};

/*
 * Groups sit in TWO columns, each at the panel's measure.
 *
 * One column left roughly two thirds of the sheet blank at 1366, which reads as
 * an unfinished screen rather than as a deliberate measure — the till earns its
 * empty space by having a grid and a panel in it; this screen has neither. Two
 * columns fill the sheet while keeping every field at a width where its label
 * is still beside it rather than a hand's width away.
 *
 * `alignContent: start` so the groups stack from the block-start instead of
 * distributing down the sheet — settings is a list to read, not a layout to
 * balance.
 */
const COLUMN: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(2, var(--size-panel-inline))',
  columnGap: 'var(--space-8)',
  alignContent: 'start',
  justifyContent: 'start',
};

/** Which numeric field the pad is currently editing, if any. */
type NumericKey = 'discount_threshold_minor' | 'paper_dot_width' | null;

interface SettingsScreenProps {
  userId: string;
  /** 004 FR-030. Absent only before the shell's startup sequence has run. */
  licence?: LicenceState | null;
  onLicenceChanged?: () => void;
}

export function SettingsScreen({ userId, licence = null, onLicenceChanged }: SettingsScreenProps) {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [dataDir, setDataDir] = useState('');
  const [backups, setBackups] = useState<BackupFile[]>([]);
  const [editing, setEditing] = useState<NumericKey>(null);
  const [notice, setNotice] = useState<string | undefined>();
  const anchorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    void (async () => {
      const [loaded, dir, files] = await Promise.all([
        getSettings(),
        getDataDirectory(),
        listBackups(),
      ]);
      setSettings(loaded);
      setDataDir(dir);
      setBackups(files);
    })();
  }, []);

  const value = (key: string) => settings?.[key] ?? '';

  const write = async (key: string, next: string | null) => {
    // Optimistic, then persisted. The screen has one writer and one reader, so
    // there is no cache to invalidate — see plan.md, State management.
    setSettings((current) => (current ? { ...current, [key]: next } : current));
    try {
      await setSetting(key, next, userId);
      setNotice(undefined);
    } catch (error) {
      setNotice(isPosError(error) ? error.message : 'تعذّر حفظ الإعداد.');
    }
  };

  const onKey = (key: string) => {
    if (!editing) return;
    const current = value(editing);
    const next =
      key === 'back'
        ? current.slice(0, -1)
        : key === '00'
          ? `${current}00`
          : `${current}${key}`;
    void write(editing, next.replace(/^0+(?=\d)/, ''));
  };

  const backupNow = async () => {
    const outcome = await runBackup(true);
    setNotice(
      outcome.outcome === 'Taken'
        ? `حُفظت النسخة الاحتياطية: ${outcome.path}`
        : outcome.reason,
    );
    setBackups(await listBackups());
  };

  /*
   * The loading state occupies the SAME bounding box as the loaded state
   * (FR-099). Every screen in this feature renders from an `await invoke`
   * rather than a synchronous fixture import, and this is the single most
   * likely place that requirement gets broken — so the title track and the
   * form column are rendered either way, and only the fields are absent.
   */
  return (
    <div className="flex h-full flex-col overflow-hidden" style={SCREEN} data-screen="settings">
      {/* The title lives in AdminFrame's reserved row — the same track the till
        * spends on its category band — so the nav rail lands in an identical
        * rectangle on both screens (AdminFrame, THREE ROWS). */}
      <div ref={anchorRef} className="flex-1 overflow-y-auto" style={FORM}>
        <div style={COLUMN}>
        {settings === null ? null : (
          <>
            <Group heading="المطعم">
              <Field label="اسم المطعم">
                <TextWell
                  name="restaurant-name"
                  value={value('restaurant_name')}
                  onChange={(v) => void write('restaurant_name', v)}
                />
              </Field>
              <Field label="شعار المطعم (اسم الملف)">
                <TextWell
                  name="logo-filename"
                  value={value('logo_filename')}
                  onChange={(v) => void write('logo_filename', v === '' ? null : v)}
                />
              </Field>
              <Field label="حد الخصم الذي يحتاج تصريح المدير">
                <NumberWell
                  name="discount-threshold"
                  value={value('discount_threshold_minor')}
                  suffix="ج.س"
                  focused={editing === 'discount_threshold_minor'}
                  onSummon={() => setEditing('discount_threshold_minor')}
                />
              </Field>
            </Group>

            <Group heading="الطابعة">
              {/* A two-button text pair, not a select and not a switch (FR-098). */}
              <Field label="نوع التوصيل">
                <div className="flex" style={{ gap: 'var(--space-3)' }}>
                  <Action
                    name="printer-network"
                    label="شبكة"
                    variant={value('printer_connection') === 'network' ? 'primary' : 'quiet'}
                    onClick={() => void write('printer_connection', 'network')}
                  />
                  <Action
                    name="printer-usb"
                    label="USB"
                    variant={value('printer_connection') === 'usb' ? 'primary' : 'quiet'}
                    onClick={() => void write('printer_connection', 'usb')}
                  />
                </div>
              </Field>
              <Field
                label={
                  value('printer_connection') === 'usb'
                    ? 'اسم الطابعة في ويندوز'
                    : 'عنوان الطابعة (IP:منفذ)'
                }
              >
                <TextWell
                  name="printer-address"
                  value={value('printer_address')}
                  onChange={(v) => void write('printer_address', v === '' ? null : v)}
                />
              </Field>
              <Field label="عرض الورق بالنقاط — 576 لـ 80 مم، 384 لـ 58 مم">
                <NumberWell
                  name="paper-dot-width"
                  value={value('paper_dot_width')}
                  focused={editing === 'paper_dot_width'}
                  onSummon={() => setEditing('paper_dot_width')}
                />
              </Field>
            </Group>

            <Group heading="النسخ الاحتياطي">
              <Field label="مسار النسخ الاحتياطي">
                <TextWell
                  name="backup-path"
                  value={value('backup_path')}
                  onChange={(v) => void write('backup_path', v === '' ? null : v)}
                />
              </Field>
              <Field label="وقت النسخ الليلي">
                <TextWell
                  name="backup-time"
                  value={value('backup_nightly_time')}
                  onChange={(v) => void write('backup_nightly_time', v)}
                />
              </Field>

              <Action name="backup-now" label="احفظ نسخة الآن" onClick={() => void backupNow()} />

              <div className="flex flex-col" style={{ gap: 'var(--space-2)' }}>
                <span
                  className="font-body text-footer-label"
                  style={{ color: 'var(--color-ink-muted)' }}
                >
                  {backups.length === 0
                    ? 'لا توجد نسخ احتياطية بعد.'
                    : `آخر ${backups.length} نسخة`}
                </span>
                {backups.slice(0, 5).map((file) => (
                  <Ltr key={file.path} data-backup={file.date} className="text-footer-label">
                    {file.date}
                  </Ltr>
                ))}
              </div>
            </Group>

            <Group heading="مجلد البيانات">
              {/* FR-012 step 2. Selectable, because the operator has to copy it. */}
              {/* A Windows path: no Arabic inside it to isolate FROM, but it
                * still runs LTR, and it goes through the one primitive rather
                * than declaring its own direction — a second mechanism for
                * "this run is LTR" is exactly what T016 removed. `font-body`
                * overrides the numeric face: a path is prose, not a figure. */}
              <Ltr
                data-figure="data-directory"
                className="font-body text-footer-label select-all"
                style={{ color: 'var(--color-ink-muted)' }}
              >
                {dataDir}
              </Ltr>
            </Group>

            {/* 004 FR-030. Reachable here whether or not the till is blocked —
                without it, the only route to a licence would be to try to sell
                and be refused, which is useless to a shop renewing early. */}
            {licence ? (
              <LicenceSection
                licence={licence}
                userId={userId}
                onActivated={() => onLicenceChanged?.()}
              />
            ) : null}

            {notice ? (
              <p
                data-region="settings-notice"
                className="font-body text-footer-label"
                style={{ marginBlockStart: 'var(--space-6)', color: 'var(--color-ink-muted)' }}
              >
                {notice}
              </p>
            ) : null}
          </>
        )}
        </div>
      </div>

      {editing ? (
        <FloatingKeypad
          onKey={onKey}
          onDismiss={() => setEditing(null)}
          anchorRef={anchorRef}
        />
      ) : null}
    </div>
  );
}
