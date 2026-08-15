import { createContext, useContext, useMemo, useState } from 'react';
import type { ReactNode } from 'react';

import type { Session, UserRole } from './ipc';

/*
 * Who is signed in (FR-030, FR-033 … FR-035).
 *
 * A context rather than a prop threaded through twelve screens, because every
 * mutating command takes the acting `user_id` (FR-037, SC-010) and passing it
 * by hand to each one is how a screen ends up sending the wrong id — or a
 * placeholder, which is exactly what Story 1 had to leave in `App.tsx` until
 * this existed.
 *
 * **Deliberately not persisted.** A session that survived a reload would mean
 * a till left signed in when the machine restarts mid-service, and FR-030 is
 * clear that reaching the till requires signing in. The cost is signing in
 * again after a crash, which takes one tile and four digits.
 *
 * **Role is read from here, but never enforced here.** `useRole` decides what
 * to render; `require_admin` in Rust decides what may happen. FR-035 says a
 * restricted section must not be reachable "by any alternative route", and the
 * IPC surface is an alternative route — so hiding is the courtesy and the
 * command check is the control.
 */

interface SessionValue {
  session: Session | null;
  signIn: (session: Session) => void;
  signOut: () => void;
}

const SessionContext = createContext<SessionValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);

  const value = useMemo<SessionValue>(
    () => ({
      session,
      signIn: setSession,
      signOut: () => setSession(null),
    }),
    [session],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

function useSessionContext(): SessionValue {
  const value = useContext(SessionContext);
  if (!value) {
    throw new Error('useSession was called outside SessionProvider');
  }
  return value;
}

export const useSession = useSessionContext;

/**
 * The acting user's id, for a command that takes one.
 *
 * Throws when nobody is signed in rather than returning a placeholder. A
 * placeholder would let a mutating command reach Rust with an id that does not
 * name a real person, and FR-037 exists precisely so every financial row can be
 * traced to one — a row attributed to `"pending-sign-in"` is worse than a
 * refusal, because it looks like a record.
 */
export function useActingUserId(): string {
  const { session } = useSessionContext();
  if (!session) {
    throw new Error('a command needing an acting user ran with nobody signed in');
  }
  return session.userId;
}

export function useRole(): UserRole | null {
  return useSessionContext().session?.role ?? null;
}

export const useIsAdmin = (): boolean => useRole() === 'admin';
