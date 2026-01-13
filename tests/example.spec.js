// @ts-check
const { test, expect } = require('@playwright/test');

test.describe('Example Tests', () => {
  test('should scan homepage for accessibility', async ({ page }) => {
    // Navigate to a page - accessibility scan happens automatically after
    await page.goto('https://example.com');
    
    // Your normal test assertions
    await expect(page).toHaveTitle(/Example Domain/);
  });

  test('should scan a page with potential issues', async ({ page }) => {
    // Set up a page with intentional accessibility issues
    await page.setContent(`
      <!DOCTYPE html>
      <html>
        <head><title>Test Page</title></head>
        <body>
          <h1>Test Page</h1>
          
          <!-- Missing alt text - a11y violation -->
          <img src="test.jpg">
          
          <!-- Low contrast text - potential violation -->
          <p style="color: #ddd; background: #fff;">Hard to read text</p>
          
          <!-- Empty button - a11y violation -->
          <button></button>
          
          <!-- Good example -->
          <a href="/about">About us</a>
        </body>
      </html>
    `);

    // The accessibility scan will find issues and attach them to the report
    await expect(page.locator('h1')).toBeVisible();
  });
});
