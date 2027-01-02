// Plays a whole match between two real browsers over a poor connection, at the pace of a real one, and checks what docs/PLAN.md asks of phase 9:
// that both see the same game to its end. Build the game first (`npm run build`).
//
//   npm run together            until a castle wins, or 20 minutes of play
//   npm run together -- 2       2 minutes
//   npm run together -- 20 room everything through the room server

import { spawn, type ChildProcess } from 'node:child_process';
import { chromium, type Page } from '@playwright/test';

const minutes = Number(process.argv[2] ?? 20), through = process.argv[3] === 'room' ? '&direct=0' : '';
const SITE = 'http://localhost:4174', ROOMS = 'http://localhost:8788';
/** 150 ms there and back, 30 ms uneven, 2% lost. Each page spoils what it receives. */
const ADDRESS = `/?rooms=${ROOMS}&net=75,30,0.02${through}`;

interface Info { tick: number; winner: number; ui: { state: string }; friend: { started: boolean; agreed: number; mended: number; delay: number; way: string; notice: string } }
const info = (page: Page): Promise<Info> => page.evaluate(() => JSON.parse(JSON.stringify((globalThis as unknown as { __engineTest: { info: unknown } }).__engineTest.info)) as never);
const wait = (ms: number): Promise<void> => new Promise((done) => { setTimeout(done, ms); });

const servers: ChildProcess[] = [
  spawn('npx', ['vite', 'preview', '--port', '4174', '--strictPort'], { stdio: 'ignore', detached: true }),
  spawn('npx', ['wrangler', 'dev', '--port', '8788', '--show-interactive-dev-session=false'], { cwd: 'rooms', stdio: 'ignore', detached: true, env: { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false' } }),
];
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  for (const url of [SITE, ROOMS]) {
    for (let tries = 0; !(await fetch(url).then((r) => r.ok, () => false)); tries++) {
      if (tries > 60) throw new Error(`${url} does not answer`);
      await wait(500);
    }
  }
  const pages: Page[] = [];
  for (let i = 0; i < 2; i++) pages.push(await (await browser.newContext({ baseURL: SITE, viewport: { width: 1000, height: 640 } })).newPage());
  const [host, guest] = pages as [Page, Page];
  await host.goto(ADDRESS);
  await host.getByText('Play with a friend').click({ timeout: 60_000 });
  await host.getByRole('button', { name: 'Open a room' }).click();
  const link = await host.locator('.friend-link').inputValue();
  await host.screenshot({ path: 'test-results/together-room.png' });
  await guest.goto(ADDRESS + new URL(link).hash);
  await guest.getByRole('button', { name: 'Join' }).click({ timeout: 60_000 });
  for (const page of pages) {
    while (!(await info(page)).friend.started) await wait(250);
    await page.evaluate(() => { (globalThis as unknown as { __engineTest: { autopilot(mind: string, undrawn: boolean): void } }).__engineTest.autopilot('duelist', true); });
  }
  console.log('Both are in the match.');
  const began = Date.now(), first = (await info(host)).tick;
  let a = await info(host), b = await info(guest);
  for (let said = 0; a.tick - first < minutes * 60 * 30 && a.winner < 0;) {
    await wait(1000);
    [a, b] = [await info(host), await info(guest)];
    if (Date.now() - began > (said + 1) * 60_000) {
      said += 1;
      console.log(`${said} min: ticks ${a.tick} and ${b.tick}, ${a.friend.agreed} checks agreed, ${a.friend.mended} times mended, delays ${a.friend.delay} and ${b.friend.delay}, ${a.friend.way}${a.friend.notice === '' ? '' : `, ${a.friend.notice}`}`);
    }
  }
  await wait(3000);
  [a, b] = [await info(host), await info(guest)];
  const seconds = (Date.now() - began - 3000) / 1000;
  console.log(`${(a.tick - first) / 30 / 60} minutes of play in ${(seconds / 60).toFixed(1)}; winners ${a.winner} and ${b.winner}; ${a.friend.agreed} and ${b.friend.agreed} checks agreed; mended ${a.friend.mended} times`);
  await host.screenshot({ path: 'test-results/together-host.png' });
  await guest.screenshot({ path: 'test-results/together-guest.png' });
  const good = a.winner === b.winner && a.friend.mended === 0 && a.friend.agreed > ((a.tick - first) / 60) * 0.9;
  console.log(good ? 'Both saw the same game.' : 'The two games were not the same.');
  process.exitCode = good ? 0 : 1;
} finally {
  await browser.close();
  for (const server of servers) if (server.pid !== undefined) try { process.kill(-server.pid); } catch { /* Gone already. */ }
}
