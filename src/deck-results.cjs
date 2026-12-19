'use strict';
// What the presentation's model tasks must return, and the rules code enforces before accepting it.
const katex = require('katex');
const { budget } = require('./budget.cjs');
const { readable, tableWidth } = require('./visuals.cjs');
const { schema, reject, outlineProblems, figureProblems } = require('./results.cjs');

const { text, list, object, pick, figureFields } = schema;
const KINDS = ['problem', 'concept', 'demonstration'];
const VISUALS = ['steps', 'timeline', 'flow', 'chart', 'table', 'code', 'equation', 'simulator'];
const number = { type: 'number' };
const any = { type: 'string' };

const outlineSchema = object({
	title: text, subtitle: text, angle: text, otherAngle: text, example: text,
	chapters: list(object({ title: text, topics: list(text), minutes: number, slides: list(object({ kind: pick(...KINDS), title: text, visual: pick(...VISUALS, 'none'), shows: any })) })),
	later: list(object({ title: text, topics: list(text), minutes: number })),
	references: list(object({ name: text, use: text })),
	corrections: list(object({ wrong: text, right: text, why: text })),
});

const visual = object({
	kind: pick(...VISUALS), caption: text, ...figureFields,
	boxes: list(object({ id: text, label: text, mark: pick('#', '*', 'x') }, ['mark'])),
	style: pick('bar', 'line'), categories: list(text), x: list(number), xLabel: text,
	series: list(object({ name: text, values: list(number) })), highlight: text, limit: object({ label: text, value: number }),
	columns: list(text), cells: list(list(text)), hotRow: { type: 'integer' },
	from: any, file: any, text, hotLines: list({ type: 'integer' }),
	tex: text, where: list(object({ symbol: text, means: text })),
	sim: text,
}, [...Object.keys(figureFields), 'boxes', 'style', 'categories', 'x', 'xLabel', 'series', 'highlight', 'limit', 'columns', 'cells', 'hotRow', 'from', 'file', 'text', 'hotLines', 'tex', 'where', 'sim']);

const slidesSchema = object({
	slides: list(object({
		kind: pick(...KINDS), title: text, visual, bullets: list(text),
		notes: object({ say: text, ask: text, show: text, watchFor: text, next: text }, ['ask', 'show', 'watchFor', 'next']),
		minutes: number, facts: list(text),
	}, ['visual'])),
	gaps: list(text),
});

const endingSchema = object({
	opening: object({ say: text }),
	closing: object({ title: text, points: list(text), say: text }),
	faq: list(object({ question: text, answer: text, deeper: text, open: { type: 'boolean' }, facts: list(text) })),
	gaps: list(text),
});

const words = value => (value.match(/\S+/g) ?? []).length;

/** Order, coverage and time. Also used on the presenter's own edits, where the time is their business. */
function planProblems({ chapters, later }, topics, minutes) {
	const problems = outlineProblems([...chapters, ...later], topics, { tour: false });
	if (minutes === undefined) return problems;
	const room = budget(minutes);
	const slides = chapters.flatMap(chapter => chapter.slides);
	const planned = chapters.reduce((sum, chapter) => sum + chapter.minutes, 0);
	if (!chapters.length) problems.push('Plan at least one part.');
	if (slides.length > room.slides) problems.push(`That is ${slides.length} slides, but ${minutes} minutes leaves room for ${room.slides}. Move whole topics to "later" or cut slides.`);
	if (planned > room.teaching) problems.push(`The parts add up to ${planned} minutes, but only ${room.teaching} are for teaching.`);
	chapters.forEach((chapter, index) => {
		if (!chapter.slides.length) problems.push(`Part ${index + 1} has no slides.`);
		if (!(chapter.minutes > 0)) problems.push(`Part ${index + 1} needs its minutes.`);
	});
	slides.forEach(slide => problems.push(...titleProblems(slide, `The slide "${slide.title}"`)));
	return problems;
}

function titleProblems({ kind, title }, where) {
	const problems = [];
	if (title.length > 84) problems.push(`${where}: the title has ${title.length} characters. Two lines hold 84.`);
	if (kind === 'problem' && !title.trim().endsWith('?')) problems.push(`${where}: a problem slide's title asks a question.`);
	if (kind !== 'problem' && title.trim().endsWith('?')) problems.push(`${where}: only a problem slide asks a question. State the point.`);
	return problems;
}

function validateOutline(result, { topics, factIds, minutes }) {
	const problems = planProblems(result, topics, minutes);
	for (const { wrong, right } of result.corrections) {
		for (const id of [wrong, right]) if (!factIds.includes(id)) problems.push(`A correction names fact ${id}, which doesn't exist.`);
		if (wrong === right) problems.push(`A correction replaces ${wrong} with itself.`);
	}
	reject(problems);
}

const trimmed = line => line.replace(/\s+/g, ' ').trim();
const ELLIPSIS = /\s*(?:\.\.\.|…)$/;
/** A quoted line is the source's own, though it may lose its trailing comment or end in a visible cut. */
function quotes(source, line) {
	const wanted = trimmed(line);
	const start = wanted.replace(ELLIPSIS, '');
	return !start || source.split('\n').map(trimmed).some(each => each === wanted || (start !== wanted && each.startsWith(start)) || (each.startsWith(wanted) && /^\s*(?:;?\s*#|\/\/|--)/.test(each.slice(wanted.length))));
}

/** Tighter than on a page: a slide is read from the back of a room. */
function visualProblems(visual, where, { media, alone }) {
	const problems = [];
	const say = message => problems.push(`${where}: ${message}`);
	const { kind } = visual;
	if (['steps', 'timeline', 'flow'].includes(kind)) {
		problems.push(...figureProblems(visual, where));
		if ((visual.rows ?? []).length > 6) say('a slide holds 6 rows at most.');
		if ((visual.lanes ?? []).length > 4) say('a slide holds 4 lanes at most.');
		for (const { label } of [...(visual.rows ?? []), ...(visual.lanes ?? [])]) if (label.length > 20) say(`shorten the label "${label}" to 20 characters.`);
		for (const row of visual.rows ?? []) {
			if ((row.note ?? '').length > 26) say(`shorten the note "${row.note}" to 26 characters.`);
			if (row.marks.length > 32) say(`row "${row.label}" has more than 32 cells. Let one cell stand for more.`);
		}
		if (kind === 'flow') {
			if (visual.boxes?.length > 7) say('a slide holds 7 boxes at most.');
			for (const { label } of visual.boxes ?? []) if (label.length > 30) say(`shorten the box label "${label}" to 30 characters.`);
			for (const { label = '' } of visual.arrows ?? []) if (label.length > 28) say(`shorten the arrow label "${label}" to 28 characters.`);
			const explained = new Set((visual.key ?? []).map(each => each.mark));
			for (const { mark } of visual.boxes ?? []) if (mark && !explained.has(mark)) say(`the key must say what the mark "${mark}" means.`);
			if (!problems.length && !readable(visual, alone)) say('this diagram would be drawn too small to read from the back of a room. Use fewer boxes, shorter labels, or fewer labels on arrows.');
		}
	} else if (kind === 'chart') {
		const { style, categories = [], x = [], series = [], unit, limit, highlight } = visual;
		const points = style === 'line' ? x.length : categories.length;
		if (!style) say('say whether the chart is "bar" or "line".');
		if (!unit) say('give the chart its unit.');
		if (!series.length || series.length > 3) say('a chart needs 1 to 3 series.');
		if (style === 'line' ? points < 3 || points > 12 : points < 2 || points > 7) say(style === 'line' ? 'a line chart needs 3 to 12 values in "x".' : 'a bar chart needs 2 to 7 categories.');
		if (style === 'line' && !visual.xLabel) say('name the x axis in "xLabel", with its unit.');
		if (style === 'line' && x.some((value, index) => index && value <= x[index - 1])) say('the values in "x" must increase.');
		if (style !== 'line' && categories.length * series.length > 12) say('that is too many bars for a slide. Use 12 at most.');
		for (const each of series) {
			if (each.values.length !== points) say(`the series "${each.name}" has ${each.values.length} values for ${points} points.`);
			if (each.values.some(value => !(value >= 0))) say('chart values start at zero, so none can be negative.');
		}
		if (!series.some(each => each.values.some(value => value > 0))) say('every value is zero.');
		for (const category of categories) if (category.length > 22) say(`shorten the category "${category}" to 22 characters.`);
		if (highlight && !categories.includes(highlight)) say(`"highlight" must be one of the categories.`);
		if (limit && limit.label.length > 24) say('shorten the limit\'s label to 24 characters.');
	} else if (kind === 'table') {
		const { columns = [], cells = [], hotRow } = visual;
		if (columns.length < 2 || columns.length > 4) say('a table needs 2 to 4 columns.');
		if (!cells.length || cells.length > 5) say('a table needs 1 to 5 rows in "cells".');
		for (const row of cells) if (row.length !== columns.length) say(`the row "${row[0]}" has ${row.length} cells for ${columns.length} columns.`);
		for (const value of [...columns, ...cells.flat()]) if (value.length > 34) say(`shorten "${value}" to 34 characters.`);
		if (!problems.length && tableWidth(visual) > 84) say('the rows are too long for a slide. The longest entries of all columns together may have 84 characters.');
		if (hotRow !== undefined && !(hotRow >= 1 && hotRow <= cells.length)) say('"hotRow" must be the number of a row.');
	} else if (kind === 'code') {
		const lines = (visual.text ?? '').split('\n');
		if (!visual.text) say('give the code in "text".');
		if (lines.length > 10) say(`the excerpt has ${lines.length} lines. Use 10 at most.`);
		for (const line of lines) if (line.length > 78) say(`this line is longer than 78 characters: "${line.slice(0, 50)}…".`);
		if ((visual.hotLines ?? []).some(line => !(line >= 1 && line <= lines.length))) say('"hotLines" must be line numbers in the excerpt.');
		const quoted = media.code.find(block => block.id === visual.from);
		if (visual.from && !quoted) say(`there is no code block "${visual.from}". Leave "from" empty for an illustration of your own.`);
		if (quoted) {
			for (const line of lines) if (!quotes(quoted.text, line)) say(`this line is not in ${visual.from}: "${line.trim().slice(0, 60)}". Quote it exactly. You may drop a comment at its end, cut a long line with ..., or put ... on a line of its own where you leave lines out.`);
		} else if (visual.file) say('only a quoted excerpt may name a file.');
	} else if (kind === 'equation') {
		if (!visual.tex) say('give the equation in "tex".');
		else for (const tex of [visual.tex, ...(visual.where ?? []).map(each => each.symbol)]) { try { katex.renderToString(tex, { throwOnError: true, trust: false }); } catch (error) { say(`this LaTeX can't be drawn: ${error.message}`); } }
		if ((visual.where ?? []).length > 4) say('explain 4 symbols at most.');
		if (!problems.length && !readable(visual, alone)) say('this equation is too wide or has too many lines to read from the back of a room. Show the formula and at most two short worked lines.');
	} else if (!media.simulators.some(each => each.id === visual.sim)) say(`there is no simulator "${visual.sim}".`);
	return problems;
}

function bulletProblems(bullets, where, most = 10) {
	const problems = [];
	if (bullets.length === 1 || bullets.length > 4) problems.push(`${where}: use two to four bullets, or none if the visual is enough.`);
	for (const bullet of bullets) if (words(bullet) > most || bullet.length > most * 8) problems.push(`${where}: this bullet is longer than ${most} words: "${bullet}".`);
	return problems;
}

/** count: how many slides the outline planned, or null when the presenter asked for a change. */
function validateSlides(result, { factIds, media, count, minutes }) {
	const problems = [];
	const unknown = new Set();
	if (!result.slides.length) problems.push('Return at least one slide.');
	if (count && result.slides.length !== count) problems.push(`The outline plans ${count} slides for this part and you returned ${result.slides.length}.`);
	result.slides.forEach((slide, index) => {
		const where = `Slide ${index + 1}`;
		for (const id of slide.facts) if (!factIds.includes(id)) unknown.add(id);
		problems.push(...titleProblems(slide, where), ...bulletProblems(slide.bullets, where));
		if (slide.visual) problems.push(...visualProblems(slide.visual, where, { media, alone: !slide.bullets.length }));
		else if (slide.bullets.length < 2) problems.push(`${where} has neither a visual nor bullets.`);
		const length = words(slide.notes.say);
		if (length < 40 || length > 175) problems.push(`${where}: "say" has ${length} words. Aim for 60 to 150.`);
		if (slide.kind === 'problem' && !slide.notes.ask) problems.push(`${where}: a problem slide needs "ask": the question, the usual first answer and how long to wait.`);
		if (slide.visual?.kind === 'simulator' && !/window the audience sees/i.test(slide.notes.show ?? '')) problems.push(`${where}: a simulator slide needs "show", starting with "In the window the audience sees".`);
		if (!(slide.minutes > 0 && slide.minutes <= 10)) problems.push(`${where} needs its minutes.`);
	});
	const total = result.slides.reduce((sum, slide) => sum + slide.minutes, 0);
	if (count && total > minutes + 0.5) problems.push(`The slides add up to ${total} minutes, but this part has ${minutes}.`);
	if (unknown.size) problems.push(`These facts don't exist: ${[...unknown].join(', ')}. Cite only the ids you were given.`);
	reject(problems);
}

function validateEnding(result, { factIds }) {
	const { closing, faq } = result;
	const problems = [...titleProblems({ kind: 'concept', title: closing.title }, 'The last slide')];
	if (closing.points.length < 2 || closing.points.length > 4) problems.push('The last slide needs two to four points.');
	for (const point of closing.points) if (words(point) > 16) problems.push(`This point is longer than 16 words: "${point}".`);
	if (faq.length < 8 || faq.length > 15) problems.push(`The FAQ has ${faq.length} questions. Write 8 to 15.`);
	faq.forEach((each, index) => {
		const where = `Question ${index + 1}`;
		const unknown = each.facts.filter(id => !factIds.includes(id));
		if (unknown.length) problems.push(`${where} cites facts that don't exist: ${unknown.join(', ')}.`);
		if (words(each.answer) > 95) problems.push(`${where}: the answer has ${words(each.answer)} words. It should take 30 seconds to say, about 75 words.`);
		if (!each.open && !each.facts.length) problems.push(`${where} cites no fact. Cite one, or set "open" to true and say where to find the answer.`);
	});
	reject(problems);
}

module.exports = { outlineSchema, slidesSchema, endingSchema, planProblems, validateOutline, validateSlides, validateEnding, words };
