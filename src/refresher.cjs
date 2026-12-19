'use strict';
// A refresher: chapters of prose, each with figures, a concept card and one question.
const prompts = require('./prompts.cjs');
const results = require('./results.cjs');
const { lint } = require('./lint.cjs');
const { topicFacts, allFacts } = require('./facts.cjs');

const WORDS_PER_TOPIC = 600;
const TOUR_WORDS = 900;

function createRefresher(guide) {
	const text = prompts.refresherGuide(guide);
	const ids = record => allFacts(record).map(fact => fact.id);
	return {
		workers: [
			{ id: 'outline', instructions: prompts.instructions.outline(text), resultSchema: results.outlineSchema, check: (result, input, record) => results.validateOutline(result, { topics: record.topics, factIds: ids(record) }) },
			{ id: 'writer', helpers: true, instructions: prompts.instructions.writer(text), resultSchema: results.chapterSchema, check: (result, input, record) => results.validateChapter(result, { factIds: ids(record) }) },
			{ id: 'checker', instructions: prompts.instructions.checker, resultSchema: results.checkSchema, check: results.validateCheck },
		],
		outline: { worker: 'outline', prompt: (record, request) => prompts.outlinePrompt({ topics: topicFacts(record), recap: record.recap, found: record.found, note: record.note, current: request ? record.plan : null, feedback: request }) },
		/** The reader's own renames, moves and removals. */
		approve(record, { title, chapters }) {
			const next = chapters.map(({ from, title: name }) => ({ ...record.plan.chapters[from], title: name.trim() || record.plan.chapters[from].title }));
			const kept = new Set(next.flatMap(chapter => chapter.topics));
			const problems = results.outlineProblems(next, record.topics.filter(topic => kept.has(topic.id)));
			if (problems.length) throw new Error(problems.join('\n'));
			return { ...record.plan, title: title.trim() || record.plan.title, chapters: next };
		},
		pieces: plan => plan.chapters.length,
		piece(record, index) {
			const spec = record.plan.chapters[index];
			const kept = new Set(record.plan.chapters.flatMap(each => each.topics));
			const facts = topicFacts(record).filter(topic => kept.has(topic.id));
			const topics = spec.topics.length ? facts.filter(topic => spec.topics.includes(topic.id)) : facts;
			const limit = spec.topics.length ? spec.topics.length * WORDS_PER_TOPIC : TOUR_WORDS;
			// Read afresh each time, because a helper agent can add facts while the chapter is written.
			const shared = () => ({ plan: record.plan, index, topics, recap: record.recap, found: record.found, note: record.note, limit, earlier: record.chapters.slice(0, index).map((each, at) => ({ title: record.plan.chapters[at].title, content: each.content })).filter(each => each.content) });
			return {
				name: `chapter ${index + 1}`, writer: 'writer', checker: 'checker',
				writePrompt: extra => prompts.writePrompt({ ...shared(), ...extra }),
				writeInput: () => ({}),
				checkPrompt: content => prompts.checkPrompt({ ...shared(), topics: facts, content }),
				blockCount: content => content.blocks.length,
				lint: content => lint(content, { facts: allFacts(record), limit, needsFigure: !!spec.figure.trim() }),
				merge: (before, after) => after,
			};
		},
	};
}

module.exports = { createRefresher };
