'use strict';
const guide = require('../docs/writing-guide.md');
const { createStore } = require('./store.cjs');
const { createExports } = require('./exports.cjs');
const { listTopics } = require('./collect.cjs');
const helpers = require('./helpers.cjs');
const figures = require('./figures.cjs');
const render = require('./render.cjs');
const { powerpointFile, equationsOf } = require('./powerpoint.cjs');
const { checklist, faqOf, noteParts } = require('./deck.cjs');
const assets = require('./assets.cjs');

const LEVELS = ['off', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'];
const string = (value, label) => { if (typeof value !== 'string') throw new Error(`${label} is missing.`); return value; };
const strings = (value, label) => { if (!Array.isArray(value) || value.some(each => typeof each !== 'string')) throw new Error(`${label} is missing.`); return value; };
const PNG = /^data:image\/png;base64,[A-Za-z0-9+/]+=*$/;
const PNG_LIMIT = 6_000_000;
const picture = value => {
	const { png, width, height } = value ?? {};
	if (typeof png !== 'string' || png.length > PNG_LIMIT || !PNG.test(png) || !(width > 0) || !(height > 0)) throw new Error('That picture can\'t be used.');
	return { png, width, height };
};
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

	const brief = value => {
		const minutes = Number(value?.minutes);
		if (!Number.isInteger(minutes) || minutes < 10 || minutes > 240) throw new Error('Give the length of the talk in minutes, from 10 to 240.');
		return { minutes, audience: string(value.audience, 'The audience').trim(), goal: string(value.goal, 'The goal').trim() };
	};
	const deckOf = id => {
		const record = store.get(id);
		if (record.kind !== 'deck' || !record.plan?.approved) throw new Error('This is not a presentation with slides yet.');
		return record;
	};
	const simulatorOf = (record, id) => {
		const found = record.media.simulators.find(each => each.id === id);
		if (!found) throw new Error('That simulator is not part of this presentation.');
		return found;
	};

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
			const kind = input.kind === 'deck' ? 'deck' : 'refresher';
			const id = work.create({ kind, brief: kind === 'deck' ? brief(input.brief) : null, selection, note: string(input.note, 'The note').trim(), models, helpers: wanted });
			store.saveSettings({ ...models, untickedHelpers: helpers.list().helpers.map(each => each.name).filter(name => !wanted.includes(name)) });
			return { id };
		},
		exports: () => work.list(),
		export(input) {
			const view = work.view(input.id);
			if (view.kind === 'deck') {
				const record = store.get(input.id);
				// Pictures of simulators are asked for one at a time, because they are large. Their shape is enough for the layout.
				const shapes = Object.fromEntries(Object.entries(store.views(record.id)).map(([sim, { width, height }]) => [sim, { width, height }]));
				if (view.plan?.approved) view.deck = { slides: render.slidesOf(record, shapes).map(({ number, type, html, notes, minutes, piece, position, facts }) => ({ number, type, html, minutes, piece, position, facts: facts ?? [], notes: noteParts(notes) })), faq: faqOf(record), ...checklist(record) };
				return view;
			}
			for (const chapter of view.chapters) {
				if (!chapter.content) continue;
				const { blocks } = chapter.content;
				chapter.content = { ...chapter.content, blocks: blocks.map(each => (each.type === 'figure' ? { ...each, figure: draw(each.figure) } : each)) };
			}
			return view;
		},
		sources: input => work.sources(input.id, string(input.factId, 'The fact')),
		changeOutline: input => work.changeOutline(input.id, string(input.request, 'Your change').trim()) ?? null,
		approve: input => work.approve(input.id, { title: string(input.title, 'The title'), chapters: input.chapters.map(each => ({ from: index(each.from), title: string(each.title, 'The title'), ...(each.slides ? { slides: each.slides.map(slide => ({ from: index(slide.from), title: string(slide.title, 'The slide title') })) } : {}) })), ...(input.banned ? { banned: strings(input.banned, 'The list of names to leave out') } : {}) }) ?? null,
		write: input => work.write(input.id, index(input.index), input.rest === true) ?? null,
		change: input => work.change(input.id, index(input.index), string(input.request, 'Your change'), input.slide === undefined ? undefined : index(input.slide)) ?? null,
		swap: input => work.swap(input.id, index(input.index)) ?? null,
		resume: input => work.resume(input.id) ?? null,
		dismiss: input => work.dismiss(input.id) ?? null,
		stop: input => work.stop(input.id) ?? null,
		/** What the window needs to show slides as the saved deck will. */
		theme: () => ({ css: assets.deckCss + assets.katexCss, fonts: [...assets.fonts, ...assets.katexFonts] }),
		simulator(input) {
			const record = deckOf(input.id);
			const { title, html } = simulatorOf(record, input.sim);
			return { title, html: render.withBridge(html, assets.bridge), view: store.views(record.id)[input.sim] ?? null };
		},
		saveView(input) {
			const record = deckOf(input.id);
			simulatorOf(record, input.sim);
			store.saveView(record.id, input.sim, picture(input.view));
			return null;
		},
		/** Equations the window has to draw as pictures before it asks for the PowerPoint file. */
		equations: input => equationsOf(deckOf(input.id)),
		async file(input) {
			const record = deckOf(input.id);
			const views = store.views(record.id);
			const name = render.fileName(record.plan.title);
			if (input.file === 'deck') return { name: `${name}.html`, type: 'text/html', text: render.deckFile(record, views, assets) };
			if (input.file === 'pack') return { name: `${name}-presenter-pack.html`, type: 'text/html', text: render.packHtml(record, views, assets) };
			if (input.file === 'pack-markdown') return { name: `${name}-presenter-pack.md`, type: 'text/markdown', text: render.packMarkdown(record) };
			if (input.file === 'powerpoint') return { name: `${name}.pptx`, type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', base64: await powerpointFile(record, views, Object.fromEntries(Object.entries(input.pictures ?? {}).map(([number, each]) => [number, picture(each)]))) };
			throw new Error('There is no such file.');
		},
	};
	for (const [name, run] of Object.entries(operations)) {
		ctx.handle(name, input => run(input && typeof input === 'object' && !Array.isArray(input) ? input : {}));
	}
};
