import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { sample, visuals, views, PNG } from './sample.mjs';
import { dice, writer } from './limits.mjs';
const require = createRequire(import.meta.url);
const JSZip = require('jszip');
const { powerpointFile, equationsOf, slidesFor, compose } = require('../src/powerpoint.cjs');
const { validateSlides, validateEnding } = require('../src/deck-results.cjs');
const { LAYOUTS, BOTTOM, MARGIN, WIDTH } = require('../src/layouts.cjs');
const { inline, isWide, escape, drawVisual } = require('../src/visuals.cjs');
const { sequence } = require('../src/deck.cjs');
const { slidesOf } = require('../src/render.cjs');
const { drawing } = require('../src/figures.cjs');
const { runs, textHeight, lineCount } = require('../src/type.cjs');

const picturesOf = record => Object.fromEntries(equationsOf(record).map(({ number }) => [number, { png: PNG, width: 500, height: 200 }]));
const open = async record => {
	const zip = await JSZip.loadAsync(Buffer.from(await powerpointFile(record, views, picturesOf(record)), 'base64'));
	const names = Object.keys(zip.files);
	return { zip, names, read: name => zip.file(name).async('string'), text: async name => decode((await zip.file(name).async('string')).match(/<a:t>[^<]*/g)?.map(each => each.slice(5)).join('|') ?? '') };
};
const decode = value => value.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, '\'').replace(/&amp;/g, '&');
const count = (value, pattern) => (value.match(pattern) ?? []).length;

/** Tags have to close in order, and text may hold no stray mark. Enough to catch what our own templates could break. */
function wellFormed(xml, name) {
	const open = [];
	for (const [, close, tag, rest] of xml.replace(/<\?.*?\?>/g, '').matchAll(/<(\/?)([\w:]+)((?:\s+[\w:]+="[^"<]*")*\s*\/?)>/g)) {
		if (close) assert.equal(open.pop(), tag, `${name}: </${tag}> closes the wrong element`);
		else if (!rest.endsWith('/')) open.push(tag);
	}
	assert.deepEqual(open, [], `${name}: left open`);
	const left = xml.replace(/<\?.*?\?>/g, '').replace(/<\/?[\w:]+(?:\s+[\w:]+="[^"<]*")*\s*\/?>/g, '');
	assert.doesNotMatch(left, /[<>]|&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[\da-fA-F]+);)/, `${name}: a mark was not escaped`);
}

test('the sample is content the checks would accept', () => {
	const record = sample();
	for (const { content } of record.chapters.slice(0, -1)) validateSlides(content, { factIds: ['T1.1', 'T2.1'], media: record.media, count: null, minutes: 60 });
	validateEnding(record.chapters.at(-1).content, { factIds: ['T1.1', 'T2.1'] });
});

test('every part of the file is well formed, and every link leads somewhere', async () => {
	const { names, read } = await open(sample());
	assert.equal(names.filter(name => name.endsWith('/')).length, 0);
	const types = await read('[Content_Types].xml');
	for (const name of names.filter(each => /\.(?:xml|rels)$/.test(each))) wellFormed(await read(name), name);
	for (const name of names.filter(each => each.endsWith('.rels'))) {
		const base = name.replace(/_rels\/[^/]*$/, '');
		for (const [, target] of (await read(name)).matchAll(/Target="([^"]*)"/g)) {
			const path = target.startsWith('/') ? target.slice(1) : new URL(target, `http://x/${base}`).pathname.slice(1);
			assert.ok(names.includes(path), `${name} points to ${path}`);
		}
	}
	for (const name of names.filter(each => /^ppt\/.*\.xml$/.test(each))) assert.ok(types.includes(`"/${name}"`), `${name} has no content type`);
});

test('questions are hidden slides after the last one, and every slide has its notes', async () => {
	const record = sample();
	const { names, read, text } = await open(record);
	const shown = sequence(record);
	const all = slidesFor(record);
	assert.equal(all.length, shown.length + 8);
	assert.equal(names.filter(name => /^ppt\/slides\/slide\d+\.xml$/.test(name)).length, all.length);
	for (const [index, slide] of all.entries()) {
		const xml = await read(`ppt/slides/slide${index + 1}.xml`);
		assert.equal(/<p:sld [^>]*show="0"/.test(xml), index >= shown.length, `slide ${index + 1}`);
		const ids = [...xml.matchAll(/<p:cNvPr id="(\d+)"/g)].map(each => each[1]);
		assert.equal(new Set(ids).size, ids.length, `slide ${index + 1} repeats a shape id`);
		const notes = await text(`ppt/notesSlides/notesSlide${index + 1}.xml`);
		for (const { title } of slide.sections) assert.ok(notes.includes(title), `slide ${index + 1} notes: ${title}`);
		assert.doesNotMatch(notes, /LE_NOTES|\*\*|`/);
	}
	assert.match(await text('ppt/notesSlides/notesSlide2.xml'), /^Say\|Here is the thing people miss.*\|nothing\|.*ARLEN\| & retry <now>\.\|Ask\|Who says more than half\?/);
	assert.match(await text('ppt/notesSlides/notesSlide13.xml'), /Running it live\|.*open slide 13 of the HTML deck/);
	assert.match(await text(`ppt/notesSlides/notesSlide${shown.length + 1}.xml`), /If they push further\|.*\|From\|Outstanding transactions; IDs & ordering rules/);
	const sections = [...(await read('ppt/presentation.xml')).matchAll(/<p14:section name="([^"]*)"/g)].map(each => decode(each[1]));
	assert.deepEqual(sections, ['Opening', 'Reads in flight', 'IDs & ordering rules', 'Closing', 'Questions (hidden slides)']);
});

test('two parts with the same title stay two sections', async () => {
	const record = sample();
	record.plan.chapters[1].title = record.plan.chapters[0].title;
	const { read } = await open(record);
	assert.deepEqual([...(await read('ppt/presentation.xml')).matchAll(/<p14:section name="([^"]*)"/g)].map(each => each[1]).slice(1, 3), ['Reads in flight', 'Reads in flight (2)']);
});

test('text, tables, charts and drawings are PowerPoint\'s own', async () => {
	const record = sample();
	const { names, read, text } = await open(record);
	const at = title => sequence(record).findIndex(slide => slide.visual === title) + 1;
	const slide = visual => read(`ppt/slides/slide${sequence(record).find(each => each.visual?.caption === visual.caption).number}.xml`);
	assert.equal(count(await slide(visuals.table), /<a:tr /g), 5);
	assert.match(await slide(visuals.lines), /<c:chart /);
	assert.equal(names.filter(name => /embeddings\/.*\.xlsx$/.test(name)).length, 3);
	// Both arrows of a straight pair are attached to a box that exists on the slide.
	const branch = await slide(visuals.branch);
	const glued = [...branch.matchAll(/<a:(?:stCxn|endCxn) id="(\d+)"/g)].map(each => each[1]);
	assert.ok(glued.length >= 2);
	for (const id of glued) assert.ok(branch.includes(`<p:cNvPr id="${id}" name=`));
	assert.equal(at(null), 0);
	assert.match(await text('ppt/slides/slide1.xml'), /Choosing outstanding reads & IDs for a new AXI master/);
	// Each slide takes its look from a layout, so the only fonts and colours on it are the theme's and the code font.
	for (const name of names.filter(each => /^ppt\/slides\/slide\d+\.xml$/.test(each))) {
		const xml = await read(name);
		assert.deepEqual([...new Set([...xml.matchAll(/typeface="([^"]*)"/g)].map(each => each[1]))].filter(font => font !== 'Consolas'), [], name);
		assert.match(xml, /<p:ph type="(?:title|ctrTitle)"/, name);
	}
});

test('a chart shows the numbers that are in its workbook, also in the second file saved', async () => {
	const record = sample();
	await open(record);
	const { zip, names, read } = await open(record);
	const charts = sequence(record).filter(slide => slide.visual?.kind === 'chart');
	assert.equal(names.filter(name => /^ppt\/charts\/chart\d+\.xml$/.test(name)).length, charts.length);
	for (const { number, visual } of charts) {
		const name = (await read(`ppt/slides/_rels/slide${number}.xml.rels`)).match(/charts\/(chart\d+\.xml)/)[1];
		const xml = await read(`ppt/charts/${name}`);
		for (const each of visual.series) assert.ok(xml.includes(`<c:v>${each.name}</c:v>`), `slide ${number} shows another chart`);
		const book = (await read(`ppt/charts/_rels/${name}.rels`)).match(/embeddings\/([^"]*)"/)[1];
		const inside = await JSZip.loadAsync(await zip.file(`ppt/embeddings/${book}`).async('nodebuffer'));
		const shared = [...(await inside.file('xl/sharedStrings.xml').async('string')).matchAll(/<si>\s*<t[^>]*?(?:\/>|>([^<]*)<\/t>)\s*<\/si>/g)].map(each => decode(each[1] ?? ''));
		const sheet = await inside.file('xl/worksheets/sheet1.xml').async('string');
		const cells = Object.fromEntries([...sheet.matchAll(/<c r="([A-Z]+\d+)"([^>]*)>\s*<v>([^<]*)<\/v>/g)].map(([, cell, kind, value]) => [cell, kind.includes('t="s"') ? shared[value] : value]));
		let compared = 0;
		for (const [, from, points] of xml.matchAll(/<c:f>Sheet1!([^<]*)<\/c:f><c:(?:str|num)Cache>(.*?)<\/c:(?:str|num)Cache>/g)) {
			const [first, last = first] = from.replace(/\$/g, '').split(':');
			const [letter, start, end] = [first[0], Number(first.slice(1)), Number(last.slice(1))];
			const values = [...points.matchAll(/<c:v>([^<]*)<\/c:v>/g)].map(each => decode(each[1]));
			assert.deepEqual(values, Array.from({ length: end - start + 1 }, (_, row) => cells[`${letter}${start + row}`]), `slide ${number} ${from}`);
			compared += 1;
		}
		assert.equal(compared, (visual.series.length + (visual.style === 'line' && visual.limit ? 1 : 0)) * 3);
	}
});

test('labels in drawings and charts lose marks that would show up as characters', async () => {
	const record = sample();
	const [first, second] = record.chapters;
	first.content.slides[2].visual = { ...visuals.bars, categories: ['`ARLEN` = 1', '**8** reads', '16 reads', '32 reads'], highlight: '**8** reads', series: [{ name: 'Throughput', values: [1 / 3, 6.4, 1200, 16000] }] };
	second.content.slides[1].visual = { ...visuals.flow, boxes: [{ id: 'm', label: 'The `ARLEN` port' }, ...visuals.flow.boxes.slice(1)] };
	second.content.slides[0].visual = { ...visuals.steps, rows: [{ label: '**After** 100 ns', marks: '***.', note: 'three' }] };
	const html = slidesOf(record, views).map(each => each.html).join('');
	assert.doesNotMatch(html, /`|\*\*/);
	const { read, names } = await open(record);
	assert.match(await read('ppt/slides/slide9.xml'), /<a:t>port<\/a:t>|ARLEN/);
	const chart = await read(names.find(name => /^ppt\/charts\/chart\d+\.xml$/.test(name)));
	assert.match(chart, /<c:v>ARLEN = 1<\/c:v>.*<c:v>0\.333333<\/c:v>/);
	assert.match(chart, /formatCode="\[&gt;=1000\]#,##0;General"/);
	assert.equal(count(chart, /<c:dPt>/g), 3); // every bar but the highlighted one is grey
	assert.equal(sequence(record)[7].visual.rows[0].marks, '***.');
});

test('a limit far to the left keeps clear of the unit', () => {
	const visual = { ...visuals.groups, limit: { label: 'Budget', value: 60 } };
	const { over, added } = compose({ ...sample().chapters[1].content.slides[6], number: 1, type: 'slide', visual }, {}, {});
	const xml = over.xml();
	const [, x] = /name="Label".*?<a:off x="(\d+)"/.exec(xml);
	const { box, limitAt } = added.chart;
	assert.ok(x / 9525 > limitAt.x, 'the label should have moved to the right of the line');
	assert.ok(x / 9525 > box.x && limitAt.end <= box.x + box.w);
	const drawn = drawVisual(visual).html;
	const [line, label] = [/<line x1="([\d.]+)"[^>]*class="le-limit"/.exec(drawn), /<text x="([\d.]+)"[^>]*text-anchor="end"[^>]*>Budget: 60/.exec(drawn)];
	assert.ok(Number(label[1]) - 'Budget: 60'.length * 7 > Number(line[1]) - 40);
});

test('an equation needs its picture', async () => {
	const record = sample();
	const [equation, ...others] = equationsOf(record);
	assert.equal(others.length, 0);
	assert.match(equation.html, /katex/);
	await assert.rejects(powerpointFile(record, views, {}), /equation on slide 3 is missing/);
});

test('a simulator that nobody looked at yet still gets a slide', async () => {
	const record = sample();
	const zip = await JSZip.loadAsync(Buffer.from(await powerpointFile(record, {}, picturesOf(record)), 'base64'));
	assert.match(await zip.file('ppt/slides/slide13.xml').async('string'), /Bank simulator/);
});

test('marks in text mean the same in PowerPoint as in the HTML deck', () => {
	const marked = value => runs(value).map(({ text, code, bold, italic }) => { let html = escape(text); if (code) html = `<code>${html}</code>`; if (italic) html = `<em>${html}</em>`; if (bold) html = `<strong>${html}</strong>`; return html; }).join('');
	for (const value of ['plain', 'Set `ARLEN` to 15', '**4 KB** and *no more*', '`a`, **b** and *c*.', '2 * 3 * 4', 'a*b*c', 'x < y & z', 'an *odd', '**bold** `code`**bold**', 'a_b `c*d*e`']) assert.equal(marked(value), inline(value), value);
});

// ---- Content at the limits the checks allow. Nothing may leave the slide or touch what is next to it.

const apart = (a, b) => a.y + a.h <= b.y + 0.5 || b.y + b.h <= a.y + 0.5 || a.x + a.w <= b.x + 0.5 || b.x + b.w <= a.x + 0.5;
/** What takes up room on a composed slide, with the boxes that come from the layout filled in. */
function placed(slide, pictures, sims) {
	const { layout, under, over, added } = compose(slide, pictures, sims);
	const given = LAYOUTS[layout];
	const text = slide.bullets ?? slide.points ?? slide.text ?? [];
	const items = [...under.boxes(), ...over.boxes(), ...(added ? [{ name: 'Added', ...added.box }] : [])];
	const xml = under.xml();
	const sizeIn = (name, usual) => { const part = xml.slice(xml.indexOf(`name="${name}"`)); const size = /^.*?<a:rPr lang="en-US" sz="(\d+)"/.exec(part.slice(0, part.indexOf('</p:sp>'))); return size ? size[1] / 75 : usual; };
	const titleSize = sizeIn('Title', given.titleSize);
	const title = { ...given.title, h: textHeight(slide.title, titleSize, given.title.w - 6, true) };
	const box = items.find(each => each.name === 'Points');
	const body = box?.w ? box : given.body;
	const size = sizeIn('Points', given.size);
	const height = text.reduce((sum, each) => sum + textHeight(each, size, body?.w - (given.bullets ? size : 0) - 6), 0) + Math.max(0, text.length - 1) * (given.gap ?? 0);
	return { given, title, titleSize, body: text.length && body, size, height, drawn: items.filter(each => !['Title', 'Points', 'Subtitle', 'Footer', 'Slide number'].includes(each.name)) };
}

test('content at the limits stays on the slide and clear of its neighbours', () => {
	const roll = dice(Number(process.env.SEED ?? 20261225));
	const media = { simulators: [{ id: 'T1.sim1' }], code: [] };
	const seen = {};
	for (let made = 0; made < Number(process.env.SLIDES ?? 2000); made++) {
		const { slide, view, picture } = writer(roll);
		try { validateSlides({ slides: [slide], gaps: [] }, { factIds: ['T1.1'], media, count: null, minutes: 20 }); } catch { continue; }
		const sims = { 'T1.sim1': { title: 'A simulator with a title', view } };
		const { given, title, titleSize, body, size, height, drawn } = placed({ ...slide, number: 1, type: 'slide' }, { 1: picture }, sims);
		const what = `${slide.visual?.kind ?? 'no visual'} ${slide.visual?.style ?? ''}, ${slide.bullets.length} bullets, wide ${slide.visual && isWide(slide.visual, { alone: !slide.bullets.length, sims })}: ${JSON.stringify(slide)}`;
		seen[slide.visual?.kind] = (seen[slide.visual?.kind] ?? 0) + 1;
		assert.ok(title.h <= given.title.h + 0.5 && titleSize >= 34, `the title needs ${title.h} at ${titleSize}. ${what}`);
		if (body) {
			assert.ok(height <= body.h + 0.5, `the bullets need ${height} of ${body.h}. ${what}`);
			assert.ok(size >= 21, `the bullets are only ${size}. ${what}`);
			assert.ok(body.y >= title.y + title.h && body.y + body.h <= BOTTOM + 0.5, `the bullets leave their place. ${what}`);
		}
		for (const box of drawn) {
			assert.ok(box.x >= MARGIN - 0.5 && box.x + box.w <= MARGIN + WIDTH + 0.5 && box.y + box.h <= BOTTOM + 0.5, `${box.name} leaves the slide: ${JSON.stringify(box)}. ${what}`);
			assert.ok(apart(box, title), `${box.name} touches the title: ${JSON.stringify(box)}. ${what}`);
			if (body) assert.ok(apart(box, body), `${box.name} touches the bullets: ${JSON.stringify([box, body])}. ${what}`);
		}
	}
	for (const kind of ['steps', 'timeline', 'flow', 'chart', 'table', 'code', 'equation', 'simulator', 'undefined']) assert.ok(seen[kind] >= 60, `${kind}: ${seen[kind]}`);
});

test('long titles, closing points and answers shrink to fit their boxes', () => {
	const words = count => Array.from({ length: count }, (_, index) => ['throughput', 'of', 'outstanding', 'reads'][index % 4]).join(' ');
	const opening = placed({ type: 'title', number: 1, title: words(24), text: [words(40)] }, {}, {});
	assert.ok(opening.title.h <= LAYOUTS.opening.title.h);
	// Text that fits names no size, so it follows its layout when someone changes that.
	for (const slide of slidesFor(sample())) assert.doesNotMatch(compose(slide, picturesOf(sample()), { 'T1.sim1': { title: 's', view: views['T1.sim1'] } }).under.xml().match(/name="(?:Points|Subtitle)".*?<\/p:sp>/)?.[0] ?? '', / sz=/, slide.title);
	const closing = placed({ type: 'closing', number: 9, title: words(8), points: Array.from({ length: 4 }, () => words(16)) }, {}, {});
	assert.ok(closing.height <= closing.body.h && closing.size >= 24, `${closing.height} of ${closing.body.h} at ${closing.size}`);
	const answer = placed({ type: 'answer', number: 20, title: `${words(30)}?`, text: [words(50), words(45)] }, {}, {});
	assert.ok(answer.title.h <= answer.given.title.h && answer.height <= answer.body.h);
});

test('lines are counted the way a text box breaks them', () => {
	assert.equal(lineCount('one two', 20, 1000), 1);
	assert.equal(lineCount('MMMMMMMM MMMMMMMM', 20, 200), 2);
	assert.equal(lineCount('M'.repeat(30), 20, 200), 3); // 500 wide, broken inside the word
	assert.equal(lineCount('**4**-bit wide', 20, 1000), 1);
	assert.equal(lineCount('a\nb', 20, 1000), 2);
});

test('a crowded drawing moves its rows together before it shrinks its text', () => {
	const roomy = drawing(visuals.lanes, 640, 240);
	const crowded = drawing(visuals.lanes, 640, 140);
	assert.ok(crowded.height < roomy.height * 0.75);
	assert.equal(drawing(visuals.grid, 640, 120).height, 6 * 26 + 4);
	// A label above its bar still gets its own line.
	assert.equal(drawing(visuals.timeline, 640, 20).height, drawing(visuals.timeline, 640).height);
	for (const { x, y, w, h } of crowded.parts.filter(each => each.part === 'box')) assert.ok(h >= 18 && w > 0 && x > 0 && y >= 0);
});
