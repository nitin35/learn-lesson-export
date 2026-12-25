'use strict';
// Turns a finished presentation into files. The models supply content; all layout is decided here.
const { drawVisual, inline, escape } = require('./visuals.cjs');
const { sequence, noteParts, faqOf, checklist, sourceTitles } = require('./deck.cjs');

const day = iso => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
const clock = minutes => `${Math.floor(minutes)}:${String(Math.round((minutes % 1) * 60)).padStart(2, '0')}`;
const paragraphs = text => text.split(/\n\s*\n/).map(each => `<p>${inline(each)}</p>`).join('');
const bullets = list => (list.length ? `<ul>${list.map(each => `<li>${inline(each)}</li>`).join('')}</ul>` : '');

/** One slide's markup. sims: id -> { title, view }. total: slides in the whole deck. */
function slideHtml(slide, { sims, total, deck }) {
	const foot = `<div class="le-foot"><span>${escape(slide.part ?? (slide.type === 'title' ? '' : deck))}</span><span class="le-cells">${Array.from({ length: total }, (_, index) => `<i${index + 1 < slide.number ? ' class="le-done"' : index + 1 === slide.number ? ' class="le-now"' : ''}></i>`).join('')}<b>${slide.number}</b></span></div>`;
	if (slide.type === 'title') return `<div class="le-slide le-title"><div class="le-opening"><h1>${inline(slide.title)}</h1><p>${inline(slide.subtitle)}</p></div>${foot}</div>`;
	if (slide.type === 'closing') return `<div class="le-slide le-closing"><h2>${inline(slide.title)}</h2><div class="le-content le-words">${bullets(slide.points)}</div>${foot}</div>`;
	const heading = `<h2>${inline(slide.title)}</h2>`;
	if (!slide.visual) return `<div class="le-slide le-${slide.kind}">${heading}<div class="le-content le-words">${bullets(slide.bullets)}</div>${foot}</div>`;
	const { wide, html } = drawVisual(slide.visual, { alone: !slide.bullets.length, sims });
	return `<div class="le-slide le-${slide.kind}">${heading}<div class="le-content ${wide ? 'le-wide' : 'le-side'}"><div class="le-visual" role="group" aria-label="${escape(slide.visual.caption)}">${html}</div>${bullets(slide.bullets)}</div>${foot}</div>`;
}

const simsOf = (record, views) => Object.fromEntries(record.media.simulators.map(each => [each.id, { title: each.title, view: views[each.id] }]));
const slidesOf = (record, views) => { const list = sequence(record); const shared = { sims: simsOf(record, views), total: list.length, deck: record.plan.title }; return list.map(slide => ({ ...slide, html: slideHtml(slide, shared) })); };
const usesMaths = slides => slides.some(slide => slide.visual?.kind === 'equation');

/** Slide links into the simulator, which runs in a locked-down frame and can't reach the page around it. */
const withBridge = (html, bridge) => { const script = `<script>${bridge.replace(/<\/script/gi, '<\\/script')}</script>`; return /<\/body>/i.test(html) ? html.replace(/<\/body>/i, () => `${script}</body>`) : html + script; };
const json = value => JSON.stringify(value).replace(/</g, '\\u003c'); // so that no text can end the script element
const script = code => `<script>${code.replace(/<\/script/gi, '<\\/script')}</script>`;
const fontFaces = fonts => fonts.map(({ family, weight, style, data }) => `@font-face{font-family:"${family}";font-weight:${weight};font-style:${style};src:url(data:font/woff2;base64,${data}) format("woff2")}`).join('');
const page = ({ title, css, body, attributes = '' }) => `<!doctype html>\n<html lang="en"${attributes}><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(title)}</title><style>${css}</style></head><body>${body}</body></html>\n`;

const notesHtml = slide => `${noteParts(slide.notes).map(each => `<h4>${each.title}</h4>${paragraphs(each.text)}`).join('')}<h4>Time</h4><p>${slide.minutes} min</p>`;

/** The whole deck in one file that needs no network. */
function deckFile(record, views, assets) {
	const slides = slidesOf(record, views);
	const used = new Set(slides.map(slide => slide.visual?.sim).filter(Boolean));
	const sims = Object.fromEntries(record.media.simulators.filter(each => used.has(each.id)).map(each => [each.id, { title: each.title, html: withBridge(each.html, assets.bridge) }]));
	const css = [fontFaces(assets.fonts), assets.revealCss, usesMaths(slides) ? fontFaces(assets.katexFonts) + assets.katexCss : '', assets.deckCss, assets.pageCss].join('\n');
	const body = `<div class="reveal"><div class="slides">${slides.map(slide => `<section data-timing="${Math.round(slide.minutes * 60)}">${slide.html}<aside class="notes">${notesHtml(slide)}</aside></section>`).join('\n')}</div></div>
<script type="application/json" id="le-sims">${json(sims)}</script>${script(assets.revealJs)}${script(assets.notesJs)}${script(assets.pageJs)}`;
	return page({ title: record.plan.title, css, body });
}

/** How to present from each of the two files. first: the number of the first question's slide in the PowerPoint file. */
const howto = ({ hasSims, first, questions }) => [
	{ title: 'From the HTML file', steps: [
		'Open the file in Chrome, Edge, Safari or Firefox. It needs no network.',
		'Press S for the presenter window, which shows your notes, the next slide and a timer. Allow pop-ups if the browser asks.',
		'Put the first window on the projector and press F for full screen. Keep the presenter window on your own screen.',
		'Move with the arrow keys or a clicker. Press Esc for an overview of all slides.',
		...(hasSims ? ['Click a simulator on a slide to open it live. Do this in the window the audience sees, because the presenter window runs its own separate copy. Press Esc to go back.'] : []),
	] },
	{ title: 'From the PowerPoint file', steps: [
		'Open the Slide Show tab and choose From Beginning. Presenter View shows your notes, the next slide and a timer on your own screen.',
		...(questions ? [`Each question below has a hidden slide after the last one, and the show skips it. Question 1 is slide ${first}. To show a hidden slide, type its number and press Enter.`] : []),
		...(hasSims ? ['A simulator is a still picture in this file. To run it live, keep the HTML file open in a browser as well.'] : []),
	] },
];

/** Everything the presenter needs on paper or a second screen, as data for both formats. */
function pack(record, views) {
	const slides = slidesOf(record, views);
	let at = 0;
	const run = slides.map(slide => { const row = { number: slide.number, title: slide.title, kind: slide.type === 'slide' ? slide.kind : slide.type, start: clock(at), minutes: slide.minutes }; at += slide.minutes; return row; });
	const hasSims = slides.some(slide => slide.visual?.kind === 'simulator');
	const { claims, references } = checklist(record);
	return { title: record.plan.title, subtitle: record.plan.subtitle, brief: record.brief, total: at, slides, run, faq: faqOf(record).map(each => ({ ...each, from: sourceTitles(record, each.facts) })), claims, references, later: record.plan.later, howto: howto({ hasSims, first: slides.length + 1, questions: faqOf(record).length }) };
}
const tidy = minutes => Math.round(minutes * 10) / 10;
const reserve = ({ total, brief }) => `The slides take ${tidy(total)} of your ${brief.minutes} minutes, which leaves ${tidy(Math.max(0, brief.minutes - total))} for questions.`;
const checkedText = ({ checked, ours }) => (checked ? `Checked by ${checked.by} on ${day(checked.at)}.` : `Not checked since the lesson.${ours ? '' : ' It is not your team\'s own, so yours may be set differently.'}`);

function packHtml(record, views, assets) {
	const all = pack(record, views);
	const css = [fontFaces(assets.fonts), usesMaths(all.slides) ? fontFaces(assets.katexFonts) + assets.katexCss : '', assets.deckCss, assets.packCss].join('\n');
	const body = `<h1>${inline(all.title)}</h1><p class="dim">${inline(all.subtitle)}</p>
<h2>Before you present</h2>${all.claims.length ? `<p>These points are still unverified. Check each one or drop it.</p><ul class="check">${all.claims.map(each => `<li>${inline(each.claim)} ${inline(each.check)} <span class="where">${each.where.join(', ')}</span></li>`).join('')}</ul>` : '<p>Nothing in this talk rests on an unverified fact.</p>'}
${all.references.length ? `<p>These real names appear. Make sure they are still right, and leave out any that shouldn't go outside your team.</p><ul class="check">${all.references.map(each => `<li><code>${escape(each.name)}</code> ${escape(checkedText(each))} <span class="where">${each.where.join(', ')}</span></li>`).join('')}</ul>` : ''}
<h2>Run sheet</h2><p>${reserve(all)}</p><table class="run"><thead><tr><th class="n">Slide</th><th>Title</th><th>Kind</th><th class="n">Starts at</th><th class="n">Minutes</th></tr></thead><tbody>${all.run.map(row => `<tr><td class="n">${row.number}</td><td>${inline(row.title)}</td><td>${row.kind}</td><td class="n">${row.start}</td><td class="n">${row.minutes}</td></tr>`).join('')}</tbody></table>
<h2>Running the deck</h2>${all.howto.map(({ title, steps }) => `<h3>${title}</h3><ul>${steps.map(each => `<li>${each}</li>`).join('')}</ul>`).join('')}
<h2>Notes</h2>${all.slides.map(slide => `<section class="page"><div class="thumb">${slide.html}</div><div><h3>${slide.number}. ${inline(slide.title)}</h3><dl class="notes">${noteParts(slide.notes).map(each => `<dt>${each.title}</dt><dd>${paragraphs(each.text)}</dd>`).join('')}<dt>Time</dt><dd>${slide.minutes} min</dd></dl></div></section>`).join('')}
${all.faq.length ? `<h2>Questions you may get</h2>${all.faq.map((each, index) => `<section class="faq"><h3>${index + 1}. ${inline(each.question)}</h3>${paragraphs(each.answer)}<p class="dim">${each.open ? 'The material doesn\'t settle this. ' : 'If they push further: '}${inline(each.deeper)}</p>${each.from ? `<p class="where">From: ${escape(each.from)}</p>` : ''}</section>`).join('')}` : ''}
${all.later.length ? `<h2>Left for another talk</h2><ul>${all.later.map(each => `<li>${inline(each.title)}, about ${each.minutes} minutes</li>`).join('')}</ul>` : ''}`;
	return page({ title: `${all.title}: presenter pack`, css, body });
}

/** What a visual shows, for a format that can't draw it. */
function visualMarkdown(visual) {
	if (visual.kind === 'code') return `\`\`\`\n${visual.text}\n\`\`\``;
	if (visual.kind === 'table') return [visual.columns, visual.columns.map(() => '---'), ...visual.cells].map(row => `| ${row.map(cell => cell.replace(/\|/g, '\\|')).join(' | ')} |`).join('\n');
	if (visual.kind === 'equation') return `$$${visual.tex}$$`;
	return `*On the slide: ${visual.caption}*`;
}

function packMarkdown(record) {
	const all = pack(record, {});
	const cell = value => value.replace(/\|/g, '\\|');
	return [
		`# ${all.title}`, all.subtitle,
		'## Before you present', all.claims.length ? `These points are still unverified. Check each one or drop it.\n\n${all.claims.map(each => `- [ ] ${each.claim} ${each.check} (${each.where.join(', ')})`).join('\n')}` : 'Nothing in this talk rests on an unverified fact.',
		all.references.length ? `These real names appear. Make sure they are still right, and leave out any that shouldn't go outside your team.\n\n${all.references.map(each => `- [ ] \`${each.name}\`. ${checkedText(each)} (${each.where.join(', ')})`).join('\n')}` : '',
		'## Run sheet', reserve(all), `| Slide | Title | Kind | Starts at | Minutes |\n| ---: | --- | --- | ---: | ---: |\n${all.run.map(row => `| ${row.number} | ${cell(row.title)} | ${row.kind} | ${row.start} | ${row.minutes} |`).join('\n')}`,
		'## Running the deck', ...all.howto.map(({ title, steps }) => `### ${title}\n\n${steps.map(each => `- ${each}`).join('\n')}`),
		'## Notes', ...all.slides.flatMap(slide => [`### ${slide.number}. ${slide.title}`, slide.visual ? visualMarkdown(slide.visual) : '', (slide.bullets ?? slide.points ?? []).map(each => `- ${each}`).join('\n'), ...noteParts(slide.notes).map(each => `**${each.title}.** ${each.text}`), `**Time.** ${slide.minutes} min`]),
		all.faq.length ? '## Questions you may get' : '', ...all.faq.flatMap((each, index) => [`### ${index + 1}. ${each.question}`, each.answer, `${each.open ? 'The material doesn\'t settle this.' : 'If they push further:'} ${each.deeper}`, each.from ? `*From: ${each.from}*` : '']),
		all.later.length ? `## Left for another talk\n\n${all.later.map(each => `- ${each.title}, about ${each.minutes} minutes`).join('\n')}` : '',
	].filter(Boolean).join('\n\n') + '\n';
}

const fileName = title => title.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'presentation';

module.exports = { slidesOf, deckFile, packHtml, packMarkdown, withBridge, fileName };
