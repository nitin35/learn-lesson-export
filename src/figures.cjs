'use strict';
// Draws a figure from the labels and values a model supplied. Returns safe markup:
// every label is escaped and every number is checked before it gets here.

const escape = value => String(value).replace(/[&<>"']/g, char => `&#${char.charCodeAt(0)};`);
const name = { '#': 'on', '*': 'new', x: 'bad', '.': 'off' };
const WIDTH = 720;
const CHAR = 7; // a generous width for one character of a label
const round = value => Math.round(value * 100) / 100;

const label = (x, y, value, extra = '') => `<text x="${round(x)}" y="${round(y)}" ${extra}>${escape(value)}</text>`;
const box = (x, y, w, h, mark) => `<rect x="${round(x)}" y="${round(y)}" width="${round(w)}" height="${h}" rx="2" class="le-mark-${name[mark]}"/>`;
const frame = (height, caption, body) => `<svg class="le-svg" viewBox="0 0 ${WIDTH} ${height}" role="img" aria-label="${escape(caption)}">${body}</svg>`;

const labelWidth = labels => Math.max(...labels.map(each => each.length)) * CHAR + 14;

/** One row per step, with the marked cells showing what changed. */
function steps({ caption, rows }) {
	const cells = rows[0].marks.length;
	const left = labelWidth(rows.map(row => row.label));
	const notes = Math.max(0, ...rows.map(row => (row.note ?? '').length));
	const room = WIDTH - left - (notes ? notes * CHAR + 14 : 0);
	const size = Math.min(room / cells, rows.some(row => row.values) ? 56 : 28);
	const height = 34;
	const body = rows.map((row, index) => {
		const y = index * height + 4;
		const middle = y + 16;
		return label(left - 14, middle, row.label, 'text-anchor="end" class="le-label"')
			+ [...row.marks].map((mark, cell) => box(left + cell * size + 1, y, size - 2, 24, mark)
				+ (row.values?.[cell] ? label(left + (cell + 0.5) * size, middle, row.values[cell], `text-anchor="middle" class="le-value le-on-${name[mark]}"`) : '')).join('')
			+ (row.note ? label(left + cells * size + 12, middle, row.note, 'class="le-note"') : '');
	}).join('');
	return frame(rows.length * height + 4, caption, body);
}

/** Things happening over time, one lane each, over a shared scale. */
function timeline({ caption, lanes, length, unit }) {
	const left = labelWidth(lanes.map(lane => lane.label));
	const room = WIDTH - left - 16;
	const x = value => left + (value / length) * room;
	const height = 50;
	const bottom = lanes.length * height + 8;
	let body = '';
	lanes.forEach((lane, index) => {
		const y = index * height + 22;
		let taken = left; // how far labels above the bars already reach
		body += `<line x1="${left}" y1="${y + 24}" x2="${left + room}" y2="${y + 24}" class="le-rule"/>`;
		body += label(left - 14, y + 12, lane.label, 'text-anchor="end" class="le-label"');
		for (const span of lane.spans) {
			const w = Math.max(x(span.to) - x(span.from), 2);
			body += box(x(span.from), y, w, 24, span.mark);
			if (!span.label) continue;
			const size = span.label.length * CHAR;
			if (size + 8 <= w) { body += label(x(span.from) + w / 2, y + 12, span.label, `text-anchor="middle" class="le-value le-on-${name[span.mark]}"`); continue; }
			// A label too wide for its bar goes above it, clear of the one before.
			const start = Math.min(Math.max(x(span.from) + w / 2 - size / 2, taken), WIDTH - size);
			taken = start + size + 8;
			body += label(start, y - 9, span.label, 'class="le-note"');
		}
	});
	for (let tick = 0; tick <= 4; tick++) {
		const value = round((length * tick) / 4);
		body += `<line x1="${round(x(value))}" y1="${bottom}" x2="${round(x(value))}" y2="${bottom + 5}" class="le-rule"/>`;
		body += label(x(value), bottom + 16, tick === 4 ? `${value} ${unit}` : value, `text-anchor="${tick === 4 ? 'end' : 'middle'}" class="le-note"`);
	}
	return frame(bottom + 28, caption, body);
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

module.exports = { draw: figure => (figure.kind === 'steps' ? steps(figure) : timeline(figure)), flow, key };
