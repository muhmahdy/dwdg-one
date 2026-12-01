// Blackbox QA: the real (Supabase) sign-in path against a fake backend. Nothing reaches a real project: every request to
// https://qa-fake.invalid is answered here. RLS is NOT simulated; these tests cover browser session behaviour only.
// Run: (frontend) VITE_DATA_MODE=supabase VITE_DEMO_MODE=false VITE_SUPABASE_URL=https://qa-fake.invalid \
//        VITE_SUPABASE_PUBLISHABLE_KEY=qa-fake-key npx vite --port 5198
//      node qa/session-isolation/auth-sessions.mjs
import { chromium } from 'playwright-core';
import { readFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { decompose } from '../../scripts/database/lib/workspace-shape.mjs';

const BASE = process.env.BASE ?? 'http://127.0.0.1:5198';
const API = 'https://qa-fake.invalid';
const SHOTS = new URL('./shots/', import.meta.url);
await mkdir(SHOTS, { recursive: true });
const seed = JSON.parse(await readFile(new URL('../../database/seeds/demo-workspace.json', import.meta.url), 'utf8'));
seed.people.find((p) => p.id === 'eko').status = 'suspended';
const rows = decompose(seed);

const USERS = Object.fromEntries(
  ['mahdy', 'salsa', 'sekar', 'eko'].map((id) => [`${id}@qa.test`, id]),
);

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const session = (email) => {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const user = { id: `auth-${USERS[email]}`, email, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' };
  return {
    access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: user.id, email, exp, role: 'authenticated' })}.sig`,
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: exp,
    refresh_token: `refresh-${email}`,
    user,
  };
};
const who = (req) => {
  const token = (req.headers().authorization ?? '').split(' ')[1] ?? '';
  try {
    return JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString()).email ?? null;
  } catch {
    return null;
  }
};

function backend() {
  const state = { writes: [], logouts: [], failLogout: false, failLink: false, revoked: false, notInvited: false, writeDelay: 0 };
  const handle = async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    const json = (status, body) => route.fulfill({ status, headers, contentType: 'application/json', body: JSON.stringify(body) });
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    if (url.pathname === '/auth/v1/token') {
      const body = req.postDataJSON();
      if (url.searchParams.get('grant_type') === 'password') return json(200, session(body.email));
      if (state.revoked) return json(400, { code: 400, error_code: 'refresh_token_not_found', msg: 'Invalid Refresh Token' });
      return json(200, session(body.refresh_token.replace('refresh-', '')));
    }
    if (url.pathname === '/auth/v1/logout') {
      state.logouts.push(url.searchParams.get('scope'));
      if (state.failLogout) return json(500, { code: 500, msg: 'server unavailable' });
      return route.fulfill({ status: 204, headers });
    }
    if (url.pathname === '/auth/v1/user') return json(200, session(who(req)).user);
    const email = who(req);
    if (url.pathname.startsWith('/rest/v1/rpc/')) {
      const fn = url.pathname.split('/').pop();
      if (fn === 'apply_changes') state.writes.push({ as: email, body: req.postData() });
      if (!email) return json(401, { code: '42501', message: 'permission denied' });
      if (fn === 'link_current_user' && state.notInvited) return json(403, { code: '42501', message: 'This account has not been invited' });
      if (fn === 'apply_changes' && state.writeDelay) await new Promise((done) => setTimeout(done, state.writeDelay));
      if (fn === 'link_current_user')
        return state.failLink ? json(500, { message: 'temporary failure' }) : json(200, { person: USERS[email], created: false });
      if (fn === 'load_workspace') return json(200, rows);
      if (fn === 'apply_changes') return json(200, {});
    }
    return json(200, []);
  };
  return { state, handle };
}

const results = [];
const check = (id, name, ok, detail = '') => {
  results.push({ id, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${id}  ${name}${detail ? `\n        ${detail}` : ''}`);
};
const browser = await chromium.launch({ channel: 'chrome' });
const errors = [];

async function fresh() {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  const api = backend();
  await ctx.route(`${API}/**`, api.handle);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(BASE);
  return { ctx, page, api };
}
const settle = (p, ms = 700) => p.waitForTimeout(ms);
const accountBtn = (p) => p.getByRole('button', { name: 'Your account, Settings and Organization' });
const emailBox = (p) => p.getByRole('textbox', { name: 'E-mail' });
const signedInAs = async (p) => ((await accountBtn(p).count()) ? (await accountBtn(p).innerText()).replace(/\n/g, ' / ') : null);
const tokenOwner = (p) =>
  p.evaluate(() => {
    const k = Object.keys(localStorage).find((x) => x.endsWith('-auth-token'));
    return k ? JSON.parse(localStorage.getItem(k)).user.email : null;
  });
async function login(page, id) {
  await emailBox(page).fill(`${id}@qa.test`);
  await page.locator('input[type="password"]').first().fill('qa-password-123');
  const reloaded = page.waitForEvent('load');
  await page.locator('form button[type="submit"]').click();
  await reloaded;
  await settle(page);
}
async function logout(page) {
  await accountBtn(page).click();
  await page.getByRole('menuitem', { name: 'Sign out' }).click();
  await emailBox(page).waitFor();
  await settle(page);
}
const spa = async (p, path) => {
  await p.evaluate((to) => {
    history.pushState({}, '', to);
    dispatchEvent(new PopStateEvent('popstate'));
  }, path);
  await settle(p, 350);
};
async function addTask(page, title) {
  await spa(page, '/work');
  const input = page.getByRole('textbox', { name: 'Task title' }).first();
  await input.fill(title);
  await input.press('Enter');
  await settle(page);
}
const shot = (p, name) => p.screenshot({ path: fileURLToPath(new URL(name, SHOTS)) });

// A. the ordinary path
{
  const { ctx, page, api } = await fresh();
  await login(page, 'salsa');
  const first = await signedInAs(page);
  await page.reload();
  await settle(page, 1200);
  const second = await signedInAs(page);
  check('R1', 'Sign in works and survives a reload', !!first?.includes('Salsa') && first === second, `${first} -> ${second}`);

  await addTask(page, 'QA ordinary task');
  await logout(page);
  const left = await tokenOwner(page);
  await page.goBack();
  await settle(page);
  check('R2', 'Sign out removes the token and Back does not reopen the workspace', !left && (await accountBtn(page).count()) === 0, `token left: ${left}`);
  console.log(`INFO  R2  logout scope sent to Supabase: ${api.state.logouts.join(',')}`);

  await login(page, 'mahdy');
  const back = await page.getByRole('button', { name: 'Previous page' }).isEnabled();
  const undo = await page.getByRole('button', { name: 'Nothing to undo' }).count();
  check('R3', 'After an ordinary account switch no history or undo carries over', !back && undo === 1, `back enabled=${back}`);
  await ctx.close();
}

// B. sign out leaves a live Undo toast
{
  const { ctx, page } = await fresh();
  await login(page, 'salsa');
  await addTask(page, 'QA-TOAST task');
  await logout(page);
  const n = await page.getByRole('button', { name: 'Undo' }).count();
  await shot(page, 'R4-toast-after-signout.png');
  check('R4', 'No Undo button left on the sign-in screen after sign out', n === 0, `Undo buttons: ${n}`);
  await ctx.close();
}

// C. two tabs: another account signs in
{
  const { ctx, page: a, api } = await fresh();
  await login(a, 'mahdy');
  const b = await ctx.newPage();
  await b.goto(BASE);
  await settle(b, 1200);
  await logout(b);
  await settle(a, 1200);
  const aAfterOut = await signedInAs(a);
  await shot(a, 'R5-tabA-after-signout-in-tabB.png');
  check('R5', 'Sign out in one tab closes the workspace in the other tab', !aAfterOut, aAfterOut ? `tab A still shows "${aAfterOut}"` : '');

  await login(b, 'salsa');
  await settle(a, 1500);
  const aShows = await signedInAs(a);
  const token = await tokenOwner(a);
  await shot(a, 'R6-tabA-after-account-switch.png');
  check(
    'R6',
    'Tab A never shows one person while holding another person’s token',
    !aShows || (aShows.includes('Mahdy') ? token === 'mahdy@qa.test' : true),
    `tab A shows "${aShows}" but requests use the token of ${token}`,
  );

  api.state.writes.length = 0;
  if (aShows?.includes('Mahdy')) await addTask(a, 'QA-STALE ditulis dari tab Mahdy');
  const w = api.state.writes[0];
  const doc = w ? JSON.parse(JSON.parse(w.body).p) : null;
  const task = doc?.tasks?.upsert?.find((r) => r.doc.title?.includes('QA-STALE'))?.doc;
  check(
    'R7',
    'A stale tab cannot save records under a mix of two identities',
    !w,
    w ? `sent with token=${w.as}; task owner=${task?.owner}, creator=${task?.creator ?? task?.by}` : '',
  );
  await ctx.close();
}

// D. sign out while the logout request fails (server error or flaky network)
{
  const { ctx, page, api } = await fresh();
  await login(page, 'mahdy');
  api.state.failLogout = true;
  await logout(page);
  const left = await tokenOwner(page);
  await page.reload();
  await settle(page, 1500);
  const back = await signedInAs(page);
  await shot(page, 'R8-reload-after-failed-signout.png');
  check('R8', 'A sign-out that looked successful stays signed out after reload', !back, back ? `token left=${left}; reload shows "${back}"` : '');
  await ctx.close();
}

// E. refused refresh token (revoked / signed out elsewhere)
{
  const { ctx, page, api } = await fresh();
  await login(page, 'mahdy');
  await spa(page, '/settings');
  await page.getByRole('button', { name: 'Shown', exact: true }).or(page.getByRole('radio', { name: 'Shown', exact: true })).first().click();
  await settle(page);
  api.state.revoked = true;
  await page.evaluate(() => {
    const k = Object.keys(localStorage).find((x) => x.endsWith('-auth-token'));
    const s = JSON.parse(localStorage.getItem(k));
    s.expires_at = 1;
    localStorage.setItem(k, JSON.stringify(s));
  });
  await page.reload();
  await settle(page, 1500);
  check('R9', 'A revoked session shows the sign-in screen on reload', (await emailBox(page).count()) === 1);
  api.state.revoked = false;
  await login(page, 'salsa');
  await spa(page, '/oversight');
  const path = new URL(page.url()).pathname;
  const pref = await page.evaluate(() => JSON.parse(localStorage.getItem('dwdg-one-proto-session')).preview ?? false);
  await shot(page, 'R10-member-inherits-preview.png');
  check('R10', 'Admin “Release preview” does not carry to the next account', !pref, `member Salsa: preview=${pref}, /oversight resolves to ${path}`);
  await ctx.close();
}

// F. account states
{
  const { ctx, page } = await fresh();
  await login(page, 'sekar');
  await shot(page, 'R11-pending.png');
  const waiting = await page.getByText('You’re almost in').count();
  const form = await emailBox(page).count();
  const out = await page.getByRole('button', { name: 'Use another account' }).count();
  check('R11', 'Pending member is told they are waiting for approval and can leave', waiting === 1 && out === 1, `waiting screen=${waiting}, login form again=${form}, sign-out button=${out}, token=${await tokenOwner(page)}`);
  await ctx.close();
}
{
  const { ctx, page } = await fresh();
  await login(page, 'eko');
  const paused = await page.getByText('Your access is paused').count();
  await page.getByRole('button', { name: 'Use another account' }).click();
  await emailBox(page).waitFor();
  await settle(page);
  check('R12', 'Paused member is blocked and can switch account', paused === 1 && !(await tokenOwner(page)));
  await ctx.close();
}

// G. a temporary server error during start-up
{
  const { ctx, page, api } = await fresh();
  await login(page, 'mahdy');
  api.state.failLink = true;
  await page.reload();
  await settle(page, 2000);
  const form = await emailBox(page).count();
  await shot(page, 'R13-temporary-error.png');
  check('R13', 'A temporary server error is reported as an error, not as being signed out', form === 0, `login form shown=${form}, token still stored=${await tokenOwner(page)}`);
  api.state.failLink = false;
  await page.getByRole('button', { name: 'Reload' }).click();
  await accountBtn(page).waitFor();
  check('R19', 'Reload on the error screen brings the person back', !!(await signedInAs(page))?.includes('Mahdy'));
  await ctx.close();
}

// H. the token changes under a tab before the tab hears about it
{
  const { ctx, page, api } = await fresh();
  await login(page, 'mahdy');
  await spa(page, '/work');
  api.state.writes.length = 0;
  await page.evaluate((s) => {
    const k = Object.keys(localStorage).find((x) => x.endsWith('-auth-token'));
    localStorage.setItem(k, JSON.stringify(s));
  }, session('salsa@qa.test'));
  await addTask(page, 'QA-GUARD must not be sent');
  await settle(page, 1500);
  const shows = await signedInAs(page);
  // routine upkeep may save as Salsa after the reload; the task typed on Mahdy's screen must never leave
  const leaked = api.state.writes.filter((w) => w.body.includes('QA-GUARD')).length;
  check('R15', 'A save is refused when the stored token belongs to another account', !leaked && !!shows?.includes('Salsa'), `leaked saves=${leaked}, tab now shows "${shows}"`);
  await ctx.close();
}

// I. signing out right after a change must not lose it
{
  const { ctx, page, api } = await fresh();
  await login(page, 'salsa');
  api.state.writeDelay = 1500;
  api.state.writes.length = 0;
  await spa(page, '/work');
  const input = page.getByRole('textbox', { name: 'Task title' }).first();
  for (const title of ['QA-LAST one', 'QA-LAST two']) {
    await input.fill(title);
    await input.press('Enter');
  }
  await logout(page);
  await settle(page, 4000);
  const sent = api.state.writes.map((w) => w.as);
  check('R16', 'Changes still being saved at sign out are sent under their own account', sent.length === 2 && sent.every((x) => x === 'salsa@qa.test') && !(await tokenOwner(page)), `sent as ${sent.join(',')}; token=${await tokenOwner(page)}`);
  await ctx.close();
}

// J. never invited: back to the form, without a reload loop
{
  const { ctx, page, api } = await fresh();
  api.state.notInvited = true;
  let loads = 0;
  page.on('load', () => loads++);
  await emailBox(page).fill('salsa@qa.test');
  await page.locator('input[type="password"]').first().fill('qa-password-123');
  await page.locator('form button[type="submit"]').click();
  await settle(page, 4000);
  check('R17', 'An uninvited account ends on the sign-in form with no token and no reload loop', (await emailBox(page).count()) === 1 && !(await tokenOwner(page)) && loads <= 3, `page loads=${loads}`);
  await ctx.close();
}

// K. each person lands in their own division
{
  const { ctx, page } = await fresh();
  await login(page, 'mahdy');
  const text = await page.locator('aside, nav').first().innerText();
  check('R18', 'Admin of SnG starts in the SnG workspace', /SnG|Strategy/.test(text) && !/External Engag/.test(text));
  await ctx.close();
}

check('R14', 'No uncaught page errors',!errors.length, [...new Set(errors)].join(' | '));
await browser.close();
console.log(`\n${results.filter((r) => r.ok).length} passed, ${results.filter((r) => !r.ok).length} failed`);
