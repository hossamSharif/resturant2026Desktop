import { useEffect, useReducer, useState } from 'react';
import type { ReactNode } from 'react';
import { DirectionProvider } from '@radix-ui/react-direction';

import './styles/theme.css';
import { AdminFrame } from './components/AdminFrame';
import { BackupBanner } from './components/BackupBanner';
import { LicenceBanner } from './components/LicenceBanner';
import { BankAccountsScreen } from './screens/BankAccountsScreen';
import { CategoriesScreen } from './screens/CategoriesScreen';
import { FirstRunScreen } from './screens/FirstRunScreen';
import { ItemsScreen } from './screens/ItemsScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { SignInScreen } from './screens/SignInScreen';
import { TillScreen } from './screens/TillScreen';
import { UsersScreen } from './screens/UsersScreen';
import { initialOrderState, orderReducer } from './lib/orderReducer';
import { SessionProvider, useSession } from './lib/session';
import { DailySalesReportScreen } from './screens/DailySalesReportScreen';
import { ProductReportScreen } from './screens/ProductReportScreen';
import { ShiftPicker, ShiftReportScreen } from './screens/ShiftReportScreen';
import {
  DateRangeSelect,
  DayPicker,
  dayRange,
  todayRange,
} from './components/DateRangeSelect';
import type { DateRange } from './components/DateRangeSelect';
import { printSettings } from './lib/receipt/print';
import type { PrintSettings } from './lib/receipt/print';
import {
  getFirstRunState,
  getLicenceState,
  getOpenShift,
  getSettings,
  runBackup,
  runMigrations,
} from './lib/ipc';
import type { LicenceState, Settings, Shift } from './lib/ipc';

/*
 * The startup sequence (contracts/commands.md, *Startup sequence*).
 *
 *   1. run_migrations
 *   2. run_backup(force: false)   ← the first FR-009a opportunity. NON-FATAL.
 *   3. get_first_run_state        ← wizard if incomplete (FR-004, FR-006)
 *   4. get_settings
 *   5. list_active_users          ← sign-in (FR-030)
 *   6. get_open_shift             ← till, or the open-shift screen (FR-040)
 *
 * **Step 2 must not be able to block step 3**, and that is enforced on both
 * sides: `run_backup` returns a `BackupOutcome` with no error variant (FR-013),
 * and the `catch` below treats a rejection as a warning rather than a failure.
 *
 * T138 — step 6 lands here rather than inside `TillScreen`, because the shift
 * is refetched after it is opened AND after it is closed, and a screen that
 * owned the fetch would have to tell itself to run it again. The till receives
 * the answer and `onShiftChanged` to ask for a fresh one.
 */

type Phase =
  | { name: 'starting' }
  | { name: 'first-run' }
  | { name: 'ready' }
  | { name: 'failed'; message: string };

/*
 * T117 — the route table, gated by role.
 *
 * `admin: true` means a cashier cannot reach the destination **by any route**,
 * including a stale `destination` left over from a previous session: `resolve`
 * below sends them back to the till rather than rendering it.
 *
 * The rail also hides these entries, but hiding is the courtesy and this is the
 * second of three layers. The third — and the only actual control — is
 * `require_admin` in Rust, because FR-035 says a restricted section must not be
 * reachable by any alternative route and the IPC surface is one.
 */
const ROUTES = {
  order: { admin: false, title: '' },
  reports: { admin: true, title: 'التقارير' },
  menu: { admin: true, title: 'القائمة' },
  staff: { admin: true, title: 'الموظفون' },
  settings: { admin: true, title: 'الإعدادات' },
} as const;

type Destination = keyof typeof ROUTES;

/* ===========================================================================
 * T014, T015 — the register wrapper and the direction provider
 * ======================================================================== */

/**
 * Which sizing register a screen is in (Constitution XI, contract §2).
 *
 * XI-a is the till: standing up, one hand, glancing. XI-b is administration:
 * sitting down, both hands, reading.
 */
type Register = 'till' | 'admin';

/**
 * The single `data-register` ancestor every screen has exactly one of (FR-012).
 *
 * Design decision D1: the register is chosen per screen HERE, at the one place
 * that already knows which screen is being rendered, rather than by each screen
 * declaring its own. A screen that declared its own could declare two, or none,
 * and the failure would be an inherited value from the wrong register — which
 * looks like a spacing bug rather than like a missing attribute.
 *
 * **A screen in doubt is a till screen** (FR-012). Sign-in, the first-run
 * wizard, the startup and failure states, and every interruption reached from
 * the till are all till screens: they are touched standing at the counter, and
 * sizing one of them down because it happens to be administrative in character
 * would put an admin-sized control under a thumb.
 *
 * The wrapper carries no visual value of its own. `--register-*` is defined in
 * `theme.css` under `[data-register]` and consumed through `var()`; a component
 * never branches on the register (contract §2).
 */
function Register({
  as: register,
  className,
  children,
}: {
  as: Register;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div data-register={register} className={className}>
      {children}
    </div>
  );
}

export default function App() {
  /*
   * T015 — `DirectionProvider` wraps the whole tree (research R4, FR-029).
   *
   * `index.html` already sets `dir="rtl"` on the document root, and for
   * anything rendered in place that is enough — direction inherits down the
   * DOM. It is NOT enough for a portalled surface. A primitive library's
   * dialog, popover, or tooltip renders into a container appended to
   * `document.body`, OUTSIDE this tree, so it inherits the body's direction
   * rather than the application's — and the primitives themselves read
   * direction from this React context, not from the DOM, precisely because
   * they cannot rely on where they were mounted.
   *
   * Without this provider a dialog introduced under FR-028 would compute its
   * own side, alignment, and arrow placement as if the layout ran
   * left-to-right, and it would do so only for portalled surfaces — which is
   * the kind of bug that reproduces on one screen and nowhere else.
   */
  return (
    <DirectionProvider dir="rtl">
      <SessionProvider>
        <Shell />
      </SessionProvider>
    </DirectionProvider>
  );
}

function Shell() {
  const { session, signIn, signOut } = useSession();
  const [state, dispatch] = useReducer(orderReducer, initialOrderState);
  const [phase, setPhase] = useState<Phase>({ name: 'starting' });
  const [destination, setDestination] = useState<Destination>('order');
  const [menuTab, setMenuTab] = useState<'categories' | 'items' | 'banks'>('categories');
  /*
   * T216–T219 — the reports destination's own view state.
   *
   * Held here rather than inside a screen for the same reason `menuTab` is:
   * the tabs and the date selection live in the frame's title track, which is
   * `AdminFrame`'s `actions` slot, and a screen cannot own state that a
   * sibling renders.
   *
   * The range applies to the sales and product reports only. **A cashier's
   * shift report carries no selection at all** (FR-090a, §C.1.6) — and the
   * scope check lives in Rust regardless, because the absence of a picker is
   * not a control.
   */
  const [reportsTab, setReportsTab] = useState<'sales' | 'products' | 'shifts'>('sales');
  const [range, setRange] = useState<DateRange>(() => todayRange());
  const [pickingDay, setPickingDay] = useState(false);
  /** Which shift's report is open, chosen from `ShiftPicker`. */
  const [reportShiftId, setReportShiftId] = useState<string | null>(null);
  const [printing, setPrinting] = useState<PrintSettings | null>(null);
  const [settings, setSettings] = useState<Settings>({});
  const [restaurantName, setRestaurantName] = useState<string | null>(null);
  const [backupWarning, setBackupWarning] = useState<string | undefined>();
  /**
   * Step 6. `null` is a real answer — the till is unavailable (FR-040) — so it
   * is distinguished from "not asked yet" by `phase`, not by a third value.
   */
  const [shift, setShift] = useState<Shift | null>(null);
  /**
   * 004 — the commercial gate.
   *
   * `null` only before step 6 has run. Every screen that reads it is behind
   * `phase === 'ready'`, so it is never null where it is used, and the shell
   * holds it for the same reason it holds `shift`: two screens ask about it and
   * two answers can disagree.
   */
  const [licence, setLicence] = useState<LicenceState | null>(null);
  const [licenceNoticeDismissed, setLicenceNoticeDismissed] = useState(false);

  useEffect(() => {
    void start();
  }, []);

  async function start() {
    try {
      await runMigrations();
    } catch {
      setPhase({
        name: 'failed',
        message:
          'تعذّر تجهيز قاعدة البيانات. أغلق البرنامج وأعد تشغيله، وإذا تكرر الخطأ راجع المدير.',
      });
      return;
    }

    try {
      const outcome = await runBackup(false);
      if (outcome.outcome === 'Unavailable') setBackupWarning(outcome.reason);
    } catch {
      setBackupWarning('تعذّر حفظ النسخة الاحتياطية. راجع مسار النسخ في الإعدادات.');
    }

    const firstRun = await getFirstRunState();
    setRestaurantName(firstRun.restaurantName);
    if (!firstRun.complete) {
      setPhase({ name: 'first-run' });
      return;
    }

    // T221 — the shift report prints through the same renderer and transport as
    // a receipt, so it needs the same two settings the till reads.
    const loaded = await getSettings();
    setSettings(loaded);
    setPrinting(printSettings(loaded));
    setShift(await getOpenShift());
    // 004. Read, never enforced here — the control is the guard on the commit
    // path in Rust. This decides what the till SHOWS.
    setLicence(await getLicenceState());
    setPhase({ name: 'ready' });
  }

  /** Refetch after a shift is opened or closed. */
  const refreshShift = () => {
    void (async () => setShift(await getOpenShift()))();
  };

  /**
   * Refetch after a sale commits and after an activation.
   *
   * After a sale because the free-order count moved; after an activation
   * because the block must lift in place, without a restart (FR-024). Held here
   * beside `refreshShift` for the reason given above it.
   */
  const refreshLicence = () => {
    void (async () => setLicence(await getLicenceState()))();
  };

  if (phase.name === 'starting') {
    // Renders nothing rather than a spinner: nothing on this screen animates on
    // load (FR-099, SC-016), and these are local IPC calls against a file on
    // the same machine.
    return (
      <Register as="till">
        <div data-screen="starting" className="h-screen w-screen bg-surface" />
      </Register>
    );
  }

  if (phase.name === 'failed') {
    return (
      <Register as="till">
        <div
          data-screen="startup-failed"
          className="flex h-screen w-screen items-center justify-center bg-surface"
        >
          <p
            className="font-body text-line text-ink"
            style={{ maxInlineSize: 'var(--size-panel-inline)' }}
          >
            {phase.message}
          </p>
        </div>
      </Register>
    );
  }

  if (phase.name === 'first-run') {
    /*
     * Completing the wizard signs that administrator in directly.
     *
     * They chose the PIN thirty seconds ago; making them pick their own name
     * off a one-name list and type it back is friction SC-001's two-minute
     * budget does not need, and it teaches nothing — the sign-in screen is
     * learned at the start of the next shift, when it means something.
     *
     * FR-030 is still satisfied: the till is unreachable without a session, and
     * this is a session, established by the strongest proof of identity the
     * system has — the person who just created the account.
     */
    return (
      <Register as="till">
        <FirstRunScreen
          onComplete={(admin) => {
            signIn({ userId: admin.id, name: admin.name, role: admin.role });
            void start();
          }}
        />
      </Register>
    );
  }

  /*
   * FR-030 — the till is unreachable until somebody signs in. Not a redirect
   * and not a guard on a route: there is simply nothing else rendered.
   */
  if (!session) {
    return (
      <Register as="till">
        <SignInScreen
          restaurantName={restaurantName}
          onSignedIn={(next) => {
            signIn(next);
            setDestination('order');
          }}
        />
      </Register>
    );
  }

  const isAdmin = session.role === 'admin';
  // A cashier holding a stale administrative destination lands on the till.
  const resolved: Destination =
    ROUTES[destination].admin && !isAdmin ? 'order' : destination;

  const onNavigate = (id: string) => {
    if (id === 'logout') {
      signOut();
      setDestination('order');
      return;
    }
    if (!(id in ROUTES)) return;
    const next = id as Destination;
    if (ROUTES[next].admin && !isAdmin) return;
    setDestination(next);
  };

  return (
    <Register
      // The till destination is the only non-administrative one, and it is the
      // default a cashier is sent back to. Every other destination is reached
      // sitting down, from the rail, by an administrator.
      as={resolved === 'order' ? 'till' : 'admin'}
      /*
       * No `bg-surface`: this wrapper spans the whole viewport, so a flat fill
       * here is a lid over the page's branded ground and nothing below it can
       * let the drawing through however transparent it makes itself. The
       * ground is painted once, on `body`, under an opaque colour — see
       * `--ground-image` in theme.css.
       */
      className="flex h-screen w-screen flex-col overflow-hidden"
    >
      {backupWarning ? (
        <BackupBanner
          reason={backupWarning}
          onDismiss={() => setBackupWarning(undefined)}
          onBackupNow={
            isAdmin
              ? () => {
                  void (async () => {
                    const outcome = await runBackup(true);
                    setBackupWarning(
                      outcome.outcome === 'Unavailable' ? outcome.reason : undefined,
                    );
                  })();
                }
              : undefined
          }
        />
      ) : null}

      {/*
        * 004 FR-032. Docked beside the backup banner, above the frame, so the
        * grid tracks below do not move when it appears or is dismissed.
        * It renders nothing outside the thirty-day window, and nothing once the
        * term has actually expired — at that point the gate itself is what the
        * operator meets, and a strip above it would say the same thing twice.
        */}
      {licence && !licenceNoticeDismissed ? (
        <LicenceBanner
          licence={licence}
          onDismiss={() => setLicenceNoticeDismissed(true)}
          /*
           * Renewing means reaching Settings > الترخيص, which is where the
           * request code and the entry live outside a block (FR-030).
           *
           * Offered to an administrator only, and not while already there. A
           * cashier gets the sentence and no button: settings is an
           * administrative destination they cannot reach, and a control that
           * bounced them back to the till would be worse than none.
           */
          onRenew={
            isAdmin && resolved !== 'settings' ? () => onNavigate('settings') : undefined
          }
        />
      ) : null}

      <div className="min-h-0 flex-1">
        {resolved === 'order' ? (
          <TillScreen
            state={state}
            dispatch={dispatch}
            onNavigate={onNavigate}
            isAdmin={isAdmin}
            shift={shift}
            userId={session.userId}
            onShiftChanged={refreshShift}
            licence={licence}
            onLicenceChanged={refreshLicence}
          />
        ) : (
          <AdminFrame
            title={ROUTES[resolved].title}
            active={resolved}
            onNavigate={onNavigate}
            isAdmin={isAdmin}
            actions={
              resolved === 'menu' ? (
                <div className="flex" style={{ gap: 'var(--space-3)' }}>
                  <TabAction id="categories" label="الأقسام" current={menuTab} onPick={setMenuTab} />
                  <TabAction id="items" label="الأصناف" current={menuTab} onPick={setMenuTab} />
                  <TabAction id="banks" label="الحسابات البنكية" current={menuTab} onPick={setMenuTab} />
                </div>
              ) : resolved === 'reports' ? (
                <div className="flex items-center" style={{ gap: 'var(--space-5)' }}>
                  <div className="flex" style={{ gap: 'var(--space-3)' }}>
                    <TabAction
                      id="sales"
                      label="المبيعات"
                      current={reportsTab}
                      onPick={(tab) => {
                        setReportsTab(tab);
                        setReportShiftId(null);
                        setPickingDay(false);
                      }}
                    />
                    <TabAction
                      id="products"
                      label="الأصناف"
                      current={reportsTab}
                      onPick={(tab) => {
                        setReportsTab(tab);
                        setReportShiftId(null);
                        setPickingDay(false);
                      }}
                    />
                    <TabAction
                      id="shifts"
                      label="الورديات"
                      current={reportsTab}
                      onPick={(tab) => {
                        setReportsTab(tab);
                        setReportShiftId(null);
                        setPickingDay(false);
                      }}
                    />
                  </div>
                  {/*
                    * §C.1.6 — `اليوم`, `أمس`, `اختر يومًا`, in the title track.
                    * It applies to all three reports here because all three are
                    * the administrator's; the cashier's shift report is reached
                    * from the till and carries no selection at all (FR-090a).
                    *
                    * T227 finding 3 — it is ABSENT while one shift's report is
                    * open. The period selects which shifts the picker offers,
                    * and once a shift has been chosen the report is that
                    * shift's regardless of the dates: leaving the control up
                    * would put three prominent actions on screen that change
                    * nothing the reader can see, which is the failure the brief
                    * names when it says a control must say what it does.
                    */}
                  {reportsTab === 'shifts' && reportShiftId !== null ? null : (
                    <DateRangeSelect
                      range={range}
                      onRange={(next) => {
                        setRange(next);
                        setPickingDay(false);
                        setReportShiftId(null);
                      }}
                      picking={pickingDay}
                      onPick={() => setPickingDay(true)}
                    />
                  )}
                </div>
              ) : undefined
            }
          >
            {/*
              * The reports destination. The day picker replaces the report in
              * the same region rather than floating over it — §B.1.8's
              * sequential slabs, and there is no overlay layer in this
              * application to put one on.
              */}
            {resolved === 'reports' && pickingDay ? (
              <DayPicker
                onPickDay={(iso) => {
                  setRange(dayRange(iso));
                  setPickingDay(false);
                }}
                onCancel={() => setPickingDay(false)}
              />
            ) : null}
            {resolved === 'reports' && !pickingDay && reportsTab === 'sales' ? (
              <DailySalesReportScreen range={range} userId={session.userId} />
            ) : null}
            {resolved === 'reports' && !pickingDay && reportsTab === 'products' ? (
              <ProductReportScreen range={range} userId={session.userId} />
            ) : null}
            {resolved === 'reports' && !pickingDay && reportsTab === 'shifts' ? (
              reportShiftId === null ? (
                <ShiftPicker
                  range={range}
                  userId={session.userId}
                  onPickShift={setReportShiftId}
                />
              ) : (
                <ShiftReportScreen
                  shiftId={reportShiftId}
                  userId={session.userId}
                  printing={printing}
                  restaurantName={settings.restaurant_name ?? ''}
                  onClose={() => setReportShiftId(null)}
                />
              )
            ) : null}

            {resolved === 'settings' ? (
              <SettingsScreen
                userId={session.userId}
                licence={licence}
                onLicenceChanged={refreshLicence}
              />
            ) : null}
            {resolved === 'staff' ? <UsersScreen /> : null}
            {resolved === 'menu' && menuTab === 'categories' ? <CategoriesScreen /> : null}
            {resolved === 'menu' && menuTab === 'items' ? <ItemsScreen /> : null}
            {resolved === 'menu' && menuTab === 'banks' ? <BankAccountsScreen /> : null}
          </AdminFrame>
        )}
      </div>
    </Register>
  );
}

/**
 * The menu screen's three lists share one destination, because they are one
 * job — "set up what the till sells" — and three rail entries for it would
 * make the rail longer than the thing it navigates.
 */
function TabAction<T extends string>({
  id,
  label,
  current,
  onPick,
}: {
  id: T;
  label: string;
  current: T;
  onPick: (id: T) => void;
}) {
  const selected = id === current;
  return (
    <button
      type="button"
      data-tab-admin={id}
      aria-pressed={selected}
      onClick={() => onPick(id)}
      className="font-display text-nav whitespace-nowrap"
      /*
       * T069 — the admin section tab, on the reference's selection grammar.
       *
       * `manage.png` marks a selected row or chip with the MINT FILL carrying
       * the teal, and that is now the one selection device in this application:
       * the till's nav rail, its category chips, and this all use it. This tab
       * was the last near-black plate left over from feature 001's direction,
       * and a black plate beside a mint one reads as two different kinds of
       * "selected".
       *
       * `--register-button-block` rather than the till's floor — these are
       * administrative tabs at the reference's density (FR-016).
       */
      style={{
        blockSize: 'var(--register-button-block)',
        paddingInline: 'var(--register-control-pad)',
        borderRadius: 'var(--radius-control)',
        backgroundColor: selected ? 'var(--color-primary-tint)' : 'transparent',
        color: selected ? 'var(--color-accent)' : 'var(--color-ink-muted)',
      }}
    >
      {label}
    </button>
  );
}
