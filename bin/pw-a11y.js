#!/usr/bin/env node

/**
 * pw-a11y CLI - Accessibility testing wrapper for Playwright
 * 
 * Usage: npx pw-a11y test [playwright-args...]
 * 
 * Environment variables:
 *   PW_A11Y=1              Enable/disable scans (default: 1)
 *   PW_A11Y_FAIL=0         Fail test on violations (default: 0)
 *   PW_A11Y_TAGS=wcag2a    Comma-separated axe rule tags
 *   PW_A11Y_TIMEOUT_MS=0   Wait before scan (default: 0)
 */

const { run } = require('../src/runner.js');

const args = process.argv.slice(2);

// Enable a11y by default when using this CLI
process.env.PW_A11Y = process.env.PW_A11Y ?? '1';

run(args).catch((err) => {
  console.error('pw-a11y error:', err.message);
  process.exit(1);
});
