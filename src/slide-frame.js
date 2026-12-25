import { h } from './dom.js';

let theme; // the slides' rules and fonts, fetched once
const fontUrl = data => `url(data:font/woff2;base64,${data})`;

function loadTheme(ctx) {
	theme ??= ctx.call('theme').then(async ({ css, fonts }) => {
		// Fonts only count when the page itself has them. A shadow root can't bring its own.
		await Promise.all(fonts.map(({ family, weight, style, data }) => { const face = new FontFace(family, fontUrl(data), { weight: String(weight), style }); document.fonts.add(face); return face.load(); }));
		return { css, fonts };
	}).catch(error => { theme = undefined; throw error; });
	return theme;
}

/** Shows one slide exactly as the saved deck will, scaled to the space it gets. */
export async function mountSlide(place, { ctx, html, signal }) {
	const frame = h('div', { class: 'le-frame' });
	place.append(frame);
	const { css } = await loadTheme(ctx);
	if (signal.aborted) return null;
	const root = frame.attachShadow({ mode: 'open' });
	const style = document.createElement('style');
	style.textContent = `${css}\n:host { display: block; overflow: hidden; } .le-slide { transform-origin: 0 0; }`;
	const holder = document.createElement('div');
	holder.innerHTML = html; // built by render.cjs, which escapes every text
	root.append(style, holder);
	const fit = new ResizeObserver(([entry]) => { holder.firstElementChild.style.transform = `scale(${entry.contentRect.width / 1280})`; });
	fit.observe(frame);
	signal.addEventListener('abort', () => fit.disconnect(), { once: true });
	return root;
}

/** Turns markup made of the slides' own rules into a picture with a clear background, for a file that can't hold the markup. */
export async function pictureOf(ctx, html) {
	const { css, fonts } = await loadTheme(ctx);
	const place = h('div', { class: 'le-offstage' });
	const root = place.attachShadow({ mode: 'open' });
	const style = document.createElement('style');
	// A picture can't use the page's fonts, so it carries its own.
	style.textContent = `${fonts.map(({ family, weight, style: slant, data }) => `@font-face{font-family:"${family}";font-weight:${weight};font-style:${slant};src:${fontUrl(data)} format("woff2")}`).join('')}${css}`;
	const holder = document.createElement('div');
	holder.style.width = 'max-content';
	holder.innerHTML = html;
	root.append(style, holder);
	document.body.append(place);
	try {
		const box = holder.getBoundingClientRect();
		const [width, height] = [Math.ceil(box.width), Math.ceil(box.height)];
		const markup = [style, holder].map(each => new XMLSerializer().serializeToString(each)).join('');
		const image = new Image();
		image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><foreignObject width="100%" height="100%">${markup}</foreignObject></svg>`)}`;
		await image.decode();
		const canvas = h('canvas', { width: width * SHARP, height: height * SHARP });
		canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
		return { png: canvas.toDataURL('image/png'), width, height };
	} finally { place.remove(); }
}

const SHARP = 3; // picture pixels for each slide pixel, so that a projector shows clean edges
const TOO_LONG = 10_000;
let asked = 0;

/** A simulator in a locked-down frame. ready: it has loaded. picture(part): its largest drawing, or with 'view' the one scrolled into view. */
export function simulatorFrame({ title, html }) {
	const frame = h('iframe', { class: 'le-simulator', sandbox: 'allow-scripts', title });
	frame.srcdoc = html;
	const wait = (accept, begin) => new Promise((resolve, reject) => {
		const end = () => { removeEventListener('message', hear); clearTimeout(timer); };
		const hear = ({ source, data }) => { if (!data || source !== frame.contentWindow || !accept(data)) return; end(); if (data.error) reject(new Error(`The simulator's picture failed: ${data.error}`)); else resolve(data); };
		const timer = setTimeout(() => { end(); reject(new Error('The simulator did not answer.')); }, TOO_LONG);
		addEventListener('message', hear);
		begin?.();
	});
	return {
		frame,
		ready: wait(data => data.type === 'le-size'),
		picture: async (part = 'figure') => { const id = `p${asked += 1}`; const { png, width, height } = await wait(data => data.type === 'le-snapshot' && data.id === id, () => frame.contentWindow.postMessage({ type: 'le-snapshot', id, scale: 2, part }, '*')); return { png, width, height }; },
	};
}

/** The picture a simulator starts with, taken out of sight. */
export async function firstPicture(simulator) {
	const { frame, ready, picture } = simulatorFrame(simulator);
	frame.className = 'le-offstage';
	document.body.append(frame);
	try { await ready; await new Promise(done => setTimeout(done, 500)); return await picture(); } finally { frame.remove(); }
}
