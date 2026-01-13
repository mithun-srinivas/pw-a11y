/**
 * Configuration handling for pw-a11y
 * Reads from environment variables with sensible defaults
 */

/**
 * Parse boolean environment variable
 * @param {string|undefined} value 
 * @param {boolean} defaultValue 
 * @returns {boolean}
 */
function parseBool(value, defaultValue) {
  if (value === undefined || value === '') return defaultValue;
  return value === '1' || value.toLowerCase() === 'true';
}

/**
 * Parse integer environment variable
 * @param {string|undefined} value 
 * @param {number} defaultValue 
 * @returns {number}
 */
function parseNumber(value, defaultValue) {
  if (value === undefined || value === '') return defaultValue;
  const parsed = parseInt(value, 10);
  return isNaN(parsed) ? defaultValue : parsed;
}

/**
 * Parse comma-separated list environment variable
 * @param {string|undefined} value 
 * @param {string[]} defaultValue 
 * @returns {string[]}
 */
function parseList(value, defaultValue) {
  if (value === undefined || value === '') return defaultValue;
  return value.split(',').map(s => s.trim()).filter(Boolean);
}

/**
 * Get a11y configuration from environment variables
 * @returns {object} Configuration object
 */
function getConfig() {
  return {
    // Enable/disable a11y scans
    enabled: parseBool(process.env.PW_A11Y, true),
    
    // Whether to fail tests on accessibility violations
    failOnViolations: parseBool(process.env.PW_A11Y_FAIL, false),
    
    // axe-core rule tags to run (empty = all rules)
    tags: parseList(process.env.PW_A11Y_TAGS, []),
    
    // Timeout in ms to wait before running scan
    timeoutMs: parseNumber(process.env.PW_A11Y_TIMEOUT_MS, 0),
    
    // Selectors to exclude from analysis
    exclude: parseList(process.env.PW_A11Y_EXCLUDE, []),
    
    // Include specific elements only (empty = whole page)
    include: parseList(process.env.PW_A11Y_INCLUDE, []),
  };
}

/**
 * Build axe-core options from config
 * @param {object} config 
 * @returns {object} axe-core run options
 */
function buildAxeOptions(config) {
  const options = {
    resultTypes: ['violations', 'incomplete', 'passes'],
  };

  if (config.tags.length > 0) {
    options.runOnly = {
      type: 'tag',
      values: config.tags,
    };
  }

  return options;
}

/**
 * Build axe-core context from config
 * @param {object} config 
 * @returns {object} axe-core context
 */
function buildAxeContext(config) {
  const context = {};

  if (config.include.length > 0) {
    context.include = config.include.map(s => [s]);
  }

  if (config.exclude.length > 0) {
    context.exclude = config.exclude.map(s => [s]);
  }

  // Return document if no specific context
  return Object.keys(context).length > 0 ? context : { include: [['html']] };
}

module.exports = {
  getConfig,
  buildAxeOptions,
  buildAxeContext,
  parseBool,
  parseNumber,
  parseList,
};
