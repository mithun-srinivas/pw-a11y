/**
 * Playwright fixtures for automatic accessibility testing
 * 
 * This module extends Playwright's test fixtures to automatically
 * run accessibility scans after each test without modifying test files.
 */

const { runAxeScan, shouldFail, generateErrorMessage, createSummary } = require('./a11y.js');
const { attachResults } = require('./attachments.js');
const { getConfig } = require('./config.js');

const debug = process.env.PW_A11Y_DEBUG === '1';

/**
 * Create extended test fixtures with automatic a11y scanning
 * @param {object} playwrightTest - The @playwright/test module from user's project
 * @returns {object} Extended test and expect
 */
function createFixtures(playwrightTest) {
  const { test: base, expect: baseExpect } = playwrightTest;
  
  if (debug) {
    console.log('[pw-a11y-fixtures] Creating extended fixtures, base.extend:', typeof base.extend);
  }
  
  /**
   * Extended test fixtures with automatic a11y scanning
   * 
   * The magic happens in the page fixture - we wrap the original page
   * and add automatic afterEach-style behavior via the use callback
   */
  const test = base.extend({
    /**
     * Override the page fixture to add automatic a11y scanning
     * This runs after each test completes (when the fixture is torn down)
     */
    page: async ({ page }, use, testInfo) => {
      const config = getConfig();
      
      if (debug) {
        console.log('[pw-a11y-fixtures] PAGE FIXTURE CALLED for:', testInfo.title);
      }
      
      // Let the test run with the original page
      await use(page);
      
      if (debug) {
        console.log('[pw-a11y-fixtures] PAGE FIXTURE TEARDOWN for:', testInfo.title);
      }
      
      // After test completes, run a11y scan if enabled
      if (config.enabled) {
        try {
          // Check if we're on a valid page (not blank/closed)
          const url = page.url();
          
          // Check if page has content worth scanning
          const hasContent = await page.evaluate(() => document.body?.innerHTML?.trim().length > 0).catch(() => false);
          
          if (url && !url.startsWith('chrome-error://') && (url !== 'about:blank' || hasContent)) {
            const results = await runAxeScan(page);
            
            // Attach results to the HTML report
            await attachResults(testInfo, results);
            
            // Log summary to console
            const summary = createSummary(results);
            if (summary.violations > 0) {
              console.log(`\n[pw-a11y] ${testInfo.title}: Found ${summary.violations} violation(s)`);
            }
            
            // Fail test if configured and violations found
            if (shouldFail(results)) {
              const errorMsg = generateErrorMessage(results);
              throw new Error(`Accessibility violations found${errorMsg}`);
            }
          }
        } catch (err) {
          // Don't fail on scan errors if the page was closed/navigated away
          if (!err.message?.includes('Target closed') && 
              !err.message?.includes('Navigation')) {
            // Re-throw a11y failures
            if (err.message?.includes('Accessibility violations')) {
              throw err;
            }
            // Log other errors but don't fail the test
            console.warn(`[pw-a11y] Warning: Could not complete scan: ${err.message}`);
          }
        }
      }
    },
  });

  return { test, expect: baseExpect };
}

module.exports = { createFixtures };
