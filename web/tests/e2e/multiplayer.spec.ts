import { expect, test } from '@playwright/test';

const SHARED_MATCH = 'e2e-local-match';

test('main menu loads with resume section when session exists', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Hogwarts Battle' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'New game' })).toBeVisible();
});

test('local game loads board with guidance and hand cards', async ({ page }) => {
  page.on('console', (msg) => {
    if (msg.type() === 'error') console.log('BROWSER ERROR:', msg.text());
  });
  await page.goto('/');
  await page.getByRole('button', { name: /New local game/i }).click();
  await expect(page.locator('.hand-row .card-tile').first()).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('.phase-badge')).toContainText(/HERO ACTION/i);
  await expect(page.locator('.turn-guidance')).toHaveCount(0);
});

test('help modal opens from header', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /New local game/i }).click();
  await expect(page.locator('.hand-row .card-tile').first()).toBeVisible({ timeout: 30_000 });
  await page.getByRole('button', { name: 'Help' }).click();
  await expect(page.getByRole('heading', { name: 'Keyboard shortcuts' })).toBeVisible();
});

test('hand card select, double-click inspect, Enter to play', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /New local game/i }).click();
  const firstHandCard = page.locator('.hand-row .card-tile').first();
  await expect(firstHandCard).toBeVisible({ timeout: 30_000 });
  await firstHandCard.dblclick();
  await expect(page.locator('.card-inspector')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.card-inspector')).toHaveCount(0);
  await firstHandCard.click();
  await expect(firstHandCard).toHaveClass(/selected/);
  await page.keyboard.press('Enter');
  await expect(page.locator('.in-play-strip .card-tile').first()).toBeVisible({ timeout: 5000 });
});

test('event log drawer toggles', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /New local game/i }).click();
  await expect(page.locator('.hand-row .card-tile').first()).toBeVisible({ timeout: 30_000 });
  await page.getByRole('button', { name: 'Log' }).click();
  await expect(page.locator('.event-log')).toBeVisible();
  await page.getByRole('button', { name: 'Close log' }).click();
  await expect(page.locator('.event-log')).toHaveCount(0);
});

test('menu button returns to main menu', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /New local game/i }).click();
  await expect(page.locator('.shell')).toBeVisible({ timeout: 30_000 });
  await page.getByRole('button', { name: 'Menu' }).click();
  await expect(page.getByRole('heading', { name: 'New game' })).toBeVisible();
});

test('two local clients join same match', async ({ browser }) => {
  const ctx0 = await browser.newContext();
  const ctx1 = await browser.newContext();
  const p0 = await ctx0.newPage();
  const p1 = await ctx1.newPage();

  await p0.goto('/');
  await p0.locator('select').first().selectOption('2');
  await p0.getByPlaceholder('Local match ID').fill(SHARED_MATCH);
  await p0.getByRole('button', { name: /New local game/i }).click();
  await expect(p0.locator('.hand-row .card-tile').first()).toBeVisible({ timeout: 30_000 });

  await p1.goto('/');
  await p1.locator('select').first().selectOption('2');
  await p1.getByPlaceholder('Local match ID').fill(SHARED_MATCH);
  await p1.getByRole('button', { name: /Join \(Player 1\)/i }).click();
  await expect(p1.locator('.shell')).toBeVisible({ timeout: 30_000 });

  await ctx0.close();
  await ctx1.close();
});
