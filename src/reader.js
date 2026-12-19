import { h, guarded, named, plural, scope } from './dom.js';
import { createDeckView } from './deck-view.js';

const CERTAINTY = { established: 'Established', inferred: 'Inferred', unverified: 'Not verified' };

/** One export: its progress, then its outline until approved, then its chapters or slides. */
export function mountExport(root, { ctx, signal, id, home }) {
	const ui = ctx.ui;
	const header = h('div');
	const status = h('div', { class: 'le-status' });
	const error = h('p', { class: 'le-error', role: 'alert' });
	const body = h('div');
	root.append(h('button', { type: 'button', class: 'le-link', onclick: home }, '← All exports'), header, status, error, body);
	const act = (operation, input = {}) => guarded(error, async () => { await ctx.call(operation, { id, ...input }); await refresh(); });

	// Parts are redrawn only when what they show has changed, so typing and reading position survive updates.
	const parts = new Map();
	function part(container, key, value, draw) {
		const version = JSON.stringify(value);
		const old = parts.get(key);
		if (old?.version === version) return;
		old?.scope.end();
		const own = scope(signal);
		parts.set(key, { version, scope: own });
		container.replaceChildren();
		draw(container, own.signal);
	}

	let asked = 0;
	async function refresh() {
		const turn = (asked += 1);
		const view = await ctx.call('export', { id });
		if (signal.aborted || turn !== asked) return; // a newer answer is on its way
		part(header, 'header', view.title, place => place.append(h('h1', {}, view.title)));
		part(status, 'status', [view.state, view.activity, view.error, view.notice, view.canDismiss], (place, live) => drawStatus(place, live, view));
		const approved = view.plan?.approved;
		if (body.dataset.mode !== (approved ? 'read' : 'outline')) { for (const key of [...parts.keys()]) if (!['header', 'status'].includes(key)) { parts.get(key).scope.end(); parts.delete(key); } body.replaceChildren(); body.dataset.mode = approved ? 'read' : 'outline'; }
		if (approved) (view.kind === 'deck' ? deck.drawSlides : drawChapters)(view);
		else part(body, 'outline', [view.plan, view.state === 'working', view.replaced], (place, live) => { if (view.plan) (view.kind === 'deck' ? deck.drawOutline : drawOutline)(place, live, view); });
	}

	function button(place, live, label, onClick, props = {}) {
		const slot = h('span');
		place.append(slot);
		return ui.mountButton(slot, { label, onClick, size: 'sm', variant: 'outline', ...props }, { signal: live });
	}

	function drawStatus(place, live, view) {
		if (view.state === 'working') {
			place.append(h('span', { class: 'le-pulse', 'aria-hidden': true }), h('span', { role: 'status' }, `${view.activity || 'Working'}…`));
			button(place, live, 'Stop', act('stop'));
		} else if (view.state === 'stopped') {
			place.append(h('span', {}, view.error ? `It stopped: ${view.error}` : 'Paused. Finished steps are saved.'));
			button(place, live, 'Continue', act('resume'), { variant: 'default' });
			if (view.canDismiss) button(place, live, 'Keep it as it was', act('dismiss'));
		}
		if (view.notice) place.append(h('p', { class: 'le-muted' }, view.notice));
	}

	function field(place, live, label, rows, placeholder, action, onSend) {
		let value = '';
		const box = h('div');
		place.append(box);
		const text = ui.mountTextarea(box, { label, value, rows, placeholder, onChange: next => { value = next; text.update({ value }); send.update({ disabled: !value.trim() }); } }, { signal: live });
		const row = h('div', { class: 'le-row le-ask' });
		place.append(row);
		const send = button(row, live, action, () => onSend(value.trim())(), { disabled: true });
	}

	/** Facts a helper agent found to be different now. */
	function drawReplaced(place, view) {
		if (!view.replaced.length) return;
		place.append(h('h2', {}, 'What changed since the lesson'), h('ul', {}, ...view.replaced.map(each => h('li', {}, `${each.now} `, h('span', { class: 'le-muted' }, `The lesson said: ${each.was} (${each.helper}, ${new Date(each.at).toLocaleDateString()})`)))));
	}

	/** What is left to write, as one step or all of it. */
	function drawWrite(place, live, view, index, name) {
		const box = place.appendChild(h('div', { class: 'le-row' }));
		button(box, live, `Write ${name}`, act('write', { index }), { variant: 'default', size: 'default' });
		if (view.chapters.length - index > 1) button(box, live, 'Write everything that\'s left', act('write', { index, rest: true }), { size: 'default' });
	}

	function drawOutline(place, live, view) {
		const { plan, topics, state } = view;
		const working = state === 'working';
		const titleOf = key => topics.find(topic => topic.id === key)?.title ?? key;
		place = place.appendChild(h('div', { class: 'le-outline-view' }));
		let title = plan.title;
		let chapters = plan.chapters.map((chapter, from) => ({ ...chapter, from }));
		const rows = h('ol', { class: 'le-outline' });
		const titleBox = h('div');
		place.append(
			h('p', { class: 'le-lead' }, plan.angle),
			h('p', {}, h('strong', {}, 'Running example. '), plan.example),
			h('p', { class: 'le-muted' }, h('strong', {}, 'Another angle: '), plan.otherAngle),
			h('h2', {}, 'Title'), titleBox, h('h2', {}, 'Chapters'), rows,
		);
		const titleHandle = ui.mountInput(titleBox, { label: 'Title', value: title, disabled: working, onChange: value => { title = value; titleHandle.update({ value }); } }, { signal: live });
		let rowScope;
		const drawRows = () => {
			rowScope?.end();
			rowScope = scope(live);
			rows.replaceChildren(...chapters.map((chapter, index) => {
				const name = h('div', { class: 'le-grow' });
				const moves = h('div', { class: 'le-row' });
				const handle = ui.mountInput(name, { label: `Title of chapter ${index + 1}`, value: chapter.title, disabled: working, onChange: value => { chapter.title = value; handle.update({ value }); } }, { signal: rowScope.signal });
				const move = by => { const [one] = chapters.splice(index, 1); chapters.splice(index + by, 0, one); drawRows(); };
				button(moves, rowScope.signal, 'Up', () => move(-1), { disabled: working || index === 0, variant: 'ghost' });
				button(moves, rowScope.signal, 'Down', () => move(1), { disabled: working || index === chapters.length - 1, variant: 'ghost' });
				button(moves, rowScope.signal, 'Remove', () => { chapters.splice(index, 1); drawRows(); }, { disabled: working || chapters.length === 1, variant: 'ghost' });
				return h('li', {}, h('div', { class: 'le-row' }, name, moves),
					h('p', { class: 'le-muted' }, chapter.topics.length ? `Covers ${named(chapter.topics.map(titleOf))}` : 'A quick tour of the whole path'),
					h('p', {}, `Opens with: ${chapter.opens}`), h('p', {}, `Explains: ${chapter.explains}`), chapter.figure && h('p', {}, `Figure: ${chapter.figure}`));
			}));
		};
		drawRows();
		drawReplaced(place, view);
		if (view.workplace.length) {
			place.append(h('h2', {}, 'Real names it may use'), h('ul', {}, ...view.workplace.map(each => h('li', {}, h('strong', {}, each.name), ` ${each.about}${each.ours ? '' : ' (not yours)'}`))));
		}
		if (working) return;
		const row = h('div', { class: 'le-footer' });
		place.append(row);
		button(row, live, 'Approve and write chapter 1', guarded(error, async () => { await ctx.call('approve', { id, title, chapters: chapters.map(chapter => ({ from: chapter.from, title: chapter.title })) }); await refresh(); }), { variant: 'default', size: 'default' });
		place.append(h('h2', {}, 'Or ask for a different outline'));
		field(place, live, 'What to change in the outline', 2, 'For example: use the other angle, and put banks in their own chapter.', 'Change the outline', request => act('changeOutline', { request }));
	}

	function drawChapters(view) {
		const busy = view.state === 'working';
		view.plan.chapters.forEach((spec, index) => {
			let place = body.querySelector(`[data-chapter="${index}"]`);
			if (!place) { place = h('section', { class: 'le-chapter', 'data-chapter': String(index) }, h('div'), h('div')); body.append(place); }
			const [content, tools] = place.children;
			const chapter = view.chapters[index];
			part(content, `content-${index}`, [spec.title, chapter.content, chapter.problems, chapter.fixed], (box, live) => {
				box.append(h('h2', {}, h('span', { class: 'le-number' }, `${index + 1}`), spec.title));
				if (chapter.content) drawChapter(box, live, view, chapter);
			});
			const ready = !chapter.content && view.chapters.slice(0, index).every(each => each.content);
			part(tools, `tools-${index}`, [busy, view.state, ready, !!chapter.content, chapter.hasPrevious], (box, live) => {
				if (chapter.content) {
					if (busy) return;
					const more = h('details', { class: 'le-change' }, h('summary', {}, 'Ask for a change'));
					box.append(more);
					field(more, live, `What to change in chapter ${index + 1}`, 2, 'For example: too slow at the start, or use a DMA example.', 'Change this chapter', request => act('change', { index, request }));
					if (chapter.hasPrevious) button(more.lastElementChild, live, 'Swap with the earlier version', act('swap', { index }), { variant: 'ghost' });
				} else if (ready && view.state !== 'stopped') {
					if (!busy) drawWrite(box, live, view, index, `chapter ${index + 1}`);
				} else if (!ready) box.append(h('p', { class: 'le-muted' }, 'Not written yet.'));
			});
		});
	}

	function drawChapter(place, live, view, { content, problems, fixed }) {
		const sources = [];
		const markdown = (box, text) => ui.mountMarkdown(box, { text }, { signal: live });
		const cite = ids => { if (!ids?.length) return null; const box = h('div', { class: 'le-sources', hidden: true }); sources.push(() => { box.hidden = !box.hidden; if (!box.childElementCount) drawFacts(box, view, ids, markdown); }); return box; };
		for (const block of content.blocks) {
			if (block.type === 'heading') { place.append(h('h3', {}, block.text)); continue; }
			if (block.type === 'text') { const box = h('div', { class: 'le-prose' }); place.append(box); markdown(box, block.text); }
			else place.append(drawFigure(block.figure, markdown));
			const facts = cite(block.facts);
			if (facts) place.append(facts);
		}
		const card = h('aside', { class: 'le-card', 'aria-label': 'Concept card' });
		for (const [name, text] of [['Idea', content.card.idea], ['Rule', content.card.rule], ['When', content.card.when]]) { const box = h('div'); card.append(h('div', { class: 'le-label' }, name), box); markdown(box, text); }
		const ask = h('div');
		const answer = h('div');
		markdown(ask, content.question.ask);
		markdown(answer, content.question.answer);
		place.append(card, h('div', { class: 'le-question' }, h('div', { class: 'le-label' }, 'Try it'), ask, h('details', {}, h('summary', {}, 'Answer'), answer)));

		const cited = new Set([...content.blocks.flatMap(block => block.facts ?? []), ...content.card.facts, ...content.question.facts]);
		const doubts = [...cited].map(key => view.facts[key]).filter(fact => fact?.certainty === 'unverified');
		if (doubts.length) place.append(h('div', { class: 'le-note-box' }, h('div', { class: 'le-label' }, 'Still to verify'), h('ul', {}, ...doubts.map(fact => h('li', {}, fact.claim, fact.check && h('span', { class: 'le-muted' }, ` ${fact.check}`))))));
		if (problems.length) place.append(h('div', { class: 'le-note-box' }, h('div', { class: 'le-label' }, `The checks still disagree with ${plural(problems.length, 'point')}`), h('ul', {}, ...problems.map(each => h('li', {}, `“${each.quote}” `, h('span', { class: 'le-muted' }, each.problem))))));
		if (content.gaps.length) place.append(h('details', { class: 'le-change' }, h('summary', {}, `What the lesson doesn't settle (${content.gaps.length})`), h('ul', {}, ...content.gaps.map(gap => h('li', {}, gap)))));
		const toggle = h('button', { type: 'button', class: 'le-link', 'aria-expanded': 'false', onclick: () => { for (const flip of sources) flip(); const shown = toggle.getAttribute('aria-expanded') !== 'true'; toggle.setAttribute('aria-expanded', String(shown)); toggle.textContent = shown ? 'Hide sources' : 'Show sources'; } }, 'Show sources');
		place.append(h('p', { class: 'le-muted' }, fixed && !problems.length ? `The checks found ${plural(fixed, 'problem')} in the first draft and the writer fixed ${fixed === 1 ? 'it' : 'them'}. ` : '', sources.length > 0 && toggle));
	}

	function drawFigure(figure, markdown) {
		const picture = h('div', { class: 'le-picture' });
		if (figure.svg) picture.innerHTML = figure.svg; // built by figures.cjs, which escapes every label
		else markdown(picture, `\`\`\`mermaid\n${figure.mermaid}\n\`\`\``);
		return h('figure', { class: 'le-figure' }, picture,
			figure.key?.length > 0 && h('div', { class: 'le-key' }, ...figure.key.map(each => h('span', {}, h('i', { class: `le-swatch le-swatch-${each.mark}` }), each.means))),
			h('figcaption', {}, figure.caption));
	}

	function drawFacts(box, view, ids, markdown) {
		for (const key of ids) {
			const fact = view.facts[key];
			if (!fact) continue;
			const origin = fact.helper ? `${fact.helper}, ${new Date(fact.at).toLocaleDateString()}` : fact.from ?? 'Recap';
			const details = h('details', {}, h('summary', {}, fact.claim, h('span', { class: `le-tag le-tag-${fact.certainty}` }, CERTAINTY[fact.certainty]), h('span', { class: 'le-muted' }, ` ${origin}`)));
			details.addEventListener('toggle', guarded(error, async () => {
				if (!details.open || details.children.length > 1) return;
				const found = fact.helper ? [{ kind: 'evidence', text: fact.evidence || 'It gave no evidence.' }] : await ctx.call('sources', { id, factId: key });
				for (const source of found.length ? found : [{ kind: 'source', text: 'This comes from the topic\'s summary on the plan map.' }]) {
					const text = h('div', { class: 'le-source' });
					details.append(h('blockquote', {}, h('div', { class: 'le-label' }, source.kind), text));
					markdown(text, source.text);
				}
			}));
			box.append(details);
		}
	}

	const deck = createDeckView({ ctx, id, signal, error, body, refresh, act, part, button, field, drawFacts, drawReplaced, drawWrite });
	const reload = guarded(error, refresh);
	const offs = [ctx.onNotification(event => { if (event.topic === 'changed' && event.data?.id === id) void reload(); }), ctx.onResync(() => void reload())];
	signal.addEventListener('abort', () => { for (const off of offs) off(); }, { once: true });
	void reload();
}
