'use strict';
// How big a formula will be, worked out without a browser, so that it can be scaled to its slide or refused.
const katex = require('katex');

// KaTeX's size classes, size1 to size11, relative to normal text.
const SIZES = [0.5, 0.6, 0.7, 0.8, 0.9, 1, 1.2, 1.44, 1.728, 2.074, 2.488];
const charWidth = char => (/\s/.test(char) ? 0.28 : /[iljt.,:;|'!()[\]]/.test(char) ? 0.36 : /[mwMW=+−×÷±<>≤≥≈→]/.test(char) ? 0.82 : /[A-Z]/.test(char) ? 0.72 : 0.51);
const STRUTS = new Set(['katex-strut', 'pstrut']);
const STACKS = new Set(['vlist', 'vlist-t', 'vlist-r']);
const ems = value => Number.parseFloat(value ?? 0) || 0;

/** Width of a node of KaTeX's output tree, in ems of the text around it. */
function widthOf(node) {
	const classes = node.classes ?? [];
	const style = node.style ?? {};
	const own = ems(style.width) + ems(style.marginLeft) + ems(style.marginRight);
	if (classes.some(each => STRUTS.has(each))) return 0;
	if (typeof node.text === 'string') return [...node.text].reduce((sum, char) => sum + charWidth(char), 0) + own;
	const children = (node.children ?? []).map(widthOf);
	// A vlist stacks its children, for example the two halves of a fraction. Everything else is a row.
	const inside = classes.some(each => STACKS.has(each)) ? Math.max(0, ...children) : children.reduce((sum, each) => sum + each, 0);
	const size = classes.map(each => /^size(\d+)$/.exec(each)?.[1]).find(Boolean);
	const from = classes.map(each => /^reset-size(\d+)$/.exec(each)?.[1]).find(Boolean);
	return (size && from ? inside * (SIZES[size - 1] / SIZES[from - 1]) : inside) + own;
}

/** Width and height in ems of the formula's own font size. Throws if the LaTeX can't be drawn. */
function formulaSize(tex) {
	const tree = katex.__renderToHTMLTree(tex, { displayMode: true, throwOnError: true, trust: false });
	return { width: widthOf(tree), height: tree.height + tree.depth };
}

module.exports = { formulaSize };
