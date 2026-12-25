'use strict';
// A presentation: parts made of slides with notes, then an opening, a closing slide and an FAQ.
const results = require('./deck-results.cjs');
const prompts = require('./deck-prompts.cjs');
const { validateCheck } = require('./results.cjs');
const { textProblems } = require('./lint.cjs');
const { mediaOf } = require('./collect.cjs');
const { topicFacts, allFacts } = require('./facts.cjs');
const { plainText } = require('./type.cjs');

// A presenter may ask the room for a guess, and may say "in the simulator". Only a past lesson stays out.
const TALK = [/\b(?:the|this|that|our|last|previous|earlier) (?:lesson|quiz|teacher|tutor)\b/i, /\bresolving\b[^.]{0,30}\bprediction/i];
const NOTES = [['say', 'Say'], ['ask', 'Ask'], ['show', 'Show'], ['watchFor', 'Watch for'], ['next', 'Next']];
const EDGE_MINUTES = 1; // the first and the last slide

const plain = value => (typeof value === 'string' ? [value] : Array.isArray(value) ? value.flatMap(plain) : value && typeof value === 'object' ? Object.values(value).flatMap(plain) : []);
/** Words a visual puts on the slide, without code, formulas or cells. */
const visualWords = ({ kind, caption, key, rows, lanes, boxes, arrows, categories, columns, cells, file, limit } = {}) => (kind === 'code' ? [caption, file] : [caption, plain(key?.map(each => each.means)), plain(rows?.map(row => [row.label, row.note, row.values])), plain(lanes?.map(lane => [lane.label, lane.spans.map(span => span.label)])), plain(boxes?.map(box => box.label)), plain(arrows?.map(arrow => arrow.label)), plain(categories), plain(columns), plain(cells), limit?.label]).flat().filter(Boolean);

/** Every piece of text in one piece of content, numbered the way the model sees it. */
function pieces(content) {
	if (content.slides) {
		return content.slides.map((slide, index) => ({
			index: index + 1, facts: slide.facts, shown: [slide.title, ...slide.bullets].join('\n'), drawn: visualWords(slide.visual).join('\n'),
			spoken: NOTES.map(([key]) => slide.notes[key]).filter(Boolean).join('\n'),
		}));
	}
	const { opening, closing, faq } = content;
	return [
		{ index: 1, facts: [], shown: '', drawn: '', spoken: opening.say },
		{ index: 2, facts: [], shown: [closing.title, ...closing.points].join('\n'), drawn: '', spoken: closing.say },
		...faq.map((each, index) => ({ index: index + 3, facts: each.facts, shown: '', drawn: '', spoken: [each.question, each.answer, each.deeper].join('\n') })),
	];
}

function lintDeck(content, { facts, banned, media }) {
	const problems = [];
	const quoted = media.code.map(each => each.text).join('\n');
	for (const { index, facts: cited, shown, drawn, spoken } of pieces(content)) {
		// The doubt about an unverified fact belongs in the notes, so they are judged together with the slide.
		const cells = content.slides?.[index - 1]?.visual;
		const marked = cells && ['steps', 'timeline'].includes(cells.kind);
		const found = [
			...textProblems([{ index, facts: [], text: shown }], { facts, quoted }),
			...textProblems([{ index, facts: cited, text: [spoken, shown].join('\n'), talk: TALK }], { facts, quoted, drawn: marked }),
			...banned.filter(name => [shown, drawn, spoken, ...plain(cells)].join('\n').includes(name)).map(name => ({ block: index, quote: name, problem: 'The presenter took this name out of the talk.' })),
		];
		problems.push(...found.filter((each, position) => found.findIndex(other => other.quote === each.quote && other.problem === each.problem) === position));
	}
	return problems;
}

/** Takes only the changed entries of a list from the new version. shift: what to add to a position to get its block number. */
function mergeList(old, next, changed, shift) {
	const name = each => each.title ?? each.question;
	// Entries that swapped places can't be matched by position, so the new order counts as a whole.
	if (next.some((each, index) => old.some((other, at) => at !== index && name(other) === name(each)) && name(old[index] ?? {}) !== name(each)) && old.length === next.length) return next;
	if (old.length === next.length) return old.map((each, index) => (changed.includes(index + 1 + shift) ? next[index] : each));
	// One slide that was split or dropped: everything before and after it stays.
	const at = changed[0] - 1 - shift;
	const after = old.length - at - 1;
	if (changed.length !== 1 || at < 0 || after < 0 || next.length < old.length - 1) return next;
	return [...old.slice(0, at), ...next.slice(at, next.length - after), ...old.slice(at + 1)];
}

/** Keeps the slides nobody asked to change exactly as they were, whatever the model returned for them. */
function merge(before, after, changed) {
	if (!changed || !before) return after;
	if (before.slides) return { ...after, slides: mergeList(before.slides, after.slides, changed, 0) };
	return { ...after, opening: changed.includes(1) ? after.opening : before.opening, closing: changed.includes(2) ? after.closing : before.closing, faq: mergeList(before.faq, after.faq, changed, 2) };
}

/** Numbers of the blocks in `after` that are new or different. */
function changes(before, after) {
	const blocks = content => (content.slides ?? [content.opening, content.closing, ...content.faq]).map(each => JSON.stringify(each));
	const old = new Set(blocks(before));
	return blocks(after).flatMap((each, index) => (old.has(each) ? [] : [index + 1]));
}

const DRAWN = ['steps', 'timeline', 'flow', 'chart'];
const PLAIN = new Set(['label', 'note', 'means', 'name', 'unit', 'xLabel', 'highlight', 'categories', 'values']);
/** A drawing's labels are set as they are, so the marks for code and bold would show up as characters. */
const unmarked = (value, key) => (typeof value === 'string' ? (PLAIN.has(key) ? plainText(value) : value) : Array.isArray(value) ? value.map(each => unmarked(each, key)) : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([name, each]) => [name, unmarked(each, name)])) : value);

/** The finished deck in order: title, every written slide, closing. Each entry has its number, notes and minutes. */
function sequence(record) {
	const { plan, chapters } = record;
	const ending = chapters[plan.chapters.length]?.content;
	const list = [{ type: 'title', title: plan.title, subtitle: plan.subtitle, minutes: EDGE_MINUTES, notes: { say: ending?.opening.say ?? '' } }];
	plan.chapters.forEach((part, at) => {
		for (const [position, slide] of (chapters[at]?.content?.slides ?? []).entries()) list.push({ type: 'slide', ...slide, ...(DRAWN.includes(slide.visual?.kind) ? { visual: unmarked(slide.visual) } : {}), part: part.title, piece: at, position });
	});
	if (ending) list.push({ type: 'closing', title: ending.closing.title, points: ending.closing.points, minutes: EDGE_MINUTES, notes: { say: ending.closing.say } });
	return list.map((each, index) => ({ ...each, number: index + 1 }));
}
const noteParts = notes => NOTES.filter(([key]) => notes[key]?.trim()).map(([key, title]) => ({ title, text: notes[key].trim() }));
const faqOf = record => record.chapters[record.plan.chapters.length]?.content?.faq ?? [];

/** Where facts come from, for a reader: the topics' titles and the helper agents' names. */
const sourceTitles = (record, ids) => [...new Set(ids.map(id => record.topics.find(topic => topic.id === id.split('.')[0])?.title ?? record.found.find(each => each.id === id)?.helper).filter(Boolean))].join('; ');

/** What to check before standing up: unverified claims, and real names that may have changed since. */
function checklist(record) {
	const slides = sequence(record);
	const faq = faqOf(record);
	const usedBy = ids => [...slides.filter(slide => slide.facts?.some(id => ids.includes(id))).map(slide => `slide ${slide.number}`), ...faq.flatMap((each, index) => (each.facts.some(id => ids.includes(id)) ? [`question ${index + 1}`] : []))];
	const claims = allFacts(record).filter(fact => fact.certainty === 'unverified').map(fact => ({ claim: fact.claim, check: fact.check ?? '', where: usedBy([fact.id]) })).filter(each => each.where.length);
	const names = new Map(record.topics.flatMap(topic => record.sheets[topic.id]?.workplace ?? []).map(each => [each.name, each]));
	const references = [...names.values()].map(({ name, about, ours }) => {
		const says = value => plain(value).join('\n').includes(name);
		const answer = record.found.find(each => each.at && [each.claim, each.evidence].some(text => text?.includes(name)));
		return { name, about, ours, checked: answer ? { at: answer.at, by: answer.helper } : null, where: [...slides.filter(slide => says([slide.title, slide.bullets, slide.visual, slide.notes])).map(slide => `slide ${slide.number}`), ...faq.flatMap((each, index) => (says([each.question, each.answer, each.deeper]) ? [`question ${index + 1}`] : []))] };
	}).filter(each => each.where.length);
	return { claims, references };
}

function createDeck(guide) {
	const instructions = prompts.instructions(guide);
	const ids = record => allFacts(record).map(fact => fact.id);
	return {
		workers: [
			{ id: 'deck-outline', instructions: instructions.outline, resultSchema: results.outlineSchema, check: (result, input, record) => results.validateOutline(result, { topics: record.topics, factIds: ids(record), minutes: record.brief.minutes }) },
			{ id: 'slides', helpers: true, instructions: instructions.writer, resultSchema: results.slidesSchema, check: (result, input, record) => results.validateSlides(result, { factIds: ids(record), media: record.media, count: input.count, minutes: input.minutes }) },
			{ id: 'ending', helpers: true, instructions: instructions.ending, resultSchema: results.endingSchema, check: (result, input, record) => results.validateEnding(result, { factIds: ids(record) }) },
			{ id: 'deck-checker', instructions: instructions.checker, resultSchema: require('./results.cjs').checkSchema, check: validateCheck },
		],
		/** Simulators and code the slides may use, kept with the export. */
		prepare: sources => ({ media: mediaOf(sources), banned: [] }),
		outline: { worker: 'deck-outline', prompt: (record, request) => prompts.outlinePrompt({ topics: topicFacts(record), recap: record.recap, found: record.found, note: record.note, brief: record.brief, media: record.media, current: request ? record.plan : null, feedback: request }) },
		/** The presenter's own edits. banned: real names they don't want shown. */
		approve(record, { title, chapters, banned = [] }) {
			const next = chapters.map(({ from, title: name, slides }) => {
				const part = record.plan.chapters[from];
				const kept = (slides ?? part.slides.map((_, at) => ({ from: at }))).map(each => {
					const slide = part.slides[each.from];
					if (!slide) throw new Error('That slide is not in the outline.');
					return { ...slide, title: each.title?.trim() || slide.title };
				});
				if (!kept.length) throw new Error(`Keep at least one slide in "${part.title}", or remove the part.`);
				// Without its slides, a part takes proportionally less time.
				return { ...part, title: name.trim() || part.title, slides: kept, minutes: Math.max(1, Math.round((part.minutes * kept.length) / part.slides.length)) };
			});
			const kept = new Set([...next, ...record.plan.later].flatMap(part => part.topics));
			const problems = results.planProblems({ chapters: next, later: record.plan.later }, record.topics.filter(topic => kept.has(topic.id)));
			if (problems.length) throw new Error(problems.join('\n'));
			record.banned = banned;
			return { ...record.plan, title: title.trim() || record.plan.title, chapters: next, references: record.plan.references.filter(each => !banned.includes(each.name)) };
		},
		pieces: plan => plan.chapters.length + 1,
		piece(record, index) {
			const { plan } = record;
			const part = plan.chapters[index];
			const shown = new Set(plan.chapters.flatMap(each => each.topics));
			const topics = () => topicFacts(record).filter(topic => shown.has(topic.id));
			const shared = () => ({ plan, index, recap: record.recap, found: record.found, note: record.note, brief: record.brief, media: record.media, banned: record.banned, earlier: record.chapters.slice(0, Math.min(index, plan.chapters.length)).flatMap(each => each.content?.slides ?? []) });
			return {
				name: part ? `part ${index + 1}` : 'the opening, closing and FAQ',
				writer: part ? 'slides' : 'ending', checker: 'deck-checker',
				writePrompt: extra => (part ? prompts.slidesPrompt({ ...shared(), topics: topics().filter(topic => part.topics.includes(topic.id)), ...extra }) : prompts.endingPrompt({ ...shared(), topics: topics(), ...extra })),
				// A change the presenter asks for may add or drop slides, so only the first draft is held to the plan.
				writeInput: extra => (part ? { count: extra.current ? null : part.slides.length, minutes: part.minutes } : {}),
				checkPrompt: content => prompts.checkPrompt({ ...shared(), topics: topics(), content }),
				blockCount: content => (content.slides ? content.slides.length : content.faq.length + 2),
				lint: content => lintDeck(content, { facts: allFacts(record), banned: record.banned, media: record.media }),
				merge, changes,
			};
		},
	};
}

module.exports = { createDeck, sequence, noteParts, faqOf, sourceTitles, checklist, lintDeck, merge, changes, plain };
