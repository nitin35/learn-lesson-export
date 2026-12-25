'use strict';
// The built-in look as a real PowerPoint theme: one master and a layout for each kind of slide,
// so a presenter can restyle the deck or add slides that match.
const { escape, emu, fill, preset, xfrm, THEME } = require('./shapes.cjs');
const { pt } = require('./type.cjs');

const MARGIN = 64;
const WIDTH = 1152; // the slide without its margins
const BOTTOM = 656; // where the content ends
const TITLE = { x: MARGIN, y: 50, w: 1120, h: 94 };
const TITLE_SIZE = pt(30);
const FOOT = { x: MARGIN, y: 674, w: 900, h: 24 };
const NUMBER = { x: 1116, y: 674, w: 100, h: 24 };
const ASIDE = { x: MARGIN + WIDTH - 330, y: 172, w: 330, h: BOTTOM - 172 };

// size: the text's, in slide pixels. gap: between bullets.
const POINTS = {
	below: { name: 'points below', body: { x: MARGIN, y: 540, w: WIDTH, h: BOTTOM - 540 }, size: pt(18), gap: 9, anchor: 'b' },
	beside: { name: 'points beside', body: ASIDE, size: pt(18), gap: 20, anchor: 'ctr' },
	alone: { name: 'points only', body: { x: MARGIN, y: 172, w: 1000, h: BOTTOM - 172 }, size: pt(26), gap: 24, anchor: 'ctr' },
	none: { name: 'visual only' },
};
const layout = (name, given) => ({ name, title: TITLE, titleSize: TITLE_SIZE, titleAnchor: 't', bullets: true, ...given });
const LAYOUTS = {
	opening: layout('Opening', { dark: true, kind: 'title', title: { x: MARGIN, y: 130, w: 1060, h: 270 }, titleSize: pt(48), titleAnchor: 'b', body: { x: MARGIN, y: 426, w: 900, h: 120 }, size: pt(22), tone: 'dim', bullets: false }),
	...Object.fromEntries([['question', 'Question', true], ['point', 'Point', false]].flatMap(([key, name, dark]) => Object.entries(POINTS).map(([place, { name: where, ...points }]) => [`${key}-${place}`, layout(`${name}, ${where}`, { ...points, dark, kind: points.body ? 'obj' : 'titleOnly' })]))),
	answer: layout('Audience question', { kind: 'obj', body: { x: MARGIN, y: 172, w: 1000, h: BOTTOM - 172 }, size: pt(20), gap: 18, anchor: 't', bullets: false }),
};

const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const NAMESPACES = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
const TREE = '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>';
const BACKGROUND = `<p:bg><p:bgPr>${fill('ground')}<a:effectLst/></p:bgPr></p:bg>`;
const MAPPING = { false: '<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>', true: '<p:clrMapOvr><a:overrideClrMapping bg1="dk1" tx1="lt1" bg2="dk2" tx2="lt2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/></p:clrMapOvr>' };
const textSize = pixels => Math.round(pixels * 0.75) * 100;

/** gap: space above each paragraph, in slide pixels. */
const level = ({ size, tone = 'ink', bold, gap, bullet, align = 'l' }, tag = 'lvl1pPr') => `<a:${tag} marL="${bullet ? emu(size) : 0}" indent="${bullet ? -emu(size) : 0}" algn="${align}">${gap === undefined ? '' : `<a:spcBef><a:spcPts val="${Math.round(gap * 75)}"/></a:spcBef>`}${bullet ? `<a:buClr><a:schemeClr val="accent1"/></a:buClr><a:buSzPct val="70000"/><a:buFont typeface="Arial"/><a:buChar char="■"/>` : '<a:buNone/>'}<a:defRPr sz="${textSize(size)}" b="${bold ? 1 : 0}">${fill(tone)}</a:defRPr></a:${tag}>`;
const placeholder = (id, name, ph, box, { anchor = 't', style, prompt, field }) => `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${name}"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph ${ph}/></p:nvPr></p:nvSpPr><p:spPr>${xfrm(box)}${preset()}</p:spPr><p:txBody><a:bodyPr vert="horz" wrap="square" lIns="0" tIns="0" rIns="0" bIns="0" anchor="${anchor}"><a:normAutofit/></a:bodyPr><a:lstStyle>${style}</a:lstStyle><a:p>${field ? '<a:fld id="{B6F15528-21DE-4FAA-801E-634DDDAF4B2B}" type="slidenum"><a:rPr lang="en-US"/><a:t>‹#›</a:t></a:fld>' : `<a:r><a:rPr lang="en-US"/><a:t>${prompt}</a:t></a:r>`}</a:p></p:txBody></p:sp>`;
const small = { size: pt(11), tone: 'dim' };
const titleBox = ({ title, titleSize, titleAnchor }, kind = 'title') => placeholder(2, 'Title', `type="${kind}"`, title, { anchor: titleAnchor, style: level({ size: titleSize, bold: true }), prompt: 'Click to add a title' });
const bodyBox = ({ kind, body, anchor, size, tone, gap, bullets }) => placeholder(3, kind === 'title' ? 'Subtitle' : 'Points', `type="${kind === 'title' ? 'subTitle' : 'body'}" idx="1"`, body, { anchor, style: level({ size, tone, gap, bullet: bullets }), prompt: 'Click to add text' });
/** footer: what the footer says on a slide added later. LibreOffice also drops the footer's look when a layout leaves it empty. */
const foot = footer => placeholder(4, 'Footer', 'type="ftr" sz="quarter" idx="11"', FOOT, { anchor: 'ctr', style: level(small), prompt: escape(footer) }) + placeholder(5, 'Slide number', 'type="sldNum" sz="quarter" idx="12"', NUMBER, { anchor: 'ctr', style: level({ ...small, align: 'r' }), field: true });

const layoutXml = (given, footer) => `${HEAD}<p:sldLayout ${NAMESPACES} type="${given.kind}" preserve="1"><p:cSld name="${escape(given.name)}">${BACKGROUND}<p:spTree>${TREE}${titleBox(given, given.kind === 'title' ? 'ctrTitle' : 'title')}${given.body ? bodyBox(given) : ''}${foot(footer)}</p:spTree></p:cSld>${MAPPING[!!given.dark]}</p:sldLayout>`;
const blankXml = footer => `${HEAD}<p:sldLayout ${NAMESPACES} type="blank" preserve="1"><p:cSld name="Blank">${BACKGROUND}<p:spTree>${TREE}${foot(footer)}</p:spTree></p:cSld>${MAPPING.false}</p:sldLayout>`;

/** The library's master has no boxes and centres its titles. This gives it the look, and keeps its list of layouts. */
function masterXml(xml, footer) {
	const styles = `<p:txStyles><p:titleStyle>${level({ size: TITLE_SIZE, bold: true }).replace('</a:defRPr>', '<a:latin typeface="+mj-lt"/><a:ea typeface="+mj-ea"/><a:cs typeface="+mj-cs"/></a:defRPr>')}</p:titleStyle><p:bodyStyle>${[1, 2, 3, 4, 5].map(depth => level({ size: pt(18), gap: 9, bullet: true }, `lvl${depth}pPr`).replace(/marL="\d+"/, `marL="${emu(pt(18) * depth)}"`).replace('</a:defRPr>', '<a:latin typeface="+mn-lt"/><a:ea typeface="+mn-ea"/><a:cs typeface="+mn-cs"/></a:defRPr>')).join('')}</p:bodyStyle>`;
	return xml
		.replace(/<p:cSld>[\s\S]*<\/p:cSld>/, () => `<p:cSld>${BACKGROUND}<p:spTree>${TREE}${titleBox(LAYOUTS['point-below'])}${bodyBox({ ...LAYOUTS['point-alone'], size: pt(18), gap: 9, anchor: 't' })}${foot(footer)}</p:spTree></p:cSld>`)
		.replace(/<p:hf [^>]*\/>/, '')
		.replace(/<p:txStyles>[\s\S]*<\/p:bodyStyle>/, () => styles);
}
const themeXml = xml => xml
	.replace(/<a:clrScheme\b[\s\S]*?<\/a:clrScheme>/, () => `<a:clrScheme name="Lesson Export">${Object.entries(THEME).map(([slot, value]) => `<a:${slot}><a:srgbClr val="${value}"/></a:${slot}>`).join('')}</a:clrScheme>`)
	.replace(/(<a:(?:theme|fontScheme)\b[^>]*?\bname=")[^"]*"/g, '$1Lesson Export"');

module.exports = { LAYOUTS, MARGIN, WIDTH, BOTTOM, TITLE, TREE, MAPPING, layoutXml, blankXml, masterXml, themeXml };
