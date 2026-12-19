'use strict';
// What each model task must return, and the rules code enforces before accepting it.
// A validator throws a list of plain corrections; the host passes it back to the model.

const text = { type: 'string', minLength: 1, pattern: '\\S' };
const list = items => ({ type: 'array', items });
const object = (properties, optional = []) => ({
	type: 'object', additionalProperties: false, properties,
	required: Object.keys(properties).filter(key => !optional.includes(key)),
});
const pick = (...values) => ({ type: 'string', enum: values });
const certainty = pick('established', 'inferred', 'unverified');

const sheetSchema = object({
	facts: list(object({ claim: text, certainty, sources: list(text), check: text }, ['check'])),
	misconceptions: list(object({ wrong: text, right: text, stumbled: { type: 'boolean' } }, ['stumbled'])),
	examples: list(text),
	workplace: list(object({ name: text, about: text, ours: { type: 'boolean' } })),
	questions: list(text),
	gaps: list(text),
});

const lookupSchema = object({
	answers: list(object({ claim: text, helper: text, evidence: { type: 'string' }, certainty: pick('established', 'inferred'), contradicts: list(text) })),
});

const outlineSchema = object({
	title: text, angle: text, otherAngle: text, example: text,
	chapters: list(object({ title: text, topics: list(text), opens: text, explains: text, figure: { type: 'string' } })),
	corrections: list(object({ wrong: text, right: text, why: text })),
});

const marks = '#*x.';
const figureFields = {
	key: list(object({ mark: pick('#', '*', 'x'), means: text })),
	rows: list(object({ label: text, marks: text, values: list({ type: 'string' }), note: { type: 'string' } }, ['values', 'note'])),
	unit: text,
	length: { type: 'number' },
	lanes: list(object({ label: text, spans: list(object({ from: { type: 'number' }, to: { type: 'number' }, label: { type: 'string' }, mark: pick('#', '*', 'x') })) })),
	boxes: list(object({ id: text, label: text })),
	arrows: list(object({ from: text, to: text, label: { type: 'string' } }, ['label'])),
};
const figure = object({ kind: pick('steps', 'timeline', 'flow'), caption: text, ...figureFields }, Object.keys(figureFields));

const chapterSchema = object({
	blocks: list(object({ type: pick('heading', 'text', 'figure'), text, facts: list(text), figure }, ['text', 'facts', 'figure'])),
	card: object({ idea: text, rule: text, when: text, facts: list(text) }),
	question: object({ ask: text, answer: text, facts: list(text) }),
	gaps: list(text),
});

const checkSchema = object({
	problems: list(object({ kind: pick('fact', 'clarity'), block: { type: 'integer' }, quote: text, problem: text })),
});

function reject(problems) {
	if (problems.length) throw new Error(`Correct these and submit the whole result again:\n- ${problems.join('\n- ')}`);
}

function validateSheet(result, { sourceIds }) {
	const problems = [];
	if (!result.facts.length) problems.push('Return at least one fact.');
	result.facts.forEach((fact, index) => {
		const unknown = fact.sources.filter(id => !sourceIds.includes(id));
		if (unknown.length) problems.push(`Fact ${index + 1} names sources that don't exist: ${unknown.join(', ')}.`);
		if (!fact.sources.length) problems.push(`Fact ${index + 1} has no source.`);
		if (fact.certainty === 'unverified' && !fact.check) problems.push(`Fact ${index + 1} is unverified, so say in "check" how to settle it.`);
	});
	reject(problems);
}

function validateLookup(result, { factIds, helpers }) {
	const problems = [];
	for (const answer of result.answers) {
		if (!helpers.includes(answer.helper)) problems.push(`"${answer.helper}" is not one of the helpers: ${helpers.join(', ')}.`);
		const unknown = answer.contradicts.filter(id => !factIds.includes(id));
		if (unknown.length) problems.push(`These contradicted facts don't exist: ${unknown.join(', ')}.`);
		if (!answer.evidence.trim() && answer.certainty === 'established') problems.push('An answer without evidence must be marked inferred.');
	}
	reject(problems);
}

/** Problems with the order or coverage of an outline. Also used on the reader's own edits. */
function outlineProblems(chapters, topics, { tour = true } = {}) {
	const problems = [];
	const place = new Map();
	chapters.forEach((chapter, index) => {
		if (!chapter.topics.length && (index > 0 || !tour)) problems.push(tour ? `Chapter ${index + 1} has no topics. Only the first chapter, a quick tour, may have none.` : `"${chapter.title}" has no topics.`);
		chapter.topics.forEach((id, position) => {
			const topic = topics.find(each => each.id === id);
			if (!topic) problems.push(`There is no topic ${id}.`);
			else if (place.has(id)) problems.push(`${id} "${topic.title}" appears more than once.`);
			else place.set(id, index * 1000 + position);
		});
	});
	for (const topic of topics) {
		if (!place.has(topic.id)) { problems.push(`${topic.id} "${topic.title}" has no chapter.`); continue; }
		for (const need of topic.after) {
			if (place.has(need) && place.get(need) > place.get(topic.id)) {
				const before = topics.find(each => each.id === need);
				problems.push(`"${topic.title}" builds on "${before.title}", so "${before.title}" has to come first.`);
			}
		}
	}
	return problems;
}

function validateOutline(result, { topics, factIds }) {
	const problems = outlineProblems(result.chapters, topics);
	for (const { wrong, right } of result.corrections) {
		for (const id of [wrong, right]) if (!factIds.includes(id)) problems.push(`A correction names fact ${id}, which doesn't exist.`);
		if (wrong === right) problems.push(`A correction replaces ${wrong} with itself.`);
	}
	reject(problems);
}

function figureProblems(figure, where) {
	const problems = [];
	const say = message => problems.push(`${where}: ${message}`);
	const used = new Set();
	if (figure.kind === 'steps') {
		const rows = figure.rows ?? [];
		if (rows.length < 2 || rows.length > 12) say('a steps figure needs 2 to 12 rows.');
		for (const row of rows) {
			if ([...row.marks].some(mark => !marks.includes(mark))) say(`row "${row.label}" may only use the marks # * x and a full stop.`);
			if (row.marks.length !== rows[0].marks.length) say(`row "${row.label}" has ${row.marks.length} cells but the first row has ${rows[0].marks.length}.`);
			if (row.marks.length > 48) say(`row "${row.label}" has more than 48 cells. Let one cell stand for more.`);
			if (row.values && row.values.length !== row.marks.length) say(`row "${row.label}" needs one value for each of its ${row.marks.length} cells, or no values.`);
			if (row.values && row.marks.length > 16) say('values only fit when there are 16 cells or fewer.');
			if (row.values?.some(value => value.length > 8)) say(`row "${row.label}" has a value longer than 8 characters.`);
			if (row.label.length > 28) say(`shorten the row label "${row.label}" to 28 characters.`);
			if ((row.note ?? '').length > 44) say(`shorten the note "${row.note}" to 44 characters.`);
			for (const mark of row.marks) if (mark !== '.') used.add(mark);
		}
	} else if (figure.kind === 'timeline') {
		const lanes = figure.lanes ?? [];
		if (!lanes.length || lanes.length > 8) say('a timeline needs 1 to 8 lanes.');
		if (!(figure.length > 0)) say('give the timeline a length above zero.');
		if (!figure.unit) say('give the timeline a unit, such as ns.');
		for (const lane of lanes) {
			if (lane.label.length > 28) say(`shorten the lane label "${lane.label}" to 28 characters.`);
			for (const span of lane.spans) {
				if (!(span.from >= 0 && span.to > span.from && span.to <= figure.length)) say(`the span "${span.label}" in lane "${lane.label}" must lie between 0 and ${figure.length} and end after it starts.`);
				used.add(span.mark);
			}
		}
	} else {
		const boxes = figure.boxes ?? [];
		const ids = boxes.map(box => box.id);
		if (boxes.length < 2 || boxes.length > 9) say('a flow figure needs 2 to 9 boxes.');
		if (new Set(ids).size !== ids.length) say('two boxes share an id.');
		if (!figure.arrows?.length) say('a flow figure needs arrows.');
		for (const arrow of figure.arrows ?? []) for (const end of [arrow.from, arrow.to]) if (!ids.includes(end)) say(`an arrow names box "${end}", which doesn't exist.`);
	}
	const explained = new Set((figure.key ?? []).map(each => each.mark));
	for (const mark of used) if (!explained.has(mark)) say(`the key must say what the mark "${mark}" means.`);
	return problems;
}

function validateChapter(result, { factIds }) {
	const problems = [];
	const unknown = new Set();
	const use = ids => { for (const id of ids ?? []) if (!factIds.includes(id)) unknown.add(id); };
	if (!result.blocks.some(block => block.type === 'text')) problems.push('The chapter has no text.');
	result.blocks.forEach((block, index) => {
		const where = `Block ${index + 1}`;
		use(block.facts);
		if (block.type === 'figure') {
			if (!block.figure) problems.push(`${where} is a figure but has no "figure".`);
			else problems.push(...figureProblems(block.figure, where));
		} else if (!block.text) problems.push(`${where} has no text.`);
	});
	use(result.card.facts);
	use(result.question.facts);
	if (unknown.size) problems.push(`These facts don't exist: ${[...unknown].join(', ')}. Cite only the ids you were given.`);
	reject(problems);
}

function validateCheck(result, { blockCount }) {
	reject(result.problems.filter(each => each.block < 1 || each.block > blockCount).map(each => `There is no block ${each.block}.`));
}

module.exports = {
	schema: { text, list, object, pick, figureFields }, reject,
	sheetSchema, lookupSchema, outlineSchema, chapterSchema, checkSchema,
	validateSheet, validateLookup, validateOutline, validateChapter, validateCheck, outlineProblems, figureProblems,
};
