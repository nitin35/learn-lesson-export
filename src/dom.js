/** Creates an element. Text is always inserted as text, never as markup. */
export function h(tag, props = {}, ...children) {
	const node = document.createElement(tag);
	for (const [key, value] of Object.entries(props)) {
		if (key === 'class') node.className = value;
		else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
		else if (value !== undefined && value !== false) node.setAttribute(key, value === true ? '' : value);
	}
	node.append(...children.filter(child => child !== null && child !== undefined && child !== false));
	return node;
}

/** A signal for one part of the screen that ends with its parent, or earlier through end(). */
export function scope(parent) {
	const controller = new AbortController();
	if (parent.aborted) controller.abort();
	else parent.addEventListener('abort', () => controller.abort(), { once: true, signal: controller.signal });
	return { signal: controller.signal, end: () => controller.abort() };
}

/** Runs an action and shows any failure in `place` in the reader's words. */
export const guarded = (place, action) => async () => {
	place.textContent = '';
	try { await action(); } catch (error) { place.textContent = error instanceof Error ? error.message : String(error); }
};

export const plural = (count, one, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

/** Names that may contain commas themselves, as "one", "two" and "three". */
export const named = names => {
	const quoted = names.map(name => `“${name}”`);
	return quoted.length < 2 ? quoted.join('') : `${quoted.slice(0, -1).join(', ')} and ${quoted.at(-1)}`;
};
