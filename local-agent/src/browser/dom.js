/**
 * DOM Evaluator Script
 *
 * This function runs INSIDE the browser page via page.evaluate().
 * It must have NO external dependencies.
 *
 * @param {number} [startId=0] - Starting id counter (for merging frame results)
 */
export function snapshotEvaluator(startId = 0) {
    const elements = [];
    let idCounter = startId;

    function isInteractive(el, style) {
        const tag = el.tagName.toLowerCase();
        if (['a', 'button', 'select', 'textarea', 'details', 'summary'].includes(tag)) return true;
        if (tag === 'input' && el.type !== 'hidden') return true;

        const role = el.getAttribute('role');
        if (['button', 'link', 'menuitem', 'tab', 'checkbox', 'radio', 'switch', 'combobox', 'option'].includes(role)) return true;

        if (el.onclick != null || el.getAttribute('onclick')) return true;
        if (el.getAttribute('tabindex') === '0') return true;
        if (style.cursor === 'pointer') return true;
        if (el.isContentEditable) return true;

        return false;
    }

    function getDirectText(el) {
        let text = "";
        for (const node of el.childNodes) {
            if (node.nodeType === 3) text += node.textContent.trim() + " ";
        }
        return text.trim();
    }

    /**
     * Try to compute a unique CSS selector for an element.
     * Tests each candidate via querySelectorAll to guarantee uniqueness.
     * Returns null if no unique selector can be found.
     */
    function computeSelector(el) {
        const tag = el.tagName.toLowerCase();

        function trySelector(sel) {
            try {
                return document.querySelectorAll(sel).length === 1 ? sel : null;
            } catch { return null; }
        }

        function esc(val) { return val.replace(/"/g, '\\"'); }

        // Priority 1: data-testid (most stable)
        const testId = el.getAttribute('data-testid') || el.getAttribute('data-test-id');
        if (testId) {
            const s = trySelector(`[data-testid="${esc(testId)}"]`);
            if (s) return s;
        }

        // Priority 2: id
        if (el.id) {
            const s = trySelector(`[id="${esc(el.id)}"]`);
            if (s) return s;
        }

        // Priority 3: name attribute (form fields)
        const name = el.getAttribute('name');
        if (name) {
            const s = trySelector(`${tag}[name="${esc(name)}"]`);
            if (s) return s;
        }

        // Priority 4: aria-label
        const ariaLabel = el.getAttribute('aria-label');
        if (ariaLabel && ariaLabel.length < 80) {
            const s = trySelector(`${tag}[aria-label="${esc(ariaLabel)}"]`);
            if (s) return s;
        }

        // Priority 5: placeholder
        const placeholder = el.getAttribute('placeholder');
        if (placeholder) {
            const s = trySelector(`${tag}[placeholder="${esc(placeholder)}"]`);
            if (s) return s;
        }

        // Priority 6: Scope with nearest ancestor that has id or data-testid
        let parent = el.parentElement;
        let depth = 0;
        while (parent && parent !== document.body && depth < 8) {
            let parentSel = null;
            const pTestId = parent.getAttribute('data-testid') || parent.getAttribute('data-test-id');
            if (pTestId) parentSel = `[data-testid="${esc(pTestId)}"]`;
            else if (parent.id) parentSel = `[id="${esc(parent.id)}"]`;

            if (parentSel) {
                let s = trySelector(`${parentSel} > ${tag}`);
                if (s) return s;
                s = trySelector(`${parentSel} ${tag}`);
                if (s) return s;
                const role = el.getAttribute('role');
                if (role) {
                    s = trySelector(`${parentSel} ${tag}[role="${role}"]`);
                    if (s) return s;
                }
                if (name) {
                    s = trySelector(`${parentSel} ${tag}[name="${esc(name)}"]`);
                    if (s) return s;
                }
                break; // found meaningful parent, stop
            }
            parent = parent.parentElement;
            depth++;
        }

        return null;
    }

    function walk(root) {
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT, null);
        let node;
        while ((node = walker.nextNode())) {
            if (node.shadowRoot) walk(node.shadowRoot);
            processNode(node);
        }
    }

    function processNode(el) {
        if (!el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return;

        const rect = el.getBoundingClientRect();
        if (rect.width < 3 || rect.height < 3) return;

        if (
            rect.bottom < 0 ||
            rect.top > window.innerHeight ||
            rect.right < 0 ||
            rect.left > window.innerWidth
        ) return;

        const style = window.getComputedStyle(el);
        const interactive = isInteractive(el, style);

        const tag = el.tagName.toLowerCase();
        const isHeader = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'].includes(tag);
        const textContent = getDirectText(el);
        const hasText = textContent.length > 0;

        if (!interactive && !isHeader && !hasText) return;

        let label = textContent;

        if (interactive) {
            const attrLabel = [
                el.getAttribute('aria-label'),
                el.getAttribute('placeholder'),
                el.getAttribute('title'),
                el.getAttribute('name'),
                el.getAttribute('value'),
                el.getAttribute('alt')
            ].filter(Boolean).join(' ');

            if (!label && attrLabel) label = attrLabel;
        }

        if (!label && !interactive && !['input', 'select', 'textarea'].includes(tag)) return;

        label = label.replace(/\s+/g, ' ').trim().slice(0, 200);

        const testId = el.getAttribute('data-testid') || el.getAttribute('data-test-id');
        const ariaLabel = el.getAttribute('aria-label');
        const placeholder = el.getAttribute('placeholder');
        const href = tag === 'a' ? el.getAttribute('href') : null;
        const className = typeof el.className === 'string' && el.className ? el.className.trim().slice(0, 100) : null;

        // Compute a verified-unique CSS selector for this element
        const suggest = computeSelector(el);

        elements.push({
            ref: `@e${idCounter++}`,
            tag: tag,
            role: el.getAttribute('role') || (isHeader ? 'heading' : tag),
            text: label,
            ...(el.id ? { id: el.id } : {}),
            ...(testId ? { testId } : {}),
            ...(el.getAttribute('name') ? { name: el.getAttribute('name') } : {}),
            ...(el.getAttribute('type') ? { type: el.getAttribute('type') } : {}),
            ...(ariaLabel ? { ariaLabel } : {}),
            ...(placeholder ? { placeholder } : {}),
            ...(href ? { href } : {}),
            ...(className ? { className } : {}),
            ...(el.value ? { value: el.value } : {}),
            ...(el.checked ? { checked: true } : {}),
            ...(suggest ? { suggest } : {}),
            rect: {
                x: Math.round(rect.left),
                y: Math.round(rect.top),
                w: Math.round(rect.width),
                h: Math.round(rect.height)
            }
        });
    }

    walk(document);

    // Post-processing: count DOM text matches for elements without a unique selector.
    // This warns the AI when text-based selectors would hit multiple elements (strict mode).
    const textMatchCache = {};
    for (const el of elements) {
        if (!el.text || el.suggest) continue;
        const key = `${el.tag}|${el.text}`;
        if (key in textMatchCache) continue;
        try {
            const all = document.querySelectorAll(el.tag);
            let count = 0;
            const max = Math.min(all.length, 2000);
            for (let i = 0; i < max; i++) {
                if (all[i].textContent && all[i].textContent.includes(el.text)) count++;
            }
            textMatchCache[key] = count;
        } catch {
            textMatchCache[key] = 0;
        }
    }
    for (const el of elements) {
        if (!el.text || el.suggest) continue;
        const count = textMatchCache[`${el.tag}|${el.text}`];
        if (count > 1) el.textMatches = count;
    }

    return {
        url: window.location.href,
        title: document.title,
        viewport: { width: window.innerWidth, height: window.innerHeight },
        elements,
        nextId: idCounter,
    };
}

/**
 * Build a CSS selector for an iframe element (runs inside the browser).
 * Tries id, name, data-testid, src, then falls back to nth-of-type.
 */
export function iframeSelectorEvaluator(frameElement) {
    if (frameElement.id) return `iframe#${frameElement.id}`;
    if (frameElement.name) return `iframe[name="${frameElement.name}"]`;
    const testId = frameElement.getAttribute('data-testid') || frameElement.getAttribute('data-test-id');
    if (testId) return `iframe[data-testid="${testId}"]`;
    const src = frameElement.getAttribute('src');
    if (src) return `iframe[src="${src}"]`;
    // Fallback: nth-of-type
    const iframes = Array.from(frameElement.parentElement?.querySelectorAll(':scope > iframe') || []);
    const idx = iframes.indexOf(frameElement);
    return `iframe:nth-of-type(${idx + 1})`;
}
