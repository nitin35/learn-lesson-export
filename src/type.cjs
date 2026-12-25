'use strict';
// How much room text takes in Arial, worked out without a browser. PowerPoint has to be given fixed
// positions, so the plugin must know where lines break before it places what comes below them.

const FIRST = 32;
const REGULAR = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];
const BOLD = [278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584];
const OTHER = 700; // anything outside ASCII, a little generous
const WIDE = 1000;
const MONO = 0.6; // Courier New. Consolas is narrower, so either one fits.
const LEADING = 1.15;
/** Slide pixels of a font size in points. Sizes are chosen in whole points, because PowerPoint rounds the rest. */
const pt = points => (points * 4) / 3;

const charWidth = (char, bold) => (/[—…→\u2e80-\uffff]/.test(char) ? WIDE : (bold ? BOLD : REGULAR)[char.codePointAt(0) - FIRST] ?? OTHER) / 1000;

/** Text as runs, following the marks slides allow: `code`, **bold** and *emphasis*. The same rules as inline() in visuals.cjs. */
function runs(value, style = {}) {
	const found = [];
	const push = (text, extra) => { if (text) found.push({ text, ...style, ...extra }); };
	let at = 0;
	for (const match of value.matchAll(/`([^`]+)`|\*\*([^*]+)\*\*|(?<![*\w])\*([^*\s][^*]*)\*(?![*\w])/g)) {
		push(value.slice(at, match.index));
		if (match[1]) push(match[1], { code: true });
		else found.push(...runs(match[2] ?? match[3], { ...style, ...(match[2] ? { bold: true } : { italic: true }) }));
		at = match.index + match[0].length;
	}
	push(value.slice(at));
	return found;
}
const plainText = value => runs(value).map(each => each.text).join('');

const runWidth = ({ text, code, bold }, size, heavy) => (code ? [...text].length * MONO : [...text].reduce((sum, char) => sum + charWidth(char, heavy || bold), 0)) * size;
/** Width in the unit `size` is given in. */
const widthOf = (value, size, bold = false) => runs(value).reduce((sum, run) => sum + runWidth(run, size, bold), 0);

/** How many lines the text needs in a box this wide. */
function lineCount(value, size, width, bold = false) {
	let total = 0;
	for (const paragraph of value.split('\n')) {
		let lines = 1;
		let used = 0;
		let gap = 0;
		// Words can span runs, as in "**4**-bit", so widths are added up until the next space.
		let word = 0;
		const place = () => { if (!word) return; if (used && used + gap + word > width) { lines += 1; used = 0; gap = 0; } used += gap + word; lines += Math.ceil(used / width) - 1; used = used > width ? used % width : used; word = 0; gap = 0; };
		for (const run of runs(paragraph)) {
			for (const piece of run.text.split(/(\s+)/)) {
				if (!piece) continue;
				if (/^\s/.test(piece)) { place(); gap = runWidth({ ...run, text: piece }, size, bold); } else word += runWidth({ ...run, text: piece }, size, bold);
			}
		}
		place();
		total += lines;
	}
	return total;
}

const textHeight = (value, size, width, bold) => lineCount(value, size, width, bold) * size * LEADING;
/** The first of these sizes at which the text fits its box, or the last one. */
const fitSize = (value, sizes, { w, h }, bold) => sizes.find(size => textHeight(value, size, w - 6, bold) <= h) ?? sizes.at(-1);

module.exports = { runs, plainText, widthOf, lineCount, textHeight, fitSize, pt, MONO, LEADING };
