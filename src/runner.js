/**
 * Playwright test runner with injected a11y fixtures
 * 
 * Creates a temporary Playwright config that wraps the user's config
 * and injects our a11y fixtures via a global setup/fixture mechanism.
 */

const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

/**
 * Find the user's Playwright config file
 * @param {string} cwd - Current working directory
 * @returns {string|null} Path to config file or null
 */
function findPlaywrightConfig(cwd) {
  const configNames = [
    'playwright.config.ts',
    'playwright.config.js',
    'playwright.config.mjs',
    'playwright.config.cjs',
  ];

  for (const name of configNames) {
    const configPath = path.join(cwd, name);
    if (fs.existsSync(configPath)) {
      return configPath;
    }
  }

  return null;
}

/**
 * Create a default Playwright config (only used when user has no config)
 * @param {string} tmpDir - Temporary directory
 * @param {string} cwd - Current working directory
 * @returns {string} Path to default config
 */
function createDefaultConfig(tmpDir, cwd) {
  const configPath = path.join(tmpDir, 'playwright.config.js');
  const cwdEscaped = cwd.replace(/\\/g, '/');
  
  const configContent = `
/**
 * pw-a11y default config
 * Used when no user config is found
 */
const path = require('path');

/** @type {import('@playwright/test').PlaywrightTestConfig} */
const config = {
  testDir: '${cwdEscaped}',
  timeout: 30000,
  use: {
    headless: true,
    viewport: { width: 1280, height: 720 },
  },
  reporter: [['html', { open: 'never' }]],
  projects: [
    {
      name: 'chromium',
      use: { browserName: 'chromium' },
    },
  ],
};

module.exports = config;
`;

  fs.writeFileSync(configPath, configContent);
  return configPath;
}

/**
 * Create the fixture injection file that modifies test imports
 * @param {string} tmpDir - Temporary directory
 * @param {string} cwd - Current working directory
 * @returns {string} Path to the loader file
 */
function createTestLoader(tmpDir, cwd) {
  const loaderPath = path.join(tmpDir, 'pw-a11y-loader.js');
  const packagePath = path.dirname(__dirname);
  
  const loaderContent = `
/**
 * pw-a11y Test Loader
 * Transforms test files to use extended fixtures with a11y scanning
 */
const Module = require('module');
const path = require('path');

const debug = process.env.PW_A11Y_DEBUG === '1';
const originalCwd = '${cwd.replace(/\\/g, '/')}';
const packagePath = '${packagePath.replace(/\\/g, '/')}';

if (debug) {
  console.log('[pw-a11y-loader] Initializing in process', process.pid);
}

// Hook into module compilation to transform test files
const originalCompile = Module.prototype._compile;

Module.prototype._compile = function(content, filename) {
  // Only transform test spec files
  if (filename.includes('.spec.') || filename.includes('.test.')) {
    if (debug) {
      console.log('[pw-a11y-loader] Transforming:', filename);
    }
    
    // Inject our a11y afterEach hook after imports
    const injectCode = \`
;(function() {
  const _pwA11y = require('${packagePath.replace(/\\/g, '/')}/src/a11y-hook.js');
  _pwA11y.register();
})();
\`;
    
    // Find where to inject (after 'use strict' and imports)
    let insertPos = 0;
    const lines = content.split('\\n');
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (line.startsWith('import ') || line.startsWith('const ') || 
          line.startsWith('require(') || line.startsWith("'use strict'") ||
          line.startsWith('"use strict"') || line === '') {
        insertPos = content.indexOf('\\n', insertPos) + 1;
      } else if (line.startsWith('test.') || line.startsWith('describe')) {
        break;
      }
    }
    
    content = content.slice(0, insertPos) + injectCode + content.slice(insertPos);
  }
  
  return originalCompile.call(this, content, filename);
};

process.env.PW_A11Y_INJECTED = '1';

if (debug) {
  console.log('[pw-a11y-loader] Loader ready');
}
`;

  fs.writeFileSync(loaderPath, loaderContent);
  return loaderPath;
}

/**
 * Run Playwright with injected a11y fixtures
 * @param {string[]} args - CLI arguments to forward to Playwright
 * @returns {Promise<void>}
 */
async function run(args) {
  const cwd = process.cwd();
  const userConfigPath = findPlaywrightConfig(cwd);
  
  // Create temp directory for our injected files
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pw-a11y-'));
  
  try {
    // Create the loader file
    const loaderPath = createTestLoader(tmpDir, cwd);
    
    // Build the Playwright command
    let playwrightArgs = [...args];
    
    // Find the position of 'test' command if present
    const testIndex = playwrightArgs.indexOf('test');
    
    // Check if user specified a config
    const hasConfig = args.some(arg => 
      arg === '-c' || 
      arg === '--config' || 
      arg.startsWith('--config=') ||
      arg.startsWith('-c=')
    );
    
    // Only add config if user doesn't have one AND didn't specify one
    if (!hasConfig && !userConfigPath) {
      const defaultConfigPath = createDefaultConfig(tmpDir, cwd);
      // Insert config after 'test' command, or at the end if no 'test'
      if (testIndex !== -1) {
        playwrightArgs.splice(testIndex + 1, 0, '--config', defaultConfigPath);
      } else {
        playwrightArgs.push('--config', defaultConfigPath);
      }
    }

    // Find npx or playwright binary
    const isWindows = process.platform === 'win32';
    const npx = isWindows ? 'npx.cmd' : 'npx';
    
    console.log('[pw-a11y] Starting accessibility-enhanced Playwright tests...');
    console.log('[pw-a11y] Config:', userConfigPath || 'Using defaults');
    console.log('[pw-a11y] Temp dir:', tmpDir);
    console.log('');

    // Spawn Playwright with our loader pre-required
    return new Promise((resolve, reject) => {
      const child = spawn(npx, ['playwright', ...playwrightArgs], {
        cwd,
        stdio: 'inherit',
        shell: isWindows,
        env: {
          ...process.env,
          NODE_OPTIONS: `--require "${loaderPath}" ${process.env.NODE_OPTIONS || ''}`.trim(),
          PW_A11Y: '1',
          PW_A11Y_PACKAGE_PATH: path.dirname(__dirname),
        },
      });

      child.on('error', (err) => {
        reject(new Error(`Failed to start Playwright: ${err.message}`));
      });

      child.on('close', (code) => {
        // Cleanup temp files
        try {
          fs.rmSync(tmpDir, { recursive: true, force: true });
        } catch (e) {
          // Ignore cleanup errors
        }

        if (code === 0) {
          resolve();
        } else {
          // Don't reject - just exit with same code as Playwright
          process.exit(code);
        }
      });
    });
  } catch (err) {
    // Cleanup on error
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch (e) {
      // Ignore cleanup errors
    }
    throw err;
  }
}

module.exports = { 
  run,
  findPlaywrightConfig,
  createDefaultConfig,
  createTestLoader,
};
