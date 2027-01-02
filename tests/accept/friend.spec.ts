// A match between two browsers, over the real room server: one opens a room, the other follows its link, and both play the same game.
// `npm run together` plays a whole match of 20 minutes over a poor connection.

import { expect, test, type Browser, type Page } from '@playwright/test';
import { read, type Hook, type Hooked } from './page.ts';

const ROOMS = 'rooms=http://localhost:8787';

/** A browser of its own, with a small picture, because two are drawn in software at once. `target` makes Twin Shores quicker to win. */
async function person(browser: Browser, baseURL: string, address: string, target?: number): Promise<Page> {
  const page = await (await browser.newContext({ baseURL, viewport: { width: 640, height: 400 } })).newPage();
  if (target !== undefined) {
    await page.route(/\/assets\/main-.*\.js$/, async (route) => {
      const response = await route.fetch(), code = await response.text();
      const easy = code.replace(/("Goal":\{"first":31,"target":)780/, `$1${target}`);
      expect(easy, 'the goal of Twin Shores was not found').not.toBe(code);
      await route.fulfill({ response, body: easy });
    });
  }
  await page.goto(address);
  await page.waitForFunction(() => {
    const h = (globalThis as Hooked).__engineTest;
    return h !== undefined && (h.ready || h.error !== undefined);
  });
  expect((await read(page)).error).toBeUndefined();
  return page;
}

/** Waits until the page's report fits. If it never does, the failure says what the report was. */
const until = (page: Page, what: (f: Hook['info']) => boolean, timeout = 60_000): Promise<void> =>
  expect.poll(async () => {
    const { info } = await read(page);
    return what(info) ? 'as expected' : { tick: info.tick, winner: info.winner, ui: info.ui.state, friend: info.friend };
  }, { timeout }).toBe('as expected');

/** The scripted player flies for both. Nothing is drawn meanwhile: drawing two games in software leaves no time to play them. */
async function play(...pages: Page[]): Promise<void> {
  for (const page of pages) await page.evaluate(() => (globalThis as Hooked).__engineTest!.autopilot('duelist', true));
}

/** Opens a room in one browser and joins it in another by its link, until both play. */
async function pair(browser: Browser, baseURL: string, options: string, target?: number): Promise<[Page, Page]> {
  const host = await person(browser, baseURL, `/?${ROOMS}${options}`, target);
  await host.getByText('Play with a friend').click();
  await host.getByRole('button', { name: 'Open a room' }).click();
  const link = await host.locator('.friend-link').inputValue();
  expect(link).toMatch(/#join=[A-Z]{6}$/);
  await expect(host.locator('.friend-qr')).toBeVisible();
  const guest = await person(browser, baseURL, `/?${ROOMS}${options}${new URL(link).hash}`, target);
  await guest.getByRole('button', { name: 'Join' }).click();
  for (const page of [host, guest]) await until(page, (i) => i.friend.started && i.ui.state === 'play' && i.level === 'twin-shores');
  return [host, guest];
}

for (const [way, options] of [['direct', ''], ['room', '&direct=0']] as const) {
  test(`two browsers play the same match, ${way === 'direct' ? 'connected directly' : 'through the room'}`, async ({ browser, baseURL }) => {
    test.setTimeout(300_000);
    const [host, guest] = await pair(browser, baseURL!, options);
    await play(host, guest);
    for (const page of [host, guest]) await until(page, (i) => i.friend.agreed >= 4 && i.friend.way === way);
    const [a, b] = [(await read(host)), (await read(guest))];
    expect([a.info.friend.seat, b.info.friend.seat]).toEqual([0, 1]);
    expect([a.info.friend.mended, b.info.friend.mended]).toEqual([0, 0]);
    expect([...a.warnings, ...b.warnings]).toEqual([]);
    // Each looks at their own carpet, on opposite shores.
    expect(a.info.player![2]).toBeGreaterThan(0);
    expect(b.info.player![2]).toBeLessThan(0);

    // One pauses, and the other is told; then they go on.
    await guest.keyboard.press('KeyP');
    await expect(guest.getByText('Paused for both of you')).toBeVisible();
    await expect(host.getByText('Your friend has paused')).toBeVisible();
    await guest.getByRole('button', { name: 'Resume' }).click();
    const { tick } = (await read(host)).info;
    await until(host, (i) => i.tick > tick + 30);

    // One loads the page again, and is back in the match at the same seat.
    await guest.reload();
    await guest.getByRole('button', { name: 'Join' }).click({ timeout: 60_000 });
    await until(guest, (i) => i.friend.started && i.friend.seat === 1 && i.tick > tick && i.friend.agreed >= 2);

    // One leaves, and the computer flies on for them.
    await guest.keyboard.press('KeyP');
    await guest.getByRole('button', { name: 'Leave' }).click();
    await expect(host.getByText('Your friend has left.')).toBeVisible();
    await until(guest, (i) => i.ui.state === 'menu' && !i.friend.started);
    for (const page of [host, guest]) await page.context().close();
  });
}

test('one player wins, the other sees it, and both play again', async ({ browser, baseURL }) => {
  test.setTimeout(300_000);
  const pages = await pair(browser, baseURL!, '', 40);
  await play(...pages);
  for (const page of pages) await until(page, (i) => i.winner >= 0 && i.ui.state !== 'play', 150_000);
  const [a, b] = [(await read(pages[0])).info, (await read(pages[1])).info];
  expect(b.winner).toBe(a.winner);
  // A computer that runs several ticks between two pictures may be a few past the win when its end screen opens. The win itself is at one time.
  expect(Math.abs(b.tick - a.tick)).toBeLessThanOrEqual(6);
  const took = await pages[0].getByText(/The match took/).textContent();
  expect(took).toMatch(/\d+ min \d+ s/);
  await expect(pages[1].getByText(took!)).toBeVisible();
  expect([a.friend.mended, b.friend.mended]).toEqual([0, 0]);
  const winner = pages[a.winner]!, loser = pages[1 - a.winner]!;
  await expect(winner.getByText('You restored the balance')).toBeVisible();
  await expect(loser.getByText('Your friend restored the balance')).toBeVisible();

  await loser.getByRole('button', { name: 'Play again' }).click();
  await expect(loser.getByText('You are ready.')).toBeVisible();
  await expect(winner.getByText('Your friend wants to play again.')).toBeVisible();
  await winner.getByRole('button', { name: 'Play again' }).click();
  for (const page of pages) await until(page, (i) => i.winner === -1 && i.ui.state === 'play' && i.castle === null && i.friend.started);
  const { friend } = (await read(pages[0])).info;
  for (const page of pages) await until(page, (i) => i.friend.agreed >= friend.agreed + 2 && i.friend.mended === 0);
  for (const page of pages) await page.context().close();
});

test('a wrong code says so, and a phone is told to use a computer', async ({ browser, baseURL }) => {
  const page = await person(browser, baseURL!, `/?${ROOMS}`);
  await page.getByText('Play with a friend').click();
  await page.getByRole('button', { name: 'Join with a code' }).click();
  await page.locator('.friend-field').pressSequentially('sws');
  await page.getByRole('button', { name: 'Join' }).click();
  await expect(page.getByText('A code has six letters.')).toBeVisible();
  await page.locator('.friend-field').fill('zzzzzz');
  await page.locator('.friend-field').press('Enter');
  await expect(page.getByText('There is no room with that code.')).toBeVisible();
  await page.context().close();

  const phone = await (await browser.newContext({ baseURL: baseURL!, viewport: { width: 390, height: 800 }, isMobile: true, hasTouch: true })).newPage();
  await phone.goto('/#join=ABCDEF');
  await expect(phone.getByText('This game needs a computer')).toBeVisible();
  await phone.context().close();
});
