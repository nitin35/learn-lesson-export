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
const DOUBT = /\b(?:verif|unverified|confirm|not (?:settled|certain|checked)|unsure|disagree|check (?:it|this|the|that|with)|needs? (?:a |to be )?check)/i;
// A measured value that ends a clause with no unit: "It manages 4.0." Lists and ranges put the unit at the end.
const BARE = /(?<!\b(?:section|table|figure|version|page|gen|pcie|axi) )(?<![\w.])\d+\.\d+(?=[.,;:)]?(?:\s|$))(?! *[A-Za-z%×·→]|,? *(?:(?:and|or) +)?\d)/gi;
const DIGITS = 'zero|one|two|three|four|five|six|seven|eight|nine';
// "five point one" is hard to find in notes, and it hides a missing unit.
const SPELLED = new RegExp(`\\b(?:${DIGITS}|ten|eleven|twelve|\\w+teen|\\w+ty(?:[- ](?:${DIGITS}))?) point (?:${DIGITS})\\b`, 'gi');
const prose = text => text.replace(/```[\s\S]*?```|\$\$[\s\S]*?\$\$|\$[^$\n]+\$|`[^`\n]+`|^\s*\|.*$/gm, ' ');
const FILE = /\b[\w./-]*\w\.(?:tcl|xdc|xpr|bd|cpp|hpp|cc|c|h|py|sv|svh|vhd|v|json|ya?ml|toml|cfg|ini|sh|rs|go|js|ts|md|txt)\b/g;

const proseOf = chapter => chapter.blocks.map((block, index) => ({ index: index + 1, text: block.type === 'figure' ? block.figure.caption : block.text, facts: block.facts ?? [], type: block.type }));
const countWords = chapter => chapter.blocks.filter(block => block.type === 'text').reduce((sum, block) => sum + (block.text.match(/\S+/g) ?? []).length, 0);

/**
 * Faults in wording that hold for any output. Each piece has its block number, text and cited facts.
 * facts: every fact the writer could use. drawn: there is a figure made of marked cells.
 * quoted: other material the text may take names from.
 * A piece may bring its own `talk` patterns, since a presenter may well ask the room for a guess.
 */
function textProblems(pieces, { facts, drawn, quoted = '' }) {
	const problems = [];
	const at = (block, quote, problem) => problems.push({ block, quote, problem });
	const known = facts.map(fact => `${fact.claim} ${fact.check ?? ''} ${fact.evidence ?? ''}`).join('\n') + quoted;
	const doubtful = new Map(facts.filter(fact => fact.certainty === 'unverified').map(fact => [fact.id, fact.claim]));
	pieces.forEach((piece, position) => {
		for (const pattern of piece.talk ?? LESSON_TALK) { const hit = piece.text.match(pattern); if (hit) at(piece.index, hit[0], 'This refers to the lesson. Write as if no lesson existed.'); }
		for (const pattern of STOCK) { const hit = piece.text.match(pattern); if (hit) at(piece.index, hit[0], 'This is a stock phrase. Say the thing directly.'); }
		const symbol = drawn && piece.text.match(MARKS);
		if (symbol) at(piece.index, symbol[0], 'The reader sees coloured cells, not this symbol. Name what the mark means.');
		for (const number of prose(piece.text).match(BARE) ?? []) at(piece.index, number, 'This number has no unit.');
		for (const number of new Set(piece.text.match(SPELLED) ?? [])) at(piece.index, number, 'Write this number in digits with its unit.');
		for (const name of new Set(piece.text.match(FILE) ?? [])) if (!known.includes(name)) at(piece.index, name, 'This file name is in none of the facts.');
		const unsure = piece.facts.filter(id => doubtful.has(id));
		// The doubt may be spelled out in the paragraph itself or the one right after it.
		const nearby = `${piece.text}\n${piece.index ? pieces[position + 1]?.text ?? '' : ''}`;
		if (unsure.length && !DOUBT.test(nearby)) at(piece.index, unsure.map(id => doubtful.get(id)).join(' '), 'This is unverified, but the text reads as if it were settled. Say it still needs checking, or leave it out.');
	});
	return problems;
}

/** facts: every fact the chapter could use. limit: most words allowed. */
function lint(chapter, { facts, limit, needsFigure }) {
	const problems = textProblems([
		...proseOf(chapter),
		{ index: 0, text: `${chapter.card.idea}\n${chapter.card.rule}\n${chapter.card.when}`, facts: chapter.card.facts },
		{ index: 0, text: `${chapter.question.ask}\n${chapter.question.answer}`, facts: chapter.question.facts },
	], { facts, drawn: chapter.blocks.some(block => block.type === 'figure' && block.figure.kind !== 'flow') });
	const at = (block, quote, problem) => problems.push({ block, quote, problem });
	const leadIns = chapter.blocks.filter(block => block.type === 'text').reduce((sum, block) => sum + (block.text.match(/^\s*(?:[-*]|\d+\.)\s+\*\*[^*\n]+\*\*\s*[:.–—-]?/gm) ?? []).length, 0);
	if (leadIns > 1) at(0, `${leadIns} bullets`, 'Bullets with bold lead-ins read as machine-written. Use a paragraph.');
	const length = countWords(chapter);
	// A few words over isn't worth another model call, or the clipped sentences that came of it.
	if (length > limit * 1.1) at(0, `${length} words`, `The chapter is over its limit of ${limit} words. Remove a whole side point. Don't shorten the sentences that stay.`);
	if (needsFigure && !chapter.blocks.some(block => block.type === 'figure')) at(0, 'no figure', 'The outline promised a figure and the chapter has none.');
	return problems;
}

module.exports = { lint, textProblems, countWords };
