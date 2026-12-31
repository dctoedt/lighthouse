/* book-layout.js - PROTOTYPE companion to book-layout.css. Load AFTER diamond-lane.js (both "defer").
 * Adds an "In this Chapter" column and "you are here" highlighting. It reads the page that
 * org-mode and diamond-lane.js already produced and changes neither of them. */
(function () {
  "use strict";
  function init() {
    var root = document.documentElement, toc = document.getElementById("lighthouse-toc");
    var inner = document.getElementById("lighthouse-toc-inner");
    if (!toc || !inner) { return; }
    root.classList.add("bk-on");
    var wide = window.matchMedia("(min-width: 1200px)");

    /* Heading text without the site's own buttons, footnote marks and Cite links. */
    function label(h) {
      var c = h.cloneNode(true);
      c.querySelectorAll("button, sup, [class*='section-number-']").forEach(function (n) { n.remove(); });
      var num = h.querySelector("[class*='section-number-']");
      return (num ? num.textContent.trim() + " " : "") + c.textContent.trim();
    }

    /* Left column: chapters only. */
    var bookTitle = document.querySelector("h1.title"), head = toc.querySelector("h2");
    if (bookTitle && head) { head.textContent = bookTitle.textContent; }
    var chapLi = {};
    [].forEach.call(inner.querySelectorAll(":scope > ul > li"), function (li) {
      var a = li.querySelector(":scope > a");
      if (!a) { return; }
      chapLi[decodeURIComponent((a.getAttribute("href") || "").slice(1))] = li;
      /* In the drawer, a first click only expands an entry. In the pinned column it navigates. */
      a.addEventListener("click", function (e) { if (wide.matches) { e.stopImmediatePropagation(); } }, true);
    });

    /* Collapsible Parts. Org exports a Part as one more top-level heading, a sibling of its
       chapters. Any top-level entry whose title starts with "PART" (capitals) therefore collects
       the chapters after it, up to the next Part. Entries before the first Part stay as they are. */
    var partOf = {}, openPart = null, curPart = null;
    [].slice.call(inner.querySelectorAll(":scope > ul > li")).forEach(function (li) {
      var a = li.querySelector(":scope > a"), id = a && decodeURIComponent((a.getAttribute("href") || "").slice(1));
      if (a && /^\s*PART\b/.test(a.textContent)) {
        var btn = document.createElement("button"), ul = document.createElement("ul");
        btn.type = "button"; btn.className = "bk-part-btn";
        btn.textContent = a.textContent.trim();
        ul.className = "bk-chapters"; ul.id = "bk-chapters-" + id;
        btn.setAttribute("aria-controls", ul.id);
        li.classList.add("bk-part");
        li.replaceChild(btn, a); li.appendChild(ul);
        openPart = { li: li, btn: btn, ul: ul };
        setPart(openPart, false);
        btn.addEventListener("click", (function (p) { return function () { setPart(p, p.ul.hidden); }; })(openPart));
      } else if (openPart) { openPart.ul.appendChild(li); }
      if (openPart && id) { partOf[id] = openPart; }
    });
    function setPart(p, open) { p.ul.hidden = !open; p.btn.setAttribute("aria-expanded", open ? "true" : "false"); }
    /* Reading into a different Part opens it. A Part the reader closes stays closed until then. */
    function enterPart(p) {
      if (p === curPart) { return; }
      if (curPart) { curPart.li.classList.remove("bk-part-here"); }
      curPart = p;
      if (p) { p.li.classList.add("bk-part-here"); setPart(p, true); }
    }

    /* Right column. */
    var rail = document.createElement("nav");
    rail.id = "bk-rail";
    rail.setAttribute("aria-label", "In this Chapter");
    document.body.appendChild(rail);

    /* Displayed headings only: a hidden one has no position, which would mislead the search below. */
    var heads = [];
    function collect() {
      heads = [].slice.call(document.querySelectorAll("#content h2[id], #content h3[id], #content h4[id]"))
        .filter(function (h) { return h.offsetParent !== null; });
    }
    collect();
    var curH2 = null, curH3 = null, curH4 = null;

    function link(h) {
      var a = document.createElement("a");
      a.href = "#" + encodeURIComponent(h.id);
      a.textContent = label(h);
      a._h = h;
      return a;
    }
    function buildRail(h2) {
      rail.innerHTML = "";
      if (!h2) { return; }
      var i = heads.indexOf(h2) + 1, ul = document.createElement("ul"), n = 0;
      for (; i < heads.length && heads[i].tagName !== "H2"; i++) {
        if (heads[i].tagName !== "H3") { continue; }
        var li = document.createElement("li");
        li.appendChild(link(heads[i])); ul.appendChild(li); n++;
      }
      if (!n) { return; }
      var t = document.createElement("div");
      t.className = "bk-rail-head"; t.textContent = "In this Chapter";
      rail.appendChild(t); rail.appendChild(ul);
    }
    /* Sub-headings show only under the section being read. */
    function openSection(h3) {
      rail.querySelectorAll("ul ul").forEach(function (u) { u.remove(); });
      rail.querySelectorAll("a.bk-here").forEach(function (a) { a.classList.remove("bk-here"); });
      if (!h3) { return; }
      var a = [].find.call(rail.querySelectorAll("a"), function (x) { return x._h === h3; });
      if (!a) { return; }
      a.classList.add("bk-here");
      var ul = document.createElement("ul");
      for (var i = heads.indexOf(h3) + 1; i < heads.length && heads[i].tagName === "H4"; i++) {
        var li = document.createElement("li");
        li.appendChild(link(heads[i])); ul.appendChild(li);
      }
      if (ul.children.length) { a.parentNode.appendChild(ul); }
      keepVisible(rail, a);
    }
    function keepVisible(box, el) {
      if (el.offsetParent === null) { return; }   /* inside a closed Part */
      var b = box.getBoundingClientRect(), r = el.getBoundingClientRect();
      if (r.top < b.top + 30 || r.bottom > b.bottom - 60) { box.scrollTop += r.top - b.top - b.height / 3; }
    }

    /* Last heading above the reading line, by binary search: about a dozen position checks per
       update rather than thousands, so scrolling stays smooth on a very long page. */
    function current() {
      var lo = 0, hi = heads.length - 1, best = -1;
      while (lo <= hi) {
        var mid = (lo + hi) >> 1;
        if (heads[mid].getBoundingClientRect().top <= 120) { best = mid; lo = mid + 1; } else { hi = mid - 1; }
      }
      return best;
    }
    function update() {
      ticking = false;
      if (!wide.matches) { return; }
      var i = current(), h2 = null, h3 = null, h4 = null;
      for (; i >= 0 && !h2; i--) {
        var t = heads[i].tagName;
        if (t === "H2") { h2 = heads[i]; }
        else if (t === "H3" && !h3) { h3 = heads[i]; }
        else if (t === "H4" && !h4 && !h3) { h4 = heads[i]; }
      }
      if (h2 !== curH2) {
        if (curH2 && chapLi[curH2.id]) { chapLi[curH2.id].classList.remove("bk-here"); }
        curH2 = h2; curH3 = curH4 = null; buildRail(h2);
        enterPart((h2 && partOf[h2.id]) || null);
        if (h2 && chapLi[h2.id]) { chapLi[h2.id].classList.add("bk-here"); keepVisible(toc, chapLi[h2.id]); }
      }
      if (h3 !== curH3) { curH3 = h3; curH4 = null; openSection(h3); }
      if (h4 !== curH4) {
        curH4 = h4;
        rail.querySelectorAll("ul ul a").forEach(function (a) { a.classList.toggle("bk-here", a._h === h4); });
      }
    }
    var ticking = false;
    function queue() { if (!ticking) { ticking = true; requestAnimationFrame(update); } }
    window.addEventListener("scroll", queue, { passive: true });
    window.addEventListener("resize", queue);
    window.addEventListener("hashchange", queue);

    /* "Protocols only" hides and shows headings: take stock again when it is switched. */
    var wasOnly = document.body.classList.contains("cr-clauses-only");
    new MutationObserver(function () {
      var now = document.body.classList.contains("cr-clauses-only");
      if (now === wasOnly) { return; }
      wasOnly = now;
      setTimeout(function () {
        if (curH2 && chapLi[curH2.id]) { chapLi[curH2.id].classList.remove("bk-here"); }
        curH2 = curH3 = curH4 = null; rail.innerHTML = ""; collect(); queue();
      }, 0);
    }).observe(document.body, { attributes: true, attributeFilter: ["class"] });

    /* Shorten the right column while the Addendum panel is showing, so they don't overlap. */
    function panelRoom() {
      var p = document.querySelector(".cr-panel"), on = !!(p && !p.hidden);
      root.classList.toggle("bk-panel", on);
      if (on) { root.style.setProperty("--bk-panel-h", p.offsetHeight + "px"); }
    }
    var p = document.querySelector(".cr-panel");
    if (p) { new MutationObserver(panelRoom).observe(p, { childList: true, attributes: true, attributeFilter: ["hidden"] }); }
    panelRoom();
    update();
  }
  /* diamond-lane.js sets the page up at this point too; run just after it. */
  if (document.readyState === "complete") { init(); }
  else { window.addEventListener("load", init); }
})();
