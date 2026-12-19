'use strict';
// Draws what a slide shows from the kind, labels and values a model supplied.
// Every piece of text is escaped here, so the result is safe to insert.
// Sizes are in units of about 1.8 slide pixels, which keeps the smallest label readable from the back.
const dagre = require('@dagrejs/dagre');
const katex = require('katex');
const figures = require('./figures.cjs');
const { formulaSize } = require('./measure.cjs');

const { escape, round, label, frame, name, CHAR } = figures.parts;
const WIDE = { width: 640, height: 200 }; // the whole slide, bullets below
const SIDE = { width: 430, height: 250 }; // bullets to the right
const ALONE = { width: 640, height: 270 }; // no bullets
const READABLE = 0.82; // a diagram drawn smaller than this can't be read from the back

/** Inline marks allowed in slide text: `code`, **bold** and *emphasis*. */
const inline = value => escape(value)
	.replace(/`([^`]+)`/g, '<code>$1</code>')
	.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
	.replace(/(^|[^*\w])\*([^*\s][^*]*)\*(?![*\w])/g, '$1<em>$2</em>');

const wrap = (value, most) => value.split(/\s+/).reduce((lines, word) => {
	const last = lines.at(-1);
	if (last !== undefined && `${last} ${word}`.length <= most) lines[lines.length - 1] = `${last} ${word}`;
	else lines.push(word);
	return lines;
}, []);

/** Boxes and arrows, placed by the layout engine Mermaid uses. Drawn here so a slide needs no script. */
function flow({ caption, boxes, arrows }, space) {
	const place = direction => {
		const graph = new dagre.graphlib.Graph({ multigraph: true });
		graph.setGraph({ rankdir: direction, nodesep: 26, edgesep: 18, ranksep: direction === 'LR' ? 30 : 26, marginx: 3, marginy: 6 });
		for (const box of boxes) {
			const lines = wrap(box.label, 13);
			graph.setNode(box.id, { lines, mark: box.mark, width: Math.max(...lines.map(line => line.length)) * CHAR * 1.04 + 20, height: lines.length * 16 + 20 });
		}
		arrows.forEach((arrow, index) => {
			const lines = arrow.label ? wrap(arrow.label, 11) : [];
			graph.setEdge(arrow.from, arrow.to, { lines, labelpos: 'c', width: lines.length ? Math.max(...lines.map(line => line.length)) * CHAR + 4 : 0, height: lines.length * 15 }, `a${index}`);
		});
		dagre.layout(graph);
		const { width, height } = graph.graph();
		return { graph, width, height, scale: Math.min(space.width / width, space.height / height, 1.15) };
	};
	const { graph, width, height, scale } = ['LR', 'TB'].map(place).sort((a, b) => b.scale - a.scale)[0];
	const arrow = edge => {
		const { points, lines, x, y } = graph.edge(edge);
		const gap = Math.max(0, ...lines.map(line => line.length)) * CHAR;
		const [before, end] = points.slice(-2);
		const turn = Math.atan2(end.y - before.y, end.x - before.x);
		const tip = (back, side) => `${round(end.x - back * Math.cos(turn) - side * Math.sin(turn))},${round(end.y - back * Math.sin(turn) + side * Math.cos(turn))}`;
		const path = points.slice(1, -1).map((point, index) => { const next = points[index + 2]; const last = index === points.length - 3; return `Q${round(point.x)} ${round(point.y)} ${round(last ? next.x : (point.x + next.x) / 2)} ${round(last ? next.y : (point.y + next.y) / 2)}`; }).join('');
		return { line: `<path d="M${round(points[0].x)} ${round(points[0].y)}${path || `L${round(end.x)} ${round(end.y)}`}" class="le-arrow"/><polygon points="${tip(0, 0)} ${tip(8, 4)} ${tip(8, -4)}" class="le-head"/>`,
			text: lines.length ? `<rect x="${round(x - gap / 2)}" y="${round(y - lines.length * 7.5)}" width="${round(gap)}" height="${lines.length * 15}" class="le-gap"/>${lines.map((line, index) => label(x, y + (index - (lines.length - 1) / 2) * 15, line, 'text-anchor="middle" class="le-note"')).join('')}` : '' };
	};
	const edges = graph.edges().map(arrow);
	const nodes = graph.nodes().map(id => {
		const { x, y, width: w, height: h, lines, mark } = graph.node(id);
		return `<rect x="${round(x - w / 2)}" y="${round(y - h / 2)}" width="${round(w)}" height="${h}" rx="4" class="le-box${mark ? ` le-mark-${name[mark]}` : ''}"/>`
			+ lines.map((line, index) => label(x, y + (index - (lines.length - 1) / 2) * 16, line, `text-anchor="middle" class="le-label${mark ? ` le-on-${name[mark]}` : ''}"`)).join('');
	});
	const body = `<g transform="translate(${round((space.width - width * scale) / 2)} 0) scale(${round(scale)})">${edges.map(each => each.line).join('')}${nodes.join('')}${edges.map(each => each.text).join('')}</g>`;
	return { scale, svg: frame(space.width, height * scale, caption, body) };
}

/** Beside the bullets or above them, whichever draws it larger. */
function placeFlow(visual, alone) {
	const across = { wide: true, ...flow(visual, alone ? ALONE : WIDE) };
	const beside = alone ? across : { wide: false, ...flow(visual, SIDE) };
	return beside.scale > across.scale ? beside : across;
}

const FORMULA = { width: 1100, most: 42, least: 20 }; // slide pixels
/** Font size that fits a formula on its slide, under a title of two lines. KaTeX draws at 1.21 times the size it is given. */
function formulaFont({ tex, where = [] }, alone) {
	const { width, height } = formulaSize(tex);
	const room = (alone ? 430 : 340) - (where.length ? 60 : 0);
	// The estimate runs a little narrow for brackets and large operators.
	return Math.min(FORMULA.most, FORMULA.width / ((width * 1.08 + 1) * 1.21), room / (height * 1.21));
}

/** Whether people at the back of a room could still read this. */
const readable = (visual, alone) => (visual.kind === 'flow' ? placeFlow(visual, alone).scale >= READABLE : visual.kind !== 'equation' || formulaFont(visual, alone) >= FORMULA.least);

/** Clean, evenly spaced axis values from zero to just past the largest one. */
function ticks(most) {
	const rough = most / 4;
	const power = 10 ** Math.floor(Math.log10(rough));
	const step = [1, 2, 2.5, 5, 10].map(each => each * power).find(each => each >= rough);
	return Array.from({ length: Math.ceil(round(most / step)) + 1 }, (_, index) => Number((index * step).toPrecision(6)));
}
const show = value => Number(value.toPrecision(6)).toLocaleString('en-US', { maximumFractionDigits: 4 });

function bars({ caption, unit, categories, series, highlight, limit }, { width }) {
	const left = Math.max(...categories.map(each => each.length)) * CHAR + 14;
	const thick = series.length > 1 ? 15 : 20;
	const group = series.length * (thick + 2) + 12;
	const most = Math.max(...series.flatMap(each => each.values), limit?.value ?? 0);
	const tail = Math.max(...series.flatMap(each => each.values).map(value => show(value).length)) * CHAR + 12;
	const x = value => left + (value / most) * (width - left - tail);
	const top = 26;
	const bottom = top + categories.length * group;
	let body = label(left, 10, unit, 'class="le-note"');
	categories.forEach((category, row) => {
		const y = top + row * group;
		body += label(left - 12, y + (series.length * (thick + 2)) / 2, category, 'text-anchor="end" class="le-label"');
		series.forEach((each, index) => {
			const value = each.values[row];
			const length = x(value) - left;
			const r = Math.min(3, length);
			const at = y + index * (thick + 2);
			const quiet = highlight && highlight !== category && series.length === 1;
			// Square where it starts, rounded where the value is.
			if (length > 0) body += `<path d="M${left} ${at}h${round(length - r)}a${round(r)} ${round(r)} 0 0 1 ${round(r)} ${round(r)}v${round(thick - 2 * r)}a${round(r)} ${round(r)} 0 0 1 ${round(-r)} ${round(r)}h${round(r - length)}z" class="${quiet ? 'le-quiet' : `le-series-${index + 1}`}"/>`;
			body += label(x(value) + 7, at + thick / 2, show(value), 'class="le-value le-halo"');
		});
	});
	body += `<line x1="${left}" y1="${top - 4}" x2="${left}" y2="${bottom - 6}" class="le-axis"/>`;
	if (limit) body += `<line x1="${round(x(limit.value))}" y1="${top - 6}" x2="${round(x(limit.value))}" y2="${bottom - 6}" class="le-limit"/>${label(x(limit.value), 10, `${limit.label}: ${show(limit.value)}`, 'text-anchor="end" class="le-note"')}`;
	return frame(width, bottom, caption, body);
}

function lines({ caption, unit, xLabel, x: points, series, limit }, { width, height }) {
	const scaleY = ticks(Math.max(...series.flatMap(each => each.values), limit?.value ?? 0));
	const left = Math.max(...scaleY.map(tick => show(tick).length)) * CHAR + 12;
	const right = Math.max(...series.map(each => show(each.values.at(-1)).length)) * CHAR + 14;
	const top = 26;
	const bottom = height - 40;
	const first = points[0];
	const x = value => left + ((value - first) / (points.at(-1) - first)) * (width - left - right);
	const y = value => bottom - (value / scaleY.at(-1)) * (bottom - top);
	let body = label(0, 10, unit, 'class="le-note"');
	for (const tick of scaleY) body += `<line x1="${left}" y1="${round(y(tick))}" x2="${width - right}" y2="${round(y(tick))}" class="${tick ? 'le-grid' : 'le-axis'}"/>${label(left - 8, y(tick), show(tick), 'text-anchor="end" class="le-note"')}`;
	// Name as many points on the x axis as fit without touching, the last one first.
	let free = Infinity;
	for (const point of [...points].reverse()) {
		const half = (show(point).length * CHAR) / 2 + 5;
		if (x(point) + half > free) continue;
		free = x(point) - half;
		body += label(x(point), bottom + 14, show(point), 'text-anchor="middle" class="le-note"');
	}
	body += label((left + width - right) / 2, bottom + 32, xLabel, 'text-anchor="middle" class="le-note"');
	if (limit) body += `<line x1="${left}" y1="${round(y(limit.value))}" x2="${width - right}" y2="${round(y(limit.value))}" class="le-limit"/>${label(left + 6, y(limit.value) - 10, `${limit.label}: ${show(limit.value)}`, 'class="le-note le-halo"')}`;
	series.forEach((each, index) => {
		const at = each.values.map((value, position) => [round(x(points[position])), round(y(value))]);
		body += `<polyline points="${at.map(pair => pair.join()).join(' ')}" class="le-line le-line-${index + 1}"/>${at.map(([cx, cy]) => `<circle cx="${cx}" cy="${cy}" r="4" class="le-dot le-series-${index + 1}"/>`).join('')}`;
		body += label(at.at(-1)[0] + 9, at.at(-1)[1], show(each.values.at(-1)), 'class="le-value le-halo"');
	});
	return frame(width, height, caption, body);
}

const swatches = entries => (entries.length ? `<div class="le-key">${entries.map(([mark, means]) => `<span><i class="${mark}"></i>${escape(means)}</span>`).join('')}</div>` : '');
const markKey = figure => swatches(figures.key(figure).map(each => [`le-mark-${each.mark}`, each.means]));

function table({ columns, cells: rows, hotRow }) {
	// Amounts line up on the right. Anything wordier reads better from the left.
	const numeric = columns.map((_, column) => rows.every(row => /^[<>≤≥~±+\-−]?\s?\d[\d.,]*(?:\s?[\w/%×µ]{1,8})?$/.test(row[column].trim())));
	const cell = (tag, value, column) => `<${tag}${numeric[column] ? ' class="le-num"' : ''}>${inline(value)}</${tag}>`;
	return `<table class="le-table"><thead><tr>${columns.map((value, column) => cell('th', value, column)).join('')}</tr></thead><tbody>${rows.map((row, index) => `<tr${hotRow === index + 1 ? ' class="le-hot"' : ''}>${row.map((value, column) => cell('td', value, column)).join('')}</tr>`).join('')}</tbody></table>`;
}

function code({ file, text, hotLines = [], from }) {
	const title = file || (from ? '' : 'Illustration');
	return `<div class="le-code">${title ? `<div class="le-file">${escape(title)}</div>` : ''}<pre>${text.split('\n').map((line, index) => `<span class="le-codeline${hotLines.includes(index + 1) ? ' le-hot' : ''}">${escape(line) || ' '}</span>`).join('')}</pre></div>`;
}

const equation = ({ tex, where = [] }, alone) => `<div class="le-equation" style="--size:${round(formulaFont({ tex, where }, alone))}px">${katex.renderToString(tex, { displayMode: true, throwOnError: false, trust: false })}${where.length ? `<dl>${where.map(each => `<div><dt>${katex.renderToString(each.symbol, { throwOnError: false, trust: false })}</dt><dd>${inline(each.means)}</dd></div>`).join('')}</dl>` : ''}</div>`;

/** A simulator's still picture. The page around it decides what a click does. */
const simulator = ({ sim }, { title = '', view } = {}) => `<div class="le-sim" data-sim="${escape(sim)}">${view?.png ? `<img src="${escape(view.png)}" alt="${escape(title)}">` : '<div class="le-sim-empty"></div>'}<div class="le-sim-title">${escape(title)}</div></div>`;

/** Characters a row needs when every column is as wide as its longest entry. */
const tableWidth = ({ columns, cells }) => columns.reduce((sum, title, column) => sum + Math.max(title.length, ...cells.map(row => row[column].length)), 0);
const longest = text => Math.max(...text.split('\n').map(line => line.length));

/** Returns the markup and whether it wants the slide's full width. `alone`: there are no bullets to make room for. */
function drawVisual(visual, { alone = false, sims = {} } = {}) {
	const { kind } = visual;
	if (kind === 'steps' || kind === 'timeline') return { wide: true, html: figures.draw(visual, WIDE.width, alone ? 260 : 210) + markKey(visual) };
	if (kind === 'flow') {
		const { wide, svg } = placeFlow(visual, alone);
		return { wide, html: svg + (visual.boxes.some(box => box.mark) ? markKey({ ...visual, kind: 'steps' }) : '') };
	}
	if (kind === 'chart') {
		const space = alone ? ALONE : SIDE;
		const legend = visual.series.length > 1 ? swatches(visual.series.map((each, index) => [`le-series-${index + 1}`, each.name])) : '';
		return { wide: alone, html: (visual.style === 'line' ? lines : bars)(visual, space) + legend };
	}
	if (kind === 'table') return { wide: alone || visual.columns.length > 3 || tableWidth(visual) > 56, html: table(visual) };
	if (kind === 'code') return { wide: alone || longest(visual.text) > 48, html: code(visual) };
	if (kind === 'equation') return { wide: true, html: equation(visual, alone) };
	const shown = sims[visual.sim];
	return { wide: alone || (shown?.view ? shown.view.width / shown.view.height > 2.6 : false), html: simulator(visual, shown) };
}

module.exports = { drawVisual, readable, tableWidth, inline, escape };
