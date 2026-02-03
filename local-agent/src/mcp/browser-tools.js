/**
 * Browser Automation Tools (v2)
 *
 * Tool definitions for browser automation using the MCP v2 pattern.
 * Uses the tool factory and registry for maintainable code.
 *
 * Categories:
 * - navigation: URL navigation
 * - snapshot: Page inspection with @ref system
 * - interaction: Click, type, scroll actions
 * - lifecycle: Browser session management
 */
import { z } from "zod";
import {
    defineTool,
    textResult,
    imageResult,
    errorResult,
    ToolRegistry,
    schemas,
} from "./tools.js";

/**
 * Create navigation tools
 * @param {import('../browser/manager.js').BrowserManager} browser
 * @returns {import('./tools.js').ToolDefinition[]}
 */
function createNavigationTools(browser) {
    return [
        defineTool({
            name: "browser_navigate",
            title: "Navigate",
            description: "Navigate to a URL in the browser",
            inputSchema: {
                url: z.string().describe("The URL to navigate to"),
            },
            outputSchema: schemas.navigationResult,
            handler: async ({ url }) => {
                const result = await browser.navigate(url);
                return textResult(
                    `Navigated to: ${result.url}\nTitle: ${result.title}`,
                    { url: result.url, title: result.title }
                );
            },
        }),
    ];
}

/**
 * Create snapshot tools (AI-optimized @ref system)
 * @param {import('../browser/manager.js').BrowserManager} browser
 * @returns {import('./tools.js').ToolDefinition[]}
 */
function createSnapshotTools(browser) {
    return [
        defineTool({
            name: "browser_snapshot",
            title: "Snapshot",
            description:
                "Get accessibility tree snapshot with interactive elements. " +
                "Returns refs like @e0, @e1 for use with browser_click and browser_type. " +
                "Elements with '→ selector' have a verified-unique CSS selector. " +
                "Elements with '⚠N matches' warn that text-based selectors will hit multiple elements.",
            inputSchema: {},
            outputSchema: schemas.snapshotResult,
            handler: async () => {
                const snapshot = await browser.snapshot();
                if (!snapshot) {
                    return errorResult("Browser not running. Navigate to a URL first.");
                }

                // Build text representation for content
                let textOutput = `Page: ${snapshot.title}\nURL: ${snapshot.url}\n\nElements:\n`;
                let currentFrame = null;
                for (const el of snapshot.elements) {
                    // Show frame boundary when we enter a new iframe context
                    if (el.frame !== currentFrame) {
                        currentFrame = el.frame;
                        if (currentFrame) {
                            textOutput += `\n  [iframe: ${currentFrame}]\n`;
                        }
                    }

                    const attrs = [];
                    if (el.id) attrs.push(`id="${el.id}"`);
                    if (el.testId) attrs.push(`data-testid="${el.testId}"`);
                    if (el.type) attrs.push(`type="${el.type}"`);
                    if (el.name) attrs.push(`name="${el.name}"`);
                    if (el.ariaLabel) attrs.push(`aria-label="${el.ariaLabel}"`);
                    if (el.placeholder) attrs.push(`placeholder="${el.placeholder}"`);
                    if (el.href) attrs.push(`href="${el.href}"`);
                    if (el.value) attrs.push(`value="${el.value}"`);
                    if (el.checked) attrs.push("checked");

                    textOutput += `  ${el.ref} [${el.role}]`;
                    if (attrs.length) textOutput += ` (${attrs.join(", ")})`;
                    textOutput += `: "${el.text}"`;
                    if (el.suggest) textOutput += `  → ${el.suggest}`;
                    if (el.textMatches) textOutput += `  ⚠${el.textMatches} matches`;
                    textOutput += '\n';
                }

                return textResult(textOutput, {
                    title: snapshot.title,
                    url: snapshot.url,
                    elements: snapshot.elements,
                });
            },
        }),

        defineTool({
            name: "browser_check_selector",
            title: "Check Selector",
            description:
                "Test a CSS selector against the live DOM before using it in a test. " +
                "Returns how many elements match and details of the first few. " +
                "Use this to validate selectors will work in Playwright strict mode (exactly 1 match). " +
                "Call this BEFORE recording a step if you're unsure a selector is unique.",
            inputSchema: {
                selector: z.string().describe("CSS selector to validate (e.g., 'h2:has-text(\"Results\")')"),
            },
            handler: async ({ selector }) => {
                const result = await browser.checkSelector(selector);
                let text = `Selector: ${selector}\nMatches: ${result.count}\n`;
                if (result.count > 0) {
                    text += '\nMatched elements:\n';
                    for (let i = 0; i < result.matches.length; i++) {
                        const m = result.matches[i];
                        text += `  ${i + 1}. <${m.tag}`;
                        if (m.id) text += ` id="${m.id}"`;
                        if (m.className) text += ` class="${m.className}"`;
                        text += `> "${m.text}"\n`;
                    }
                }
                if (result.suggestion) {
                    text += `\n${result.count === 1 ? '✓' : '⚠'} ${result.suggestion}`;
                } else if (result.count === 1) {
                    text += '\n✓ Selector is unique — safe for Playwright strict mode.';
                }
                return textResult(text, result);
            },
        }),
    ];
}

/**
 * Create interaction tools (click, type, scroll, key press)
 * @param {import('../browser/manager.js').BrowserManager} browser
 * @returns {import('./tools.js').ToolDefinition[]}
 */
function createInteractionTools(browser) {
    return [
        defineTool({
            name: "browser_click",
            title: "Click Element",
            description:
                "Click an element by its ref (e.g., @e0, @e5). " +
                "First call browser_snapshot to get refs.",
            inputSchema: {
                ref: z.string().describe("Element ref from browser_snapshot (e.g., @e0)"),
            },
            outputSchema: schemas.clickResult,
            handler: async ({ ref }) => {
                const result = await browser.clickRef(ref);
                return textResult(
                    `Clicked ${result.clicked}: "${result.text}"`,
                    { clicked: result.clicked, text: result.text }
                );
            },
        }),

        defineTool({
            name: "browser_type",
            title: "Type Text",
            description:
                "Type text into an input element by its ref. " +
                "First call browser_snapshot to get refs.",
            inputSchema: {
                ref: z.string().describe("Element ref from browser_snapshot (e.g., @e3)"),
                text: z.string().describe("Text to type"),
            },
            outputSchema: schemas.typeResult,
            handler: async ({ ref, text }) => {
                const result = await browser.fillRef(ref, text);
                return textResult(
                    `Typed into ${result.filled}: "${text}"`,
                    { filled: result.filled, text }
                );
            },
        }),

        defineTool({
            name: "browser_scroll",
            title: "Scroll Page",
            description: "Scroll the page up or down",
            inputSchema: {
                direction: z.enum(["up", "down"]).default("down").describe("Scroll direction"),
                pixels: z.number().default(300).describe("Pixels to scroll"),
            },
            outputSchema: schemas.scrollResult,
            handler: async ({ direction = "down", pixels = 300 }) => {
                await browser.scroll(direction, pixels);
                return textResult(
                    `Scrolled ${direction} ${pixels}px`,
                    { direction, pixels }
                );
            },
        }),

        defineTool({
            name: "browser_press_key",
            title: "Press Key",
            description: "Press a keyboard key (Enter, Tab, Escape, etc.)",
            inputSchema: {
                key: z.string().describe("Key to press (e.g., Enter, Tab, Escape)"),
            },
            outputSchema: schemas.keyResult,
            handler: async ({ key }) => {
                await browser.press(key);
                return textResult(`Pressed key: ${key}`, { key });
            },
        }),
    ];
}

/**
 * Create lifecycle tools (screenshot, close)
 * @param {import('../browser/manager.js').BrowserManager} browser
 * @returns {import('./tools.js').ToolDefinition[]}
 */
function createLifecycleTools(browser) {
    return [
        defineTool({
            name: "browser_screenshot",
            title: "Take Screenshot",
            description: "Take a screenshot of the current page",
            inputSchema: {},
            handler: async () => {
                const buffer = await browser.screenshot();
                if (!buffer) {
                    return errorResult("Browser not running");
                }
                return imageResult(buffer, "image/jpeg");
            },
        }),

        defineTool({
            name: "browser_close",
            title: "Close Browser",
            description: "Close the browser",
            inputSchema: {},
            outputSchema: schemas.closeResult,
            handler: async () => {
                await browser.close();
                return textResult("Browser closed", { closed: true });
            },
        }),
    ];
}

/**
 * Create a registry with all browser tools
 * @param {import('../browser/manager.js').BrowserManager} browser
 * @returns {ToolRegistry}
 */
export function createBrowserToolRegistry(browser) {
    const registry = new ToolRegistry();

    registry.registerAll(createNavigationTools(browser), "navigation");
    registry.registerAll(createSnapshotTools(browser), "snapshot");
    registry.registerAll(createInteractionTools(browser), "interaction");
    registry.registerAll(createLifecycleTools(browser), "lifecycle");

    return registry;
}

/**
 * Create provider info tool
 * @param {Object} provider - Provider with name, description, isRunning()
 * @returns {import('./tools.js').ToolDefinition}
 */
export function createProviderInfoTool(provider) {
    return defineTool({
        name: "get_provider_info",
        title: "Provider Info",
        description: "Get information about the current browser automation provider",
        inputSchema: {},
        outputSchema: schemas.providerInfo,
        handler: async () => {
            const output = {
                provider: provider.name,
                description: provider.description,
                running: provider.isRunning(),
            };
            return textResult(JSON.stringify(output, null, 2), output);
        },
    });
}
