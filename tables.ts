import type { Plugin } from 'obsidian';

/*
 * Automatic per-table text direction.
 *
 * This module is an addition to esm7's Obsidian RTL plugin. It gives every table its own
 * direction, decided from the table's own text, instead of letting the table inherit the
 * direction of the note:
 *
 *  - a table whose text is mainly Arabic script is rendered right-to-left;
 *  - any other table is rendered left-to-right (and left as it is when the note is LTR).
 *
 * Nothing outside the tables is touched.
 */

export interface TableDirectionOptions {
	/** Master switch. When false, no table is touched at all. */
	enabled: boolean;
	/** Share of letters that must be Arabic (0..1) for a table to count as an Arabic table. */
	arabicRatio: number;
}

export const DEFAULT_TABLE_DIRECTION_OPTIONS: TableDirectionOptions = {
	enabled: true,
	arabicRatio: 0.5,
};

// Arabic script: Arabic, Persian, Urdu, Pashto and the Arabic presentation forms.
const ARABIC_SCRIPT = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/g;
// Latin script, including the Latin-1 supplement and Latin Extended Additional.
const LATIN_SCRIPT = /[A-Za-z\u00C0-\u024F\u1E00-\u1EFF]/g;

const RTL_CLASS = 'rtl-tables-rtl';
const LTR_CLASS = 'rtl-tables-ltr';
const MARKER_ATTR = 'data-rtl-tables';
const SWEEP_DELAY_MS = 150;

// Elements that mean "this table belongs to a rendered note", so tables in settings screens and
// other plugin UI are never touched.
const MARKDOWN_CONTEXT = [
	'.markdown-preview-view',
	'.markdown-source-view',
	'.markdown-embed',
	'.canvas-node-content',
	'.markdown-rendered',
	'.print',
].join(', ');

function countMatches(text: string, pattern: RegExp): number {
	const matches = text.match(pattern);
	return matches ? matches.length : 0;
}

/**
 * Share of the text's letters that are Arabic script, or -1 when the text has no letters at all
 * (digits, punctuation, emoji, an empty table).
 */
export function arabicShare(text: string): number {
	if (!text)
		return -1;
	const arabic = countMatches(text, ARABIC_SCRIPT);
	const latin = countMatches(text, LATIN_SCRIPT);
	const total = arabic + latin;
	if (total === 0)
		return -1;
	return arabic / total;
}

/** 'rtl' for an Arabic table, 'ltr' for anything else, null when there is nothing to judge. */
export function directionForText(text: string, arabicRatio: number): 'rtl' | 'ltr' | null {
	const share = arabicShare(text);
	if (share < 0)
		return null;
	return share >= arabicRatio ? 'rtl' : 'ltr';
}

export function isMarkdownTable(table: HTMLElement): boolean {
	return !!table.closest(MARKDOWN_CONTEXT);
}

// A cheap content signature, so a sweep can skip tables that did not change.
function signature(text: string): string {
	let hash = 5381;
	for (let i = 0; i < text.length; i++)
		hash = ((hash << 5) + hash + text.charCodeAt(i)) | 0;
	return text.length + ':' + hash;
}

function clearDirection(el: HTMLElement) {
	if (el.hasAttribute(MARKER_ATTR))
		el.removeAttribute('dir');
	el.removeAttribute(MARKER_ATTR);
	el.style.removeProperty('direction');
	el.classList.remove(RTL_CLASS);
	el.classList.remove(LTR_CLASS);
}

function setDirection(el: HTMLElement, direction: 'rtl' | 'ltr', marker: string) {
	el.setAttribute(MARKER_ATTR, marker);
	el.setAttribute('dir', direction);
	el.classList.toggle(RTL_CLASS, direction === 'rtl');
	el.classList.toggle(LTR_CLASS, direction === 'ltr');
}

/** Apply the automatic direction to one table. Safe to call repeatedly. */
export function applyTableDirection(table: HTMLElement, options: TableDirectionOptions = DEFAULT_TABLE_DIRECTION_OPTIONS) {
	const text = table.textContent || '';
	const direction = options.enabled ? directionForText(text, options.arabicRatio) : null;
	const marker = direction === null ? 'none' : direction + '|' + options.arabicRatio + '|' + signature(text);

	if (table.getAttribute(MARKER_ATTR) === marker)
		return;

	if (direction === null) {
		clearDirection(table);
	} else {
		setDirection(table, direction, marker);
		table.style.direction = direction;
	}

	// In Live Preview, Obsidian wraps the table in a .cm-table-widget element. Setting the
	// direction on that wrapper as well makes the columns themselves flip, not only their text.
	const widget = table.closest('.cm-table-widget');
	if (widget && widget !== table) {
		if (direction === null)
			clearDirection(widget as HTMLElement);
		else
			setDirection(widget as HTMLElement, direction, marker);
	}
}

/** Apply the automatic direction to every markdown table under the given element. */
export function applyTableDirections(root: ParentNode, options: TableDirectionOptions = DEFAULT_TABLE_DIRECTION_OPTIONS) {
	if (!root)
		return;

	const tables: HTMLElement[] = [];
	const asElement = root as Element;
	if (asElement.nodeType === 1 && asElement.tagName === 'TABLE')
		tables.push(asElement as HTMLElement);
	else if (root.querySelectorAll)
		Array.from(root.querySelectorAll('table')).forEach((table) => tables.push(table as HTMLElement));

	for (const table of tables) {
		if (!isMarkdownTable(table))
			continue;
		applyTableDirection(table, options);
	}
}

/**
 * Watch the workspace and keep every markdown table's direction up to date: Reading view, Live
 * Preview, embeds, canvas cards and exports.
 */
export function registerTableDirection(plugin: Plugin, getOptions: () => TableDirectionOptions) {
	const workspaceEl = plugin.app.workspace.containerEl;
	let timer: number | null = null;

	const sweep = () => {
		timer = null;
		applyTableDirections(plugin.app.workspace.containerEl, getOptions());
	};

	const schedule = () => {
		if (timer !== null)
			return;
		timer = window.setTimeout(sweep, SWEEP_DELAY_MS);
	};

	const observer = new MutationObserver(() => schedule());
	observer.observe(workspaceEl, { childList: true, subtree: true, characterData: true });

	plugin.register(() => {
		observer.disconnect();
		if (timer !== null)
			window.clearTimeout(timer);
	});

	plugin.registerEvent(plugin.app.workspace.on('layout-change', schedule));
	plugin.registerEvent(plugin.app.workspace.on('file-open', schedule));

	sweep();
}
