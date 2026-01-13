/**
 * A11y Hook - Injected into test files to register afterEach accessibility scans
 */

const path = require('path');
const { runAxeScan, shouldFail, generateErrorMessage, createSummary } = require('./a11y.js');
const { attachResults } = require('./attachments.js');
const { getConfig } = require('./config.js');

const debug = process.env.PW_A11Y_DEBUG === '1';

let registered = false;

function register() {
  if (registered) return;
  registered = true;
  
  // Resolve @playwright/test from user's project (where tests are running)
  const cwd = process.cwd();
  const playwrightPath = require.resolve('@playwright/test', {
    paths: [cwd, path.join(cwd, 'node_modules')]
  });
  const { test } = require(playwrightPath);
  
  if (debug) {
    console.log('[pw-a11y-hook] Registering afterEach hook');
  }
  
  test.afterEach(async ({ page, browser }, testInfo) => {
    const config = getConfig();
    
    if (debug) {
      console.log('[pw-a11y] afterEach for:', testInfo.title);
    }
    
    if (!config.enabled) return;
    
    try {
      // Try to get the active page - either from fixture or from browser contexts
      let targetPage = page;
      
      // If the fixture page is blank, search all browser contexts for an active page
      const fixtureUrl = page.url();
      if (fixtureUrl === 'about:blank') {
        const contexts = browser.contexts();
        for (const ctx of contexts) {
          const pages = ctx.pages();
          const activePage = pages.find(p => {
            try {
              const url = p.url();
              return url && url !== 'about:blank' && !url.startsWith('chrome-error://');
            } catch {
              return false;
            }
          });
          if (activePage) {
            targetPage = activePage;
            if (debug) {
              console.log('[pw-a11y] Found active page in browser context');
            }
            break;
          }
        }
      }
      
      const url = targetPage.url();
      
      if (debug) {
        console.log('[pw-a11y] URL:', url);
      }
      
      // Check if page has content worth scanning
      const hasContent = await targetPage.evaluate(() => {
        return document.body?.innerHTML?.trim().length > 0;
      }).catch(() => false);
      
      if (debug) {
        console.log('[pw-a11y] hasContent:', hasContent);
      }
      
      if (url && !url.startsWith('chrome-error://') && (url !== 'about:blank' || hasContent)) {
        if (debug) {
          console.log('[pw-a11y] Scanning:', url);
        }
        
        const results = await runAxeScan(targetPage);
        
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
          !err.message?.includes('Navigation') &&
          !err.message?.includes('has been closed')) {
        if (err.message?.includes('Accessibility violations')) {
          throw err;
        }
        if (debug) {
          console.warn('[pw-a11y] Scan warning:', err.message);
        }
      }
    }
  });
}

module.exports = { register };
