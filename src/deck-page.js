// Runs in the deck file. Reveal and its notes plugin are already loaded.
(function () {
	var sims = JSON.parse(document.getElementById('le-sims').textContent);
	var live = null;
	function close() { if (!live) return; live.box.remove(); live.from.focus(); live = null; }
	function open(from) {
		var sim = sims[from.getAttribute('data-sim')];
		if (!sim || live) return;
		var box = document.createElement('div'), frame = document.createElement('iframe'), button = document.createElement('button');
		box.className = 'le-live'; button.textContent = 'Back to the slide'; button.onclick = close;
		frame.setAttribute('sandbox', 'allow-scripts'); frame.setAttribute('title', sim.title); frame.srcdoc = sim.html;
		box.append(button, frame); document.body.append(box);
		live = { box: box, from: from, frame: frame }; button.focus();
	}
	document.querySelectorAll('[data-sim]').forEach(function (node) {
		node.tabIndex = 0; node.setAttribute('role', 'button');
		node.addEventListener('click', function () { open(node); });
		node.addEventListener('keydown', function (event) { if (event.key === 'Enter') { event.stopPropagation(); open(node); } });
	});
	function key(name) { if (name === 'Escape') close(); else if (name === 'PageDown') { close(); Reveal.next(); } else if (name === 'PageUp') { close(); Reveal.prev(); } }
	addEventListener('message', function (event) { if (live && event.source === live.frame.contentWindow && event.data && event.data.type === 'le-key') key(event.data.key); });
	// While a simulator is open, the keys belong to it. Otherwise arrows would move the slide underneath.
	addEventListener('keydown', function (event) { if (!live) return; event.stopPropagation(); if (/^(Escape|Page(Up|Down))$/.test(event.key)) { event.preventDefault(); key(event.key); } }, true);
	Reveal.on('slidechanged', close);
	Reveal.initialize({ width: 1280, height: 720, margin: 0, minScale: .1, maxScale: 4, center: false, hash: true, transition: 'none', backgroundTransition: 'none', controls: false, progress: false, plugins: [RevealNotes] });
})();
