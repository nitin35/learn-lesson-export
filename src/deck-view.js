import { h, guarded, named, plural, scope } from './dom.js';
import { firstPicture, mountSlide, pictureOf, simulatorFrame } from './slide-frame.js';

const SHOWS = { steps: 'A step-by-step figure', timeline: 'A timeline', flow: 'A diagram', chart: 'A chart', table: 'A table', code: 'Code', equation: 'An equation', simulator: 'A simulator' };
const KIND = { problem: 'Problem', concept: 'Concept', demonstration: 'Demonstration' };

/** The presentation's two screens. Everything passed in is shared with the refresher's screens. */
export function createDeckView({ ctx, id, signal, error, body, refresh, act, part, button, field, drawFacts, drawReplaced, drawWrite }) {
	const ui = ctx.ui;

	function drawOutline(place, live, view) {
		const { plan, topics, state, brief } = view;
		const working = state === 'working';
		const titleOf = key => topics.find(topic => topic.id === key)?.title ?? key;
		place = place.appendChild(h('div', { class: 'le-outline-view' }));
		let title = plan.title;
		let parts = plan.chapters.map((chapter, from) => ({ ...chapter, from, slides: chapter.slides.map((slide, at) => ({ ...slide, from: at })) }));
		const banned = new Set();
		const rows = h('ol', { class: 'le-outline' });
		const titleBox = h('div');
		const time = h('p', { class: 'le-muted' });
		place.append(
			h('p', { class: 'le-lead' }, plan.angle),
			h('p', {}, h('strong', {}, 'Running example. '), plan.example),
			h('p', { class: 'le-muted' }, h('strong', {}, 'Another angle: '), plan.otherAngle),
			h('h2', {}, 'Title'), titleBox, h('p', { class: 'le-muted' }, plan.subtitle), h('h2', {}, 'Slides'), time, rows,
		);
		const titleHandle = ui.mountInput(titleBox, { label: 'Title', value: title, disabled: working, onChange: value => { title = value; titleHandle.update({ value }); } }, { signal: live });
		let rowScope;
		const input = (box, label, value, onChange) => { const handle = ui.mountInput(box, { label, value, disabled: working, onChange: next => { onChange(next); handle.update({ value: next }); } }, { signal: rowScope.signal }); };
		// A part takes less time once some of its slides are gone. deck.cjs works it out the same way.
		const minutesOf = each => Math.max(1, Math.round((each.minutes * each.slides.length) / plan.chapters[each.from].slides.length));
		const drawRows = () => {
			rowScope?.end();
			rowScope = scope(live);
			const { signal: own } = rowScope;
			const count = parts.reduce((sum, each) => sum + each.slides.length, 0);
			const minutes = parts.reduce((sum, each) => sum + minutesOf(each), 0) + 2; // two for the first and last slide
			time.textContent = `${plural(count, 'slide')} in about ${minutes} minutes, with a first and a last slide. That leaves ${Math.max(0, brief.minutes - minutes)} of your ${brief.minutes} minutes for questions.`;
			rows.replaceChildren(...parts.map((each, index) => {
				const name = h('div', { class: 'le-grow' });
				const moves = h('div', { class: 'le-row' });
				input(name, `Title of part ${index + 1}`, each.title, value => { each.title = value; });
				const move = by => { const [one] = parts.splice(index, 1); parts.splice(index + by, 0, one); drawRows(); };
				button(moves, own, 'Up', () => move(-1), { disabled: working || index === 0, variant: 'ghost' });
				button(moves, own, 'Down', () => move(1), { disabled: working || index === parts.length - 1, variant: 'ghost' });
				button(moves, own, 'Remove', () => { parts.splice(index, 1); drawRows(); }, { disabled: working || parts.length === 1, variant: 'ghost' });
				return h('li', {}, h('div', { class: 'le-row' }, name, moves), h('p', { class: 'le-muted' }, `${minutesOf(each)} min. Covers ${named(each.topics.map(titleOf))}`),
					h('ul', { class: 'le-slides' }, ...each.slides.map((slide, at) => {
						const heading = h('div', { class: 'le-grow' });
						const drop = h('div');
						input(heading, `${KIND[slide.kind]} slide`, slide.title, value => { slide.title = value; });
						button(drop, own, 'Remove', () => { each.slides.splice(at, 1); drawRows(); }, { disabled: working || each.slides.length === 1, variant: 'ghost' });
						return h('li', {}, h('div', { class: 'le-row' }, h('span', { class: 'le-kind' }, KIND[slide.kind]), heading, drop), slide.visual !== 'none' && h('p', { class: 'le-muted' }, `${SHOWS[slide.visual]}: ${slide.shows}`));
					})));
			}));
		};
		drawRows();
		if (plan.later.length) place.append(h('h2', {}, 'Left for another talk'), h('p', {}, `Everything you picked doesn't fit in ${brief.minutes} minutes. This is how it could be split:`), h('ul', {}, ...plan.later.map(each => h('li', {}, `${each.title}, about ${each.minutes} minutes. `, h('span', { class: 'le-muted' }, `Covers ${named(each.topics.map(titleOf))}`)))), h('p', { class: 'le-muted' }, 'Pick those topics again to make that talk. Their facts are saved, so that part is free.'));
		drawReplaced(place, view);
		if (plan.references.length) {
			place.append(h('h2', {}, 'Real names on the slides'), h('p', { class: 'le-muted' }, 'Untick any that shouldn\'t be shown, for example outside your team.'), ...plan.references.map(({ name, use }) => {
				const box = h('span');
				const handle = ui.mountCheckbox(box, { label: name, checked: true, disabled: working, onChange: checked => { if (checked) banned.delete(name); else banned.add(name); handle.update({ checked }); } }, { signal: live });
				return h('label', { class: 'le-check' }, box, h('span', {}, h('strong', {}, name), ` ${use}`));
			}));
		}
		if (working) return;
		const row = h('div', { class: 'le-footer' });
		place.append(row);
		button(row, live, 'Approve and write part 1', guarded(error, async () => {
			await ctx.call('approve', { id, title, banned: [...banned], chapters: parts.map(each => ({ from: each.from, title: each.title, slides: each.slides.map(slide => ({ from: slide.from, title: slide.title })) })) });
			await refresh();
		}), { variant: 'default', size: 'default' });
		place.append(h('h2', {}, 'Or ask for a different outline'));
		field(place, live, 'What to change in the outline', 2, 'For example: start with the address map, and use fewer tables.', 'Change the outline', request => act('changeOutline', { request }));
	}

	/** Puts the simulator's picture on its slide, and lets the presenter choose a better moment. */
	async function showSimulator(root, place, live) {
		const spot = root.querySelector('[data-sim]');
		if (!spot) return;
		const sim = spot.dataset.sim;
		const simulator = await ctx.call('simulator', { id, sim });
		if (live.aborted) return;
		const put = ({ png }) => { const image = h('img', { src: png, alt: simulator.title }); spot.querySelector('img,.le-sim-empty').replaceWith(image); };
		const keep = async view => { await ctx.call('saveView', { id, sim, view }); if (live.aborted) return; put(view); await refresh(); };
		const trouble = h('p', { class: 'le-error' });
		const stage = h('div');
		const details = h('details', { class: 'le-change' }, h('summary', {}, 'Choose the picture from the live simulator'), h('p', { class: 'le-muted' }, 'Run it and scroll to the drawing you want. In the saved deck, a click on the picture opens the simulator live.'), stage, trouble);
		place.append(details);
		details.addEventListener('toggle', () => {
			if (!details.open || stage.childElementCount) return;
			const running = simulatorFrame(simulator);
			running.ready.catch(() => {});
			const row = h('div', { class: 'le-row le-ask' });
			stage.append(running.frame, row);
			button(row, live, 'Use this view', guarded(trouble, async () => keep(await running.picture('view'))));
		});
		if (simulator.view) put(simulator.view);
		else await guarded(trouble, async () => keep(await firstPicture(simulator)))();
	}

	function drawSlide(place, live, view, slide) {
		const box = place.appendChild(h('article', { class: 'le-slide-block' }));
		const preview = box.appendChild(h('div'));
		const extra = box.appendChild(h('div'));
		void guarded(error, async () => { const root = await mountSlide(preview, { ctx, html: slide.html, signal: live }); if (root) await showSimulator(root, extra, live); })();
		const markdown = (spot, text) => ui.mountMarkdown(spot, { text }, { signal: live });
		const notes = h('dl', { class: 'le-notes' });
		for (const { title, text } of slide.notes) { const spot = h('dd'); notes.append(h('dt', {}, title), spot); markdown(spot, text); }
		box.append(notes);
		const tools = h('p', { class: 'le-muted' }, `Slide ${slide.number}, ${slide.minutes} min. `);
		box.append(tools);
		if (slide.facts.length) {
			const facts = h('div', { class: 'le-sources', hidden: true });
			const toggle = h('button', { type: 'button', class: 'le-link', 'aria-expanded': 'false', onclick: () => { facts.hidden = !facts.hidden; toggle.setAttribute('aria-expanded', String(!facts.hidden)); toggle.textContent = facts.hidden ? 'Show sources' : 'Hide sources'; if (!facts.childElementCount) drawFacts(facts, view, slide.facts, markdown); } }, 'Show sources');
			tools.append(toggle);
			box.append(facts);
		}
		return box;
	}

	function drawProblems(place, { problems, content }, nameOf) {
		if (problems.length) place.append(h('div', { class: 'le-note-box' }, h('div', { class: 'le-label' }, `The checks still disagree with ${plural(problems.length, 'point')}`), h('ul', {}, ...problems.map(each => h('li', {}, `${nameOf(each.block)}“${each.quote}” `, h('span', { class: 'le-muted' }, each.problem))))));
		if (content.gaps.length) place.append(h('details', { class: 'le-change' }, h('summary', {}, `What the lesson doesn't settle (${content.gaps.length})`), h('ul', {}, ...content.gaps.map(gap => h('li', {}, gap)))));
	}

	const save = file => async () => {
		// PowerPoint can't draw our equations, so they go into the file as pictures taken here.
		const pictures = {};
		if (file === 'powerpoint') for (const { number, html } of await ctx.call('equations', { id })) pictures[number] = await pictureOf(ctx, html);
		const { name, type, text, base64 } = await ctx.call('file', { id, file, pictures });
		const content = base64 === undefined ? text : Uint8Array.from(atob(base64), char => char.charCodeAt(0));
		const link = h('a', { href: URL.createObjectURL(new Blob([content], { type })), download: name });
		link.click();
		URL.revokeObjectURL(link.href);
	};

	function section(key) {
		let place = body.querySelector(`[data-chapter="${key}"]`);
		if (!place) { place = h('section', { class: 'le-chapter', 'data-chapter': key }, h('div'), h('div')); body.append(place); }
		return place.children;
	}

	/** The title slide, every part, then the closing slide with the FAQ, the checks to make and the files. */
	function drawSlides(view) {
		const busy = view.state === 'working';
		const { slides, faq, claims, references } = view.deck;
		const last = view.plan.chapters.length;
		const [opening] = section('title');
		part(opening, 'deck-title', slides[0], (place, live) => drawSlide(place, live, view, slides[0]));
		view.chapters.forEach((chapter, index) => {
			const ending = index === last;
			const [content, tools] = section(String(index));
			const name = ending ? 'the opening, closing and FAQ' : `part ${index + 1}`;
			const heading = ending ? 'Closing and questions' : view.plan.chapters[index].title;
			const mine = ending ? slides.filter(slide => slide.type === 'closing') : slides.filter(slide => slide.piece === index);
			part(content, `content-${index}`, [heading, mine, chapter.problems, chapter.content?.gaps, ending && faq], (place, live) => {
				place.append(h('h2', {}, !ending && h('span', { class: 'le-number' }, `${index + 1}`), heading));
				if (!chapter.content) return;
				for (const slide of mine) {
					const box = drawSlide(place, live, view, slide);
					if (ending) continue;
					const more = h('details', { class: 'le-change' }, h('summary', {}, 'Ask for a change to this slide'));
					box.append(more);
					field(more, live, `What to change on slide ${slide.number}`, 2, 'For example: use the real register name, or show this as a chart.', 'Change this slide', request => act('change', { index, request, slide: slide.position + 1 }));
				}
				if (ending) place.append(h('h3', {}, 'Questions you may get'), ...faq.map(each => {
					const answer = h('div');
					const deeper = h('div', { class: 'le-muted' });
					const facts = h('div', { class: 'le-sources' });
					const box = h('details', { class: 'le-faq' }, h('summary', {}, each.question), answer, deeper, facts);
					box.addEventListener('toggle', () => { if (box.open && !facts.childElementCount) drawFacts(facts, view, each.facts, (spot, text) => ui.mountMarkdown(spot, { text }, { signal: live })); });
					ui.mountMarkdown(answer, { text: each.answer }, { signal: live });
					ui.mountMarkdown(deeper, { text: `${each.open ? 'The lesson doesn\'t settle this.' : 'If they push further:'} ${each.deeper}` }, { signal: live });
					return box;
				}));
				drawProblems(place, chapter, block => (!block ? '' : ending ? (block === 1 ? 'Opening: ' : block === 2 ? 'Closing: ' : `Question ${block - 2}: `) : `Slide ${mine[block - 1]?.number ?? block}: `));
			});
			const ready = !chapter.content && view.chapters.slice(0, index).every(each => each.content);
			part(tools, `tools-${index}`, [busy, view.state, ready, !!chapter.content, chapter.hasPrevious], (place, live) => {
				if (chapter.content) {
					if (busy) return;
					const more = h('details', { class: 'le-change' }, h('summary', {}, ending ? 'Ask for a change to the opening, closing or FAQ' : 'Ask for a change to this whole part'));
					place.append(more);
					field(more, live, `What to change in ${name}`, 2, ending ? 'For example: add a question about cost.' : 'For example: one slide fewer, and start with the measurement.', ending ? 'Change it' : 'Change this part', request => act('change', { index, request }));
					if (chapter.hasPrevious) button(more.lastElementChild, live, 'Swap with the earlier version', act('swap', { index }), { variant: 'ghost' });
				} else if (ready && view.state !== 'stopped') { if (!busy) drawWrite(place, live, view, index, name); }
				else if (!ready) place.append(h('p', { class: 'le-muted' }, 'Not written yet.'));
			});
		});
		const [files] = section('files');
		const missing = view.chapters.filter(chapter => !chapter.content).length;
		part(files, 'files', [slides.length > 1, missing, claims, references, slides.map(slide => slide.minutes)], (place, live) => {
			if (slides.length < 2) return;
			const total = Math.round(slides.reduce((sum, slide) => sum + slide.minutes, 0) * 10) / 10;
			place.append(h('h2', {}, 'Before you present'));
			place.append(h('p', {}, missing ? `The slides so far take ${total} minutes.` : `The slides take ${total} of your ${view.brief.minutes} minutes, which leaves ${Math.max(0, view.brief.minutes - total)} for questions.`));
			if (claims.length) place.append(h('p', {}, 'Still unverified. Check each one or drop it:'), h('ul', {}, ...claims.map(each => h('li', {}, `${each.claim} `, h('span', { class: 'le-muted' }, `${each.check} (${each.where.join(', ')})`)))));
			if (references.length) place.append(h('p', {}, 'Real names in the talk. Make sure they are still right:'), h('ul', {}, ...references.map(each => h('li', {}, h('strong', {}, each.name), ' ', h('span', { class: 'le-muted' }, `${each.checked ? `checked by ${each.checked.by} on ${new Date(each.checked.at).toLocaleDateString()}` : 'not checked'} (${each.where.join(', ')})`)))));
			const files = [
				['deck', 'Save as HTML', 'default', 'One file that works without a network. Simulators run live. Open it in a browser and press S for your presenter window.'],
				['powerpoint', 'Save as PowerPoint', 'outline', 'Text, tables, charts and diagrams can be edited. Equations and simulators are pictures. The questions are hidden slides at the end.'],
				['pack', 'Save the presenter pack', 'outline', 'The run sheet, all notes, the questions and the list above, to print or keep beside you.'],
				['pack-markdown', 'Presenter pack as Markdown', 'ghost'],
			];
			place.append(h('h2', {}, 'Save'), ...(missing ? [h('p', { class: 'le-muted' }, 'You can save now, but the files will hold only what is written so far.')] : []), h('ul', { class: 'le-files' }, ...files.map(([file, label, variant, about]) => {
				const spot = h('div');
				button(spot, live, label, guarded(error, save(file)), { variant, size: 'default' });
				return h('li', {}, spot, about && h('p', { class: 'le-muted' }, about));
			})));
		});
	}

	return { drawOutline, drawSlides };
}
