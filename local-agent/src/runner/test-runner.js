/**
 * Playwright Test Runner
 *
 * Materializes project files to a temp directory, installs dependencies,
 * and runs `npx playwright test` with JSON reporter.
 *
 * Used by the /run-tests REST endpoint on the local agent.
 */
import { spawn } from "child_process";
import fs from "fs/promises";
import path from "path";
import os from "os";
import { randomUUID } from "crypto";

/** Max time for npm install */
const INSTALL_TIMEOUT = 120_000;

/** Max time for test execution */
const TEST_TIMEOUT = 180_000;

/**
 * Check if Playwright Chromium browsers are already installed in the shared cache.
 * Playwright stores browsers in a platform-specific cache directory.
 * If browsers exist, we can skip `npx playwright install chromium` and save time.
 */
async function isChromiumCached() {
  const cacheDir =
    process.platform === "win32"
      ? path.join(process.env.LOCALAPPDATA || "", "ms-playwright")
      : process.platform === "darwin"
        ? path.join(os.homedir(), "Library", "Caches", "ms-playwright")
        : path.join(os.homedir(), ".cache", "ms-playwright");

  try {
    const entries = await fs.readdir(cacheDir);
    return entries.some((e) => e.startsWith("chromium"));
  } catch {
    return false;
  }
}

/**
 * Run a shell command and capture output
 *
 * @param {string} cmd - Command to run
 * @param {string[]} args - Arguments
 * @param {{ cwd: string, timeout: number, env?: Record<string, string> }} options
 * @returns {Promise<{ stdout: string, stderr: string, exitCode: number, duration: number, timedOut?: boolean }>}
 */
function runCommand(cmd, args, options) {
  return new Promise((resolve) => {
    const start = Date.now();
    const proc = spawn(cmd, args, {
      cwd: options.cwd,
      shell: true,
      env: { ...process.env, ...options.env },
    });

    let stdout = "";
    let stderr = "";

    proc.stdout.on("data", (data) => {
      stdout += data.toString();
    });
    proc.stderr.on("data", (data) => {
      stderr += data.toString();
    });

    const timeout = setTimeout(() => {
      proc.kill("SIGTERM");
      resolve({
        stdout,
        stderr: stderr + "\nProcess timed out",
        exitCode: -1,
        duration: Date.now() - start,
        timedOut: true,
      });
    }, options.timeout);

    proc.on("close", (exitCode) => {
      clearTimeout(timeout);
      resolve({
        stdout,
        stderr,
        exitCode: exitCode ?? 1,
        duration: Date.now() - start,
      });
    });

    proc.on("error", (err) => {
      clearTimeout(timeout);
      resolve({
        stdout,
        stderr: err.message,
        exitCode: -1,
        duration: Date.now() - start,
      });
    });
  });
}

/**
 * Parse Playwright JSON reporter output into a simplified summary
 *
 * @param {string} jsonOutput - Raw JSON string from Playwright
 * @returns {{ summary: object, testResults: object[] } | null}
 */
function parsePlaywrightResults(jsonOutput) {
  try {
    const report = JSON.parse(jsonOutput);
    const testResults = [];
    let passed = 0;
    let failed = 0;
    let skipped = 0;
    let totalDuration = 0;

    // Playwright JSON reporter structure: { suites: [{ specs: [{ tests: [{ results: [...] }] }] }] }
    function processSuite(suite) {
      for (const spec of suite.specs || []) {
        for (const test of spec.tests || []) {
          const lastResult = test.results?.[test.results.length - 1];
          const status = lastResult?.status || "unknown";
          const duration = lastResult?.duration || 0;

          totalDuration += duration;

          if (status === "passed") passed++;
          else if (status === "failed" || status === "timedOut") failed++;
          else if (status === "skipped") skipped++;

          testResults.push({
            title: `${suite.title} > ${spec.title}`,
            status,
            duration,
            error: lastResult?.error?.message || lastResult?.error?.snippet || undefined,
          });
        }
      }

      // Recurse into nested suites
      for (const child of suite.suites || []) {
        processSuite(child);
      }
    }

    for (const suite of report.suites || []) {
      processSuite(suite);
    }

    return {
      summary: {
        total: passed + failed + skipped,
        passed,
        failed,
        skipped,
        duration: totalDuration,
      },
      testResults,
    };
  } catch {
    return null;
  }
}

/**
 * Run Playwright tests from project files
 *
 * @param {{ files: Array<{ path: string, content: string }>, testFilter?: string, headed?: boolean }} options
 * @returns {Promise<object>} Test execution results
 */
export async function runPlaywrightTests({ files, testFilter, headed = false }) {
  const tempDir = path.join(os.tmpdir(), `qa-runner-${randomUUID()}`);

  console.log(`[TestRunner] Materializing ${files.length} files to ${tempDir}`);

  try {
    // 1. Create temp directory
    await fs.mkdir(tempDir, { recursive: true });

    // 2. Write all project files
    for (const file of files) {
      const filePath = path.join(tempDir, file.path);
      await fs.mkdir(path.dirname(filePath), { recursive: true });
      await fs.writeFile(filePath, file.content, "utf-8");
    }

    console.log(`[TestRunner] Files written. Running npm install...`);

    // 3. Install dependencies
    const installResult = await runCommand("npm", ["install", "--no-audit", "--no-fund"], {
      cwd: tempDir,
      timeout: INSTALL_TIMEOUT,
    });

    if (installResult.exitCode !== 0) {
      console.error(`[TestRunner] npm install failed (exit ${installResult.exitCode})`);
      return {
        success: false,
        phase: "install",
        error: (installResult.stderr || installResult.stdout).slice(0, 2000),
        exitCode: installResult.exitCode,
        timedOut: installResult.timedOut || false,
      };
    }

    // 3b. Install Playwright browsers if not already cached
    // The local-agent's postinstall downloads Chromium to the shared cache.
    // Only run `npx playwright install chromium` if the cache is missing.
    const hasCachedBrowsers = await isChromiumCached();

    if (hasCachedBrowsers) {
      console.log(`[TestRunner] Chromium already cached. Skipping browser install.`);
    } else {
      console.log(`[TestRunner] Chromium not cached. Installing browsers...`);

      const browserInstallResult = await runCommand("npx", ["playwright", "install", "chromium"], {
        cwd: tempDir,
        timeout: INSTALL_TIMEOUT,
      });

      if (browserInstallResult.exitCode !== 0) {
        console.error(`[TestRunner] Playwright browser install failed (exit ${browserInstallResult.exitCode})`);
        return {
          success: false,
          phase: "browser-install",
          error: (browserInstallResult.stderr || browserInstallResult.stdout).slice(0, 2000),
          exitCode: browserInstallResult.exitCode,
          timedOut: browserInstallResult.timedOut || false,
        };
      }

      console.log(`[TestRunner] Browsers installed.`);
    }

    console.log(`[TestRunner] Running tests...`);

    // 4. Run Playwright tests with JSON reporter output to file
    // PLAYWRIGHT_JSON_OUTPUT_NAME writes JSON to a file instead of stdout,
    // avoiding Windows stdout pollution (npm messages, shell output, etc.)
    const jsonResultFile = path.join(tempDir, "test-results.json");
    const testArgs = ["playwright", "test", "--reporter=json"];
    if (headed) {
      testArgs.push("--headed");
    }
    if (testFilter) {
      testArgs.push("--grep", testFilter);
    }

    const testResult = await runCommand("npx", testArgs, {
      cwd: tempDir,
      timeout: TEST_TIMEOUT,
      env: { PLAYWRIGHT_JSON_OUTPUT_NAME: jsonResultFile },
    });

    console.log(`[TestRunner] Tests completed (exit ${testResult.exitCode}) in ${testResult.duration}ms`);

    // 5. Parse results from file first, fall back to stdout
    let parsed = null;
    try {
      const jsonContent = await fs.readFile(jsonResultFile, "utf-8");
      parsed = parsePlaywrightResults(jsonContent);
      console.log(`[TestRunner] Parsed results from JSON file: ${parsed?.summary?.total ?? 0} tests`);
    } catch {
      console.log(`[TestRunner] JSON file not found, falling back to stdout parsing`);
      parsed = parsePlaywrightResults(testResult.stdout);
    }

    return {
      success: testResult.exitCode === 0,
      phase: "test",
      exitCode: testResult.exitCode,
      stdout: testResult.stdout.slice(0, 5000),
      stderr: testResult.stderr.slice(0, 2000),
      summary: parsed?.summary || null,
      testResults: parsed?.testResults || [],
      duration: testResult.duration,
      timedOut: testResult.timedOut || false,
    };
  } catch (error) {
    console.error(`[TestRunner] Unexpected error:`, error.message);
    return {
      success: false,
      phase: "setup",
      error: error.message,
      exitCode: -1,
    };
  } finally {
    // Clean up temp directory
    try {
      await fs.rm(tempDir, { recursive: true, force: true });
      console.log(`[TestRunner] Cleaned up ${tempDir}`);
    } catch {
      // Ignore cleanup errors
    }
  }
}
