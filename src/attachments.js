/**
 * Attachment handling for Playwright HTML report
 * Integrates accessibility results directly into the test report
 */

const { createSummary, formatViolation } = require('./a11y.js');

/**
 * Escape HTML special characters
 * @param {string} str 
 * @returns {string}
 */
function escapeHtml(str) {
  if (!str) return '';
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

/**
 * Create a compact text report for inline display
 * @param {object} results - axe-core results
 * @returns {string} Text content
 */
function createInlineReport(results) {
  const summary = createSummary(results);
  
  let report = `
╔══════════════════════════════════════════════════════════════╗
║                    ACCESSIBILITY SCAN                        ║
╚══════════════════════════════════════════════════════════════╝

URL: ${summary.url}
Scanned: ${new Date(summary.timestamp).toLocaleString()}

┌─────────────────────────────────────┐
│  SUMMARY                            │
├─────────────────────────────────────┤
│  ❌ Violations:    ${String(summary.violations).padStart(3)}              │
│  ⚠️  Needs Review:  ${String(summary.incomplete).padStart(3)}              │
│  ✅ Passed:        ${String(summary.passes).padStart(3)}              │
└─────────────────────────────────────┘
`;

  if (summary.violations > 0) {
    report += `
┌─────────────────────────────────────┐
│  VIOLATIONS BY IMPACT               │
├─────────────────────────────────────┤
│  🔴 Critical: ${String(summary.violationsByImpact.critical).padStart(3)}                   │
│  🟠 Serious:  ${String(summary.violationsByImpact.serious).padStart(3)}                   │
│  🟡 Moderate: ${String(summary.violationsByImpact.moderate).padStart(3)}                   │
│  🟢 Minor:    ${String(summary.violationsByImpact.minor).padStart(3)}                   │
└─────────────────────────────────────┘

══════════════════════════════════════════════════════════════
                      VIOLATION DETAILS
══════════════════════════════════════════════════════════════
`;

    results.violations.forEach((v, i) => {
      const impactIcon = {
        critical: '🔴',
        serious: '🟠', 
        moderate: '🟡',
        minor: '🟢'
      }[v.impact] || '⚪';
      
      report += `
${i + 1}. ${impactIcon} [${(v.impact || 'unknown').toUpperCase()}] ${v.id}
   ${v.description}
   
   Help: ${v.helpUrl}
   
   Affected Elements (${v.nodes.length}):
`;
      v.nodes.forEach((node, j) => {
        const selector = node.target.join(' > ');
        report += `   ${j + 1}. ${selector}\n`;
        if (node.failureSummary) {
          const summary = node.failureSummary.split('\n')[0];
          report += `      → ${summary}\n`;
        }
      });
      report += '\n';
    });
  } else {
    report += `
══════════════════════════════════════════════════════════════
✅ NO ACCESSIBILITY VIOLATIONS FOUND
══════════════════════════════════════════════════════════════
`;
  }

  // Add needs review section (incomplete checks)
  if (results.incomplete && results.incomplete.length > 0) {
    report += `
══════════════════════════════════════════════════════════════
                   NEEDS REVIEW (${results.incomplete.length})
══════════════════════════════════════════════════════════════
`;

    results.incomplete.forEach((inc, i) => {
      const impactIcon = {
        critical: '🔴',
        serious: '🟠',
        moderate: '🟡',
        minor: '🟢'
      }[inc.impact] || '⚪';

      report += `
${i + 1}. ${impactIcon} [${(inc.impact || 'unknown').toUpperCase()}] ${inc.id}
   ${inc.description}
   
   Help: ${inc.helpUrl}
   
   Elements to Review (${inc.nodes.length}):
`;
      inc.nodes.forEach((node, j) => {
        const selector = node.target.join(' > ');
        report += `   ${j + 1}. ${selector}\n`;
        if (node.message) {
          report += `      → ${node.message}\n`;
        }
      });
      report += '\n';
    });
  }

  // Add passed tests section
  if (results.passes && results.passes.length > 0) {
    report += `
══════════════════════════════════════════════════════════════
                      PASSED CHECKS (${results.passes.length})
══════════════════════════════════════════════════════════════
`;

    results.passes.forEach((p, i) => {
      const tags = p.tags ? p.tags.filter(t => t.startsWith('wcag') || t.startsWith('best-practice')).join(', ') : '';
      report += `
${i + 1}. ✅ ${p.id}
   ${p.description}
   Elements Passed: ${p.nodes.length}${tags ? `\n   Tags: ${tags}` : ''}
`;
    });
  }

  return report;
}

/**
 * Attach a11y results to the test with annotations
 * @param {object} testInfo - Playwright testInfo object
 * @param {object} results - axe-core results
 */
async function attachResults(testInfo, results) {
  const summary = createSummary(results);
  
  // Add annotations that show as tags in the report
  if (summary.violations > 0) {
    testInfo.annotations.push({
      type: 'a11y-violations',
      description: `${summary.violations} accessibility violation(s) found`
    });
    
    // Add impact-level annotations
    if (summary.violationsByImpact.critical > 0) {
      testInfo.annotations.push({
        type: 'a11y-critical',
        description: `${summary.violationsByImpact.critical} critical`
      });
    }
    if (summary.violationsByImpact.serious > 0) {
      testInfo.annotations.push({
        type: 'a11y-serious', 
        description: `${summary.violationsByImpact.serious} serious`
      });
    }
  } else {
    testInfo.annotations.push({
      type: 'a11y-pass',
      description: 'No accessibility violations'
    });
  }

  // Single text attachment that displays inline in the report
  await testInfo.attach('accessibility-scan', {
    body: Buffer.from(createInlineReport(results)),
    contentType: 'text/plain',
  });
}

module.exports = {
  createInlineReport,
  attachResults,
  escapeHtml,
};
