import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { setup, sheet } from './host.mjs';
import { lesson } from './lesson.mjs';
const require = createRequire(import.meta.url);
const { mediaOf, collect } = require('../src/collect.cjs');
const { validateOutline, validateSlides, validateEnding } = require('../src/deck-results.cjs');
const { merge, changes, sequence, checklist, lintDeck } = require('../src/deck.cjs');
const { budget } = require('../src/budget.cjs');
const render = require('../src/render.cjs');
const { drawVisual } = require('../src/visuals.cjs');
const { divisions } = require('../src/figures.cjs');

const SAY = 'Here is the thing people miss. The engine asks for data and then it waits. The wire carries nothing while it waits, so a faster wire would only make the short part shorter. What we want is to ask again before the first answer is back.';
const TCL = 'set_property CONFIG.MAP ROW_BANK_COLUMN $noc ;# bank bits low\nset_property CONFIG.SIZE 4G $noc\nsave_bd_design';
const media = { simulators: [{ id: 'T1.sim1', topics: ['T1'], title: 'Row simulator', notes: '', html: '<body><p>sim</p></body>' }], code: [{ id: 'T1.code1', topics: ['T1'], language: 'tcl', text: TCL }] };
const table = { kind: 'table', caption: 'Cost of each read', columns: ['Read', 'Cost'], cells: [['Same row', '20 ns'], ['Another row', '50 ns']] };
const slide = (changes = {}) => ({ kind: 'concept', title: 'An open row makes the next read cheap', visual: table, bullets: [], notes: { say: SAY }, minutes: 2, facts: ['T1.1'], ...changes });
const asking = (changes = {}) => slide({ kind: 'problem', title: 'Why does the same read cost 50 ns here?', notes: { say: SAY, ask: 'Most people say the bus. Wait ten seconds.' }, ...changes });
const question = (changes = {}) => ({ question: 'Does this hold for writes?', answer: 'Yes, a write opens a row too.', deeper: 'The manual has the timing.', open: false, facts: ['T1.1'], ...changes });
const ending = (changes = {}) => ({ opening: { say: SAY }, closing: { title: 'Keep the row open', points: ['Read in row order', 'Spread streams over banks'], say: SAY }, faq: Array.from({ length: 8 }, (_, index) => question({ question: `Question ${index + 1}?` })), gaps: [], ...changes });
const part = (topics, slides, minutes = slides.length * 2) => ({ title: `About ${topics.join(' ')}`, topics, minutes, slides: slides.map(({ kind, title, visual }) => ({ kind, title, visual: visual?.kind ?? 'none', shows: 's' })) });
const plan = (chapters = [part(['T1'], [asking(), slide()]), part(['T2'], [slide({ title: 'Banks work side by side' })])], later = []) => ({ title: 'Keep the row open', subtitle: 's', angle: 'a', otherAngle: 'b', example: 'c', corrections: [], references: [{ name: 'ddr_map.tcl', use: 'the map' }], chapters, later });

const topics = [{ id: 'T1', title: 'Open rows', after: [] }, { id: 'T2', title: 'Banks', after: ['T1'] }];
const refused = (run, pattern) => assert.throws(run, error => { assert.match(error.message, pattern); return true; });
const checkSlides = (slides, extra = {}) => validateSlides({ slides, gaps: [] }, { factIds: ['T1.1'], media, count: null, minutes: 20, ...extra });
const withVisual = visual => checkSlides([slide({ visual })]);

test('simulators and code are kept with the topics they belong to', () => {
	const sources = Object.fromEntries(collect(lesson(), ['row', 'bank']).map((topic, index) => [`T${index + 1}`, topic.sources]));
	const { simulators } = mediaOf(sources);
	assert.deepEqual(simulators.map(each => [each.id, each.title, each.html]), [['T1.sim1', 'Row simulator', '<b>secret html</b>']]);
	const { code } = mediaOf({ T1: [{ kind: 'lesson', text: 'Set it:\n```tcl\nset a 1\n```\n```mermaid\na-->b\n```' }, { kind: 'learner', text: '```c\nmine\n```' }], T2: [{ kind: 'lesson', text: '```tcl\nset a 1\n```' }] });
	assert.deepEqual(code, [{ id: 'T1.code1', topics: ['T1', 'T2'], language: 'tcl', text: 'set a 1' }]);
});

test('an outline has to fit the time, or leave whole topics for another talk', () => {
	assert.deepEqual(budget(20), { teaching: 14, slides: 7 });
	const check = (value, minutes = 20) => validateOutline(value, { topics, factIds: ['T1.1', 'T2.1'], minutes });
	check(plan());
	const long = plan([part(['T1'], [asking(), slide(), slide(), slide()]), part(['T2'], [slide()])]);
	refused(() => check(long, 10), /5 slides, but 10 minutes leaves room for 3[\s\S]*add up to 10 minutes, but only 6 are for teaching/);
	check(plan([part(['T1'], [asking(), slide()])], [{ title: 'Banks', topics: ['T2'], minutes: 15 }]));
	refused(() => check(plan([part(['T1'], [asking(), slide()])])), /T2/);
	refused(() => check(plan([part(['T2'], [slide()]), part(['T1'], [slide()])])), /has to come first/);
	refused(() => check(plan([part(['T1', 'T2'], [asking({ title: 'The row is closed' })])])), /asks a question/);
});

test('a slide stays readable from the back of a room', () => {
	checkSlides([asking(), slide({ visual: undefined, bullets: ['Read in row order', 'Spread streams over banks'] })]);
	refused(() => checkSlides([slide({ title: 'x'.repeat(85) })]), /Two lines hold 84/);
	refused(() => checkSlides([slide({ bullets: ['Only one'] })]), /two to four bullets/);
	refused(() => checkSlides([slide({ bullets: ['one two three four five six seven eight nine ten eleven', 'Fine'] })]), /longer than 10 words/);
	refused(() => checkSlides([slide({ visual: undefined })]), /neither a visual nor bullets/);
	refused(() => checkSlides([slide({ notes: { say: 'Too short.' } })]), /"say" has 2 words/);
	refused(() => checkSlides([asking({ notes: { say: SAY } })]), /needs "ask"/);
	refused(() => checkSlides([slide({ facts: ['T9.9'] })]), /don't exist: T9\.9/);
	refused(() => checkSlides([slide()], { count: 2 }), /plans 2 slides/);
	refused(() => checkSlides([slide({ minutes: 9 })], { count: 1, minutes: 4 }), /add up to 9 minutes/);
	refused(() => withVisual({ ...table, hotRow: 3 }), /"hotRow"/);
	refused(() => withVisual({ ...table, cells: [['one cell']] }), /1 cells for 2 columns/);
	refused(() => withVisual({ kind: 'chart', caption: 'c', style: 'bar', unit: 'ns', categories: ['a', 'b'], series: [{ name: 's', values: [1] }] }), /1 values for 2 points/);
	refused(() => withVisual({ kind: 'chart', caption: 'c', style: 'line', unit: 'ns', xLabel: 'reads', x: [1, 3, 2], series: [{ name: 's', values: [1, 2, 3] }] }), /must increase/);
	refused(() => withVisual({ kind: 'equation', caption: 'c', tex: '\\frac{a' }), /LaTeX can't be drawn/);
	refused(() => withVisual({ ...table, columns: ['a', 'b', 'c'], cells: [['x'.repeat(30), 'y'.repeat(30), 'z'.repeat(30)]] }), /at most 84|may have 84 characters/);
	const boxes = Array.from({ length: 7 }, (_, index) => ({ id: `b${index}`, label: 'A long label for a box indeed' }));
	refused(() => withVisual({ kind: 'flow', caption: 'c', boxes, arrows: boxes.slice(1).map((each, index) => ({ from: `b${index}`, to: each.id, label: 'a label on the arrow' })) }), /too small to read/);
});

test('a formula shrinks to fit its slide, and one that would become unreadable is refused', () => {
	const formula = tex => ({ kind: 'equation', caption: 'c', tex });
	const size = tex => Number(/--size:([\d.]+)px/.exec(drawVisual(formula(tex)).html)[1]);
	assert.equal(size('E = mc^2'), 42);
	const row = '\\frac{8 \\times 256}{400} &= 5.1\\ \\text{GB/s}';
	const lines = count => `\\begin{aligned}${Array(count).fill(row).join('\\\\')}\\end{aligned}`;
	assert.ok(size(lines(4)) < 42 && size(lines(4)) >= 20, `four lines at ${size(lines(4))} pixels`);
	withVisual(formula(lines(4)));
	refused(() => withVisual(formula(lines(9))), /too many lines to read/);
	refused(() => withVisual(formula(`\\text{${'a very long sentence that should have been a bullet '.repeat(3)}}`)), /too wide/);
});

test('a time scale has round steps', () => {
	assert.deepEqual([320, 450, 400, 1000, 60, 0.8].map(length => Number((length / divisions(length)).toPrecision(3))), [80, 150, 100, 200, 20, 0.2]);
});

test('quoted code is the lesson\'s own, apart from cuts that show', () => {
	const quote = text => withVisual({ kind: 'code', caption: 'c', from: 'T1.code1', file: 'ddr_map.tcl', text });
	quote('set_property CONFIG.MAP ROW_BANK_COLUMN $noc ;# bank bits low\n...\nsave_bd_design');
	quote('set_property CONFIG.MAP ROW_BANK_COLUMN $noc');
	quote('set_property CONFIG.MAP ...');
	refused(() => quote('set_property CONFIG.MAP ROW_COLUMN_BANK $noc'), /this line is not in T1\.code1/);
	refused(() => quote('set_property CONFIG.MAP'), /this line is not in/);
	withVisual({ kind: 'code', caption: 'c', from: '', text: 'for (;;) read();' });
	refused(() => withVisual({ kind: 'code', caption: 'c', from: '', file: 'mine.c', text: 'x' }), /only a quoted excerpt may name a file/);
});

test('a simulator slide names a real simulator and says where to click', () => {
	const show = 'In the window the audience sees, click the picture and press Step.';
	checkSlides([slide({ visual: { kind: 'simulator', caption: 'c', sim: 'T1.sim1' }, notes: { say: SAY, show } })]);
	refused(() => checkSlides([slide({ visual: { kind: 'simulator', caption: 'c', sim: 'T1.sim1' } })]), /needs "show"/);
	refused(() => checkSlides([slide({ visual: { kind: 'simulator', caption: 'c', sim: 'T7.sim1' }, notes: { say: SAY, show } })]), /no simulator "T7\.sim1"/);
});

test('every FAQ answer has a fact behind it or admits the lesson leaves it open', () => {
	const check = value => validateEnding(value, { factIds: ['T1.1'] });
	check(ending());
	refused(() => check(ending({ faq: [question()] })), /has 1 questions/);
	refused(() => check(ending({ faq: ending().faq.map(each => ({ ...each, facts: [] })) })), /Question 1 cites no fact/);
	check(ending({ faq: ending().faq.map(each => ({ ...each, facts: [], open: true })) }));
});

test('wording checks cover slides and notes, and a removed name may not come back', () => {
	const facts = [{ id: 'T1.1', claim: 'A row holds 2 KB.', certainty: 'established' }, { id: 'T1.2', claim: 'The buffer is 4 KB.', certainty: 'unverified', check: 'Read page 62' }];
	const problems = (slides, banned = []) => lintDeck({ slides, gaps: [] }, { facts, banned, media }).map(each => [each.block, each.quote]);
	assert.deepEqual(problems([slide(), asking()]), []);
	assert.deepEqual(problems([slide(), slide({ notes: { say: `${SAY} In the last lesson we saw this.` } })]), [[2, 'last lesson']]);
	assert.deepEqual(problems([slide({ notes: { say: `${SAY} The master gets five point one.` } })]), [[1, 'five point one']]);
	assert.deepEqual(problems([slide({ facts: ['T1.2'] })]), [[1, 'The buffer is 4 KB.']], 'the reader sees the claim, not its label');
	assert.deepEqual(problems([slide({ facts: ['T1.2'], notes: { say: SAY, watchFor: 'The size still needs checking.' } })]), []);
	assert.deepEqual(problems([slide({ visual: { kind: 'code', caption: 'c', from: 'T1.code1', text: TCL } })], ['CONFIG.MAP']), [[1, 'CONFIG.MAP']]);
});

test('a change to one slide leaves every other slide untouched', () => {
	const before = { slides: [slide({ title: 'One' }), slide({ title: 'Two' }), slide({ title: 'Three' })], gaps: [] };
	const after = { slides: before.slides.map(each => ({ ...each, title: `${each.title}, rewritten` })), gaps: [] };
	assert.deepEqual(merge(before, after, [2]).slides.map(each => each.title), ['One', 'Two, rewritten', 'Three']);
	assert.equal(merge(before, after, [2]).slides[0], before.slides[0]);
	assert.equal(merge(before, after, null), after);
	const titles = (next, changed) => merge(before, { slides: next, gaps: [] }, changed).slides.map(each => each.title);
	const [one, two, three] = after.slides;
	assert.deepEqual(titles([one, three], [2]), ['One', 'Three'], 'dropped on request');
	assert.deepEqual(titles([one, two, slide({ title: 'Two, second half' }), three], [2]), ['One', 'Two, rewritten', 'Two, second half', 'Three'], 'split on request');
	assert.deepEqual(titles([before.slides[1], before.slides[2], before.slides[0]], [1]), ['Two', 'Three', 'One'], 'moved on request');
	assert.deepEqual(changes(before, merge(before, after, [2])), [2]);
	const faq = merge(ending(), ending({ closing: { title: 'New', points: ['a', 'b'], say: SAY }, faq: ending().faq.map(each => ({ ...each, answer: 'New.' })) }), [4]);
	assert.equal(faq.closing.title, 'Keep the row open');
	assert.deepEqual(faq.faq.map(each => each.answer === 'New.'), [false, true, false, false, false, false, false, false]);
});

const talk = { kind: 'deck', brief: { audience: 'Firmware engineers', goal: 'Read in row order', minutes: 20 } };
const presenter = (worker, { prompt, turn }) => ({
	sheet: () => sheet(prompt.match(/Topic: (.*)/)[1]), 'deck-outline': () => plan(),
	slides: () => ({ slides: /This is part 1 of/.test(prompt) ? [asking(), slide({ title: `Draft ${turn}` })] : [slide({ title: 'Banks work side by side', facts: ['T2.1'] })], gaps: [] }),
	ending: () => ending(), 'deck-checker': () => ({ problems: [] }),
})[worker]();
const approve = (work, id, changes = {}) => work.approve(id, { title: '', chapters: work.view(id).plan.chapters.map((_, from) => ({ from, title: '' })), ...changes });

test('a whole presentation: outline, approval, all parts, the ending, then one changed slide', async () => {
	const { work, calls, store, until, start } = setup(presenter);
	const id = start(['row', 'bank'], talk);
	await until(id, 'outline');
	assert.match(calls.at(-1).prompt, /Firmware engineers/);
	approve(work, id);
	await until(id, 'writing');
	assert.equal(work.view(id).chapters.length, 3, 'two parts and the ending');
	work.write(id, 1, true);
	await until(id, 'done');
	const slides = sequence(store.get(id));
	assert.deepEqual(slides.map(each => [each.number, each.type, each.title]), [[1, 'title', 'Keep the row open'], [2, 'slide', 'Why does the same read cost 50 ns here?'], [3, 'slide', 'Draft 1'], [4, 'slide', 'Banks work side by side'], [5, 'closing', 'Keep the row open']]);
	assert.deepEqual(checklist(store.get(id)).claims, [], 'no slide rests on the doubtful facts');

	const untouched = JSON.stringify(store.get(id).chapters[0].content.slides[0]);
	work.change(id, 0, 'Say the number first', 2);
	const view = await until(id, 'done');
	assert.match(calls.filter(call => call.id === 'slides').at(-1).prompt, /wants this changed in number 2[\s\S]*Say the number first/);
	assert.equal(view.chapters[0].content.slides[1].title, 'Draft 3');
	assert.equal(JSON.stringify(view.chapters[0].content.slides[0]), untouched);
	work.swap(id, 0);
	assert.equal(work.view(id).chapters[0].content.slides[1].title, 'Draft 1');
});

test('checks after a change to one slide leave the other slides alone', async () => {
	let late = false;
	const { work, calls, until, start } = setup((worker, options) => {
		if (worker === 'deck-checker' && late) return { problems: [{ kind: 'clarity', block: 1, quote: 'x', problem: 'Nobody asked about this slide.' }, { kind: 'clarity', block: 2, quote: 'y', problem: 'This one is ours.' }] };
		if (worker === 'slides' && late) return { slides: [asking({ title: 'Was this slide touched?' }), slide({ title: `Draft ${options.turn}` })], gaps: [] };
		return presenter(worker, options);
	});
	const id = start(['row', 'bank'], talk);
	await until(id, 'outline');
	approve(work, id);
	await until(id, 'writing');
	late = true;
	const first = JSON.stringify(work.view(id).chapters[0].content.slides[0]);
	work.change(id, 0, 'Shorter', 2);
	const { content } = (await until(id, 'writing')).chapters[0];
	assert.equal(content.slides[1].title, 'Draft 3', 'written again, then fixed');
	assert.equal(JSON.stringify(content.slides[0]), first);
	assert.match(calls.at(-1).prompt, /This one is ours/);
	assert.doesNotMatch(calls.at(-1).prompt, /Nobody asked/);
});

test('the presenter can drop slides and names before anything is written', async () => {
	const { work, calls, store, until, start } = setup((worker, options) => (worker === 'slides' ? { slides: [asking()], gaps: [] } : presenter(worker, options)));
	const id = start(['row', 'bank'], talk);
	await until(id, 'outline');
	approve(work, id, { banned: ['ddr_map.tcl'], chapters: [{ from: 0, title: 'Rows', slides: [{ from: 0, title: '' }] }, { from: 1, title: '' }] });
	await until(id, 'writing');
	const { plan: kept, banned } = store.get(id);
	assert.deepEqual([kept.chapters[0].title, kept.chapters[0].slides.length, kept.chapters[0].minutes, kept.references, banned], ['Rows', 1, 2, [], ['ddr_map.tcl']]);
	assert.match(calls.find(call => call.id === 'slides').prompt, /ddr_map\.tcl/);
	const other = start(['row', 'bank'], talk);
	await until(other, 'outline');
	assert.throws(() => approve(work, other, { chapters: [{ from: 0, title: '', slides: [] }, { from: 1, title: '' }] }), /at least one slide/);
});

test('when a model keeps breaking a rule, the reader is told which', async () => {
	const { work, until, start } = setup((worker, options) => (worker === 'slides' ? { slides: [slide()], gaps: [] } : presenter(worker, options)));
	const id = start(['row', 'bank'], talk);
	await until(id, 'outline');
	approve(work, id);
	assert.match((await until(id, 'stopped')).error, /breaks a rule\. The last time: The outline plans 2 slides for this part and you returned 1/);
});

test('saved files escape every text and need nothing from the network', async () => {
	const nasty = '<img src=x onerror=alert(1)></script><script>alert(2)</script>';
	const record = {
		plan: { ...plan(), title: `Rows ${nasty}` }, brief: talk.brief, media: { ...media, simulators: [{ ...media.simulators[0], html: '<body><script>run()</script></body>' }] }, found: [], dropped: [], recap: [],
		topics: [{ id: 'T1', title: 'Open rows', after: [] }], sheets: { T1: sheet('Rows') },
		chapters: [{ content: { slides: [asking({ title: `Why ${nasty}?`, bullets: [nasty, 'Fine'], notes: { say: nasty, ask: nasty }, facts: ['T1.2'] }), slide({ visual: { ...table, cells: [[nasty, '|']] } }), slide({ visual: { kind: 'simulator', caption: nasty, sim: 'T1.sim1' } })], gaps: [] } }, { content: null }, { content: ending({ faq: [question({ question: nasty, answer: nasty })] }) }],
	};
	const assets = { fonts: [], katexFonts: [], katexCss: '', revealCss: '', revealJs: '', notesJs: '', deckCss: '', pageCss: '', packCss: '', pageJs: '/*page*/', bridge: '/*bridge*/' };
	const deck = render.deckFile(record, {}, assets);
	const pack = render.packHtml(record, {}, assets);
	for (const html of [deck, pack]) {
		assert.doesNotMatch(html, /<img src=x|<script>alert/);
		assert.doesNotMatch(html, /(?:src|href)="https?:/);
	}
	assert.match(deck, /"html":"\\u003cbody>\\u003cscript>run\(\)/, 'the simulator travels as data, not as markup');
	assert.match(deck, /\/\*bridge\*\//);
	assert.match(pack, /Rows doubtful\.[\s\S]*slide 2/);
	const markdown = render.packMarkdown(record);
	assert.match(markdown, /- \[ \] Rows doubtful\. Read the manual \(slide 2\)/);
	assert.match(markdown, /The slides take 8 of your 20 minutes, which leaves 12 for questions/);
	assert.match(markdown, /\*From: Open rows\*/, 'an answer names the topic it rests on');
	assert.equal(render.fileName('Düse: 16 GB/s & more'), 'duse-16-gb-s-more');
});
