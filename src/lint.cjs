'use strict';
// Checks on finished prose that code can make with certainty. Each returns plain problems.

const LESSON_TALK = [
	/\byour (?:earlier |last |previous )?(?:prediction|answer|guess|quiz|confidence)\b/i,
	/\byou (?:predicted|picked|chose|answered|got (?:it|that) (?:right|wrong))\b/i,
	/\bresolving\b[^.]{0,30}\bprediction/i,
	/\b(?:the|this|that|our|last|previous|earlier) (?:lesson|session|quiz|teacher|tutor)\b/i,
	/\b(?:in|open|use|run|try) the simulator\b/i,
	/\bas (?:we|you) (?:saw|learned|learnt|discussed) (?:earlier|before|last time)\b/i,
];
const STOCK = [
	/\bplays? an? (?:crucial|vital|key|pivotal) role\b/i,
	/\btestament to\b/i,
	/\bit(?:'|’)?s (?:worth|important to) (?:noting|note|remember)/i,
	/\b(?:let(?:'|’)?s|we(?:'|’)?ll) (?:dive|delve|unpack|explore)\b/i,
	/\bdelv(?:e|es|ing)\b/i,
	/\bin (?:conclusion|summary|essence)\b/i,
	/\b(?:serves as|boasts|leverag(?:e|es|ing)|seamless(?:ly)?|game[- ]changer)\b/i,
	/\bnot (?:just|only|merely)\b[^.;:]{1,60}\bbut\b/i,
	/\b(?:isn(?:'|’)?t|is not|aren(?:'|’)?t) (?:just|only|merely|simply)\b/i,
];
// The writer types marks as characters, but the reader sees coloured cells.
const MARKS = /\b(?:starred|crossed) (?:cells?|rows?|slots?|bars?|marks?)\b|\basterisks?\b|\b(?:the|a|each) stars?\b(?! topolog)/i;
const DOUBT = /\b(?:verif|unverified|confirm|not (?:settled|certain|checked)|unsure|disagree|check (?:it|this|the|that|with))/i;
// A measured value that ends a clause with no unit: "It manages 4.0." Lists and ranges put the unit at the end.
const BARE = /(?<!\b(?:section|table|figure|version|page|gen|pcie|axi) )(?<![\w.])\d+\.\d+(?=[.,;:)]?(?:\s|$))(?! *[A-Za-z%×·→]|,? *(?:(?:and|or) +)?\d)/gi;
const prose = text => text.replace(/```[\s\S]*?```|\$\$[\s\S]*?\$\$|\$[^$\n]+\$|`[^`\n]+`|^\s*\|.*$/gm, ' ');
const FILE = /\b[\w./-]*\w\.(?:tcl|xdc|xpr|bd|cpp|hpp|cc|c|h|py|sv|svh|vhd|v|json|ya?ml|toml|cfg|ini|sh|rs|go|js|ts|md|txt)\b/g;

const proseOf = chapter => chapter.blocks.map((block, index) => ({ index: index + 1, text: block.type === 'figure' ? block.figure.caption : block.text, facts: block.facts ?? [], type: block.type }));
const countWords = chapter => chapter.blocks.filter(block => block.type === 'text').reduce((sum, block) => sum + (block.text.match(/\S+/g) ?? []).length, 0);

/** facts: every fact the chapter could use. limit: most words allowed. */
function lint(chapter, { facts, limit, needsFigure }) {
	const problems = [];
	const at = (block, quote, problem) => problems.push({ block, quote, problem });
	const pieces = [
		...proseOf(chapter),
		{ index: 0, text: `${chapter.card.idea}\n${chapter.card.rule}\n${chapter.card.when}`, facts: chapter.card.facts },
		{ index: 0, text: `${chapter.question.ask}\n${chapter.question.answer}`, facts: chapter.question.facts },
	];
	const drawn = chapter.blocks.some(block => block.type === 'figure' && block.figure.kind !== 'flow');
	const known = facts.map(fact => `${fact.claim} ${fact.check ?? ''}`).join('\n');
	const doubtful = new Set(facts.filter(fact => fact.certainty === 'unverified').map(fact => fact.id));
	pieces.forEach((piece, position) => {
		for (const pattern of LESSON_TALK) { const hit = piece.text.match(pattern); if (hit) at(piece.index, hit[0], 'This refers to the lesson. Write as if no lesson existed.'); }
		for (const pattern of STOCK) { const hit = piece.text.match(pattern); if (hit) at(piece.index, hit[0], 'This is a stock phrase. Say the thing directly.'); }
		const symbol = drawn && piece.text.match(MARKS);
		if (symbol) at(piece.index, symbol[0], 'The reader sees coloured cells, not this symbol. Name what the mark means.');
		for (const number of prose(piece.text).match(BARE) ?? []) at(piece.index, number, 'This number has no unit.');
		for (const name of new Set(piece.text.match(FILE) ?? [])) if (!known.includes(name)) at(piece.index, name, 'This file name is in none of the facts.');
		const unsure = piece.facts.filter(id => doubtful.has(id));
		// The doubt may be spelled out in the paragraph itself or the one right after it.
		const nearby = `${piece.text}\n${piece.index ? pieces[position + 1]?.text ?? '' : ''}`;
		if (unsure.length && !DOUBT.test(nearby)) at(piece.index, unsure.join(', '), 'This rests on an unverified fact but reads as settled. Say it still needs checking, or leave it out.');
	});
	const leadIns = chapter.blocks.filter(block => block.type === 'text').reduce((sum, block) => sum + (block.text.match(/^\s*(?:[-*]|\d+\.)\s+\*\*[^*\n]+\*\*\s*[:.–—-]?/gm) ?? []).length, 0);
	if (leadIns > 1) at(0, `${leadIns} bullets`, 'Bullets with bold lead-ins read as machine-written. Use a paragraph.');
	const length = countWords(chapter);
	// A few words over isn't worth another model call, or the clipped sentences that came of it.
	if (length > limit * 1.1) at(0, `${length} words`, `The chapter is over its limit of ${limit} words. Remove a whole side point. Don't shorten the sentences that stay.`);
	if (needsFigure && !chapter.blocks.some(block => block.type === 'figure')) at(0, 'no figure', 'The outline promised a figure and the chapter has none.');
	return problems;
}

module.exports = { lint, countWords };
