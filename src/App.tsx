import { useEffect, useReducer, useState } from 'react';

import './styles/theme.css';
import { AdminFrame } from './components/AdminFrame';
import { BackupBanner } from './components/BackupBanner';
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
import { getFirstRunState, getSettings, runBackup, runMigrations } from './lib/ipc';

/*
 * The startup sequence (contracts/commands.md, *Startup sequence*).
 *
 *   1. run_migrations
 *   2. run_backup(force: false)   ← the first FR-009a opportunity. NON-FATAL.
 *   3. get_first_run_state        ← wizard if incomplete (FR-004, FR-006)
 *   4. get_settings
 *   5. list_active_users          ← sign-in (FR-030)
 *   6. get_open_shift             ← till, or open-shift prompt — Story 4
 *
 * **Step 2 must not be able to block step 3**, and that is enforced on both
 * sides: `run_backup` returns a `BackupOutcome` with no error variant (FR-013),
 * and the `catch` below treats a rejection as a warning rather than a failure.
 *
 * Step 6 arrives with Story 4. Until then the till renders directly after
 * sign-in.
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
  menu: { admin: true, title: 'القائمة' },
  staff: { admin: true, title: 'الموظفون' },
  settings: { admin: true, title: 'الإعدادات' },
} as const;

type Destination = keyof typeof ROUTES;

export default function App() {
  return (
    <SessionProvider>
      <Shell />
    </SessionProvider>
  );
}

function Shell() {
  const { session, signIn, signOut } = useSession();
  const [state, dispatch] = useReducer(orderReducer, initialOrderState);
  const [phase, setPhase] = useState<Phase>({ name: 'starting' });
  const [destination, setDestination] = useState<Destination>('order');
  const [menuTab, setMenuTab] = useState<'categories' | 'items' | 'banks'>('categories');
  const [restaurantName, setRestaurantName] = useState<string | null>(null);
  const [backupWarning, setBackupWarning] = useState<string | undefined>();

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

    await getSettings();
    setPhase({ name: 'ready' });
  }

  if (phase.name === 'starting') {
    // Renders nothing rather than a spinner: nothing on this screen animates on
    // load (FR-099, SC-016), and these are local IPC calls against a file on
    // the same machine.
    return <div data-screen="starting" className="h-screen w-screen bg-surface" />;
  }

  if (phase.name === 'failed') {
    return (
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
      <FirstRunScreen
        onComplete={(admin) => {
          signIn({ userId: admin.id, name: admin.name, role: admin.role });
          void start();
        }}
      />
    );
  }

  /*
   * FR-030 — the till is unreachable until somebody signs in. Not a redirect
   * and not a guard on a route: there is simply nothing else rendered.
   */
  if (!session) {
    return (
      <SignInScreen
        restaurantName={restaurantName}
        onSignedIn={(next) => {
          signIn(next);
          setDestination('order');
        }}
      />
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
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-surface">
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

      <div className="min-h-0 flex-1">
        {resolved === 'order' ? (
          <TillScreen
            state={state}
            dispatch={dispatch}
            onNavigate={onNavigate}
            isAdmin={isAdmin}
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
              ) : undefined
            }
          >
            {resolved === 'settings' ? <SettingsScreen userId={session.userId} /> : null}
            {resolved === 'staff' ? <UsersScreen /> : null}
            {resolved === 'menu' && menuTab === 'categories' ? <CategoriesScreen /> : null}
            {resolved === 'menu' && menuTab === 'items' ? <ItemsScreen /> : null}
            {resolved === 'menu' && menuTab === 'banks' ? <BankAccountsScreen /> : null}
          </AdminFrame>
        )}
      </div>
    </div>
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
      style={{
        blockSize: 'var(--size-touch-action)',
        paddingInline: 'var(--space-5)',
        backgroundColor: selected ? 'var(--color-ink)' : 'transparent',
        color: selected ? 'var(--color-surface)' : 'var(--color-ink-muted)',
      }}
    >
      {label}
    </button>
  );
}
