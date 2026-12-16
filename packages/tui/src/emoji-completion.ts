import type { AutocompleteItem, AutocompleteSuggestions } from "./autocomplete.js";
import { EMOJI_SHORTCODES } from "./emoji-catalog.js";

export function getEmojiToken(
	lines: string[],
	cursorLine: number,
	cursorCol: number,
): { start: number; name: string } | null {
	const line = lines[cursorLine] ?? "";
	const before = line.slice(0, cursorCol);
	const start = before.lastIndexOf(":");
	if (start < 0) return null;
	const name = before.slice(start + 1);
	if (!/^[a-z0-9_+-]+$/.test(name)) return null;
	const previous = [...before.slice(0, start)].at(-1);
	if (previous && /[\p{L}\p{N}_:/]/u.test(previous)) return null;

	let openFence: string | undefined;
	for (const prior of lines.slice(0, cursorLine)) {
		const marker = prior.trimStart().match(/^(`{3,}|~{3,})/)?.[0];
		if (!openFence) openFence = marker;
		else if (
			marker &&
			marker[0] === openFence[0] &&
			marker.length >= openFence.length &&
			/^[ \t]*$/.test(prior.trimStart().slice(marker.length))
		) {
			openFence = undefined;
		}
	}
	if (openFence || /^\s*(```|~~~)/.test(line)) return null;
	let inlineTicks = 0;
	for (const run of before.slice(0, start).matchAll(/`+/g)) {
		if (inlineTicks === 0) inlineTicks = run[0].length;
		else if (run[0].length === inlineTicks) inlineTicks = 0;
	}
	if (inlineTicks !== 0) return null;
	return { start, name };
}

export function getEmojiSuggestions(
	lines: string[],
	cursorLine: number,
	cursorCol: number,
): AutocompleteSuggestions | null {
	const token = getEmojiToken(lines, cursorLine, cursorCol);
	if (!token || token.name.length < 2) return null;
	const items = EMOJI_SHORTCODES.filter(([name]) => name.startsWith(token.name))
		.sort((a, b) => a[0].length - b[0].length)
		.map(([name, emoji]) => ({ value: emoji, label: `${emoji} :${name}:` }));
	return items.length ? { items, prefix: `:${token.name}` } : null;
}

export function applyEmojiCompletion(
	lines: string[],
	cursorLine: number,
	cursorCol: number,
	item: AutocompleteItem,
): { lines: string[]; cursorLine: number; cursorCol: number } {
	const token = getEmojiToken(lines, cursorLine, cursorCol);
	if (!token) return { lines, cursorLine, cursorCol };
	const result = [...lines];
	const line = lines[cursorLine] ?? "";
	result[cursorLine] = line.slice(0, token.start) + item.value + line.slice(cursorCol);
	return { lines: result, cursorLine, cursorCol: token.start + item.value.length };
}
