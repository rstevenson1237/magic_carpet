// The review page, on which a person judges the art: in a level's light, a model must stand out from what is behind it.

import { expect, test } from '@playwright/test';

test('the review page shows a model in the light of a level', async ({ page }) => {
  await page.goto('/review/');
  await page.getByText('hoarder', { exact: true }).click();
  await expect(page.getByLabel('Light')).toHaveValue('first-flight');
  // The share of the large picture that is clearly another colour than its lowest corner, where only the background is.
  await expect.poll(() => page.locator('canvas').first().evaluate((canvas: HTMLCanvasElement) => {
    const { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height), last = data.length - 4;
    let other = 0;
    for (let i = 0; i < data.length; i += 4) if (Math.abs(data[i]! - data[last]!) + Math.abs(data[i + 2]! - data[last + 2]!) > 90) other++;
    return other / (data.length / 4);
  })).toBeGreaterThan(0.1);
});
