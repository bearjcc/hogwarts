import { expect, test } from '@playwright/test';

async function startLocalGame(page: import('@playwright/test').Page) {
  await page.goto('/');
  await page.getByRole('button', { name: /New local game/i }).click();
  await expect(page.locator('.hand-row .card-tile').first()).toBeVisible({ timeout: 30_000 });
}

test.describe('board contract @1280x720', () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  test('zones visible with correct card ratios', async ({ page }) => {
    await startLocalGame(page);
    await expect(page.locator('.threat-stack')).toBeVisible();
    await expect(page.locator('.market-grid')).toBeVisible();
    await expect(page.locator('.player-band')).toBeVisible();
    await expect(page.locator('.hand-row .card-tile').first()).toBeVisible();

    const portraitRatio = await page
      .locator('.hand-row .card-frame--portrait')
      .first()
      .evaluate((el) => getComputedStyle(el).aspectRatio);
    expect(portraitRatio).toBe('7 / 10');

    const villainRatio = await page
      .locator('.villain-row .card-frame--villain')
      .first()
      .evaluate((el) => getComputedStyle(el).aspectRatio);
    expect(villainRatio).toBe('1170 / 870');
  });

  test('card images load from /images', async ({ page }) => {
    await startLocalGame(page);
    const img = page.locator('.hand-row .card-art img').first();
    await expect(img).toBeVisible();
    const src = await img.getAttribute('src');
    expect(src).toMatch(/\/images\//);
    const ok = await img.evaluate(
      (el) => el instanceof HTMLImageElement && el.complete && el.naturalWidth > 0,
    );
    expect(ok).toBe(true);
  });

  test('market rack is 2x3 face-ups', async ({ page }) => {
    await startLocalGame(page);
    const slots = page.locator('.market-grid .card-tile');
    await expect(slots).toHaveCount(6);
  });

  test('play all and end turn buttons exist', async ({ page }) => {
    await startLocalGame(page);
    await expect(page.getByRole('button', { name: /play all/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /end turn/i })).toBeVisible();
  });

  test('villain focus and keyboard assign after gaining attack', async ({ page }) => {
    await startLocalGame(page);
    await page.getByRole('button', { name: /play all/i }).click();
    await expect(page.locator('.in-play-strip .card-tile').first()).toBeVisible({
      timeout: 5000,
    });
    const villain = page.locator('.villain-slot').first();
    await villain.click();
    await expect(villain).toHaveClass(/focused/);
    const atkPill = page.locator('.hud-stat--atk .hud-stat__val');
    const atkText = await atkPill.textContent();
    if (atkText && Number(atkText) > 0) {
      await page.keyboard.press('+');
      const assignVal = villain.locator('.atk-assign__val');
      await expect(assignVal).not.toHaveText('0', { timeout: 5000 });
    }
  });

  test('hand select then play with Enter', async ({ page }) => {
    await startLocalGame(page);
    const card = page.locator('.hand-row .card-tile').first();
    await card.click();
    await expect(card).toHaveClass(/selected/);
    await page.keyboard.press('Enter');
    await expect(page.locator('.in-play-strip .card-tile').first()).toBeVisible({
      timeout: 5000,
    });
  });
});

test.describe('board contract @1920x1080', () => {
  test.use({ viewport: { width: 1920, height: 1080 } });

  test('board fills viewport without overflow scroll', async ({ page }) => {
    await startLocalGame(page);
    const shell = page.locator('.shell');
    await expect(shell).toBeVisible();
    const box = await shell.boundingBox();
    expect(box?.height).toBeGreaterThan(700);
    const scrollH = await page.evaluate(() => document.documentElement.scrollHeight);
    const viewH = await page.evaluate(() => window.innerHeight);
    expect(scrollH).toBeLessThanOrEqual(viewH + 2);
  });
});
