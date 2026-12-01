/* Sign-in (security_auth, D2): e-mail and password for now (Google stays below, switched off in the sign-in screen), invite-only.
   Accounts are created by an Admin (scripts/database/seed-core-accounts.mjs); the Supabase "before user created" hook
   refuses any other sign-up. link_current_user() then connects the account to its person (or creates the waiting person
   from the invitation). Demo mode replaces all of this with the persona picker (decision M9). */
import { z } from 'zod';
import { accountId, watchAccount } from '@/lib/supabase/account-guard';
import { supabase } from '@/lib/supabase/client';

const linked = z.object({ person: z.string(), created: z.boolean() });

export async function signInWithPassword(email: string, password: string) {
  const { error } = await supabase().auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
  if (error) throw error;
  window.location.reload(); // the workspace loads once, for the person who is signed in; start that load again
}

export type SignUpResult = 'signed-in' | 'confirm-email' | 'already-registered';

/** Registers an invited e-mail. The Supabase "before user created" hook refuses anyone who was not invited. */
export async function signUpWithPassword(email: string, password: string): Promise<SignUpResult> {
  const { data, error } = await supabase().auth.signUp({
    email: email.trim().toLowerCase(),
    password,
    options: { emailRedirectTo: window.location.origin },
  });
  if (error?.code === 'user_already_exists') return 'already-registered';
  if (error) throw error;
  if (data.session) {
    window.location.reload();
    return 'signed-in';
  }
  // With "Confirm email" on, Supabase hides an existing account behind a success reply whose user has no identities.
  if (data.user?.identities?.length === 0) return 'already-registered';
  return 'confirm-email';
}

export async function signInWithGoogle() {
  const { error } = await supabase().auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: window.location.origin },
  });
  if (error) throw error;
}

export async function signOutEverywhere() {
  await supabase().auth.signOut();
}

/** Start-up: the person id linked to the signed-in account, or null when nobody is signed in (or the account was never
    invited). Throws when the answer cannot be known right now, so a passing failure is not shown as signed out. */
export async function linkedPerson(): Promise<string | null> {
  const account = await accountId();
  watchAccount(account);
  if (!account) return null;
  const res: { data: unknown; error: { message: string; code?: string } | null } =
    await supabase().rpc('link_current_user');
  if (res.error?.code === '42501') {
    await signOutEverywhere();
    return null;
  }
  if (res.error) throw new Error(res.error.message);
  return linked.parse(res.data).person;
}
