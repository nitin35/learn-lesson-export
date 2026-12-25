'use strict';
// PowerPoint's own XML for what goes on a slide. Everything is measured in slide pixels, 1280 by 720.
// Colours are the theme's, so changing the theme in PowerPoint recolours the deck.
const { runs } = require('./type.cjs');

const emu = pixels => Math.round(pixels * 9525); // a slide is 12192000 units wide
const points = pixels => Math.round(pixels * 0.75 * 2) / 2; // to half a point, as PowerPoint's own list does
// Characters XML forbids would make the whole file unreadable.
const escape = value => String(value).replace(/[^\t\n\r\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/gu, '').replace(/[&<>"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char]);
// Ships with Office on Windows and Mac. The numbers tell other programs to pick a font of the same kind.
const CODE_FONT = '<a:latin typeface="Consolas" panose="020B0609020204030204" pitchFamily="49" charset="0"/><a:cs typeface="Consolas" panose="020B0609020204030204" pitchFamily="49" charset="0"/>';

const THEME = { dk1: '11242E', lt1: 'FFFFFF', dk2: '566672', lt2: 'B7C4CD', accent1: '257DE0', accent2: 'F2A600', accent3: 'C9364F', accent4: 'F47230', accent5: '00B894', accent6: '7D8E9A', hlink: '257DE0', folHlink: '566672' };
// On a dark slide tx1 is white and bg1 is dark, so these names work on both.
const COLOURS = { ink: ['tx1'], dim: ['tx2'], ground: ['bg1'], line: ['tx2', 30], quiet: ['tx2', 45], on: ['accent1'], new: ['accent2'], bad: ['accent3'], glow: ['accent2', 20], series1: ['accent1'], series2: ['accent4'], series3: ['accent5'] };
const FIXED = { white: 'FFFFFF', black: '11242E' }; // text on a coloured cell keeps its contrast
const colour = name => {
	if (FIXED[name]) return `<a:srgbClr val="${FIXED[name]}"/>`;
	const [slot, alpha] = COLOURS[name];
	return alpha ? `<a:schemeClr val="${slot}"><a:alpha val="${alpha * 1000}"/></a:schemeClr>` : `<a:schemeClr val="${slot}"/>`;
};
const fill = name => (name ? `<a:solidFill>${colour(name)}</a:solidFill>` : '<a:noFill/>');
const stroke = (name, width = 1, { dash, arrow } = {}) => (name ? `<a:ln w="${Math.round(width * 9525)}">${fill(name)}${dash ? '<a:prstDash val="dash"/>' : ''}<a:round/>${arrow ? '<a:tailEnd type="triangle" w="lg" len="lg"/>' : ''}</a:ln>` : '<a:ln><a:noFill/></a:ln>');
const onMark = { '#': 'white', x: 'white', '*': 'black', '.': 'ink' };
const markFill = { '#': 'on', '*': 'new', x: 'bad' };

/** One paragraph. Without a size, colour or font, the text takes them from its placeholder. */
function paragraph(value, { size, tone, bold, align, spacing, before, mono } = {}) {
	const look = run => {
		const flags = `${run.bold || bold ? ' b="1"' : ''}${run.italic ? ' i="1"' : ''}`;
		const font = run.code || mono ? CODE_FONT : '';
		return `lang="en-US"${size ? ` sz="${Math.round(points(size) * 100)}"` : ''}${flags} dirty="0">${tone ? fill(tone) : ''}${font}`;
	};
	const parts = (mono ? [{ text: value }] : runs(value)).filter(each => each.text);
	const inner = `${spacing ? `<a:lnSpc><a:spcPts val="${Math.round(spacing * 75)}"/></a:lnSpc>` : ''}${before ? `<a:spcBef><a:spcPts val="${Math.round(before * 75)}"/></a:spcBef>` : ''}`;
	return `<a:p>${align || inner ? `<a:pPr${align ? ` algn="${align}"` : ''}>${inner}</a:pPr>` : ''}${parts.map(run => `<a:r><a:rPr ${look(run)}</a:rPr><a:t>${escape(run.text)}</a:t></a:r>`).join('')}${parts.length ? '' : `<a:endParaRPr ${look({})}</a:endParaRPr>`}</a:p>`;
}

const xfrm = ({ x, y, w, h }, extra = '') => `<a:xfrm${extra}><a:off x="${emu(x)}" y="${emu(y)}"/><a:ext cx="${emu(w)}" cy="${emu(h)}"/></a:xfrm>`;
const frameXfrm = box => xfrm(box).replace(/<(\/?)a:xfrm/g, '<$1p:xfrm');
const bodyBox = ({ anchor = 't', wrap = true } = {}) => `<a:bodyPr wrap="${wrap ? 'square' : 'none'}" lIns="0" tIns="0" rIns="0" bIns="0" anchor="${anchor}"><a:noAutofit/></a:bodyPr><a:lstStyle/>`;
const preset = (name = 'rect', round) => `<a:prstGeom prst="${name}"><a:avLst>${round === undefined ? '' : `<a:gd name="adj" fmla="val ${Math.round(round * 100000)}"/>`}</a:avLst></a:prstGeom>`;

/** Collects shapes for one slide and numbers them from `first`. Every method draws on top of what is already there. */
function canvas(first) {
	const shapes = [];
	let last = first - 1;
	const add = (box, xml) => { shapes.push({ box, xml }); return last; };
	const id = () => (last += 1);
	const named = (name, extra = '') => `<p:cNvPr id="${id()}" name="${escape(name)}"${extra}/>`;
	const draw = {
		/** A box, with centred text if `lines` is given. corner: its radius. */
		box({ name = 'Box', x, y, w, h, corner, paint, edge, edgeWidth, lines = [], size, tone = 'ink', mono }) {
			const box = { x, y, w, h };
			return add(box, `<p:sp><p:nvSpPr>${named(name)}<p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr>${xfrm(box)}${corner ? preset('roundRect', Math.min(0.5, corner / Math.min(w, h))) : preset()}${fill(paint)}${stroke(edge, edgeWidth)}</p:spPr>${`<p:txBody>${bodyBox({ anchor: 'ctr', wrap: false })}${(lines.length ? lines : ['']).map(line => paragraph(line, { size: size ?? 12, tone, align: 'ctr', mono })).join('')}</p:txBody>`}</p:sp>`);
		},
		/** Text on its own. anchor: where in the box it sits; wrap: false keeps a label on one line. */
		text({ name = 'Text', x, y, w, h, lines, size, tone = 'ink', bold, align = 'l', anchor = 't', wrap = true, paint, mono, spacing }) {
			const box = { x, y, w, h };
			return add(box, `<p:sp><p:nvSpPr>${named(name)}<p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr>${xfrm(box)}${preset()}${fill(paint)}</p:spPr><p:txBody>${bodyBox({ anchor, wrap })}${lines.map(line => paragraph(line, { size, tone, bold, align, mono, spacing })).join('')}</p:txBody></p:sp>`);
		},
		/** A straight line. from, to: ids of the boxes it stays attached to, with the side it leaves and enters by. */
		line({ name = 'Line', x1, y1, x2, y2, edge = 'dim', width = 1, dash, arrow, from, to }) {
			const box = { x: Math.min(x1, x2), y: Math.min(y1, y2), w: Math.abs(x2 - x1), h: Math.abs(y2 - y1) };
			const flips = `${x2 < x1 ? ' flipH="1"' : ''}${y2 < y1 ? ' flipV="1"' : ''}`;
			const ends = `${from ? `<a:stCxn id="${from.id}" idx="${from.side}"/>` : ''}${to ? `<a:endCxn id="${to.id}" idx="${to.side}"/>` : ''}`;
			return add(box, `<p:cxnSp><p:nvCxnSpPr>${named(name)}<p:cNvCxnSpPr>${ends}</p:cNvCxnSpPr><p:nvPr/></p:nvCxnSpPr><p:spPr>${xfrm(box, flips)}${preset(from ? 'straightConnector1' : 'line')}${stroke(edge, width, { dash, arrow })}</p:spPr></p:cxnSp>`);
		},
		/** A curved arrow along a route from visuals.cjs, already in slide pixels. */
		curve({ name = 'Arrow', route, edge = 'dim', width = 1 }) {
			const all = route.flatMap(({ x, y, by }) => (by ? [by, { x, y }] : [{ x, y }]));
			const x = Math.min(...all.map(each => each.x));
			const y = Math.min(...all.map(each => each.y));
			const box = { x, y, w: Math.max(...all.map(each => each.x)) - x, h: Math.max(...all.map(each => each.y)) - y };
			const at = point => `<a:pt x="${emu(point.x - x)}" y="${emu(point.y - y)}"/>`;
			const path = route.map((point, index) => (!index ? `<a:moveTo>${at(point)}</a:moveTo>` : point.by ? `<a:quadBezTo>${at(point.by)}${at(point)}</a:quadBezTo>` : `<a:lnTo>${at(point)}</a:lnTo>`)).join('');
			return add(box, `<p:sp><p:nvSpPr>${named(name)}<p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr>${xfrm(box)}<a:custGeom><a:avLst/><a:gdLst/><a:ahLst/><a:cxnLst/><a:rect l="0" t="0" r="r" b="b"/><a:pathLst><a:path w="${emu(box.w)}" h="${emu(box.h)}" fill="none">${path}</a:path></a:pathLst></a:custGeom><a:noFill/>${stroke(edge, width, { arrow: true })}</p:spPr></p:sp>`);
		},
		/** Everything `paint` draws becomes one object that moves and scales together. caption: what a screen reader says. */
		group(name, caption, paint) {
			const from = shapes.length;
			const head = named(name, ` descr="${escape(caption)}"`);
			paint();
			const inside = shapes.splice(from);
			const x = Math.min(...inside.map(({ box }) => box.x));
			const y = Math.min(...inside.map(({ box }) => box.y));
			const box = { x, y, w: Math.max(...inside.map(({ box: each }) => each.x + each.w)) - x, h: Math.max(...inside.map(({ box: each }) => each.y + each.h)) - y };
			const place = xfrm(box).replace('</a:xfrm>', `<a:chOff x="${emu(x)}" y="${emu(y)}"/><a:chExt cx="${emu(box.w)}" cy="${emu(box.h)}"/></a:xfrm>`);
			return add(box, `<p:grpSp><p:nvGrpSpPr>${head}<p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr>${place}</p:grpSpPr>${inside.map(each => each.xml).join('')}</p:grpSp>`);
		},
		/** A box of the layout. box: only where the slide needs another place for it than the layout gives. */
		placeholder({ name, type, idx, box, lines, field, size, before }) {
			const text = field ? `<a:p><a:fld id="{B6F15528-21DE-4FAA-801E-634DDDAF4B2B}" type="slidenum"><a:rPr lang="en-US" dirty="0"/><a:t>${field}</a:t></a:fld></a:p>` : lines.map((line, index) => paragraph(line, { size, before: index ? before : 0 })).join('');
			return add(box ?? { x: 0, y: 0, w: 0, h: 0 }, `<p:sp><p:nvSpPr>${named(name)}<p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="${type}"${idx ? ` idx="${idx}"` : ''}/></p:nvPr></p:nvSpPr><p:spPr>${box ? xfrm(box) : ''}</p:spPr><p:txBody><a:bodyPr/><a:lstStyle/>${text}</p:txBody></p:sp>`);
		},
		/** columns: [{ width, right }]; rows: [{ cells, height, head, hot }] */
		table({ name = 'Table', caption, x, y, columns, rows, size, padding }) {
			const box = { x, y, w: columns.reduce((sum, each) => sum + each.width, 0), h: rows.reduce((sum, each) => sum + each.height, 0) };
			const cell = (value, { right, inset }, { head, hot }) => `<a:tc><a:txBody><a:bodyPr/><a:lstStyle/>${paragraph(value, { size: head ? size * 0.85 : size, tone: head ? 'dim' : 'ink', bold: head || hot, align: right ? 'r' : 'l' })}</a:txBody><a:tcPr marL="0" marR="${emu(inset)}" marT="${emu(padding)}" marB="${emu(padding)}" anchor="${head ? 'b' : 'ctr'}"><a:lnL w="0"><a:noFill/></a:lnL><a:lnR w="0"><a:noFill/></a:lnR><a:lnT w="0"><a:noFill/></a:lnT><a:lnB w="${emu(hot ? 3 : head ? 2 : 1)}">${fill(hot ? 'new' : head ? 'dim' : 'line')}</a:lnB><a:noFill/></a:tcPr></a:tc>`;
			return add(box, `<p:graphicFrame><p:nvGraphicFramePr>${named(name, ` descr="${escape(caption)}"`)}<p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr>${frameXfrm(box)}<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table"><a:tbl><a:tblPr firstRow="1"/><a:tblGrid>${columns.map(each => `<a:gridCol w="${emu(each.width)}"/>`).join('')}</a:tblGrid>${rows.map(row => `<a:tr h="${emu(row.height)}">${row.cells.map((value, column) => cell(value, columns[column], row)).join('')}</a:tr>`).join('')}</a:tbl></a:graphicData></a:graphic></p:graphicFrame>`);
		},
	};
	return { ...draw, xml: () => shapes.map(each => each.xml).join(''), boxes: () => shapes.map(({ box, xml }) => ({ name: /name="([^"]*)"/.exec(xml)[1], ...box })) };
}

module.exports = { canvas, paragraph, escape, emu, points, colour, fill, stroke, preset, xfrm, THEME, onMark, markFill };
