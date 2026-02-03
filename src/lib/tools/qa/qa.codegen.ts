/**
 * QA Code Generation Utilities
 *
 * Helpers for generating Playwright test code.
 */

import type { QAStepAction, QAStepParams } from './qa.types';

/**
 * Generate Playwright code for a single step
 *
 * Uses modern page.locator() pattern (recommended since Playwright v1.14+)
 * instead of deprecated page.click() / page.fill() shortcuts.
 */
export function generateStepCode(action: QAStepAction, params: QAStepParams): string {
  const sel = params.selector || '';
  // AI may pass Playwright locator expressions (page.getByRole, page.getByText, etc.)
  const isLocatorExpr = sel.startsWith('page.');
  const frame = params.frame;

  /**
   * Build a locator expression, wrapping with frameLocator if inside an iframe.
   * Examples:
   *   no frame:  page.locator('[name="email"]')
   *   with frame: page.frameLocator('iframe#payment').locator('[name="card"]')
   */
  function loc(selector: string): string {
    if (frame) {
      return `page.frameLocator('${escapeString(frame)}').locator('${escapeString(selector)}')`;
    }
    return `page.locator('${escapeString(selector)}')`;
  }

  /** Handle page.getBy* expressions — prepend frameLocator if needed */
  function locExpr(expr: string): string {
    if (frame) {
      // page.getByRole(...) → page.frameLocator('...').getByRole(...)
      return expr.replace(/^page\./, `page.frameLocator('${escapeString(frame)}').`);
    }
    return expr;
  }

  switch (action) {
    case 'navigate':
      return `await page.goto('${escapeString(params.value || '')}');`;

    case 'click':
      if (isLocatorExpr) return `await ${locExpr(sel)}.click();`;
      return `await ${loc(sel)}.click();`;

    case 'fill':
      if (isLocatorExpr) return `await ${locExpr(sel)}.fill('${escapeString(params.value || '')}');`;
      return `await ${loc(sel)}.fill('${escapeString(params.value || '')}');`;

    case 'press':
      return `await page.keyboard.press('${escapeString(params.value || '')}');`;

    case 'scroll': {
      const pixels = params.pixels || 300;
      const direction = params.direction === 'up' ? -pixels : pixels;
      return `await page.mouse.wheel(0, ${direction});`;
    }

    case 'expect':
      if (isLocatorExpr) {
        return `await expect(${locExpr(sel)}).${params.assertion || 'toBeVisible()'};`;
      }
      if (params.assertion) {
        return `await expect(${loc(sel)}).${params.assertion};`;
      }
      return `await expect(${loc(sel)}).toBeVisible();`;

    default:
      return `// Unknown action: ${action}`;
  }
}

/**
 * Append a step to a specific test case in the spec file
 *
 * Finds the closing `}` of the test block, then inserts the new step
 * on the line before it with proper 4-space indentation.
 * Also strips the placeholder comment on first real step.
 *
 * @param content - The spec file content
 * @param stepCode - The Playwright code for the step
 * @param comment - Comment/title for the step
 * @param testCaseName - Name of the test case to append to (optional, defaults to last test)
 */
export function appendStepToSpec(
  content: string,
  stepCode: string,
  comment: string,
  testCaseName?: string
): string {
  const indent = '    '; // 4-space indent (2 for describe + 2 for test body)

  // Strip placeholder comment that gets generated with new test cases
  let cleaned = content.replace(/^[ \t]*\/\/ Test steps will be added here\n/m, '');

  // Find the closing brace of the target test block
  const insertIndex = findTestBlockEnd(cleaned, testCaseName);
  if (insertIndex === -1) return content;

  // Walk back from the `}` to find the start of its line (the whitespace before `}`)
  let lineStart = insertIndex;
  while (lineStart > 0 && cleaned[lineStart - 1] !== '\n') {
    lineStart--;
  }

  // Build the step line(s) and insert before the closing brace line
  const stepLine = `${indent}// ${comment}\n${indent}${stepCode}\n`;
  return cleaned.slice(0, lineStart) + stepLine + cleaned.slice(lineStart);
}

/**
 * Find the position of the closing `}` for a test block
 *
 * @param content - Spec file content
 * @param testCaseName - Specific test to find, or undefined for last test block
 * @returns Position of the `}` character, or -1 if not found
 */
function findTestBlockEnd(content: string, testCaseName?: string): number {
  if (testCaseName) {
    const safeName = testCaseName.replace(/[^a-zA-Z0-9 ]/g, '');
    const testPattern = new RegExp(`test\\(['"]${escapeRegex(safeName)}['"]`);
    const testMatch = content.match(testPattern);

    if (testMatch && testMatch.index !== undefined) {
      const testStart = testMatch.index;
      let braceCount = 0;
      let foundOpenBrace = false;

      for (let i = testStart; i < content.length; i++) {
        if (content[i] === '{') {
          braceCount++;
          foundOpenBrace = true;
        } else if (content[i] === '}') {
          braceCount--;
          if (foundOpenBrace && braceCount === 0) {
            return i;
          }
        }
      }
    }
  }

  // Fallback: find the second-to-last `});` (test block, not describe block)
  // The last `});` is the describe block closing
  const lines = content.split('\n');
  let lastTestClose = -1;
  let describeClose = -1;
  let offset = 0;

  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trimStart();
    if (trimmed.startsWith('});')) {
      describeClose = lastTestClose;
      lastTestClose = offset + lines[i].indexOf('}');
    }
    offset += lines[i].length + 1; // +1 for \n
  }

  // If we found two `});`, use the second-to-last (test block)
  // If only one, it's the describe block — can't insert
  return describeClose !== -1 ? describeClose : -1;
}

/**
 * Append a new test case block to a spec file
 * Inserts before the final }); of the describe block
 */
export function appendTestCaseToSpec(
  content: string,
  testCaseName: string,
  description?: string
): string {
  const safeName = testCaseName.replace(/[^a-zA-Z0-9 ]/g, '');
  const testDescription = description ? `\n    // ${description}` : '';

  // Find the last }); which should be the describe block closing
  const describeEnd = content.lastIndexOf('});');

  if (describeEnd === -1) {
    return content;
  }

  const newTestCase = `\n  test('${safeName}', async ({ page }) => {${testDescription}
    // Test steps will be added here
  });\n`;

  return content.slice(0, describeEnd) + newTestCase + content.slice(describeEnd);
}

/**
 * Escape string for use in generated code
 */
function escapeString(str: string): string {
  return str
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'")
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\r')
    .replace(/\t/g, '\\t');
}

/**
 * Escape string for use in regex
 */
function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Infer file type from path
 */
export function inferFileType(filePath: string): string {
  if (filePath.endsWith('.spec.ts') || filePath.endsWith('.test.ts')) {
    return 'test';
  }
  if (filePath.includes('/pages/') || filePath.endsWith('Page.ts')) {
    return 'page';
  }
  if (filePath.includes('/fixtures/')) {
    return 'fixture';
  }
  if (filePath.endsWith('.config.ts') || filePath === 'package.json' || filePath === 'tsconfig.json') {
    return 'config';
  }
  if (filePath.endsWith('.sh') || filePath === 'README.md') {
    return 'script';
  }
  return 'util';
}

/**
 * Generate a selector from ref notation (e.g., @e0 -> need to look up actual selector)
 * For now, this is a placeholder - actual implementation would map refs to selectors
 */
export function refToSelector(ref: string): string {
  // This would need access to the snapshot to map refs to selectors
  // For now, return a comment indicating the ref
  return `[data-ref="${ref}"]`;
}

/**
 * Generate a safe filename from a title
 */
export function titleToFilename(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 50);
}
