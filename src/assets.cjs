'use strict';
// Files the build places inside backend.cjs as text, so a saved deck needs nothing from outside.
const font = (family, weight, data, style = 'normal') => ({ family, weight, style, data });
const katexFonts = [
	font('KaTeX_Main', 400, require('asset:katex/dist/fonts/KaTeX_Main-Regular.woff2')), font('KaTeX_Main', 700, require('asset:katex/dist/fonts/KaTeX_Main-Bold.woff2')),
	font('KaTeX_Main', 400, require('asset:katex/dist/fonts/KaTeX_Main-Italic.woff2'), 'italic'), font('KaTeX_Math', 400, require('asset:katex/dist/fonts/KaTeX_Math-Italic.woff2'), 'italic'),
	font('KaTeX_AMS', 400, require('asset:katex/dist/fonts/KaTeX_AMS-Regular.woff2')),
	font('KaTeX_Size1', 400, require('asset:katex/dist/fonts/KaTeX_Size1-Regular.woff2')), font('KaTeX_Size2', 400, require('asset:katex/dist/fonts/KaTeX_Size2-Regular.woff2')),
	font('KaTeX_Size3', 400, require('asset:katex/dist/fonts/KaTeX_Size3-Regular.woff2')), font('KaTeX_Size4', 400, require('asset:katex/dist/fonts/KaTeX_Size4-Regular.woff2')),
];

module.exports = {
	fonts: [
		font('LE Plex Sans', 400, require('asset:@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-400-normal.woff2')),
		font('LE Plex Sans', 600, require('asset:@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-600-normal.woff2')),
		font('LE Plex Mono', 400, require('asset:@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-400-normal.woff2')),
	],
	revealCss: require('asset:reveal.js/dist/reveal.css'),
	revealJs: require('asset:reveal.js/dist/reveal.js'),
	notesJs: require('asset:reveal.js/dist/plugin/notes.js'),
	deckCss: require('asset:./deck.css'),
	pageCss: require('asset:./deck-page.css'),
	packCss: require('asset:./pack.css'),
	pageJs: require('asset:./deck-page.js'),
	bridge: require('asset:./sim-bridge.js'),
	/** KaTeX without the script, blackletter and typewriter fonts, which slides have no use for. */
	katexFonts,
	katexCss: require('asset:katex/dist/katex.min.css').replace(/@font-face\{[^}]*\}/g, ''),
};
