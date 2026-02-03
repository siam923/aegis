/**
 * Browser Manager
 *
 * Combines patterns from:
 * - vercel-labs/agent-browser (ariaSnapshot refs, AI-friendly errors)
 * - browser-use (robust visibility, shadow DOM)
 *
 * @module browser/manager
 */
import { chromium } from 'playwright';
import { snapshotEvaluator, iframeSelectorEvaluator } from './dom.js';
import { USER_DATA_DIR, DEFAULT_VIEWPORT } from '../constants.js';

/**
 * Convert Playwright errors to AI-friendly messages (from agent-browser)
 */
function toAIFriendlyError(error, selector) {
    const message = error instanceof Error ? error.message : String(error);

    if (message.includes('strict mode violation')) {
        return new Error(`Selector "${selector}" matched multiple elements. Run 'snapshot' for updated refs.`);
    }
    if (message.includes('intercepts pointer events')) {
        return new Error(`Element "${selector}" is blocked by an overlay. Dismiss modals/banners first.`);
    }
    if (message.includes('Timeout')) {
        return new Error(`Action on "${selector}" timed out. Element may be loading. Run 'snapshot' to check.`);
    }
    return error instanceof Error ? error : new Error(message);
}

export class BrowserManager {
    constructor() {
        this.browser = null;
        this.page = null;
        this.elementRefs = new Map();
        this._launchOptions = {};
    }

    // ═══════════════════════════════════════════════════════
    // LIFECYCLE
    // ═══════════════════════════════════════════════════════

    /**
     * Check if browser/page is actually usable (not just non-null)
     */
    _isBrowserAlive() {
        try {
            // Check if browser context is still open
            if (!this.browser) return false;
            // Accessing pages() on a closed context throws
            this.browser.pages();
            return true;
        } catch {
            return false;
        }
    }

    _isPageAlive() {
        try {
            if (!this.page) return false;
            // Accessing url() on a closed page throws
            this.page.url();
            return !this.page.isClosed();
        } catch {
            return false;
        }
    }

    /**
     * Reset state when browser is closed
     */
    _resetState() {
        this.browser = null;
        this.page = null;
        this.elementRefs.clear();
    }

    /**
     * Ensure browser is running, reconnect if needed
     */
    async _ensureBrowser() {
        if (!this._isBrowserAlive()) {
            console.log('  Browser not running, launching...');
            this._resetState();
            await this.launch(this._launchOptions);
        } else if (!this._isPageAlive()) {
            console.log('  Page closed, creating new page...');
            this.elementRefs.clear();
            this.page = this.browser.pages()[0] || await this.browser.newPage();
            await this.page.bringToFront();
        }
        return this.page;
    }

    async launch(options = {}) {
        // Store options for potential reconnection
        this._launchOptions = options;

        // If browser is alive, just return page
        if (this._isBrowserAlive()) {
            if (!this._isPageAlive()) {
                this.page = this.browser.pages()[0] || await this.browser.newPage();
            }
            return this.page;
        }

        // Reset any stale state
        this._resetState();

        console.log(`  Launching browser...`);

        this.browser = await chromium.launchPersistentContext(USER_DATA_DIR, {
            headless: false,
            viewport: options.viewport || DEFAULT_VIEWPORT,
            args: [
                '--disable-blink-features=AutomationControlled',
                '--hide-scrollbars',
                '--mute-audio'
            ],
            ...options,
        });

        // Listen for browser close to reset state
        this.browser.on('close', () => {
            console.log('  Browser closed externally');
            this._resetState();
        });

        this.page = this.browser.pages()[0] || await this.browser.newPage();

        // Bring browser to front so user can see it
        await this.page.bringToFront();
        console.log('  ✓ Browser ready');

        return this.page;
    }

    async close() {
        if (this._isBrowserAlive()) {
            try {
                await this.browser.close();
            } catch (e) {
                // Browser might already be closed
                console.log('  Browser already closed');
            }
        }
        this._resetState();
    }

    isRunning() {
        return this._isBrowserAlive();
    }

    // ═══════════════════════════════════════════════════════
    // NAVIGATION (inspired by agent-browser)
    // ═══════════════════════════════════════════════════════

    async navigate(url) {
        await this._ensureBrowser();
        await this.page.bringToFront(); // Ensure browser is visible

        // Normalize URL - add https:// if no protocol
        let normalizedUrl = url;
        if (!/^https?:\/\//i.test(url)) {
            normalizedUrl = `https://${url}`;
        }

        console.log(`  Navigate: ${normalizedUrl}`);
        try {
            await this.page.goto(normalizedUrl, { waitUntil: 'domcontentloaded' });
        } catch (e) {
            // If navigation fails due to closed browser, try reconnecting once
            if (e.message?.includes('closed') || e.message?.includes('Target')) {
                console.log('  Browser closed during navigation, reconnecting...');
                await this._ensureBrowser();
                await this.page.goto(normalizedUrl, { waitUntil: 'domcontentloaded' });
            } else {
                console.error("  Navigation error:", e.message);
                throw e; // Re-throw so the error is returned to the client
            }
        }
        this.elementRefs.clear();
        return { url: this.page.url(), title: await this.page.title() };
    }

    async back() {
        await this._ensureBrowser();
        await this.page.goBack();
        console.log('  Back');
        return { url: this.page.url() };
    }

    async forward() {
        await this._ensureBrowser();
        await this.page.goForward();
        console.log('  Forward');
        return { url: this.page.url() };
    }

    async reload() {
        await this._ensureBrowser();
        await this.page.reload();
        console.log('  Reload');
        return { url: this.page.url() };
    }

    // ═══════════════════════════════════════════════════════
    // SNAPSHOT (browser-use style DOM analysis)
    // ═══════════════════════════════════════════════════════

    async snapshot() {
        await this._ensureBrowser();
        this.elementRefs.clear();

        try {
            return await this._takeSnapshot();
        } catch (e) {
            // If snapshot fails due to closed browser, try reconnecting
            if (e.message?.includes('closed') || e.message?.includes('Target')) {
                console.log('  Browser closed during snapshot, reconnecting...');
                await this._ensureBrowser();
                return await this._takeSnapshot();
            }
            console.error("Snapshot failed:", e.message);
            return null;
        }
    }

    /**
     * Internal: run snapshot on main page + all accessible child frames
     */
    async _takeSnapshot() {
        // 1. Snapshot the main page
        const snapshot = await this.page.evaluate(snapshotEvaluator);
        if (!snapshot) return null;

        let nextId = snapshot.nextId;

        // Register main-frame elements
        snapshot.elements.forEach(el => this.elementRefs.set(el.ref, el));

        // 2. Scan child frames for same-origin content
        const childFrames = this.page.frames().filter(f => f !== this.page.mainFrame() && f.url() !== 'about:blank');

        for (const frame of childFrames) {
            try {
                // Get the iframe's CSS selector from the parent page
                const frameElement = await frame.frameElement();
                if (!frameElement) continue;

                const frameSelector = await this.page.evaluate(
                    iframeSelectorEvaluator,
                    frameElement
                );

                // Run snapshot evaluator inside the child frame
                const frameSnapshot = await frame.evaluate(snapshotEvaluator, nextId);
                if (!frameSnapshot || !frameSnapshot.elements.length) continue;

                nextId = frameSnapshot.nextId;

                // Tag each element with its frame context and register
                for (const el of frameSnapshot.elements) {
                    el.frame = frameSelector;
                    this.elementRefs.set(el.ref, el);
                    snapshot.elements.push(el);
                }

                console.log(`  Frame "${frameSelector}": ${frameSnapshot.elements.length} elements`);
            } catch {
                // Cross-origin frame or detached — skip silently
            }
        }

        return snapshot;
    }

    // ═══════════════════════════════════════════════════════
    // INTERACTION BY @REF (agent-browser pattern)
    // ═══════════════════════════════════════════════════════

    /**
     * Click element by @ref (from snapshot) or CSS selector
     * @param {string} refOrSelector - @ref like "@e0" or CSS selector like "[data-testid='login']"
     */
    async clickRef(refOrSelector) {
        await this._ensureBrowser();
        await this.page.bringToFront(); // Ensure browser is visible

        // Check if it's a @ref (starts with @)
        if (refOrSelector.startsWith('@')) {
            const el = this.elementRefs.get(refOrSelector);
            if (!el) throw new Error(`Element ${refOrSelector} not found. Run snapshot first.`);

            // If element is inside an iframe, use frameLocator
            if (el.frame) {
                try {
                    const frameLocator = this.page.frameLocator(el.frame);
                    // Build a locator from the best available attribute
                    const innerSelector = this._buildSelectorFromElement(el);
                    await frameLocator.locator(innerSelector).first().click({ timeout: 5000 });
                } catch (e) {
                    throw toAIFriendlyError(e, refOrSelector);
                }
                console.log(`  Click: ${refOrSelector} (frame: ${el.frame}) "${el.text.slice(0, 30)}"`);
                return { clicked: refOrSelector, text: el.text, frame: el.frame };
            }

            const x = el.rect.x + (el.rect.w || 0) / 2;
            const y = el.rect.y + (el.rect.h || 0) / 2;

            try {
                await this.page.mouse.click(x, y);
            } catch (e) {
                throw toAIFriendlyError(e, refOrSelector);
            }
            console.log(`  Click: ${refOrSelector} "${el.text.slice(0, 30)}"`);
            return { clicked: refOrSelector, text: el.text };
        }

        // Otherwise, treat as CSS selector
        try {
            const locator = this.page.locator(refOrSelector).first();
            await locator.waitFor({ state: 'visible', timeout: 5000 });
            await locator.click();
            const text = await locator.textContent() || '';
            console.log(`  Click: ${refOrSelector} "${text.slice(0, 30)}"`);
            return { clicked: refOrSelector, text: text.trim() };
        } catch (e) {
            throw toAIFriendlyError(e, refOrSelector);
        }
    }

    /**
     * Fill/type into element by @ref (from snapshot) or CSS selector
     * @param {string} refOrSelector - @ref like "@e0" or CSS selector like "[name='email']"
     * @param {string} text - Text to type
     */
    async fillRef(refOrSelector, text) {
        await this._ensureBrowser();
        await this.page.bringToFront(); // Ensure browser is visible

        // Check if it's a @ref (starts with @)
        if (refOrSelector.startsWith('@')) {
            const el = this.elementRefs.get(refOrSelector);
            if (!el) throw new Error(`Element ${refOrSelector} not found. Run snapshot first.`);

            // If element is inside an iframe, use frameLocator
            if (el.frame) {
                try {
                    const frameLocator = this.page.frameLocator(el.frame);
                    const innerSelector = this._buildSelectorFromElement(el);
                    await frameLocator.locator(innerSelector).first().fill(text, { timeout: 5000 });
                } catch (e) {
                    throw toAIFriendlyError(e, refOrSelector);
                }
                console.log(`  Fill: ${refOrSelector} (frame: ${el.frame}) with "${text.slice(0, 30)}"`);
                return { filled: refOrSelector, text, frame: el.frame };
            }

            const x = el.rect.x + (el.rect.w || 0) / 2;
            const y = el.rect.y + (el.rect.h || 0) / 2;

            try {
                await this.page.mouse.click(x, y);
                await this.page.keyboard.press('Control+a');
                await this.page.keyboard.press('Backspace');
                await this.page.keyboard.type(text);
            } catch (e) {
                throw toAIFriendlyError(e, refOrSelector);
            }

            console.log(`  Fill: ${refOrSelector} with "${text.slice(0, 30)}"`);
            return { filled: refOrSelector, text };
        }

        // Otherwise, treat as CSS selector
        try {
            const locator = this.page.locator(refOrSelector).first();
            await locator.waitFor({ state: 'visible', timeout: 5000 });
            await locator.fill(text);
            console.log(`  Fill: ${refOrSelector} with "${text.slice(0, 30)}"`);
            return { filled: refOrSelector, text };
        } catch (e) {
            throw toAIFriendlyError(e, refOrSelector);
        }
    }

    async hoverRef(ref) {
        await this._ensureBrowser();
        const el = this.elementRefs.get(ref);
        if (!el) throw new Error(`Element ${ref} not found. Run snapshot first.`);

        // If element is inside an iframe, use frameLocator
        if (el.frame) {
            try {
                const frameLocator = this.page.frameLocator(el.frame);
                const innerSelector = this._buildSelectorFromElement(el);
                await frameLocator.locator(innerSelector).first().hover({ timeout: 5000 });
            } catch (e) {
                throw toAIFriendlyError(e, ref);
            }
            console.log(`  Hover: ${ref} (frame: ${el.frame})`);
            return { hovered: ref, frame: el.frame };
        }

        const x = el.rect.x + (el.rect.w || 0) / 2;
        const y = el.rect.y + (el.rect.h || 0) / 2;

        await this.page.mouse.move(x, y);
        console.log(`  Hover: ${ref}`);
        return { hovered: ref };
    }

    async selectRef(ref, value) {
        await this._ensureBrowser();
        const el = this.elementRefs.get(ref);
        if (!el) throw new Error(`Element ${ref} not found. Run snapshot first.`);

        // If element is inside an iframe, use frameLocator
        if (el.frame) {
            try {
                const frameLocator = this.page.frameLocator(el.frame);
                const innerSelector = this._buildSelectorFromElement(el);
                await frameLocator.locator(innerSelector).first().selectOption(value, { timeout: 5000 });
            } catch (e) {
                throw toAIFriendlyError(e, ref);
            }
            console.log(`  Select: ${ref} (frame: ${el.frame}) = "${value}"`);
            return { selected: ref, value, frame: el.frame };
        }

        // Click to open dropdown, then select
        const x = el.rect.x + (el.rect.w || 0) / 2;
        const y = el.rect.y + (el.rect.h || 0) / 2;

        await this.page.mouse.click(x, y);
        await this.page.selectOption(`[name="${el.name}"]`, value).catch(() => {
            // Fallback: type and enter
            this.page.keyboard.type(value);
            this.page.keyboard.press('Enter');
        });

        console.log(`  Select: ${ref} = "${value}"`);
        return { selected: ref, value };
    }

    /**
     * Build a CSS selector from element metadata (for iframe interactions)
     * Prefers the verified-unique `suggest` selector from computeSelector().
     */
    _buildSelectorFromElement(el) {
        if (el.suggest) return el.suggest;
        if (el.testId) return `[data-testid="${el.testId}"]`;
        if (el.id) return `#${el.id}`;
        if (el.name) return `${el.tag}[name="${el.name}"]`;
        if (el.placeholder) return `${el.tag}[placeholder="${el.placeholder}"]`;
        if (el.ariaLabel) return `${el.tag}[aria-label="${el.ariaLabel}"]`;
        if (el.text) return `${el.tag}:has-text("${el.text.slice(0, 50)}")`;
        return el.tag;
    }

    /**
     * Check a selector against the live page using Playwright's locator API.
     * Supports ALL Playwright selector syntax: CSS, :has-text(), :text-is(),
     * role selectors, etc. — not just standard CSS.
     * @param {string} selector - Playwright selector to validate
     * @returns {Object} { count, matches, suggestion }
     */
    async checkSelector(selector) {
        await this._ensureBrowser();
        try {
            const locator = this.page.locator(selector);
            const count = await locator.count();
            const matches = [];
            for (let i = 0; i < Math.min(count, 5); i++) {
                const el = locator.nth(i);
                const tag = await el.evaluate(e => e.tagName.toLowerCase()).catch(() => '?');
                const id = await el.getAttribute('id').catch(() => null);
                const text = await el.textContent().catch(() => '') || '';
                const className = await el.getAttribute('class').catch(() => null);
                matches.push({
                    tag,
                    id: id || undefined,
                    text: text.trim().slice(0, 80),
                    className: className ? className.slice(0, 60) : undefined,
                });
            }
            let suggestion = null;
            if (count > 1) {
                suggestion = 'Selector matches multiple elements. Try :text-is() for exact match, scope with a parent, or use .first().';
            } else if (count === 0) {
                suggestion = 'No elements match this selector. Check for typos or dynamic content that may not be loaded yet.';
            }
            return { count, matches, suggestion };
        } catch (e) {
            return { count: 0, matches: [], suggestion: `Invalid selector: ${e.message}` };
        }
    }

    // ═══════════════════════════════════════════════════════
    // LOW-LEVEL ACTIONS
    // ═══════════════════════════════════════════════════════

    async press(key) {
        await this._ensureBrowser();
        await this.page.bringToFront();
        await this.page.keyboard.press(key);
        console.log(`  Press: ${key}`);
        return { pressed: key };
    }

    async type(text) {
        await this._ensureBrowser();
        await this.page.keyboard.type(text);
        console.log(`  Type: "${text.slice(0, 30)}"`);
        return { typed: text };
    }

    async scroll(direction = 'down', pixels = 300) {
        await this._ensureBrowser();
        await this.page.bringToFront();
        const delta = direction === 'down' ? pixels : -pixels;
        await this.page.mouse.wheel(0, delta);
        console.log(`  Scroll: ${direction} ${pixels}px`);
        return { scrolled: direction };
    }

    // ═══════════════════════════════════════════════════════
    // WAITING & EVALUATION (from agent-browser)
    // ═══════════════════════════════════════════════════════

    async wait(ms) {
        await new Promise(resolve => setTimeout(resolve, ms));
        console.log(`  Wait: ${ms}ms`);
        return { waited: ms };
    }

    async waitFor(selector, options = {}) {
        await this._ensureBrowser();
        await this.page.waitForSelector(selector, {
            state: options.state || 'visible',
            timeout: options.timeout || 5000
        });
        console.log(`  WaitFor: ${selector}`);
        return { found: selector };
    }

    async evaluate(script) {
        await this._ensureBrowser();
        const result = await this.page.evaluate(script);
        console.log(`  Evaluate: script executed`);
        return { result };
    }

    // ═══════════════════════════════════════════════════════
    // SCREENSHOTS
    // ═══════════════════════════════════════════════════════

    async screenshot(options = {}) {
        await this._ensureBrowser();
        return this.page.screenshot({
            type: options.type || 'jpeg',
            quality: options.quality || 80,
            fullPage: options.fullPage || false
        });
    }

    // ═══════════════════════════════════════════════════════
    // PAGE INFO
    // ═══════════════════════════════════════════════════════

    async getUrl() {
        if (!this._isPageAlive()) return null;
        return this.page.url();
    }

    async getTitle() {
        if (!this._isPageAlive()) return null;
        return this.page.title();
    }

    // ═══════════════════════════════════════════════════════
    // TAB MANAGEMENT (from browser-use)
    // ═══════════════════════════════════════════════════════

    async listTabs() {
        if (!this._isBrowserAlive()) return [];
        const pages = this.browser.pages();
        const tabs = await Promise.all(pages.map(async (page, index) => ({
            index,
            url: page.url(),
            title: await page.title(),
            active: page === this.page
        })));
        console.log(`  Tabs: ${tabs.length} open`);
        return tabs;
    }

    async switchTab(index) {
        await this._ensureBrowser();
        const pages = this.browser.pages();
        if (index < 0 || index >= pages.length) {
            throw new Error(`Tab index ${index} out of range (0-${pages.length - 1})`);
        }
        this.page = pages[index];
        await this.page.bringToFront();
        this.elementRefs.clear();
        console.log(`  Switch: Tab ${index}`);
        return { index, url: this.page.url() };
    }

    async newTab(url) {
        await this._ensureBrowser();
        this.page = await this.browser.newPage();
        this.elementRefs.clear();
        if (url) {
            await this.page.goto(url, { waitUntil: 'domcontentloaded' });
        }
        console.log(`  New Tab: ${url || 'blank'}`);
        return { url: this.page.url(), index: this.browser.pages().length - 1 };
    }

    async closeTab(index) {
        if (!this._isBrowserAlive()) return null;
        const pages = this.browser.pages();

        // Default to current tab if no index
        const targetIndex = index ?? pages.indexOf(this.page);
        if (targetIndex < 0 || targetIndex >= pages.length) {
            throw new Error(`Tab index ${targetIndex} out of range`);
        }

        const targetPage = pages[targetIndex];
        await targetPage.close();

        // Switch to another tab if we closed the active one
        if (targetPage === this.page) {
            const remaining = this.browser.pages();
            this.page = remaining[Math.max(0, targetIndex - 1)] || null;
            this.elementRefs.clear();
        }

        console.log(`  Close Tab: ${targetIndex}`);
        return { closed: targetIndex, remaining: this.browser.pages().length };
    }

    // ═══════════════════════════════════════════════════════
    // CONTENT EXTRACTION (from browser-use)
    // ═══════════════════════════════════════════════════════

    async extractContent(options = {}) {
        await this._ensureBrowser();

        const content = await this.page.evaluate((opts) => {
            const result = {
                url: window.location.href,
                title: document.title,
            };

            // Extract text content
            if (opts.text !== false) {
                result.text = document.body.innerText.slice(0, opts.maxTextLength || 50000);
            }

            // Extract links
            if (opts.links) {
                result.links = Array.from(document.querySelectorAll('a[href]'))
                    .map(a => ({ text: a.textContent?.trim(), href: a.href }))
                    .filter(l => l.text && l.href)
                    .slice(0, 100);
            }

            // Extract images
            if (opts.images) {
                result.images = Array.from(document.querySelectorAll('img[src]'))
                    .map(img => ({ alt: img.alt, src: img.src }))
                    .slice(0, 50);
            }

            // Extract meta tags
            if (opts.meta) {
                result.meta = {};
                document.querySelectorAll('meta[name], meta[property]').forEach(meta => {
                    const key = meta.getAttribute('name') || meta.getAttribute('property');
                    const value = meta.getAttribute('content');
                    if (key && value) result.meta[key] = value;
                });
            }

            return result;
        }, options);

        console.log(`  Extract: ${content.text?.length || 0} chars`);
        return content;
    }
}
