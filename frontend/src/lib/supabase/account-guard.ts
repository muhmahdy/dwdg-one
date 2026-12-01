/* One tab, one account. All tabs of a browser share the stored Supabase session, so signing out or signing in as someone
   else in one tab silently changes whose token every other tab sends. A tab therefore remembers the account it was loaded
   for, reloads as soon as that changes, and refuses to read or save records under any other account. */
import { isAuthRetryableFetchError } from '@supabase/supabase-js';
import { supabase } from './client';

/** The auth user this tab was loaded for; null when signed out, undefined before start-up has asked. */
let loadedFor: string | null | undefined;

/** The auth user of the stored session. Throws when it cannot be known right now (offline, server trouble). */
export async function accountId(): Promise<string | null> {
  const { data, error } = await supabase().auth.getSession();
  if (error && isAuthRetryableFetchError(error)) throw error;
  return data.session?.user.id ?? null;
}

export function watchAccount(id: string | null) {
  if (loadedFor !== undefined) return;
  loadedFor = id;
  supabase().auth.onAuthStateChange((event, session) => {
    // The first event only repeats what start-up already read, and carries no session when a refresh failed for a moment.
    if (event === 'INITIAL_SESSION') return;
    if ((session?.user.id ?? null) !== loadedFor) window.location.reload();
  });
}

/** Call before every request that reads or writes records: the event above can arrive after the click that saves. */
export async function assertSameAccount() {
  if (loadedFor === undefined) return;
  if ((await accountId()) === loadedFor) return;
  window.location.reload();
  throw new Error('The signed-in account changed in another tab');
}
