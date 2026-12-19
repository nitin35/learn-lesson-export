'use strict';
// Draws a figure from the labels and values a model supplied. Returns safe markup:
// every label is escaped and every number is checked before it gets here.

const escape = value => String(value).replace(/[&<>"']/g, char => `&#${char.charCodeAt(0)};`);
const name = { '#': 'on', '*': 'new', x: 'bad', '.': 'off' };
const PAGE = 720; // how wide a figure is on a page; slides ask for fewer units, which makes its text larger
const CHAR = 7; // a generous width for one character of a label
const round = value => Math.round(value * 100) / 100;

const label = (x, y, value, extra = '') => `<text x="${round(x)}" y="${round(y)}" ${extra}>${escape(value)}</text>`;
// On a slide, few rows are drawn taller to use the space. On a page they keep their natural height.
const stretch = (room, rows, least, most) => (room ? Math.max(least, Math.min(most, room / rows)) : least);
const box = (x, y, w, h, mark) => `<rect x="${round(x)}" y="${round(y)}" width="${round(w)}" height="${round(h)}" rx="2" class="le-mark-${name[mark]}"/>`;
const frame = (width, height, caption, body) => `<svg class="le-svg" viewBox="0 0 ${width} ${round(height)}" role="img" aria-label="${escape(caption)}">${body}</svg>`;

const labelWidth = labels => Math.max(...labels.map(each => each.length)) * CHAR + 14;

/** One row per step, with the marked cells showing what changed. */
function steps({ caption, rows }, width, room) {
	const cells = rows[0].marks.length;
	const left = labelWidth(rows.map(row => row.label));
	const notes = Math.max(0, ...rows.map(row => (row.note ?? '').length));
	const across = width - left - (notes ? notes * CHAR + 14 : 0);
	const size = Math.min(across / cells, rows.some(row => row.values) ? 56 : 28);
	const height = stretch(room, rows.length, 34, 50);
	const tall = height - 10;
	const body = rows.map((row, index) => {
		const y = index * height + 4;
		const middle = y + tall / 2;
		return label(left - 14, middle, row.label, 'text-anchor="end" class="le-label"')
			+ [...row.marks].map((mark, cell) => box(left + cell * size + 1, y, size - 2, tall, mark)
				+ (row.values?.[cell] ? label(left + (cell + 0.5) * size, middle, row.values[cell], `text-anchor="middle" class="le-value le-on-${name[mark]}"`) : '')).join('')
			+ (row.note ? label(left + cells * size + 12, middle, row.note, 'class="le-note"') : '');
	}).join('');
	return frame(width, rows.length * height + 4, caption, body);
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
	const height = stretch(room, lanes.length, 50, 66);
	const tall = height - 26;
	const bottom = lanes.length * height + 8;
	let body = '';
	lanes.forEach((lane, index) => {
		const y = index * height + 22;
		let taken = left; // how far labels above the bars already reach
		body += `<line x1="${left}" y1="${round(y + tall)}" x2="${left + span}" y2="${round(y + tall)}" class="le-rule"/>`;
		body += label(left - 14, y + tall / 2, lane.label, 'text-anchor="end" class="le-label"');
		for (const each of lane.spans) {
			const w = Math.max(x(each.to) - x(each.from), 2);
			body += box(x(each.from), y, w, tall, each.mark);
			if (!each.label) continue;
			const size = each.label.length * CHAR;
			if (size + 8 <= w) { body += label(x(each.from) + w / 2, y + tall / 2, each.label, `text-anchor="middle" class="le-value le-on-${name[each.mark]}"`); continue; }
			// A label too wide for its bar goes above it, clear of the one before.
			const start = Math.min(Math.max(x(each.from) + w / 2 - size / 2, taken), width - size);
			taken = start + size + 8;
			body += label(start, y - 9, each.label, 'class="le-note"');
		}
	});
	const parts = divisions(length);
	for (let tick = 0; tick <= parts; tick++) {
		const value = round((length * tick) / parts);
		body += `<line x1="${round(x(value))}" y1="${bottom}" x2="${round(x(value))}" y2="${bottom + 5}" class="le-rule"/>`;
		body += label(x(value), bottom + 16, tick === parts ? `${value} ${unit}` : value, `text-anchor="${tick === parts ? 'end' : 'middle'}" class="le-note"`);
	}
	return frame(width, bottom + 28, caption, body);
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

module.exports = { divisions, draw: (figure, width = PAGE, room = 0) => (figure.kind === 'steps' ? steps : timeline)(figure, width, room), flow, key, parts: { escape, round, label, frame, name, CHAR } };
