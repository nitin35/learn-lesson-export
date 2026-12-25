'use strict';
// The same presentation as an editable PowerPoint file. PptxGenJS packs the file: its parts, the notes
// pages, pictures and the charts' workbooks. What is on the slides is written here, because the library
// can't bind text to a layout, group shapes, or mix fonts in one paragraph without breaking it.
const JSZip = require('jszip');
const PptxGenJS = require('pptxgenjs');
const figures = require('./figures.cjs');
const visuals = require('./visuals.cjs');
const { sequence, noteParts, faqOf, sourceTitles } = require('./deck.cjs');
const { canvas, paragraph, onMark, markFill } = require('./shapes.cjs');
const { chartFor } = require('./charts.cjs');
const { plainText, widthOf, lineCount, textHeight, fitSize, pt, MONO, LEADING } = require('./type.cjs');
const { LAYOUTS, MARGIN, WIDTH, BOTTOM, TITLE, TREE, MAPPING, layoutXml, blankXml, masterXml, themeXml } = require('./layouts.cjs');

const UNIT = 1.8; // slide pixels in one unit of a drawing, as in the HTML deck
const LABEL = 12.5; // a label's size in a drawing's units
const GAP = 28; // between the visual and what is next to it
const inch = pixels => pixels / 96;
const sum = list => list.reduce((total, each) => total + each, 0);

const KEY = { size: pt(15), square: 16, line: 30 };
/** What the marks mean, set in rows that fit the width. */
function keyRows(key, width) {
	const rows = [];
	for (const { mark, means } of key) {
		const w = KEY.square + 9 + widthOf(means, KEY.size) * 1.04;
		const row = rows.at(-1);
		if (row && row.used + 28 + w <= width) { row.entries.push({ mark, means, x: row.used + 28, w }); row.used += 28 + w; } else rows.push({ used: w, entries: [{ mark, means, x: 0, w }] });
	}
	return rows;
}

/** left: where the drawing starts. The key starts there too, unless it needs more room. */
function paintKey(draw, rows, room, left, y) {
	const x = Math.max(room.x, Math.min(left, room.x + room.w - Math.max(0, ...rows.map(row => row.used))));
	rows.forEach(({ entries }, row) => entries.forEach(({ mark, means, x: at, w }) => {
		const top = y + row * KEY.line;
		draw.box({ name: 'Key', x: x + at, y: top + (KEY.line - KEY.square) / 2, w: KEY.square, h: KEY.square, corner: 3, paint: markFill[mark], edge: markFill[mark] ? undefined : 'line' });
		draw.text({ name: 'Key', x: x + at + KEY.square + 9, y: top, w: w - KEY.square - 9, h: KEY.line, lines: [means], size: KEY.size, anchor: 'ctr', wrap: false });
	}));
}

/** The size at which the text is no wider than `room`. Drawings plan with average letters, and a name in capitals is wider. */
const narrowed = (text, size, room) => Math.min(size, (size * room) / (widthOf(text, size) * 1.04 || 1));

/** A label around the point it is anchored to, wide enough to select but never wrapped. */
function paintLabel(draw, { x, y, text, anchor, look }, usual, room = Infinity) {
	const size = narrowed(text, usual, room);
	const w = widthOf(text, size) * 1.04;
	draw.text({ name: 'Label', x: anchor === 'end' ? x - w : anchor === 'middle' ? x - w / 2 : x, y: y - size * 0.7, w, h: size * 1.4, lines: [text], size, tone: look === 'note' ? 'dim' : 'ink', align: anchor === 'end' ? 'r' : anchor === 'middle' ? 'ctr' : 'l', anchor: 'ctr', wrap: false });
}

/** Rows of cells or bars over time. */
function paintFigure(draw, visual, room) {
	const key = keyRows(visual.key ?? [], room.w);
	const space = room.h - (key.length ? key.length * KEY.line + 14 : 0);
	const draft = width => figures.drawing(visual, width, space / UNIT - (visual.kind === 'timeline' ? 36 : 4));
	// A wider drawing is never taller, so one that has to shrink can still use the whole width.
	const scale = Math.min(UNIT, space / draft(room.w / UNIT).height);
	const drawing = draft(room.w / scale);
	const left = room.x;
	const top = room.y + (space - drawing.height * scale) / 2;
	const size = LABEL * scale;
	draw.group('Figure', visual.caption, () => {
		for (const each of drawing.parts) {
			const [x, y] = [left + each.x * scale, top + each.y * scale];
			if (each.part === 'text') paintLabel(draw, { ...each, x, y }, size, each.anchor === 'end' ? x - left : each.anchor === 'middle' ? undefined : left + room.w - x);
			else if (each.part === 'rule') draw.line({ name: 'Axis', x1: left + each.x1 * scale, y1: top + each.y1 * scale, x2: left + each.x2 * scale, y2: top + each.y2 * scale });
			else draw.box({ name: 'Cell', x, y, w: each.w * scale, h: each.h * scale, corner: 3, paint: markFill[each.mark], edge: markFill[each.mark] ? undefined : 'line', lines: each.text === undefined ? [] : [each.text], size: each.text === undefined ? size : narrowed(each.text, size, each.w * scale - 4), tone: onMark[each.mark] });
		}
		paintKey(draw, key, room, left, top + drawing.height * scale + 14);
	});
}

const SIDES = { top: 0, left: 1, bottom: 2, right: 3 }; // PowerPoint's numbers for a box's connection points
const side = ({ x, y, width, height }, which) => ({ x: which === 'left' ? x - width / 2 : which === 'right' ? x + width / 2 : x, y: which === 'top' ? y - height / 2 : which === 'bottom' ? y + height / 2 : y });
/** The sides a straight arrow would join, if it can stay as close to the planned route as the eye can tell. */
function straight({ from, to, points }, nodes, edges) {
	if (points.length > 3 || edges.filter(each => [each.from, each.to].sort().join() === [from, to].sort().join()).length > 1) return null;
	const [a, b] = [from, to].map(id => nodes.find(each => each.id === id));
	const [leave, enter] = Math.abs(b.x - a.x) - (a.width + b.width) / 2 > Math.abs(b.y - a.y) - (a.height + b.height) / 2 ? (b.x > a.x ? ['right', 'left'] : ['left', 'right']) : b.y > a.y ? ['bottom', 'top'] : ['top', 'bottom'];
	const [start, end] = [side(a, leave), side(b, enter)];
	const bend = points[1];
	const along = Math.hypot(end.x - start.x, end.y - start.y);
	const off = Math.abs((end.x - start.x) * (start.y - bend.y) - (start.x - bend.x) * (end.y - start.y)) / along;
	return off <= 5 ? { start, end, leave, enter } : null;
}

/** Boxes and arrows. A straight arrow is attached to its boxes, so it follows when a box is moved. */
function paintFlow(draw, visual, room) {
	const key = visual.boxes.some(box => box.mark) ? keyRows(visual.key ?? [], room.w) : [];
	const space = room.h - (key.length ? key.length * KEY.line + 14 : 0);
	const { width, height, scale: chosen, nodes, edges } = visuals.flow(visual, { width: room.w / UNIT, height: space / UNIT });
	const scale = chosen * UNIT;
	const left = room.x + (room.w - width * scale) / 2;
	const top = room.y + (space - height * scale) / 2;
	const at = ({ x, y }) => ({ x: left + x * scale, y: top + y * scale });
	const size = LABEL * scale;
	draw.group('Diagram', visual.caption, () => {
		const ids = new Map(nodes.map(node => {
			const { x, y } = at({ x: node.x - node.width / 2, y: node.y - node.height / 2 });
			return [node.id, draw.box({ name: node.lines.join(' '), x, y, w: node.width * scale, h: node.height * scale, corner: 6, paint: markFill[node.mark] ?? 'ground', edge: markFill[node.mark] ? undefined : 'ink', edgeWidth: 2, lines: node.lines, size: Math.min(...node.lines.map(line => narrowed(line, size, (node.width - 8) * scale))), tone: node.mark ? onMark[node.mark] : 'ink' })];
		}));
		for (const edge of edges) {
			const direct = straight(edge, nodes, edges);
			if (direct) {
				const [start, end] = [at(direct.start), at(direct.end)];
				draw.line({ name: 'Arrow', x1: start.x, y1: start.y, x2: end.x, y2: end.y, width: 2.5, arrow: true, from: { id: ids.get(edge.from), side: SIDES[direct.leave] }, to: { id: ids.get(edge.to), side: SIDES[direct.enter] } });
			} else draw.curve({ route: visuals.route(edge.points).map(({ by, ...point }) => ({ ...at(point), ...(by ? { by: at(by) } : {}) })), width: 2.5 });
		}
		for (const { lines, x, y, width: planned } of edges) {
			if (!lines.length) continue;
			const own = Math.min(...lines.map(line => narrowed(line, size, planned * scale)));
			const w = Math.max(...lines.map(line => widthOf(line, own))) + 8;
			const h = lines.length * own * 1.2;
			const middle = at({ x, y });
			draw.text({ name: 'Label', x: middle.x - w / 2, y: middle.y - h / 2, w, h, lines, size: own, tone: 'dim', align: 'ctr', anchor: 'ctr', wrap: false, paint: 'ground' });
		}
		paintKey(draw, key, room, left, top + height * scale + 14);
	});
}

function paintTable(draw, visual, room) {
	const right = visuals.numericColumns(visual);
	const last = visual.columns.length - 1;
	const inset = right.map((each, column) => (column === last ? 0 : each ? 56 : 28));
	const natural = size => visual.columns.map((head, column) => Math.max(widthOf(head, size * 0.85, true), ...visual.cells.map((row, index) => widthOf(row[column], size, visual.hotRow === index + 1))) * 1.04 + inset[column]);
	const planned = (size, padding) => {
		const wanted = natural(size);
		const columns = wanted.map((each, column) => ({ width: (each * room.w) / sum(wanted), right: right[column], inset: inset[column] }));
		const height = (cells, own, bold) => Math.max(...cells.map((value, column) => lineCount(value, own, columns[column].width - columns[column].inset, bold))) * own * LEADING * 1.04 + padding * 2;
		const rows = [{ cells: visual.columns, head: true, height: height(visual.columns, size * 0.85, true) }, ...visual.cells.map((cells, index) => ({ cells, hot: visual.hotRow === index + 1, height: height(cells, size, visual.hotRow === index + 1) }))];
		return { columns, rows, size, padding, height: sum(rows.map(row => row.height)), oneLine: sum(wanted) <= room.w };
	};
	const all = [[18, 12], [17, 12], [16, 11], [15, 10], [14, 9], [14, 5]].map(([size, padding]) => planned(pt(size), padding));
	const { columns, rows, size, padding, height } = all.find(each => each.oneLine && each.height <= room.h) ?? all.find(each => each.height <= room.h) ?? all.at(-1);
	draw.table({ caption: visual.caption, x: room.x, y: room.y + Math.max(0, (room.h - height) / 2), columns, rows, size, padding });
}

function paintCode(draw, visual, room) {
	const lines = visual.text.split('\n');
	const heading = visual.file || (visual.from ? '' : 'Illustration');
	const head = heading ? 42 : 0;
	const widest = visuals.longest(visual.text);
	const size = [17, 16, 15, 14, 13, 12].map(pt).find(each => widest * each * MONO + 44 <= room.w && lines.length * each * 1.45 + head + 32 <= room.h) ?? pt(12);
	const step = size * 1.45;
	const h = head + lines.length * step + 32;
	const box = { x: room.x, y: room.y + (room.h - h) / 2, w: room.w, h };
	draw.group('Code', visual.caption, () => {
		draw.box({ name: 'Frame', ...box, corner: 6, paint: 'ground', edge: 'line', edgeWidth: 1.5 });
		if (heading) {
			draw.text({ name: 'File', x: box.x + 20, y: box.y, w: box.w - 40, h: head, lines: [heading], size: pt(14), tone: 'dim', anchor: 'ctr' });
			draw.line({ x1: box.x, y1: box.y + head, x2: box.x + box.w, y2: box.y + head, edge: 'line', width: 1.5 });
		}
		for (const line of visual.hotLines ?? []) {
			const y = box.y + head + 16 + (line - 1) * step;
			draw.box({ name: 'Highlight', x: box.x + 1, y, w: box.w - 2, h: step, paint: 'glow' });
			draw.box({ name: 'Highlight', x: box.x + 1, y, w: 5, h: step, paint: 'new' });
		}
		draw.text({ name: 'Code', x: box.x + 22, y: box.y + head + 16, w: box.w - 44, h: lines.length * step, lines, size, mono: true, spacing: step, wrap: false });
	});
}

const contain = ({ width, height }, room, most = 1) => {
	const scale = Math.min(room.w / width, room.h / height, most);
	return { x: room.x + (room.w - width * scale) / 2, y: room.y + (room.h - height * scale) / 2, w: width * scale, h: height * scale };
};

/** Draws one visual in the room it gets. Returns what the packing library has to add: a chart or a picture. */
function paintVisual(draw, over, visual, room, { sim, picture }) {
	const { kind, caption } = visual;
	if (kind === 'steps' || kind === 'timeline') return paintFigure(draw, visual, room);
	if (kind === 'flow') return paintFlow(draw, visual, room);
	if (kind === 'table') return paintTable(draw, visual, room);
	if (kind === 'code') return paintCode(draw, visual, room);
	if (kind === 'equation') return { image: picture.png, box: contain(picture, room), caption };
	if (kind === 'simulator') {
		const [space, note] = [{ ...room, h: room.h - 36 }, 28];
		const box = sim.view ? contain(sim.view, space, 2) : { ...space, h: Math.min(space.h, 260) };
		over.text({ name: 'Simulator', x: room.x, y: box.y + box.h + 8, w: room.w, h: note, lines: [sim.title], size: pt(14), tone: 'dim', align: 'ctr' });
		over.box({ name: 'Frame', ...box, edge: 'line', edgeWidth: 1.5 });
		return sim.view && { image: sim.view.png, box, caption };
	}
	const made = chartFor(visual, room);
	if (made.limitAt) {
		const { x, y, h, label, end, room: free } = made.limitAt;
		over.group('Limit', label, () => {
			over.line({ name: 'Limit', x1: x, y1: y, x2: x, y2: y + h, width: 2.5, dash: true });
			paintLabel(over, { x: end, y: y - 18, text: label, anchor: 'end', look: 'note' }, pt(16), free);
		});
	}
	return { chart: made, box: made.box, caption };
}

const BELOW = 140; // four bullets of one line each
const SIZES = [48, 44, 40, 36, 32, 30, 28, 27, 26, 24, 22, 20, 18, 17, 16].map(pt);
const listHeight = (list, { size, gap = 0, body, bullets }) => sum(list.map(each => textHeight(each, size, body.w - (bullets ? size : 0) - 6))) + (list.length - 1) * gap;
/** The layout's own size, or the largest one below it at which every line has room. */
const listSize = (list, given, h) => SIZES.filter(size => size <= given.size).find(size => listHeight(list, { ...given, size }) <= h) ?? SIZES.at(-1);

/** Places everything on one slide. under, over: our shapes below and above the library's chart or picture. */
function compose(slide, pictures, sims) {
	// No two shapes on a slide may share a number. The library counts its own from 2.
	const [under, over] = [canvas(100), canvas(10_000)];
	const { type, visual } = slide;
	const list = slide.bullets ?? slide.points ?? slide.text ?? [];
	const tone = slide.kind === 'problem' ? 'question' : 'point';
	const wide = visual && visuals.isWide(visual, { alone: !list.length, sims });
	const layout = type === 'title' ? 'opening' : type === 'answer' ? 'answer' : `${tone}-${!visual ? 'alone' : !list.length ? 'none' : wide ? 'below' : 'beside'}`;
	const given = LAYOUTS[layout];
	const opening = type === 'title';
	// Text keeps its layout's size, and names none of its own, unless it is too long for its box.
	const own = (size, usual) => (size === usual ? {} : { size });
	const titleSize = fitSize(slide.title, SIZES.filter(size => size <= given.titleSize), given.title, true);
	under.placeholder({ name: 'Title', type: opening ? 'ctrTitle' : 'title', lines: [slide.title], ...own(titleSize, given.titleSize) });
	const top = TITLE.y + textHeight(slide.title, titleSize, TITLE.w - 6, true) + 30;
	const room = { x: MARGIN, y: top, w: WIDTH, h: BOTTOM - top };
	if (list.length) {
		const below = visual && wide;
		const size = listSize(list, given, !visual ? given.body.h : below ? BELOW : room.h);
		let box;
		if (below) { const h = listHeight(list, { ...given, size }) + 4; box = { ...given.body, y: BOTTOM - h, h }; room.h = box.y - GAP - top; }
		else if (visual) { box = { ...given.body, y: top, h: room.h }; room.w = box.x - 2 * GAP - MARGIN; }
		under.placeholder({ name: opening ? 'Subtitle' : 'Points', type: opening ? 'subTitle' : 'body', idx: 1, box, lines: list, before: given.gap, ...own(size, given.size) });
	}
	const added = visual && paintVisual(under, over, visual, room, { sim: sims[visual.sim], picture: pictures[slide.number] });
	if (slide.foot) over.placeholder({ name: 'Footer', type: 'ftr', idx: 11, lines: [slide.foot] });
	over.placeholder({ name: 'Slide number', type: 'sldNum', idx: 12, field: slide.number });
	return { layout, dark: !!given.dark, under, over, added };
}

/** Every slide with its notes as titled sections. The FAQ follows the last slide, one hidden slide per question. */
function slidesFor(record) {
	const shown = sequence(record).map(slide => ({
		...slide, ...(slide.type === 'title' ? { text: [slide.subtitle] } : {}),
		foot: slide.type === 'title' ? '' : slide.part ?? record.plan.title, section: slide.part ?? (slide.type === 'title' ? 'Opening' : 'Closing'),
		sections: [...noteParts(slide.notes), ...(slide.visual?.kind === 'simulator' ? [{ title: 'Running it live', text: `This slide holds a still picture. To use the simulator, open slide ${slide.number} of the HTML deck.` }] : []), { title: 'Time', text: `${slide.minutes} min` }],
	}));
	const answers = faqOf(record).map((each, index) => {
		const from = sourceTitles(record, each.facts);
		return { type: 'answer', hidden: true, number: shown.length + index + 1, title: each.question, text: each.answer.split(/\n\s*\n/), foot: 'Questions', section: 'Questions (hidden slides)', sections: [{ title: each.open ? 'The material doesn\'t settle this' : 'If they push further', text: each.deeper }, ...(from ? [{ title: 'From', text: from }] : [])] };
	});
	return [...shown, ...answers];
}

const notesXml = sections => sections.flatMap(({ title, text }, index) => [...(index ? [paragraph('')] : []), paragraph(title, { bold: true }), ...text.split(/\n+/).map(line => paragraph(line.trim()))]).join('');

/** Equations need a browser to draw them, so the window turns this markup into pictures first. */
const equationsOf = record => sequence(record).filter(slide => slide.visual?.kind === 'equation').map(({ number, kind, visual, bullets }) => ({ number, html: `<div class="le-slide le-${kind}" style="display:inline-block;width:auto;height:auto;padding:10px;background:none"><div style="width:max-content;max-width:${WIDTH - 20}px">${visuals.drawVisual(visual, { alone: !bullets.length }).html}</div></div>` }));

/** The file as base64. pictures: slide number -> { png, width, height } for each equation. */
async function powerpointFile(record, views, pictures = {}) {
	const slides = slidesFor(record);
	for (const { number } of equationsOf(record)) if (!pictures[number]) throw new Error(`The picture of the equation on slide ${number} is missing.`);
	const sims = Object.fromEntries(record.media.simulators.map(each => [each.id, { title: each.title, view: views[each.id] }]));
	const composed = slides.map(slide => compose(slide, pictures, sims));

	const deck = new PptxGenJS();
	deck.layout = 'LAYOUT_WIDE';
	deck.title = plainText(record.plan.title);
	deck.subject = plainText(record.plan.subtitle);
	deck.author = deck.company = 'Lesson Export';
	deck.theme = { headFontFace: 'Arial', bodyFontFace: 'Arial' };
	const names = Object.keys(LAYOUTS);
	for (const name of names) deck.defineSlideMaster({ title: name });
	const used = new Set();
	let section;
	slides.forEach((slide, index) => {
		// The library finds a section by its title, so two parts with the same title need different ones.
		const before = slides[index - 1];
		if (slide.section !== before?.section || slide.piece !== before.piece) {
			section = slide.section;
			for (let copy = 2; used.has(section); copy++) section = `${slide.section} (${copy})`;
			used.add(section);
			deck.addSection({ title: section });
		}
		const { layout, added } = composed[index];
		const page = deck.addSlide({ masterName: layout, sectionTitle: section });
		page.hidden = !!slide.hidden;
		page.addNotes('LE_NOTES');
		if (!added) return;
		const box = { x: inch(added.box.x), y: inch(added.box.y), w: inch(added.box.w), h: inch(added.box.h), altText: added.caption };
		if (added.chart) page.addChart(added.chart.type, added.chart.data, box);
		else page.addImage({ data: added.image.slice('data:'.length), ...box });
	});

	const zip = await JSZip.loadAsync(await deck.write({ outputType: 'nodebuffer' }));
	const edit = async (name, change) => zip.file(name, change(await zip.file(name).async('string')));
	await edit('ppt/theme/theme1.xml', themeXml);
	const footer = plainText(record.plan.title);
	await edit('ppt/slideMasters/slideMaster1.xml', xml => masterXml(xml, footer));
	zip.file('ppt/slideLayouts/slideLayout1.xml', blankXml(footer));
	names.forEach((name, index) => zip.file(`ppt/slideLayouts/slideLayout${index + 2}.xml`, layoutXml(LAYOUTS[name], footer)));
	await edit('ppt/presentation.xml', xml => xml.replace(/(<p:notesSz cx="6858000" cy=")\d+/, '$19144000'));
	for (const [index, { under, over, dark, added }] of composed.entries()) {
		await edit(`ppt/slides/slide${index + 1}.xml`, xml => xml.replace(TREE, () => TREE + under.xml()).replace('</p:spTree>', () => `${over.xml()}</p:spTree>`).replace(/<p:clrMapOvr>.*?<\/p:clrMapOvr>/, () => MAPPING[dark]));
		await edit(`ppt/notesSlides/notesSlide${index + 1}.xml`, xml => xml.replace(/<a:p>(?:(?!<a:p>).)*LE_NOTES.*?<\/a:p>/, () => notesXml(slides[index].sections)));
		if (!added?.chart) continue;
		// The library keeps counting charts from one file to the next, so the slide has to say which one is its own.
		const links = await zip.file(`ppt/slides/_rels/slide${index + 1}.xml.rels`).async('string');
		zip.file(`ppt/charts/${/charts\/(chart\d+\.xml)/.exec(links)[1]}`, added.chart.xml);
	}
	// The library also writes an entry for every folder. Files with those have failed to open from cloud storage.
	for (const name of Object.keys(zip.files)) if (zip.files[name].dir) delete zip.files[name];
	return zip.generateAsync({ type: 'base64', compression: 'DEFLATE' });
}

module.exports = { powerpointFile, equationsOf, slidesFor, compose };
