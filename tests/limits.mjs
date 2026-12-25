// Made-up slides as long, wide and full as the checks allow, for finding out what doesn't fit.
import { PNG } from './sample.mjs';

/** The same "random" choices on every run. */
export const dice = seed => () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
export function writer(roll) {
	const between = (from, to) => from + Math.floor(roll() * (to - from + 1));
	const pick = list => list[between(0, list.length - 1)];
	const WORDS = ['a', 'of', 'the', 'NoC', 'WWWW', 'read', 'bytes', 'memory', 'MMMMMM', 'waiting', 'latency', 'illinois', 'bandwidth', 'throughput', 'outstanding', 'AXI4-Stream', '`ARLEN`', '**4 KB**', 'prefetching', '12,800', 'reordering'];
	const phrase = (most, count = 99) => { let text = pick(WORDS); while (true) { const next = `${text} ${pick(WORDS)}`; if (next.length > most || next.split(' ').length > count) return text.slice(0, most); text = next; } };
	const upTo = most => phrase(roll() < 0.6 ? most : between(3, most));
	const some = (from, to, make) => Array.from({ length: roll() < 0.5 ? to : between(from, to) }, (_, index) => make(index));
	const key = [{ mark: '#', means: 'waiting for the memory' }, { mark: '*', means: 'data on the link' }, { mark: 'x', means: 'refused by the switch' }, { mark: '.', means: 'free' }];
	const make = {
		steps() { const cells = pick([4, 8, 16, 32]); const values = cells <= 8 && roll() < 0.5; return { kind: 'steps', caption: 'c', key, rows: some(2, 6, index => ({ label: `${index} ${upTo(17)}`, marks: Array.from({ length: cells }, () => pick(['#', '*', 'x', '.'])).join(''), ...(values ? { values: Array.from({ length: cells }, (_, at) => `R${at}`) } : {}), ...(roll() < 0.6 ? { note: upTo(26) } : {}) })) }; },
		timeline() { return { kind: 'timeline', caption: 'c', length: 400, unit: 'ns', key: key.slice(0, 3), lanes: some(1, 4, index => ({ label: `${index} ${upTo(17)}`, spans: [{ from: 0, to: 190, mark: '#', label: 'address' }, { from: 200, to: 390, mark: pick(['*', 'x']), label: 'data' }] })) }; },
		flow() { const ids = some(3, 7, index => `b${index}`); return { kind: 'flow', caption: 'c', key: key.slice(0, 3), boxes: ids.map(id => ({ id, label: upTo(24), ...(roll() < 0.3 ? { mark: pick(['#', '*', 'x']) } : {}) })), arrows: [...ids.slice(1).map((id, index) => ({ from: ids[Math.max(0, index - between(0, 2))], to: id, ...(roll() < 0.5 ? { label: upTo(16) } : {}) })), ...(roll() < 0.4 ? [{ from: ids.at(-1), to: ids[0], label: 'back' }] : [])] }; },
		bars() { const several = roll() < 0.5; const categories = some(2, several ? 6 : 7, index => `${index} ${upTo(20)}`); const series = several ? 2 : 1; return { kind: 'chart', style: 'bar', caption: 'c', unit: 'GB/s', categories, series: Array.from({ length: series }, (_, at) => ({ name: `Series ${at} ${upTo(16)}`, values: categories.map(() => between(1, 9000) / pick([1, 10, 1000])) })), ...(several || roll() < 0.5 ? {} : { highlight: categories[0] }), ...(roll() < 0.5 ? { limit: { label: upTo(24), value: between(1, 9000) } } : {}) }; },
		lines() { const x = some(3, 12, index => (index + 1) * 4); return { kind: 'chart', style: 'line', caption: 'c', unit: 'GB/s', xLabel: 'Reads in flight', x, series: some(1, 3, at => ({ name: `Series ${at}`, values: x.map(() => between(0, 5000)) })), ...(roll() < 0.5 ? { limit: { label: 'Link limit', value: 4000 } } : {}) }; },
		table() { const columns = some(2, 4, () => upTo(20)); return { kind: 'table', caption: 'c', columns, cells: some(1, 5, () => columns.map(() => upTo(Math.min(34, Math.floor(84 / columns.length))))), ...(roll() < 0.5 ? { hotRow: 1 } : {}) }; },
		code() { const wide = roll() < 0.5 ? 78 : 48; return { kind: 'code', caption: 'c', from: '', text: some(1, 10, () => 'x'.repeat(between(4, wide))).join('\n'), hotLines: [1] }; },
		equation() { return { kind: 'equation', caption: 'c', tex: pick(['B = \\frac{N \\times S}{L}', 'a = b', '\\begin{aligned} a &= b + c \\\\ &= d \\end{aligned}']) }; },
		simulator() { return { kind: 'simulator', caption: 'c', sim: 'T1.sim1' }; },
	};
	const kind = pick(['problem', 'concept', 'demonstration']);
	const visual = roll() < 0.08 ? undefined : make[pick(Object.keys(make))]();
	const bullets = visual && roll() < 0.25 ? [] : some(2, 4, () => phrase(80, 10));
	const title = upTo(83).replace(/\?$/, '');
	return { slide: { kind, title: kind === 'problem' ? `${title}?` : title, ...(visual ? { visual } : {}), bullets, notes: { say: 'word '.repeat(60), ask: 'a', show: 'In the window the audience sees, press Step.' }, minutes: 2, facts: ['T1.1'] }, view: { png: PNG, width: between(300, 1000), height: between(120, 900) }, picture: { png: PNG, width: between(100, 1100), height: between(40, 430) } };
}
