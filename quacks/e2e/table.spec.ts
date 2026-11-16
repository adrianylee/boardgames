import { expect, test } from '@playwright/test';

test('home page has the potion icon and create form', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle('Quacks All In');
  await expect(page.locator('link[rel="icon"][href="/favicon.svg"]')).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'Create room' })).toBeVisible();
  const icon = await page.request.get('/favicon.svg');
  expect(icon.ok()).toBeTruthy();
});

test('two brewers can meet, chat, pick colors, start and brew', async ({ browser }) => {
  const host = await (await browser.newContext()).newPage();
  const guest = await (await browser.newContext()).newPage();

  await host.goto('/');
  await host.getByLabel('Your name').fill('Hazel');
  await host.getByRole('button', { name: 'Create room' }).click();
  await expect(host).toHaveURL(/\/room\/[a-z]{4}$/);
  const roomUrl = host.url();

  await guest.goto(roomUrl);
  await guest.getByLabel('Your name').fill('Basil');
  await guest.getByRole('button', { name: 'Join room' }).click();
  await expect(host.getByText('Basil')).toBeVisible();

  await guest.getByRole('button', { name: /^Lagoon/ }).click();
  await expect(host.getByText('Lagoon')).toBeVisible();
  await expect(host.getByRole('button', { name: /^Lagoon/ })).toBeDisabled();

  await guest.getByRole('textbox', { name: 'Chat message' }).fill('Hello cauldron!');
  await guest.getByRole('button', { name: 'Send message' }).click();
  await expect(host.getByText('Hello cauldron!')).toBeVisible();

  await host.getByRole('button', { name: 'Start the game' }).click();
  for (const page of [host, guest]) {
    await expect(page.locator('.phase-title')).toContainText(/Brew potions|Fortune teller/, { timeout: 15000 });
  }
  // Clear any fortune choice so brewing can begin.
  for (const page of [host, guest]) {
    const decision = page.locator('.decision');
    if (await decision.count()) await decision.locator('button').first().click();
  }
  await expect(host.locator('.phase-title')).toHaveText('Brew potions', { timeout: 15000 });
  await host.getByRole('button', { name: 'Draw' }).click();
  await expect(host.locator('.labels .chip-drop')).toHaveCount(1, { timeout: 10000 });
  await expect(host.getByText('Explode next draw')).toHaveCount(0);
  await expect(host.getByRole('complementary', { name: 'Token key panel' })).toBeVisible();
  await expect(host.getByRole('region', { name: 'Next shop' })).toBeVisible();
  await expect(host.getByRole('heading', { name: 'Round 1 of 9' })).toBeVisible();
});
