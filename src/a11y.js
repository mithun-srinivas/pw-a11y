/**
 * axe-core integration for accessibility scanning
 */

const axeCore = require('axe-core');
const { getConfig, buildAxeOptions, buildAxeContext } = require('./config.js');

/**
 * Inject axe-core into the page and run accessibility scan
 * @param {import('@playwright/test').Page} page - Playwright page object
 * @returns {Promise<object>} axe-core results
 */
async function runAxeScan(page) {
  const config = getConfig();
  
  // Wait if configured
  if (config.timeoutMs > 0) {
    await page.waitForTimeout(config.timeoutMs);
  }

  // Inject axe-core source into the page
  await page.evaluate(axeCore.source);

  // Build options and context
  const axeOptions = buildAxeOptions(config);
  const axeContext = buildAxeContext(config);

  // Run axe-core in the browser context
  const results = await page.evaluate(
    ({ context, options }) => {
      return window.axe.run(context, options);
    },
    { context: axeContext, options: axeOptions }
  );

  return results;
}

/**
 * Format violation for display
 * @param {object} violation 
 * @returns {string}
 */
function formatViolation(violation) {
  const nodes = violation.nodes.map((node, i) => {
    const target = node.target.join(' > ');
    const failureSummary = node.failureSummary || '';
    return `    ${i + 1}. ${target}\n       ${failureSummary.replace(/\n/g, '\n       ')}`;
  }).join('\n');

  return `
[${violation.impact?.toUpperCase() || 'UNKNOWN'}] ${violation.id}: ${violation.description}
  Help: ${violation.helpUrl}
  Elements (${violation.nodes.length}):
${nodes}
`;
}

/**
 * Create a summary of the scan results
 * @param {object} results - axe-core results
 * @returns {object} Summary object
 */
function createSummary(results) {
  return {
    url: results.url,
    timestamp: results.timestamp,
    violations: results.violations?.length || 0,
    incomplete: results.incomplete?.length || 0,
    passes: results.passes?.length || 0,
    inapplicable: results.inapplicable?.length || 0,
    violationsByImpact: {
      critical: results.violations?.filter(v => v.impact === 'critical').length || 0,
      serious: results.violations?.filter(v => v.impact === 'serious').length || 0,
      moderate: results.violations?.filter(v => v.impact === 'moderate').length || 0,
      minor: results.violations?.filter(v => v.impact === 'minor').length || 0,
    },
  };
}

/**
 * Check if results should cause test failure
 * @param {object} results - axe-core results
 * @returns {boolean}
 */
function shouldFail(results) {
  const config = getConfig();
  return config.failOnViolations && results.violations?.length > 0;
}

/**
 * Generate error message for violations
 * @param {object} results - axe-core results
 * @returns {string}
 */
function generateErrorMessage(results) {
  if (!results.violations || results.violations.length === 0) {
    return '';
  }

  const header = `\n${'='.repeat(60)}\nACCESSIBILITY VIOLATIONS FOUND: ${results.violations.length}\n${'='.repeat(60)}\n`;
  const violations = results.violations.map(formatViolation).join('\n');
  
  return header + violations;
}

module.exports = {
  runAxeScan,
  formatViolation,
  createSummary,
  shouldFail,
  generateErrorMessage,
};
