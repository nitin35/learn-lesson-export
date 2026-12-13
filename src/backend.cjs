'use strict';
const guide = require('../docs/writing-guide.md');
const { createStore } = require('./store.cjs');
const { createExports } = require('./exports.cjs');
const { listTopics } = require('./collect.cjs');
const helpers = require('./helpers.cjs');
const figures = require('./figures.cjs');

const LEVELS = ['off', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'];
const string = (value, label) => { if (typeof value !== 'string') throw new Error(`${label} is missing.`); return value; };
const strings = (value, label) => { if (!Array.isArray(value) || value.some(each => typeof each !== 'string')) throw new Error(`${label} is missing.`); return value; };
const index = value => { if (!Number.isSafeInteger(value) || value < 0) throw new Error('That chapter number is not valid.'); return value; };

exports.activate = ctx => {
	const store = createStore(ctx.dataDirectory);
	const work = createExports({ ctx, store, helpers, guide });

	const checkModel = async (value, label) => {
		const { models } = await ctx.inference.catalog();
		if (!models.some(model => model.provider === value?.provider && model.id === value?.id)) throw new Error(`Choose a model for ${label}.`);
		if (value.thinkingLevel !== undefined && !LEVELS.includes(value.thinkingLevel)) throw new Error('That thinking level is not valid.');
		return { provider: value.provider, id: value.id, ...(value.thinkingLevel ? { thinkingLevel: value.thinkingLevel } : {}) };
	};
	const session = id => {
		const chat = ctx.learning.getSession(string(id, 'The lesson'));
		if (!chat) throw new Error('That lesson no longer exists.');
		return chat;
	};
	/** Figures are drawn here, so the window only ever receives finished markup. */
	const draw = figure => (figure.kind === 'flow' ? { caption: figure.caption, mermaid: figures.flow(figure) } : { caption: figure.caption, svg: figures.draw(figure), key: figures.key(figure) });

	const operations = {
		// Teaching sessions that got as far as a first question on a planned topic.
		lessons: () => ctx.learning.listSessions().filter(each => each.kind === 'teach' && each.phase === 'teach').map(({ id, title, updatedAt }) => ({ id, title, updatedAt })),
		topics: input => listTopics(session(input.sessionId)),
		async setup() {
			const { slots, defaults, models } = await ctx.inference.catalog();
			const { writer, facts, untickedHelpers = [] } = store.settings();
			const usable = value => (value && models.some(model => model.provider === value.provider && model.id === value.id) ? value : null);
			const flat = value => (value ? { ...value.model, ...(value.thinkingLevel ? { thinkingLevel: value.thinkingLevel } : {}) } : null);
			const strong = usable(writer) ?? usable(flat(slots?.strong)) ?? usable(flat(defaults));
			const { available, helpers: found } = helpers.list();
			return { writer: strong, facts: usable(facts) ?? usable(flat(slots?.cheap)) ?? strong, helpersAvailable: available, helpers: found.map(each => ({ ...each, ticked: !untickedHelpers.includes(each.name) })) };
		},
		async create(input) {
			const models = { writer: await checkModel(input.writer, 'writing'), facts: await checkModel(input.facts, 'reading the lesson') };
			const wanted = strings(input.helpers, 'The list of helper agents');
			if (!Array.isArray(input.selection)) throw new Error('Pick at least one topic.');
			const selection = input.selection.map(each => ({ sessionId: string(each?.sessionId, 'The lesson'), topicIds: strings(each?.topicIds, 'The list of topics') }));
			const id = work.create({ selection, note: string(input.note, 'The note').trim(), models, helpers: wanted });
			store.saveSettings({ ...models, untickedHelpers: helpers.list().helpers.map(each => each.name).filter(name => !wanted.includes(name)) });
			return { id };
		},
		exports: () => work.list(),
		export(input) {
			const view = work.view(input.id);
			for (const chapter of view.chapters) {
				if (!chapter.content) continue;
				const { blocks } = chapter.content;
				chapter.content = { ...chapter.content, blocks: blocks.map(each => (each.type === 'figure' ? { ...each, figure: draw(each.figure) } : each)) };
			}
			return view;
		},
		sources: input => work.sources(input.id, string(input.factId, 'The fact')),
		changeOutline: input => work.changeOutline(input.id, string(input.request, 'Your change').trim()) ?? null,
		approve: input => work.approve(input.id, { title: string(input.title, 'The title'), chapters: input.chapters.map(each => ({ from: index(each.from), title: string(each.title, 'The chapter title') })) }) ?? null,
		write: input => work.write(input.id, index(input.index)) ?? null,
		change: input => work.change(input.id, index(input.index), string(input.request, 'Your change')) ?? null,
		swap: input => work.swap(input.id, index(input.index)) ?? null,
		resume: input => work.resume(input.id) ?? null,
		dismiss: input => work.dismiss(input.id) ?? null,
		stop: input => work.stop(input.id) ?? null,
	};
	for (const [name, run] of Object.entries(operations)) {
		ctx.handle(name, input => run(input && typeof input === 'object' && !Array.isArray(input) ? input : {}));
	}
};
