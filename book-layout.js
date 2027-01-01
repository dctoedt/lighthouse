/* book-layout.js - PROTOTYPE companion to book-layout.css. Load AFTER diamond-lane.js (both "defer").
 * Turns the contents list (pinned left column on wide screens, hamburger drawer on narrow ones)
 * into one collapsible tree:  PART > chapter (3) > section (3.1) > subsection (3.1.5),
 * and marks the reader's place in it. Neither diamond-lane.js nor the org export is changed. */
(function () {
  "use strict";
  function init() {
    var toc = document.getElementById("lighthouse-toc");
    var inner = document.getElementById("lighthouse-toc-inner");
    if (!toc || !inner) { return; }
    document.documentElement.classList.add("bk-on");

    var bookTitle = document.querySelector("h1.title"), head = toc.querySelector("h2");
    if (bookTitle && head) { head.textContent = bookTitle.textContent; }

    /* ---- The page's headings, and which subsections belong to which section ---- */
    var all = [].slice.call(document.querySelectorAll("#content h2[id], #content h3[id], #content h4[id]"))
      .filter(function (h) { return !h.closest(".cmt, .cmtry"); });
    var subs = {}, sec = null;
    all.forEach(function (h) {
      if (h.tagName === "H2") { sec = h.id; }   /* a few subsections sit directly under a chapter */
      else if (h.tagName === "H3") { sec = h.id; }
      else if (sec) { (subs[sec] = subs[sec] || []).push(h); }
    });

    /* Copies a heading's text (and its italics) without buttons, footnote marks or Cite links. */
    function copyLabel(from, to) {
      [].forEach.call(from.childNodes, function (n) {
        if (n.nodeType === 3) { to.appendChild(document.createTextNode(n.nodeValue)); return; }
        if (n.nodeType !== 1 || n.matches("button, sup, cite, aside, .tag")) { return; }
        var into = to;
        if (/^(I|EM)$/.test(n.tagName)) { into = document.createElement("i"); to.appendChild(into); }
        copyLabel(n, into);
        if (/section-number-/.test(n.className)) { into.appendChild(document.createTextNode(" ")); }
      });
    }

    /* ---- The tree. A node is { li, link, btn, list, parent, byReader, closedHere } ---- */
    var nodes = {};          /* heading id -> node */
    function idOf(a) { return decodeURIComponent((a.getAttribute("href") || "").slice(1)); }

    function isOpen(n) { return !!n.list && !n.list.hidden; }
    function setOpen(n, open) {
      if (open && n.fill) { n.fill(); n.fill = null; }
      if (!n.list) { return; }
      n.list.hidden = !open;
      n.btn.setAttribute("aria-expanded", open ? "true" : "false");
    }
    /* The reader's own click. What the reader opens stays open; what the reader closes stays
       closed until they read their way out of it and back in. */
    function toggle(n) {
      var open = !isOpen(n);
      n.byReader = open;
      for (var up = n.parent; open && up; up = up.parent) { up.byReader = true; }
      n.closedHere = !open;
      setOpen(n, open);
    }
    function makeButton(n, title) {
      n.btn = document.createElement("button");
      n.btn.type = "button";
      n.btn.className = "bk-twist";
      n.btn.setAttribute("aria-label", "Contents of " + title);
      n.btn.addEventListener("click", function (e) { e.stopPropagation(); toggle(n); });
    }
    function makeNode(li, a, list, parent) {
      var n = { li: li, link: a, list: list, parent: parent };
      nodes[idOf(a)] = n;
      if (list) {
        makeButton(n, a.textContent.trim());
        li.insertBefore(n.btn, a);
        setOpen(n, false);
        /* Going to a chapter or section by its title also shows what is in it. */
        a.addEventListener("click", function () { n.closedHere = false; });
      }
      return n;
    }

    function addEntry(h, ul, parent) {
      var li = document.createElement("li"), a = document.createElement("a");
      a.href = "#" + encodeURIComponent(h.id);
      copyLabel(h, a);
      li.hidden = h.offsetParent === null;
      li.appendChild(a); ul.appendChild(li);
      makeNode(li, a, null, parent);
    }

    /* Subsections: org's list stops at sections, so these come from the page itself. They are
       added the first time a section is opened. */
    function addSubsections(li, a, chapter) {
      var hs = subs[idOf(a)];
      if (!hs) { makeNode(li, a, null, chapter); return; }
      var ul = document.createElement("ul");
      li.appendChild(ul);
      var n = makeNode(li, a, ul, chapter);
      n.fill = function () {
        hs.forEach(function (h) { addEntry(h, ul, n); });
      };
    }

    /* Parts: org exports a Part as one more top-level heading. Any top-level entry whose title
       starts with "PART" (capitals) collects the chapters after it, up to the next Part. */
    var part = null;
    [].slice.call(inner.querySelectorAll(":scope > ul > li")).forEach(function (li) {
      var a = li.querySelector(":scope > a");
      if (!a) { return; }
      /* diamond-lane.js's own triangles and collapsed state give way to this tree's. */
      li.querySelectorAll(".toc-toggle").forEach(function (t) { t.remove(); });
      li.querySelectorAll(".toc-collapsed").forEach(function (u) { u.classList.remove("toc-collapsed"); });

      if (/^\s*PART\b/.test(a.textContent)) {
        var ul = document.createElement("ul"), p = { li: li, list: ul, parent: null };
        makeButton(p, a.textContent.trim());
        p.btn.className = "bk-part-btn";
        p.btn.removeAttribute("aria-label");
        p.btn.textContent = a.textContent.trim();
        p.link = p.btn;
        nodes[idOf(a)] = p;
        li.classList.add("bk-part");
        li.replaceChild(p.btn, a); li.appendChild(ul);
        setOpen(p, false);
        part = p;
        return;
      }
      if (part) { part.list.appendChild(li); }
      var list = li.querySelector(":scope > ul"), direct = subs[idOf(a)] || [];
      if (!list && direct.length) { list = document.createElement("ul"); li.appendChild(list); }
      var chapter = makeNode(li, a, list, part);
      if (list) {
        var sections = [].slice.call(list.children);
        direct.forEach(function (h) { addEntry(h, list, chapter); });
        sections.forEach(function (sli) {
          if (direct.length) { list.appendChild(sli); }   /* keep page order: direct ones come first */
          var sa = sli.querySelector(":scope > a");
          if (sa) { addSubsections(sli, sa, chapter); }
        });
      }
    });

    /* ---- The reader's place ---- */

    /* Displayed headings only: a hidden one has no position, which would mislead the search. */
    var heads = [];
    function collect() { heads = all.filter(function (h) { return h.offsetParent !== null; }); }
    collect();

    /* Last heading at or above the reading line, by binary search: about a dozen position checks
       per update rather than thousands, so scrolling stays smooth on a very long page. */
    function current() {
      var lo = 0, hi = heads.length - 1, best = -1;
      while (lo <= hi) {
        var mid = (lo + hi) >> 1;
        if (heads[mid].getBoundingClientRect().top <= 60) { best = mid; lo = mid + 1; } else { hi = mid - 1; }
      }
      return best;
    }

    function pathTo(h) {
      if (!h) { return []; }
      var n = nodes[h.id];
      if (!n && h.tagName === "H4") {          /* its section hasn't been opened yet: fill it in */
        for (var i = all.indexOf(h) - 1; i >= 0 && all[i].tagName === "H4"; i--) { }
        var s = i >= 0 && nodes[all[i].id];
        if (s && s.fill) { s.fill(); s.fill = null; }
        n = nodes[h.id] || s;
      }
      var path = [];
      for (; n; n = n.parent) { path.unshift(n); }
      return path;
    }

    var curHead = null, curPath = [];
    function update() {
      ticking = false;
      var i = current(), h = i < 0 ? null : heads[i];
      if (h === curHead) { return; }
      curHead = h;
      var path = pathTo(h), last = path[path.length - 1];
      var before = last && last.li.offsetParent ? last.link.getBoundingClientRect().top : null;

      /* Leaving a branch closes it, unless the reader opened it; entering one opens it. */
      curPath.forEach(function (n) {
        n.li.classList.remove("bk-on-path", "bk-here");
        if (path.indexOf(n) === -1) { n.closedHere = false; if (!n.byReader) { setOpen(n, false); } }
      });
      path.forEach(function (n) {
        n.li.classList.add("bk-on-path");
        if (!n.closedHere) { setOpen(n, true); }
      });
      curPath = path;
      if (!last) { return; }
      last.li.classList.add("bk-here");

      /* Hold the entry still while branches above it close, then bring it into view if need be. */
      var shown = path.filter(function (n) { return n.li.offsetParent; }).pop();
      if (!shown) { return; }
      if (before !== null && shown === last) { toc.scrollTop += last.link.getBoundingClientRect().top - before; }
      var b = toc.getBoundingClientRect(), r = shown.link.getBoundingClientRect();
      if (r.top < b.top + 20 || r.bottom > b.bottom - 50) { toc.scrollTop += r.top - b.top - b.height / 3; }
    }
    var ticking = false;
    function queue() { if (!ticking) { ticking = true; requestAnimationFrame(update); } }
    window.addEventListener("scroll", queue, { passive: true });
    window.addEventListener("resize", queue);
    window.addEventListener("hashchange", queue);
    inner.addEventListener("click", function (e) {
      if (e.target.closest("a")) { curHead = null; setTimeout(queue, 0); }
    });

    /* "Protocols only" hides and shows headings: take stock again when it is switched. */
    var wasOnly = document.body.classList.contains("cr-clauses-only");
    new MutationObserver(function () {
      var now = document.body.classList.contains("cr-clauses-only");
      if (now === wasOnly) { return; }
      wasOnly = now;
      setTimeout(function () {
        collect();
        all.forEach(function (h) {
          if (h.tagName === "H4" && nodes[h.id]) { nodes[h.id].li.hidden = h.offsetParent === null; }
        });
        curHead = null; queue();
      }, 0);
    }).observe(document.body, { attributes: true, attributeFilter: ["class"] });

    update();
  }
  /* diamond-lane.js sets the page up when the HTML has loaded; run after it. */
  if (document.readyState === "complete") { init(); }
  else { window.addEventListener("load", init); }
})();
