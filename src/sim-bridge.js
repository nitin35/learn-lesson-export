// Injected into every exported simulator. It runs inside a sandboxed frame
// (allow-scripts only), so it can talk to the page around it only by message.
//   out: le-size {width,height}    the simulator's natural size, for scaling
//   out: le-key {key}              slide keys pressed while the simulator has focus
//   in:  le-snapshot {id,scale,part} -> out: le-snapshot {id,png,width,height} or {id,error}
//        part "figure": the largest drawing. "view": the drawing that fills most of what is
//        scrolled into view, or that view itself. Anything else: the whole simulator
(function () {
	var send = function (message) { try { parent.postMessage(message, "*"); } catch (e) { /* no parent */ } };
	function size() {
		var d = document.documentElement, b = document.body, cs = getComputedStyle(b);
		return {
			width: Math.ceil(Math.max(d.clientWidth, b.scrollWidth)),
			height: Math.ceil(Math.max(b.scrollHeight, b.getBoundingClientRect().height) + (parseFloat(cs.marginTop) || 0) + (parseFloat(cs.marginBottom) || 0)),
		};
	}
	function report() { var s = size(); send({ type: "le-size", width: s.width, height: s.height }); }

	// Clickers send Page Up/Down. Arrows and Space stay with sliders and buttons.
	addEventListener("keydown", function (e) {
		if (e.key !== "PageDown" && e.key !== "PageUp" && e.key !== "Escape") return;
		if (e.key !== "Escape") e.preventDefault();
		send({ type: "le-key", key: e.key });
	}, true);

	function cssText() {
		var out = "";
		for (var i = 0; i < document.styleSheets.length; i++) {
			try { for (var j = 0, r = document.styleSheets[i].cssRules; j < r.length; j++) out += r[j].cssText + "\n"; } catch (e) { /* unreadable sheet */ }
		}
		return out;
	}
	// Live state that cloneNode does not copy: canvas pixels and form values.
	function copyState(from, to) {
		var a = from.querySelectorAll("*"), b = to.querySelectorAll("*");
		for (var i = 0; i < a.length; i++) {
			var x = a[i], y = b[i], tag = x.tagName.toLowerCase();
			if (tag === "canvas") {
				var img = document.createElement("img"), box = getComputedStyle(x);
				for (var k = 0; k < x.attributes.length; k++) if (!/^(width|height)$/.test(x.attributes[k].name)) img.setAttribute(x.attributes[k].name, x.attributes[k].value);
				img.setAttribute("src", x.toDataURL());
				img.style.width = box.width; img.style.height = box.height; img.style.display = box.display;
				y.replaceWith(img);
			} else if (tag === "input") {
				if (x.type === "checkbox" || x.type === "radio") { if (x.checked) y.setAttribute("checked", ""); else y.removeAttribute("checked"); }
				else y.setAttribute("value", x.value);
			} else if (tag === "textarea") y.textContent = x.value;
			else if (tag === "option") { if (x.selected) y.setAttribute("selected", ""); else y.removeAttribute("selected"); }
		}
	}
	// The canvas or SVG that covers most area, counting only its visible part when inView is set.
	function mainFigure(inView) {
		var best = null, area = 0;
		document.querySelectorAll("canvas,svg").forEach(function (n) {
			var b = n.getBoundingClientRect(), a = b.width * b.height;
			if (b.width < 200 || b.height < 60 || (n.parentElement && n.parentElement.closest("svg"))) return;
			if (inView) a = Math.max(0, Math.min(b.right, innerWidth) - Math.max(b.left, 0)) * Math.max(0, Math.min(b.bottom, innerHeight) - Math.max(b.top, 0));
			if (a > area) { best = b; area = a; }
		});
		return best && { x: best.left + scrollX, y: best.top + scrollY, width: Math.ceil(best.width), height: Math.ceil(best.height) };
	}
	function area(part, whole) {
		if (part === "figure") return mainFigure(false) || whole;
		if (part === "view") return mainFigure(true) || { x: scrollX, y: scrollY, width: document.documentElement.clientWidth, height: innerHeight };
		return whole;
	}
	async function snapshot(scale, part) {
		var s = size(), box = area(part, { x: 0, y: 0, width: s.width, height: s.height }), copy = document.documentElement.cloneNode(true);
		copyState(document.documentElement, copy);
		copy.querySelectorAll("script,style,link,noscript").forEach(function (n) { n.remove(); });
		var style = document.createElement("style");
		style.textContent = cssText() + "*{animation:none!important;transition:none!important;caret-color:transparent!important}";
		copy.querySelector("head").appendChild(style);
		var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + s.width + '" height="' + s.height + '"><foreignObject width="100%" height="100%">' +
			new XMLSerializer().serializeToString(copy) + "</foreignObject></svg>";
		var image = new Image();
		image.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
		await image.decode();
		var canvas = document.createElement("canvas");
		canvas.width = Math.round(box.width * scale); canvas.height = Math.round(box.height * scale);
		var g = canvas.getContext("2d");
		g.fillStyle = "#fff"; g.fillRect(0, 0, canvas.width, canvas.height);
		g.drawImage(image, -box.x * scale, -box.y * scale, s.width * scale, s.height * scale);
		return { png: canvas.toDataURL("image/png"), width: box.width, height: box.height };
	}
	addEventListener("message", function (e) {
		if (e.source !== parent || !e.data || e.data.type !== "le-snapshot") return;
		var id = e.data.id;
		snapshot(Math.min(Math.max(Number(e.data.scale) || 2, 1), 4), e.data.part).then(
			function (r) { send({ type: "le-snapshot", id: id, png: r.png, width: r.width, height: r.height }); },
			function (err) { send({ type: "le-snapshot", id: id, error: String((err && err.message) || err) }); });
	});
	new ResizeObserver(report).observe(document.documentElement);
	addEventListener("load", report); setTimeout(report, 300);
})();
