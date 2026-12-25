'use strict';
// Draws a figure from the labels and values a model supplied. A drawing is a size and a list of
// parts, so that the same picture can become SVG here and shapes in PowerPoint (see shapes.cjs).
// The markup is safe: every label is escaped and every number is checked before it gets here.

const escape = value => String(value).replace(/[&<>"']/g, char => `&#${char.charCodeAt(0)};`);
const name = { '#': 'on', '*': 'new', x: 'bad', '.': 'off' };
const PAGE = 720; // how wide a figure is on a page; slides ask for fewer units, which makes its text larger
const CHAR = 7; // a generous width for one character of a label
const round = value => Math.round(value * 100) / 100;

const label = (x, y, value, extra = '') => `<text x="${round(x)}" y="${round(y)}" ${extra}>${escape(value)}</text>`;
// On a slide, few rows are drawn taller to use the space. On a page they keep their natural height.
const stretch = (room, rows, least, most) => (room ? Math.max(least, Math.min(most, room / rows)) : least);
const box = (x, y, w, h, mark) => `<rect x="${round(x)}" y="${round(y)}" width="${round(w)}" height="${round(h)}" rx="2" class="le-mark-${name[mark]}"/>`;
const ANCHOR = { end: 'text-anchor="end" ', middle: 'text-anchor="middle" ' };
/** The parts of a drawing as SVG. text: a label; look says which kind. box: a marked cell, with its label. */
const svgPart = {
	text: ({ x, y, text, anchor, look }) => label(x, y, text, `${ANCHOR[anchor] ?? ''}class="le-${look}"`),
	box: ({ x, y, w, h, mark, text }) => box(x, y, w, h, mark) + (text === undefined ? '' : label(x + w / 2, y + h / 2, text, `text-anchor="middle" class="le-value le-on-${name[mark]}"`)),
	rule: ({ x1, y1, x2, y2 }) => `<line x1="${round(x1)}" y1="${round(y1)}" x2="${round(x2)}" y2="${round(y2)}" class="le-rule"/>`,
};
const frame = (width, height, caption, body) => `<svg class="le-svg" viewBox="0 0 ${width} ${round(height)}" role="img" aria-label="${escape(caption)}">${body}</svg>`;

const labelWidth = labels => Math.max(...labels.map(each => each.length)) * CHAR + 14;

/** One row per step, with the marked cells showing what changed. */
function steps({ caption, rows }, width, room) {
	const cells = rows[0].marks.length;
	const left = labelWidth(rows.map(row => row.label));
	const notes = Math.max(0, ...rows.map(row => (row.note ?? '').length));
	const across = width - left - (notes ? notes * CHAR + 14 : 0);
	const size = Math.min(across / cells, rows.some(row => row.values) ? 56 : 28);
	const crowded = room > 0 && room / rows.length < 34;
	const height = crowded ? Math.max(26, room / rows.length) : stretch(room, rows.length, 34, 50);
	const tall = height - (crowded ? 6 : 10);
	const parts = rows.flatMap((row, index) => {
		const y = index * height + 4;
		const middle = y + tall / 2;
		return [
			{ part: 'text', x: left - 14, y: middle, text: row.label, anchor: 'end', look: 'label' },
			...[...row.marks].map((mark, cell) => ({ part: 'box', x: left + cell * size + 1, y, w: size - 2, h: tall, mark, ...(row.values?.[cell] ? { text: row.values[cell] } : {}) })),
			...(row.note ? [{ part: 'text', x: left + cells * size + 12, y: middle, text: row.note, look: 'note' }] : []),
		];
	});
	return { width, height: rows.length * height + 4, caption, parts };
}

/** How many parts give a time scale the roundest steps: 450 reads better as 0, 150, 300 than as 0, 112.5, 225. */
function divisions(length) {
	const roughness = parts => {
		const step = Number((length / parts).toPrecision(6));
		const digits = String(step).replace('.', '').replace(/^0+|0+$/g, '');
		return (['1', '2', '5'].includes(digits) ? 0 : ['3', '4', '6', '8', '15', '25'].includes(digits) ? 1 : digits.length + 1) * 10 + Math.abs(parts - 4);
	};
	return [4, 5, 3, 6].reduce((best, parts) => (roughness(parts) < roughness(best) ? parts : best));
}

/** Things happening over time, one lane each, over a shared scale. */
function timeline({ caption, lanes, length, unit }, width, room) {
	const left = labelWidth(lanes.map(lane => lane.label));
	const span = width - left - 16;
	const x = value => left + (value / length) * span;
	const fits = ({ from, to, label: text = '' }) => text.length * CHAR + 8 <= Math.max(x(to) - x(from), 2);
	// Without labels above the bars, lanes can stand closer when there is little room.
	const crowded = room > 0 && room / lanes.length < 50 && lanes.every(lane => lane.spans.every(each => !each.label || fits(each)));
	const height = crowded ? Math.max(32, room / lanes.length) : stretch(room, lanes.length, 50, 66);
	const above = crowded ? 8 : 22;
	const tall = height - above - 4;
	const bottom = lanes.length * height + 8;
	const drawn = [];
	const text = (at, y, value, look, anchor) => drawn.push({ part: 'text', x: at, y, text: value, look, anchor });
	const rule = (x1, y1, x2, y2) => drawn.push({ part: 'rule', x1, y1, x2, y2 });
	lanes.forEach((lane, index) => {
		const y = index * height + above;
		let taken = left; // how far labels above the bars already reach
		rule(left, y + tall, left + span, y + tall);
		text(left - 14, y + tall / 2, lane.label, 'label', 'end');
		for (const each of lane.spans) {
			const w = Math.max(x(each.to) - x(each.from), 2);
			const size = (each.label ?? '').length * CHAR;
			const inside = each.label && fits(each);
			drawn.push({ part: 'box', x: x(each.from), y, w, h: tall, mark: each.mark, ...(inside ? { text: each.label } : {}) });
			if (!each.label || inside) continue;
			// A label too wide for its bar goes above it, clear of the one before.
			const start = Math.min(Math.max(x(each.from) + w / 2 - size / 2, taken), width - size);
			taken = start + size + 8;
			text(start, y - 9, each.label, 'note');
		}
	});
	const parts = divisions(length);
	for (let tick = 0; tick <= parts; tick++) {
		const value = round((length * tick) / parts);
		rule(x(value), bottom, x(value), bottom + 5);
		text(x(value), bottom + 16, tick === parts ? `${value} ${unit}` : String(value), 'note', tick === parts ? 'end' : 'middle');
	}
	return { width, height: bottom + 28, caption, parts: drawn };
}

/** Boxes and arrows become a Mermaid diagram, which the host already knows how to draw. */
function flow({ boxes, arrows }) {
	const quote = value => `"${String(value).replace(/[#"`<>\n]/g, char => (char === '\n' ? ' ' : `#${char.charCodeAt(0)};`))}"`;
	const ids = new Map(boxes.map((each, index) => [each.id, `n${index}`]));
	return [
		`flowchart ${boxes.length > 4 ? 'TD' : 'LR'}`,
		...boxes.map(each => `  ${ids.get(each.id)}[${quote(each.label)}]`),
		...arrows.map(each => `  ${ids.get(each.from)} -->${each.label ? `|${quote(each.label)}|` : ''} ${ids.get(each.to)}`),
	].join('\n');
}

const key = figure => (figure.kind === 'flow' ? [] : figure.key ?? []).map(each => ({ mark: name[each.mark], means: each.means }));

const drawing = (figure, width = PAGE, room = 0) => (figure.kind === 'steps' ? steps : timeline)(figure, width, room);
const svg = ({ width, height, caption, parts }) => frame(width, height, caption, parts.map(each => svgPart[each.part](each)).join(''));

module.exports = { divisions, drawing, draw: (...given) => svg(drawing(...given)), flow, key, parts: { escape, round, label, frame, name, CHAR } };
