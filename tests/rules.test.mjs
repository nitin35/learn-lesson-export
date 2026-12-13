import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { validateChapter, outlineProblems, figureProblems, validateSheet } = require('../src/results.cjs');
const { lint } = require('../src/lint.cjs');
const { draw, flow } = require('../src/figures.cjs');

const steps = { kind: 'steps', caption: 'Slots.', key: [{ mark: '#', means: 'busy' }], rows: [{ label: 'one', marks: '#...' }, { label: 'four', marks: '####', note: 'full' }] };
const chapter = (blocks, extra = {}) => ({ blocks, card: { idea: 'i', rule: 'r', when: 'w', facts: [] }, question: { ask: 'a', answer: 'b', facts: [] }, gaps: [], ...extra });
const say = (text, facts = []) => ({ type: 'text', text, facts });
const check = (blocks, options = {}) => lint(chapter(blocks), { facts: [], limit: 100, needsFigure: false, ...options }).map(each => each.problem);

test('a chapter may only cite facts it was given', () => {
	assert.throws(() => validateChapter(chapter([say('x', ['T1.9'])]), { factIds: ['T1.1'] }), /T1\.9/);
	validateChapter(chapter([say('x', ['T1.1']), { type: 'figure', facts: [], figure: steps }]), { factIds: ['T1.1'] });
});

test('figures that cannot be drawn are sent back with the reason', () => {
	const bad = { ...steps, key: [], rows: [{ label: 'one', marks: '#..' }, { label: 'x'.repeat(40), marks: '##q#' }] };
	const problems = figureProblems(bad, 'Block 2').join('\n');
	for (const part of [/key must say/, /4 cells but the first row has 3/, /only use the marks/, /28 characters/]) assert.match(problems, part);
	assert.match(figureProblems({ kind: 'timeline', caption: 'c', unit: 'ns', length: 10, key: [{ mark: '#', means: 'm' }], lanes: [{ label: 'l', spans: [{ from: 5, to: 12, label: 's', mark: '#' }] }] }, 'B').join(), /between 0 and 10/);
	assert.match(figureProblems({ kind: 'flow', caption: 'c', boxes: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }], arrows: [{ from: 'a', to: 'z' }] }, 'B').join(), /"z"/);
	assert.deepEqual(figureProblems(steps, 'B'), []);
});

test('outlines need every topic once and prerequisites first', () => {
	const topics = [{ id: 'T1', title: 'Rows', after: [] }, { id: 'T2', title: 'Banks', after: ['T1'] }];
	assert.deepEqual(outlineProblems([{ topics: [] }, { topics: ['T1', 'T2'] }], topics), []);
	assert.match(outlineProblems([{ topics: ['T2'] }, { topics: ['T1'] }], topics).join(), /"Rows" has to come first/);
	assert.match(outlineProblems([{ topics: ['T2', 'T1'] }], topics).join(), /"Rows" has to come first/);
	assert.match(outlineProblems([{ topics: ['T1'] }], topics).join(), /"Banks" has no chapter/);
	assert.match(outlineProblems([{ topics: ['T1', 'T1', 'T2'] }], topics).join(), /more than once/);
});

test('fact sheets need real sources, and a way to settle doubts', () => {
	const sheet = facts => ({ facts });
	assert.throws(() => validateSheet(sheet([{ claim: 'c', certainty: 'unverified', sources: ['S9'] }]), { sourceIds: ['S1'] }), /S9[\s\S]*how to settle/);
	assert.throws(() => validateSheet(sheet([]), { sourceIds: [] }), /at least one fact/);
});

test('prose checks catch lesson talk, stock phrases and invented files', () => {
	assert.match(check([say('As your prediction showed, rows matter.')]).join(), /refers to the lesson/);
	assert.match(check([say('This plays a crucial role.')]).join(), /stock phrase/);
	assert.match(check([say('Set it in made_up.tcl.')]).join(), /none of the facts/);
	assert.deepEqual(check([say('Set it in ddr_map.tcl.', ['T1.1'])], { facts: [{ id: 'T1.1', claim: 'ddr_map.tcl sets it', certainty: 'established' }] }), []);
	assert.deepEqual(check([say('The write session on the link ends at 320 ns, e.g. when the row closes.')]), []);
	assert.deepEqual(check([say('Put the probe on RVALID and watch the ILA.')]), []);
	assert.match(check([say('word '.repeat(111))]).join(), /over its limit/);
	assert.match(check([say('x')], { needsFigure: true }).join(), /has none/);
	assert.match(check([say('- **One:** a\n- **Two:** b')]).join(), /bold lead-ins/);
});

test('an unverified fact has to read as unverified', () => {
	const facts = [{ id: 'T1.1', claim: 'The buffer is 4 KB', certainty: 'unverified', check: 'Read page 14' }];
	assert.match(check([say('The buffer is 4 KB.', ['T1.1'])], { facts }).join(), /unverified/);
	assert.deepEqual(check([say('The buffer is 4 KB, though two pages of the manual disagree.', ['T1.1'])], { facts }), []);
	assert.deepEqual(check([say('The buffer is 4 KB.', ['T1.1']), say('*To verify: page 14 gives another size.*')], { facts }), []);
});

test('a measured number needs its unit', () => {
	for (const text of ['It should read at 16 GB/s. It manages 4.0. Nothing fails.', 'The meter stops at about 10.7.', 'That is 5% of 16 GB/s, which is 0.8, or less.']) assert.match(check([say(text)]).join(), /no unit/, text);
	for (const text of ['It goes from 4.0 to 8.0 GB/s.', 'Rates of 4.0, 8.0 and 10.7 GB/s.', '| a | 10.7 |\n| b | 4.0 |', '$$\\frac{1}{2} = 4.0$$', 'See section 6.2. Then stop.', 'It gets 2.5× more.', 'Use `x = 4.0`.']) assert.deepEqual(check([say(text)]), [], text);
});

test('prose names what a mark means, because the reader never sees the symbol', () => {
	const figure = { type: 'figure', facts: [], figure: steps };
	assert.match(check([say('Look for the first row that crosses a star.'), figure]).join(), /coloured cells/);
	assert.match(check([say('Crossed cells are waiting.'), figure]).join(), /coloured cells/);
	assert.deepEqual(check([say('The waiting reads start at cell 17. A start bit crossed the link in a star topology.'), figure]), []);
});

test('drawings escape every label', () => {
	const svg = draw({ ...steps, rows: [{ label: '<script>', marks: '#', note: '"&' }, { label: 'b', marks: '.' }] });
	assert.doesNotMatch(svg, /<script>|"&"/);
	const timeline = draw({ kind: 'timeline', caption: '<b>', unit: 'ns', length: 320, lanes: [{ label: 'Link', spans: [{ from: 304, to: 320, label: 'a long label here', mark: '#' }] }] });
	assert.match(timeline, /320 ns/);
	assert.doesNotMatch(timeline, /<b>/);
	assert.equal(flow({ boxes: [{ id: 'end', label: 'A "x" <b>' }, { id: 'b', label: 'B' }], arrows: [{ from: 'end', to: 'b', label: 'go|on' }] }).split('\n').length, 4);
	assert.doesNotMatch(flow({ boxes: [{ id: 'a', label: '"]; click a' }, { id: 'b', label: 'B' }], arrows: [] }), /""\]/);
});
