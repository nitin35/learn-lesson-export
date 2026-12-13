import { h, guarded, named, plural } from './dom.js';

const STATUS = { taught: 'Taught', started: 'Started', 'not reached': 'Not reached' };

/** Topics the picked ones build on directly that were not picked themselves. */
export function missingPrerequisites(topics, picked) {
	const missing = new Set();
	for (const topic of topics) if (picked.has(topic.id)) for (const need of topic.requires) if (!picked.has(need)) missing.add(need);
	return topics.filter(topic => missing.has(topic.id));
}

/** The start screen: earlier refreshers, then everything needed to begin a new one. */
export function mountHome(root, { ctx, signal, open }) {
	const ui = ctx.ui;
	const options = { signal };
	const lessons = []; // { id, title, expanded, topics, picked, error }
	const choice = { writer: null, facts: null, note: '', helpers: [] };
	let busy = false;

	const list = h('div', { class: 'le-list' });
	const tree = h('div', { class: 'le-tree' });
	const prerequisites = h('div', { class: 'le-hint' });
	const error = h('p', { class: 'le-error', role: 'alert' });
	const summary = h('p', { class: 'le-muted' });
	const models = h('div', { class: 'le-grid' });
	const note = h('div');
	const helpers = h('div', { class: 'le-checks' });
	const start = h('div');
	root.append(
		list,
		h('h1', {}, 'New refresher'),
		h('p', { class: 'le-muted' }, 'Pick topics from your lessons. You approve an outline before anything long is written.'),
		h('h2', {}, 'Topics'), tree, prerequisites,
		h('h2', {}, 'Note for the writer'), note,
		h('h2', {}, 'Models'), models,
		h('h2', {}, 'Helper agents'), helpers,
		h('div', { class: 'le-footer' }, start, summary), error,
	);

	const treeHandle = ui.mountTree(tree, { label: 'Lessons and their topics', header: 'Lesson', columns: [{ key: 'state', header: 'Progress', width: 130, align: 'right' }], rows: [] }, options);
	const startHandle = ui.mountButton(start, { label: 'Make the outline', onClick: () => create(), disabled: true }, options);
	const noteHandle = ui.mountTextarea(note, {
		label: 'Note for the writer', value: '', rows: 3, placeholder: 'Optional. For example: skip the Vivado screens, spend longer on write ordering.',
		onChange: value => { choice.note = value; noteHandle.update({ value }); },
	}, options);

	const pickedCount = () => lessons.reduce((sum, lesson) => sum + lesson.picked.size, 0);
	const pickable = lesson => (lesson.topics ?? []).filter(topic => topic.status !== 'not reached');

	function render() {
		treeHandle.update({
			rows: lessons.map(lesson => {
				const all = pickable(lesson);
				const taught = all.filter(topic => topic.status === 'taught');
				const picked = lesson.picked.size;
				return {
					key: lesson.id, content: lesson.title,
					cells: { state: lesson.error ?? (picked ? `${picked} picked` : lesson.topics ? `${taught.length} of ${lesson.topics.length} taught` : '') },
					selection: {
						label: `All taught topics in ${lesson.title}`, checked: picked > 0 && taught.every(topic => lesson.picked.has(topic.id)),
						indeterminate: picked > 0 && !taught.every(topic => lesson.picked.has(topic.id)),
						onChange: async checked => { await load(lesson); lesson.picked = new Set(checked ? pickable(lesson).filter(topic => topic.status === 'taught').map(topic => topic.id) : []); lesson.expanded ||= checked; render(); },
					},
					disclosure: { label: `Topics in ${lesson.title}`, expanded: lesson.expanded, onChange: async expanded => { lesson.expanded = expanded; render(); await load(lesson); render(); } },
					children: (lesson.topics ?? []).map(topic => ({
						key: `${lesson.id}/${topic.id}`, content: topic.title, cells: { state: STATUS[topic.status] },
						selection: {
							label: topic.title, checked: lesson.picked.has(topic.id), disabled: topic.status === 'not reached',
							onChange: checked => { if (checked) lesson.picked.add(topic.id); else lesson.picked.delete(topic.id); render(); },
						},
					})),
				};
			}),
		});
		renderPrerequisites();
		const count = pickedCount();
		const before = count + 1 + (choice.helpers.some(helper => helper.ticked) ? 1 : 0);
		summary.textContent = !count ? 'Nothing picked yet.'
			: `${plural(count, 'topic')} picked. The outline takes up to ${plural(before, 'model call')}. Each chapter after that takes 2 to 4.`;
		startHandle.update({ disabled: busy || !count || !choice.writer || !choice.facts, label: busy ? 'Starting…' : 'Make the outline' });
	}

	function renderPrerequisites() {
		prerequisites.replaceChildren();
		for (const lesson of lessons) {
			const missing = missingPrerequisites(lesson.topics ?? [], lesson.picked);
			if (!missing.length) continue;
			const reached = missing.filter(topic => topic.status !== 'not reached');
			prerequisites.append(h('p', {}, `Your picks build on ${named(missing.map(topic => topic.title))}. The refresher will recap ${missing.length === 1 ? 'it' : 'them'} in a sentence or two. `,
				reached.length > 0 && h('button', { type: 'button', class: 'le-link', onclick: () => { for (const topic of reached) lesson.picked.add(topic.id); render(); } }, reached.length === 1 ? 'Add it in full' : 'Add them in full')));
		}
	}

	async function load(lesson) {
		if (lesson.topics) return;
		try { lesson.topics = await ctx.call('topics', { sessionId: lesson.id }); lesson.error = undefined; }
		catch { lesson.error = 'Could not be read'; }
	}

	function mountModel(title, hint, key) {
		const picker = h('div', { class: 'le-model' });
		const thinking = h('div', { class: 'le-model' });
		models.append(h('div', {}, h('div', { class: 'le-label' }, title), h('div', { class: 'le-muted' }, hint)), h('div', { class: 'le-row' }, picker, thinking));
		const modelOf = () => (choice[key] ? { provider: choice[key].provider, id: choice[key].id } : undefined);
		const sync = () => { modelHandle.update({ value: modelOf() }); thinkingHandle.update({ model: modelOf(), value: choice[key]?.thinkingLevel }); render(); };
		const modelHandle = ui.mountModelPicker(picker, { value: modelOf(), onChange: value => { choice[key] = { provider: value.provider, id: value.id }; sync(); } }, options);
		const thinkingHandle = ui.mountThinkingPicker(thinking, { model: modelOf(), value: choice[key]?.thinkingLevel, onChange: value => { choice[key] = { ...choice[key], thinkingLevel: value }; sync(); } }, options);
	}

	function mountHelpers(available) {
		if (!choice.helpers.length) {
			helpers.append(h('p', { class: 'le-muted' }, available ? 'None of your other plugins adds an agent this can ask. The refresher will use the lesson alone.' : 'This version of LearnHarness doesn\'t show other plugins\' agents. The refresher will use the lesson alone.'));
			return;
		}
		helpers.append(h('p', { class: 'le-muted' }, 'Agents from your other plugins that can check the lesson\'s facts about your own systems. They are told to look things up only. At most 20 questions per refresher.'));
		for (const helper of choice.helpers) {
			const place = h('span');
			helpers.append(h('label', { class: 'le-check', title: helper.description }, place, helper.label));
			const handle = ui.mountCheckbox(place, { label: helper.label, checked: helper.ticked, onChange: checked => { helper.ticked = checked; handle.update({ checked }); render(); } }, options);
		}
	}

	const create = guarded(error, async () => {
		if (busy) return;
		busy = true; render();
		try {
			const { id } = await ctx.call('create', {
				selection: lessons.filter(lesson => lesson.picked.size).map(lesson => ({ sessionId: lesson.id, topicIds: [...lesson.picked] })),
				note: choice.note, writer: choice.writer, facts: choice.facts, helpers: choice.helpers.filter(helper => helper.ticked).map(helper => helper.name),
			});
			if (!signal.aborted) open(id);
		} finally { busy = false; if (!signal.aborted) render(); }
	});

	const STATES = { working: 'Working', stopped: 'Paused', outline: 'Outline ready', writing: 'Being written', done: 'Finished' };
	async function renderList() {
		const all = await ctx.call('exports');
		if (signal.aborted) return;
		list.replaceChildren();
		if (!all.length) return;
		list.append(h('h1', {}, 'Your refreshers'), ...all.map(each => h('button', { type: 'button', class: 'le-item', onclick: () => open(each.id) },
			h('span', {}, each.title), h('span', { class: 'le-muted' }, `${plural(each.topics, 'topic')} · ${STATES[each.state]}`))));
	}
	const off = ctx.onNotification(event => { if (event.topic === 'changed') void guarded(error, renderList)(); });
	signal.addEventListener('abort', off, { once: true });

	void guarded(error, async () => {
		const [setup, found] = await Promise.all([ctx.call('setup'), ctx.call('lessons'), renderList()]);
		if (signal.aborted) return;
		Object.assign(choice, { writer: setup.writer, facts: setup.facts, helpers: setup.helpers });
		lessons.push(...found.map(lesson => ({ ...lesson, expanded: found.length === 1, picked: new Set() })));
		if (!found.length) tree.prepend(h('p', { class: 'le-muted' }, 'No lessons yet. A lesson shows up here once its teacher has asked you a first question.'));
		mountModel('Writing', 'Plans, writes and checks. Use your best model.', 'writer');
		mountModel('Reading the lesson', 'Lists the facts in each topic. A cheaper model is fine.', 'facts');
		mountHelpers(setup.helpersAvailable);
		render();
		await Promise.all(lessons.map(load));
		if (!signal.aborted) render();
	})();
}
