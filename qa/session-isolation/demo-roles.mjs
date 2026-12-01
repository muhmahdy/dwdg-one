// Blackbox QA: role-to-role isolation in one browser, demo mode.
// Run: (frontend) npx vite --mode demo --port 5199   then: node qa/session-isolation/demo-roles.mjs
import { chromium } from 'playwright-core';
import { mkdir } from 'node:fs/promises';

const BASE = process.env.BASE ?? 'http://127.0.0.1:5199';
const SHOTS = new URL('./shots/', import.meta.url);
await mkdir(SHOTS, { recursive: true });

const PEOPLE = {
  admin: 'Mahdy',
  member: 'Salsa Nabila',
  vp: 'Raka Pratama',
  president: 'Fadhil Akbar',
  hrDirector: 'Kirana Dewi',
  eeDirector: 'Rani Kusuma',
  mcitDirector: 'Galih Permana',
  fnlDirector: 'Daniel Simanjuntak',
  consDirector: 'Reza Mahendra',
  pending: 'Sekar Ayu',
};

const results = [];
const check = (id, name, ok, detail = '') => {
  results.push({ id, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${id}  ${name}${detail ? `\n        ${detail}` : ''}`);
};

const browser = await chromium.launch({ channel: 'chrome' });
const errors = [];
async function fresh() {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(BASE);
  return { ctx, page };
}
const settle = (p) => p.waitForTimeout(350);
const accountBtn = (p) => p.getByRole('button', { name: 'Your account, Settings and Organization' });

async function login(page, name) {
  const google = page.getByRole('button', { name: 'Continue with Google' });
  const row = page.getByRole('button').filter({ hasText: name }).first();
  await google.or(row).first().waitFor();
  if (await google.isVisible()) await google.click();
  await row.click();
  await settle(page);
}
async function logout(page) {
  await accountBtn(page).click();
  await page.getByRole('menuitem', { name: 'Sign out' }).click();
  await page.getByRole('button', { name: 'Continue with Google' }).waitFor();
}
const stored = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('dwdg-one-proto-session') ?? '{}'));
const spa = (p, path) =>
  p.evaluate((to) => {
    history.pushState({}, '', to);
    dispatchEvent(new PopStateEvent('popstate'));
  }, path);
async function addTask(page, title) {
  await spa(page, '/work');
  const input = page.getByRole('textbox', { name: 'Task title' }).first();
  await input.fill(title);
  await input.press('Enter');
  await settle(page);
}

// 1. every role signs in and out cleanly, and its identity does not carry over
{
  const { ctx, page } = await fresh();
  const bad = [];
  for (const [role, name] of Object.entries(PEOPLE)) {
    if (role === 'pending') continue;
    await login(page, name);
    const label = await accountBtn(page).innerText();
    if (!label.includes(name.split(' ')[0])) bad.push(`${role}: sidebar shows "${label.replace(/\n/g, ' / ')}"`);
    await spa(page, '/settings');
    await settle(page);
    const adminSection = await page.getByText('Organization settings. Only the Admin sees this section.').count();
    if ((role === 'admin') !== adminSection > 0) bad.push(`${role}: admin section visible=${adminSection > 0}`);
    await logout(page);
    const s = await stored(page);
    if (s.me || s.ws || s.preview) bad.push(`${role}: stored after sign out ${JSON.stringify(s)}`);
  }
  check('D1', 'Each role signs in and out in one browser without carrying identity or admin section', !bad.length, bad.join(' | '));

  await login(page, PEOPLE.pending);
  check('D2', 'Pending member sees the waiting screen', (await page.getByText('You’re almost in').count()) === 1);
  await ctx.close();
}

// 2. browser Back after sign out must not reopen the workspace
{
  const { ctx, page } = await fresh();
  await login(page, PEOPLE.admin);
  await spa(page, '/settings');
  await settle(page);
  await logout(page);
  await page.goBack();
  await settle(page);
  check('D3', 'Browser Back after sign out stays signed out', (await accountBtn(page).count()) === 0);
  await ctx.close();
}

// 3. Undo history must belong to one person
{
  const { ctx, page } = await fresh();
  const title = 'QA-UNDO task milik Salsa';
  await login(page, PEOPLE.member);
  await addTask(page, title);
  const before = await page.getByText(title).count();
  await logout(page);
  await login(page, PEOPLE.admin);
  await page.locator('body').click({ position: { x: 700, y: 5 } });
  await page.keyboard.press('Control+z');
  await settle(page);
  const toast = await page.getByText(/Undone/).allInnerTexts();
  await page.screenshot({ path: new URL('D4-undo-cross-user.png', SHOTS).pathname.slice(1) });
  await logout(page);
  await login(page, PEOPLE.member);
  await spa(page, '/work');
  await settle(page);
  const after = await page.getByText(title).count();
  check(
    'D4',
    'Ctrl+Z by the next person cannot undo the previous person’s change',
    before > 0 && after > 0 && !toast.length,
    `task visible to Salsa before=${before} after=${after}; toast for Mahdy: ${JSON.stringify(toast)}`,
  );
  await ctx.close();
}

// 4. the Undo toast must not survive sign out
{
  const { ctx, page } = await fresh();
  await login(page, PEOPLE.member);
  await addTask(page, 'QA-TOAST rahasia Salsa');
  await logout(page);
  const undoBtn = await page.getByRole('button', { name: 'Undo' }).count();
  await page.screenshot({ path: new URL('D5-toast-after-signout.png', SHOTS).pathname.slice(1) });
  check('D5', 'No toast / Undo button left on the sign-in screen', undoBtn === 0, `Undo buttons on sign-in screen: ${undoBtn}`);
  await ctx.close();
}

// 5. in-app Back history must not lead the next person to the previous person's pages
{
  const { ctx, page } = await fresh();
  await login(page, PEOPLE.admin);
  await spa(page, '/settings');
  await settle(page);
  await spa(page, '/organisation');
  await settle(page);
  await logout(page);
  await login(page, PEOPLE.member);
  const back = page.getByRole('button', { name: 'Previous page' }).first();
  const found = await back.count();
  const enabled = found ? await back.isEnabled() : false;
  let landed = '';
  if (enabled) {
    await back.click();
    await settle(page);
    landed = new URL(page.url()).pathname;
  }
  check(
    'D6',
    'The next person starts with an empty in-app Back history',
    found > 0 && !enabled,
    found ? `Back enabled=${enabled}; clicking it goes to "${landed}"` : 'Back button not found',
  );
  await ctx.close();
}

// 6. search text typed by one person must not be pre-filled for the next
{
  const { ctx, page } = await fresh();
  const box = () => page.getByRole('textbox', { name: 'Find a project' });
  await login(page, PEOPLE.admin);
  await spa(page, '/projects');
  await box().fill('QA-FILTER');
  await logout(page);
  await login(page, PEOPLE.member);
  await spa(page, '/projects');
  const val = await box().inputValue();
  check('D7', 'Search text is cleared between accounts', val !== 'QA-FILTER', `Salsa sees search box value "${val}"`);
  await ctx.close();
}

// 7. two tabs, one browser
{
  const { ctx, page: a } = await fresh();
  await login(a, PEOPLE.admin);
  const b = await ctx.newPage();
  await b.goto(BASE);
  await accountBtn(b).waitFor();
  await logout(b);
  await settle(a);
  check('D8', 'Sign out in one tab signs out the other tab', (await accountBtn(a).count()) === 0, 'tab A must show the sign-in screen');
  await login(b, PEOPLE.member);
  if (await accountBtn(a).count()) {
    // an ordinary preference change in the stale tab
    await spa(a, '/settings');
    await settle(a);
    await a.getByRole('button', { name: 'Dark', exact: true }).or(a.getByRole('radio', { name: 'Dark', exact: true })).first().click();
    await settle(a);
  }
  await b.reload();
  await accountBtn(b).waitFor();
  const who = (await accountBtn(b).innerText()).replace(/\n/g, ' / ');
  check('D9', 'A stale tab cannot change who the other tab is signed in as', who.includes('Salsa'), `tab B signed in as Salsa, after reload shows "${who}"`);
  await ctx.close();
}

check('D10', 'No uncaught page errors', !errors.length, [...new Set(errors)].join(' | '));
await browser.close();
console.log(`\n${results.filter((r) => r.ok).length} passed, ${results.filter((r) => !r.ok).length} failed`);
