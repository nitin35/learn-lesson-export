'use strict';
// Exports, cached fact sheets and remembered choices, all inside this plugin's data folder.
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');

function createStore(directory) {
	const exportsDir = path.join(directory, 'exports');
	const sheetsDir = path.join(directory, 'sheets');
	for (const dir of [exportsDir, sheetsDir]) fs.mkdirSync(dir, { recursive: true });

	const read = file => {
		try { return JSON.parse(fs.readFileSync(file, 'utf8')); }
		catch (error) { if (error.code === 'ENOENT') return null; throw error; }
	};
	// Write beside the target and rename, so a crash never leaves half a file.
	const write = (file, value) => {
		const temporary = `${file}.${randomUUID()}.tmp`;
		fs.writeFileSync(temporary, JSON.stringify(value));
		fs.renameSync(temporary, file);
	};
	const fileFor = (id, suffix = '') => {
		if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/.test(id)) throw new Error('That export id is not valid.');
		return path.join(exportsDir, `${id}${suffix}.json`);
	};

	const cache = new Map();
	for (const name of fs.readdirSync(exportsDir)) {
		if (!/^[0-9a-f-]{36}\.json$/.test(name)) continue;
		// One damaged file must not stop the plugin from opening the others.
		try { const record = read(path.join(exportsDir, name)); if (record?.version === 1) cache.set(record.id, record); } catch { /* Left on disk untouched. */ }
	}
	return {
		list: () => [...cache.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
		get(id) {
			const record = cache.get(id);
			if (!record) throw new Error('That export no longer exists.');
			return record;
		},
		create(fields, sources) {
			const now = new Date().toISOString();
			const record = { version: 1, id: randomUUID(), createdAt: now, updatedAt: now, ...fields };
			write(fileFor(record.id, '.sources'), sources);
			write(fileFor(record.id), record);
			cache.set(record.id, record);
			return record;
		},
		save(record) {
			record.updatedAt = new Date().toISOString();
			write(fileFor(record.id), record);
		},
		sources: id => read(fileFor(id, '.sources')) ?? {},
		/** Still pictures of simulators, by simulator id. Kept apart because they are large and change on their own. */
		views: id => read(fileFor(id, '.views')) ?? {},
		saveView(id, sim, view) { write(fileFor(id, '.views'), { ...this.views(id), [sim]: view }); },
		sheet: key => read(path.join(sheetsDir, `${key}.json`)),
		saveSheet: (key, sheet) => write(path.join(sheetsDir, `${key}.json`), sheet),
		settings: () => read(path.join(directory, 'settings.json')) ?? {},
		saveSettings: settings => write(path.join(directory, 'settings.json'), settings),
	};
}

module.exports = { createStore };
