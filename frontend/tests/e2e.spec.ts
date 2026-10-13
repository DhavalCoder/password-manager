import { test, expect } from '@playwright/test';

test.describe('VaultGuru End-to-End', () => {
  test('should redirect to welcome page when not logged in', async ({ page }) => {
    await page.goto('http://localhost:5173/');
    await expect(page).toHaveURL(/.*\/welcome/);
    await expect(page.locator('text=Zero-Knowledge Security')).toBeVisible();
  });

  test('should allow a user to navigate to login', async ({ page }) => {
    await page.goto('http://localhost:5173/welcome');
    await page.click('text=Sign In');
    await expect(page).toHaveURL(/.*\/login/);
    await expect(page.getByRole('button', { name: 'Sign In' })).toBeVisible();
  });

  test('marketing page has pricing and legal links', async ({ page }) => {
    await page.goto('http://localhost:5173/welcome');
    await expect(page.locator('text=Forever free for individuals')).toBeVisible();
    
    await page.click('text=Privacy Policy');
    await expect(page).toHaveURL(/.*\/legal/);
    await expect(page.locator('text=Legal & Privacy Center')).toBeVisible();
  });
});
