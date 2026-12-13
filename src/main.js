import { h, scope } from './dom.js';
import { mountHome } from './picker.js';
import { mountExport } from './reader.js';

export function activate(ctx) {
	ctx.registerView({
		id: 'exports', name: 'Lesson Export',
		mount(container, signal) {
			const root = h('div', { class: 'le-root' });
			container.append(root);
			let screen;
			const show = mount => {
				screen?.end();
				screen = scope(signal);
				root.replaceChildren();
				root.closest('[data-plugin-view-scroll]')?.scrollTo(0, 0);
				mount(root, { ctx, signal: screen.signal });
			};
			const home = () => show((place, shared) => mountHome(place, { ...shared, open }));
			const open = id => show((place, shared) => mountExport(place, { ...shared, id, home }));
			home();
			return () => { screen.end(); root.remove(); };
		},
	});
	ctx.registerAction({ id: 'open', name: 'Lesson Export', run: () => ctx.app.openView('exports') });
	ctx.placeAction({ id: 'sidebar', actionId: 'open', location: 'sidebar' });
}
