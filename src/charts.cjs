'use strict';
// Native PowerPoint charts. Their numbers also sit in a small workbook that the packing library writes,
// so "Edit Data" works. The cell references here have to match it: names in row 1, then one row per point.
const { escape, fill, stroke, points } = require('./shapes.cjs');
const { widthOf, pt } = require('./type.cjs');
const { divisions } = require('./figures.cjs');
const { ticks, show } = require('./visuals.cjs');

const NAMESPACES = 'xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
const TEXT = pt(16);
const CELLS = ['A', 'B', 'C', 'D', 'E'];
const SPARE = 1.06; // PowerPoint wraps an axis label that only just fits
/** Commas in thousands. A large number with decimals goes without, because one format can't have both. */
const numberFormat = values => (values.every(value => value < 1000 || Number.isInteger(value)) ? '[&gt;=1000]#,##0;General' : 'General');

const textStyle = (tone, bold = false) => `<c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="${points(TEXT) * 100}" b="${bold ? 1 : 0}">${fill(tone)}<a:latin typeface="+mn-lt"/></a:defRPr></a:pPr><a:endParaRPr lang="en-US"/></a:p></c:txPr>`;
const place = ({ x, y, w, h }, inner) => `<c:layout><c:manualLayout>${inner ? '<c:layoutTarget val="inner"/>' : ''}<c:xMode val="edge"/><c:yMode val="edge"/><c:x val="${x.toFixed(4)}"/><c:y val="${y.toFixed(4)}"/>${inner ? `<c:w val="${w.toFixed(4)}"/><c:h val="${h.toFixed(4)}"/>` : ''}</c:manualLayout></c:layout>`;
const title = (text, at = '<c:layout/>') => `<c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="${points(TEXT) * 100}" b="0">${fill('dim')}</a:defRPr></a:pPr><a:r><a:rPr lang="en-US" sz="${points(TEXT) * 100}" b="0">${fill('dim')}<a:latin typeface="+mn-lt"/></a:rPr><a:t>${escape(text)}</a:t></a:r></a:p></c:rich></c:tx>${at}<c:overlay val="0"/></c:title>`;
const strings = (cells, values) => `<c:strRef><c:f>Sheet1!${cells}</c:f><c:strCache><c:ptCount val="${values.length}"/>${values.map((value, index) => `<c:pt idx="${index}"><c:v>${escape(value)}</c:v></c:pt>`).join('')}</c:strCache></c:strRef>`;
const numbers = (cells, values) => `<c:numRef><c:f>Sheet1!${cells}</c:f><c:numCache><c:formatCode>General</c:formatCode><c:ptCount val="${values.length}"/>${values.map((value, index) => `<c:pt idx="${index}"><c:v>${value}</c:v></c:pt>`).join('')}</c:numCache></c:numRef>`;
const column = (letter, count) => `$${letter}$2:$${letter}$${count + 1}`;
const seriesHead = ({ name }, index) => `<c:idx val="${index}"/><c:order val="${index}"/><c:tx>${strings(`$${CELLS[index + 1]}$1`, [name])}</c:tx>`;
const shown = (value, name = 0) => `<c:showLegendKey val="0"/><c:showVal val="${value}"/><c:showCatName val="0"/><c:showSerName val="${name}"/><c:showPercent val="0"/><c:showBubbleSize val="0"/>`;
const legend = hidden => `<c:legend><c:legendPos val="b"/>${hidden === undefined ? '' : `<c:legendEntry><c:idx val="${hidden}"/><c:delete val="1"/></c:legendEntry>`}<c:overlay val="0"/>${textStyle('ink')}</c:legend>`;
const chart = (top, plot, bottom = '') => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<c:chartSpace ${NAMESPACES}><c:date1904 val="0"/><c:roundedCorners val="0"/><c:chart>${top}<c:autoTitleDeleted val="0"/><c:plotArea>${plot}<c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr></c:plotArea>${bottom}<c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart><c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr>${textStyle('ink')}<c:externalData r:id="rId1"><c:autoUpdate val="0"/></c:externalData></c:chartSpace>`;

/** Where the limit's name ends: at its line, unless the unit is in the way. from, to: the room it has. */
function limitLine(label, line, from, to) {
	const end = Math.min(to, Math.max(line.x, from + widthOf(label, TEXT) * 1.04));
	return { ...line, label, end, room: end - from };
}

/** Bars from the left, the value at the end of each. limitAt: where to draw the limit, in pixels of the slide. */
function bars({ unit, categories, series, highlight, limit }, room) {
	const several = series.length > 1;
	const [thick, gap] = several ? [27, 25] : [36, 25];
	const group = series.length * (thick + 3) + gap;
	const top = 38;
	const below = several ? 46 : 6;
	const h = Math.min(room.h, (top + categories.length * group) * 1.3 + below);
	const box = { ...room, y: room.y + (room.h - h) / 2, h };
	const values = series.flatMap(each => each.values);
	const left = Math.min(Math.max(...categories.map(each => widthOf(each, TEXT))) * SPARE + 18, room.w * 0.45);
	const tail = Math.max(...values.map(value => widthOf(value.toLocaleString('en-US'), TEXT))) + 26;
	const plot = { x: left, y: top, w: room.w - left, h: h - top - below };
	const most = Math.max(...values, limit?.value ?? 0);
	const scale = most * (plot.w / (plot.w - tail)); // leaves room for the longest bar's value
	const inner = { x: plot.x / box.w, y: plot.y / box.h, w: plot.w / box.w, h: plot.h / box.h };
	const count = categories.length;
	const plotXml = `${place(inner, true)}<c:barChart><c:barDir val="bar"/><c:grouping val="clustered"/><c:varyColors val="0"/>${series.map((each, index) => `<c:ser>${seriesHead(each, index)}<c:spPr>${fill(`series${index + 1}`)}</c:spPr><c:invertIfNegative val="0"/>${highlight && !several ? categories.map((category, at) => (category === highlight ? '' : `<c:dPt><c:idx val="${at}"/><c:invertIfNegative val="0"/><c:bubble3D val="0"/><c:spPr>${fill('quiet')}</c:spPr></c:dPt>`)).join('') : ''}<c:dLbls><c:numFmt formatCode="${numberFormat(values)}" sourceLinked="0"/><c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr>${textStyle('ink')}<c:dLblPos val="outEnd"/>${shown(1)}</c:dLbls><c:cat>${strings(column('A', count), categories)}</c:cat><c:val>${numbers(column(CELLS[index + 1], count), each.values)}</c:val></c:ser>`).join('')}<c:gapWidth val="${Math.round((gap / thick) * 100)}"/><c:overlap val="${several ? -10 : 0}"/><c:axId val="111111111"/><c:axId val="222222222"/></c:barChart>
<c:catAx><c:axId val="111111111"/><c:scaling><c:orientation val="maxMin"/></c:scaling><c:delete val="0"/><c:axPos val="l"/><c:numFmt formatCode="General" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:spPr>${stroke('dim', 1)}</c:spPr>${textStyle('ink')}<c:crossAx val="222222222"/><c:crosses val="autoZero"/><c:auto val="1"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/><c:noMultiLvlLbl val="0"/></c:catAx>
<c:valAx><c:axId val="222222222"/><c:scaling><c:orientation val="minMax"/><c:max val="${Number(scale.toPrecision(6))}"/><c:min val="0"/></c:scaling><c:delete val="1"/><c:axPos val="t"/><c:numFmt formatCode="General" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:crossAx val="111111111"/><c:crosses val="autoZero"/><c:crossBetween val="between"/></c:valAx>`;
	return {
		box, type: 'bar', data: series.map(({ name, values: own }) => ({ name, labels: categories, values: own })),
		xml: chart(title(unit, place({ x: inner.x, y: 0 })), plotXml, several ? legend() : ''),
		limitAt: limit && limitLine(`${limit.label}: ${show(limit.value)}`, { x: box.x + plot.x + (limit.value / scale) * plot.w, y: box.y + top, h: plot.h }, box.x + plot.x + widthOf(unit, TEXT) + 22, box.x + box.w),
	};
}

/** Lines over real x values, so that uneven steps look uneven. The limit is a dashed series of its own. */
function lines({ unit, xLabel, x, series, limit }, room) {
	const h = Math.min(room.h, 500);
	const box = { ...room, y: room.y + (room.h - h) / 2, h };
	const scale = ticks(Math.max(...series.flatMap(each => each.values), limit?.value ?? 0));
	const left = Math.max(...scale.map(tick => widthOf(show(tick), TEXT))) * SPARE + 16;
	const right = Math.max(...series.map(each => widthOf(show(each.values.at(-1)), TEXT)), widthOf(show(x.at(-1)), TEXT) / 2) + 24;
	const below = 78 + (series.length > 1 ? 40 : 0); // tick labels, the axis title, the legend
	const plot = { x: left, y: 40, w: room.w - left - right, h: h - 40 - below };
	const inner = { x: plot.x / box.w, y: plot.y / box.h, w: plot.w / box.w, h: plot.h / box.h };
	// Start at zero when the first value is close to it.
	const from = x[0] <= x.at(-1) / 4 ? 0 : x[0];
	const step = Number(((x.at(-1) - from) / divisions(x.at(-1) - from)).toPrecision(6));
	const count = x.length;
	const all = limit ? [...series, { name: `${limit.label}: ${show(limit.value)}`, values: x.map(() => limit.value), dashed: true }] : series;
	// The limit's name stands over its line, at the point nearest the middle.
	const middle = x.reduce((best, value, index) => (Math.abs(value - (from + x.at(-1)) / 2) < Math.abs(x[best] - (from + x.at(-1)) / 2) ? index : best), 0);
	const labelled = ({ dashed }) => `<c:dLbls><c:dLbl><c:idx val="${dashed ? middle : count - 1}"/><c:numFmt formatCode="${numberFormat(series.flatMap(each => each.values))}" sourceLinked="0"/><c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr>${textStyle(dashed ? 'dim' : 'ink')}<c:dLblPos val="${dashed ? 't' : 'r'}"/>${dashed ? shown(0, 1) : shown(1)}</c:dLbl>${shown(0)}</c:dLbls>`;
	const drawn = each => `<c:ser>${seriesHead(each, all.indexOf(each))}<c:spPr>${each.dashed ? stroke('dim', 2.5, { dash: true }) : stroke(`series${all.indexOf(each) + 1}`, 3.5)}</c:spPr><c:marker>${each.dashed ? '<c:symbol val="none"/>' : `<c:symbol val="circle"/><c:size val="9"/><c:spPr>${fill(`series${all.indexOf(each) + 1}`)}${stroke('ground', 2)}</c:spPr>`}</c:marker>${labelled(each)}<c:xVal>${numbers(column('A', count), x)}</c:xVal><c:yVal>${numbers(column(CELLS[all.indexOf(each) + 1], count), each.values)}</c:yVal><c:smooth val="0"/></c:ser>`;
	const axis = (own, other, side, { min, max, unit: major, grid, name, format }) => `<c:valAx><c:axId val="${own}"/><c:scaling><c:orientation val="minMax"/><c:max val="${max}"/><c:min val="${min}"/></c:scaling><c:delete val="0"/><c:axPos val="${side}"/>${grid ? `<c:majorGridlines><c:spPr>${stroke('line', 1)}</c:spPr></c:majorGridlines>` : ''}${name ? title(name) : ''}<c:numFmt formatCode="${format}" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:spPr>${grid ? '<a:ln><a:noFill/></a:ln>' : stroke('dim', 1)}</c:spPr>${textStyle('dim')}<c:crossAx val="${other}"/><c:crosses val="autoZero"/><c:crossBetween val="midCat"/><c:majorUnit val="${major}"/></c:valAx>`;
	const plotXml = `${place(inner, true)}<c:scatterChart><c:scatterStyle val="lineMarker"/><c:varyColors val="0"/>${all.map(drawn).join('')}<c:axId val="111111111"/><c:axId val="222222222"/></c:scatterChart>${axis(111111111, 222222222, 'b', { min: from, max: x.at(-1), unit: step, name: xLabel, format: numberFormat(x) })}${axis(222222222, 111111111, 'l', { min: 0, max: scale.at(-1), unit: scale[1], grid: true, format: numberFormat(scale) })}`;
	return {
		box, type: 'scatter', data: [{ name: xLabel, values: x }, ...all.map(({ name, values }) => ({ name, values }))],
		xml: chart(title(unit, place({ x: 0, y: 0 })), plotXml, series.length > 1 ? legend(limit ? all.length - 1 : undefined) : ''),
	};
}

const tidy = value => Number(value.toPrecision(6)); // the digits the HTML deck shows
/** The chart, the box it goes in and the data for its workbook. room: the most space it may take. */
function chartFor(visual, room) {
	const series = visual.series.map(each => ({ ...each, values: each.values.map(tidy) }));
	return (visual.style === 'line' ? lines : bars)({ ...visual, series }, room);
}

module.exports = { chartFor };
