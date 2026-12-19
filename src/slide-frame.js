import { h } from './dom.js';

let theme; // the slides' rules and fonts, fetched once

function loadTheme(ctx) {
	theme ??= ctx.call('theme').then(async ({ css, fonts }) => {
		// Fonts only count when the page itself has them. A shadow root can't bring its own.
		await Promise.all(fonts.map(({ family, weight, style, data }) => { const face = new FontFace(family, `url(data:font/woff2;base64,${data})`, { weight: String(weight), style }); document.fonts.add(face); return face.load(); }));
		return css;
	}).catch(error => { theme = undefined; throw error; });
	return theme;
}

/** Shows one slide exactly as the saved deck will, scaled to the space it gets. */
export async function mountSlide(place, { ctx, html, signal }) {
	const frame = h('div', { class: 'le-frame' });
	place.append(frame);
	const css = await loadTheme(ctx);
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
