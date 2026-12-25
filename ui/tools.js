/* RISHI PDF - Tools (merge, split, compress, image, pages, sign) */
(function () {
  var sheet = document.getElementById('toolsheet');
  if (!sheet) return;
  var titleEl = document.getElementById('tstitle');
  var bodyEl = document.getElementById('tsbody');
  var backEl = document.getElementById('tsback');
  var closeEl = document.getElementById('tsclose');
  var nav = [];

  function toast(msg, ms) {
    var t = document.getElementById('toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('on');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.classList.remove('on'); }, ms || 2800);
  }
  window.__rishiToast = toast;

  function h(tag, cls, txt) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (txt !== undefined) e.textContent = txt;
    return e;
  }
  function mkBtn(txt, cls, fn) {
    var b = h('button', cls || 'tsbtn', txt);
    b.onclick = fn;
    return b;
  }
  function paint() {
    var top = nav[nav.length - 1];
    if (!top) { closeSheet(); return; }
    titleEl.textContent = top.t;
    backEl.style.display = nav.length > 1 ? 'inline-flex' : 'none';
    bodyEl.innerHTML = '';
    top.r(bodyEl);
    sheet.classList.add('on');
    sheet.style.display = 'flex';
  }
  function openGrid() { nav = [{ t: 'Tools', r: grid }]; paint(); }
  function push(title, render) { nav.push({ t: title, r: render }); paint(); }
  function back() { if (nav.length > 1) { nav.pop(); paint(); } else closeSheet(); }
  function closeSheet() { sheet.classList.remove('on'); sheet.style.display = 'none'; }
  backEl.onclick = back;
  closeEl.onclick = closeSheet;
  sheet.addEventListener('click', function (e) { if (e.target === sheet) closeSheet(); });

  // button se seedha bhi bandho (agar inline handler kisi wajah se na chale)
  (function () {
    var mb = document.getElementById('mbTools');
    if (mb) mb.addEventListener('click', function () { openGrid(); });
    var tb = document.getElementById('toolsBtn');
    if (tb) tb.addEventListener('click', function () { openGrid(); });
  })();

  window.__rishiTools = {
    isOpen: function () { return sheet && sheet.style.display === 'flex'; }, open: openGrid, close: closeSheet,
    show: function (title, render) { nav = [{ t: title, r: render }]; paint(); },
    push: function (title, render) { push(title, render); } };

  var ICONS = {
    merge: '<path d="M7 4h6l4 4v12H7z"/><path d="M13 4v4h4"/>',
    split: '<rect x="4" y="4" width="7" height="16" rx="1"/><rect x="13" y="4" width="7" height="16" rx="1"/>',
    compress: '<path d="M12 3v6m0 0l-3-3m3 3l3-3"/><path d="M12 21v-6m0 0l-3 3m3-3l3 3"/><rect x="4" y="10" width="16" height="4" rx="1"/>',
    toimg: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="M4 18l5-5 4 4 3-2 4 4"/>',
    fromimg: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M8 12h8M12 8v8"/>',
    pages: '<rect x="4" y="3" width="10" height="13" rx="1.4"/><rect x="10" y="8" width="10" height="13" rx="1.4"/>',
    sign: '<path d="M4 19c4-1 5-9 8-9s2 6 4 6 2-3 4-4"/><path d="M4 21h16"/>',
    lock: '<rect x="5" y="10" width="14" height="10" rx="2"/><path d="M8 10V7a4 4 0 018 0v3"/>',
    print: '<path d="M7 9V4h10v5"/><rect x="4" y="9" width="16" height="7" rx="2"/><path d="M7 16h10v5H7z"/>'
  };
  var TOOLS = [
    { id: 'merge', t: 'Merge', s: 'PDF jodo' },
    { id: 'split', t: 'Split', s: 'Pages alag' },
    { id: 'compress', t: 'Compress', s: 'Size chhota' },
    { id: 'toimg', t: 'PDF to image', s: 'PNG / JPG' },
    { id: 'fromimg', t: 'Image to PDF', s: 'Photo se PDF' },
    { id: 'pages', t: 'Pages', s: 'Hatao / ghumao' },
    { id: 'sign', t: 'Sign', s: 'Signature' },
    { id: 'lock', t: 'Lock', s: 'Password' },
    { id: 'print', t: 'Print', s: 'Printer' }
  ];

  var isMobileUA = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
  function grid(box) {
    var g = h('div', 'tsgrid');
    TOOLS.forEach(function (it) {
      if (it.id === 'print' && !isMobileUA) return;
      var tile = h('button', 'tstile' + (it.soon ? ' soon' : ''));
      tile.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + ICONS[it.id] + '</svg>';
      if (it.soon) tile.appendChild(h('i', 'soonbadge', 'jald'));
      tile.appendChild(h('b', '', it.t));
      tile.appendChild(h('span', '', it.s));
      tile.onclick = function () { pick(it.id); };
      g.appendChild(tile);
    });
    box.appendChild(g);
  }

  function pick(id) {
    if (id === 'merge') return push('Merge', mergeScreen);
    if (id === 'split') return push('Split', splitScreen);
    if (id === 'compress') return push('Compress', compressScreen);
    if (id === 'toimg') return push('PDF to image', toImgScreen);
    if (id === 'fromimg') return push('Image to PDF', fromImgScreen);
    if (id === 'pages') return push('Pages', pagesScreen);
    if (id === 'sign') return push('Sign', signScreen);
    if (id === 'lock') return push('Lock', lockScreen);
    if (id === 'print') return push('Print', printScreen);
  }

  function notYet(title, msg) {
    return function (box) {
      box.appendChild(h('div', 'tsnote', msg));
      box.appendChild(mkBtn('Theek hai', 'tsbtn', back));
    };
  }

  function docInfo() {
    if (!window.__rishiDocInfo) return null;
    try { return window.__rishiDocInfo(); } catch (e) { return null; }
  }
  function needDoc(box, then) {
    var d = docInfo();
    if (!d || !d.pages) {
      box.appendChild(h('div', 'tsnote', 'Pehle koi PDF kholo, phir ye tool chalao.'));
      box.appendChild(mkBtn('PDF kholo', 'tsbtn pri', function () { closeSheet(); if (window.rishiPdf) window.rishiPdf.openMain(); }));
      return;
    }
    then(d);
  }
  async function docBytes() {
    if (window.__rishiDocBytes) {
      var b = await window.__rishiDocBytes();
      if (b && b.length) return b;
    }
    throw new Error('PDF ke bytes nahi mile');
  }
  function stamp() {
    var d = new Date();
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getDate() + '-' + (d.getMonth() + 1) + '-' + String(d.getFullYear()).slice(2) + ' ' + p(d.getHours()) + '.' + p(d.getMinutes());
  }
  async function savePdf(name, bytes) {
    var up = await window.rishiPdf.libraryPut(name, bytes);
    if (!up || !up.ok) throw new Error((up && up.error) || 'save nahi hua');
    var ex = await window.rishiPdf.exportCopy(up.path, name, 'pdf');
    if (window.__rishiHome && window.__rishiHome.refresh) { try { window.__rishiHome.refresh(); } catch (e) { } }
    return { up: up, ex: ex };
  }
  function whereMsg(ex) {
    if (ex && ex.ok && ex.public) return 'Documents/RISHI PDF';
    return 'app ki library';
  }
  function progress(box) {
    var p = h('div', 'tsprog', '');
    box.appendChild(p);
    return function (txt) { p.textContent = txt || ''; };
  }
  function lib() {
    if (!window.PDFLib) throw new Error('pdf-lib load nahi hua');
    return window.PDFLib;
  }
  async function loadPdfLib(bytes) {
    return await lib().PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
  }
  function b64(bytes) {
    var s = '', a = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    for (var i = 0; i < a.length; i += 0x8000) s += String.fromCharCode.apply(null, a.subarray(i, Math.min(i + 0x8000, a.length)));
    return btoa(s);
  }
  function parseRanges(txt, max) {
    var out = [], parts = String(txt || '').split(',');
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i].trim();
      if (!p) continue;
      var m = p.match(/^(\d+)\s*-\s*(\d+)$/);
      if (m) {
        var a = parseInt(m[1], 10), z = parseInt(m[2], 10);
        if (a > z) { var t = a; a = z; z = t; }
        for (var k = a; k <= z; k++) if (k >= 1 && k <= max) out.push(k - 1);
      } else if (/^\d+$/.test(p)) {
        var n = parseInt(p, 10);
        if (n >= 1 && n <= max) out.push(n - 1);
      }
    }
    return out;
  }

  async function mergeScreen(box) {
    var r = await window.rishiPdf.libraryList();
    var items = (r && r.items) || [];
    var dev = [];
    try { var d = await window.rishiPdf.deviceScan(); dev = (d && d.items) || []; } catch (e) { }
    var all = items.slice();
    dev.forEach(function (x) {
      var dup = false;
      for (var i = 0; i < all.length; i++) if (all[i].path === x.path) dup = true;
      if (!dup) all.push(x);
    });
    if (!all.length) {
      box.appendChild(h('div', 'tsnote', 'Koi PDF nahi mila. Pehle "PDF kholo" se PDF add karo.'));
      box.appendChild(mkBtn('PDF kholo', 'tsbtn pri', function () { closeSheet(); window.rishiPdf.openMain(); }));
      return;
    }
    box.appendChild(h('div', 'tshint', 'Jis order me jodna hai usi order me tick karo.'));
    var order = [];
    var listEl = h('div', 'tslist');
    all.forEach(function (it) {
      var row = h('div', 'tsrow');
      var cb = h('input');
      cb.type = 'checkbox';
      var wrap = h('div', 'tsrowtxt');
      wrap.appendChild(h('div', 'tsrowname', it.name.replace(/\.pdf$/i, '')));
      wrap.appendChild(h('div', 'tsrowmeta', it.size ? (it.size / 1048576).toFixed(1) + ' MB' : ''));
      var badge = h('span', 'tsbadge', '');
      row.setAttribute('data-p', it.path);
      function sync() {
        var rows = listEl.querySelectorAll('.tsrow');
        for (var i = 0; i < rows.length; i++) {
          var rr = rows[i];
          var p = rr.getAttribute('data-p');
          var k = order.indexOf(p);
          var b = rr.querySelector('.tsbadge');
          if (b) b.textContent = k >= 0 ? String(k + 1) : '';
          var c = rr.querySelector('input');
          if (c) c.checked = k >= 0;
        }
      }
      cb.onchange = function () {
        if (cb.checked) order.push(it.path);
        else order = order.filter(function (p) { return p !== it.path; });
        sync();
      };
      row.appendChild(cb);
      row.appendChild(wrap);
      row.appendChild(badge);
      row.onclick = function (e) { if (e.target !== cb) { cb.checked = !cb.checked; cb.onchange(); } };
      listEl.appendChild(row);
    });
    box.appendChild(listEl);
    var pg = progress(box);
    var go = mkBtn('Merge karo', 'tsbtn pri', async function () {
      if (order.length < 2) { toast('Kam se kam 2 PDF chuno'); return; }
      go.disabled = true;
      try {
        var L = lib();
        var out = await L.PDFDocument.create();
        for (var i = 0; i < order.length; i++) {
          pg('Jod raha hoon ' + (i + 1) + '/' + order.length + '...');
          var rb = await window.rishiPdf.bytes(order[i]);
          if (!rb || !rb.ok) throw new Error('PDF padh nahi paya');
          var src = await loadPdfLib(rb.data);
          var pages = await out.copyPages(src, src.getPageIndices());
          pages.forEach(function (p) { out.addPage(p); });
        }
        pg('Save ho raha hai...');
        var outBytes = await out.save();
        var name = 'Merged ' + stamp() + '.pdf';
        var res = await savePdf(name, outBytes);
        pg('');
        toast('Merge ho gaya: ' + name + ' (' + whereMsg(res.ex) + ')', 3600);
        back();
      } catch (e) {
        pg('');
        toast('Merge fail: ' + (e && e.message ? e.message : e), 4000);
      }
      go.disabled = false;
    });
    box.appendChild(go);
  }


  // ---------- qpdf (lock / unlock) ----------
  var qpdfMod = null;
  async function qpdf() {
    if (qpdfMod) return qpdfMod;
    if (typeof Module !== 'function') throw new Error('qpdf load nahi hua');
    qpdfMod = await Module({ locateFile: function (f) { return 'vendor/' + f; } });
    return qpdfMod;
  }
  async function qpdfFile(bytes, args, inName, outName) {
    var m = await qpdf();
    try { m.FS.unlink(inName); } catch (e) { }
    try { m.FS.unlink(outName); } catch (e) { }
    m.FS.writeFile(inName, new Uint8Array(bytes));
    var rc = m.callMain(args);
    if (rc !== 0) throw new Error('qpdf exit ' + rc);
    var out = m.FS.readFile(outName);
    try { m.FS.unlink(inName); } catch (e) { }
    try { m.FS.unlink(outName); } catch (e) { }
    return out;
  }

  function splitScreen(box) {
    needDoc(box, function (info) {
      box.appendChild(h('div', 'tshint', 'Is PDF me ' + info.pages + ' page hain.'));
      var mode = h('select', 'tssel');
      mode.innerHTML = '<option value="each">Har page alag PDF</option><option value="range">Range se (jaise 1-3, 4-8)</option>';
      box.appendChild(mode);
      var inp = h('input', 'tsinput');
      inp.placeholder = '1-3, 4-8';
      inp.style.display = 'none';
      mode.onchange = function () { inp.style.display = mode.value === 'range' ? 'block' : 'none'; };
      box.appendChild(inp);
      var pg = progress(box);
      var go = mkBtn('Split karo', 'tsbtn pri', async function () {
        go.disabled = true;
        try {
          var bytes = await docBytes();
          var src = await loadPdfLib(bytes);
          var L = lib();
          var groups = [];
          if (mode.value === 'each') {
            for (var i = 0; i < src.getPageCount(); i++) groups.push({ name: 'Page ' + (i + 1), idx: [i] });
          } else {
            var parts = String(inp.value || '').split(',');
            for (var p = 0; p < parts.length; p++) {
              var one = parseRanges(parts[p], src.getPageCount());
              if (one.length) groups.push({ name: parts[p].trim().replace(/\s+/g, ''), idx: one });
            }
          }
          if (!groups.length) { toast('Page range theek likho'); go.disabled = false; return; }
          var base = (info.name || 'PDF').replace(/\.pdf$/i, '');
          for (var g = 0; g < groups.length; g++) {
            pg('Save ' + (g + 1) + '/' + groups.length + '...');
            var out = await L.PDFDocument.create();
            var pages = await out.copyPages(src, groups[g].idx);
            pages.forEach(function (x) { out.addPage(x); });
            var nb = await out.save();
            await savePdf(base + ' - ' + groups[g].name + '.pdf', nb);
          }
          pg('');
          toast(groups.length + ' PDF bane (' + base + ' ...)', 3600);
          back();
        } catch (e) {
          pg('');
          toast('Split fail: ' + (e && e.message ? e.message : e), 4000);
        }
        go.disabled = false;
      });
      box.appendChild(go);
    });
  }

  function compressScreen(box) {
    needDoc(box, function (info) {
      box.appendChild(h('div', 'tshint', 'Pages ko image bana kar naya PDF banta hai. Text select nahi rahega, isliye quality wala option chuno.'));
      var q = h('select', 'tssel');
      q.innerHTML = '<option value="high">High quality (bada file)</option><option value="mid" selected>Balanced</option><option value="small">Sabse chhota</option>';
      box.appendChild(q);
      var pg = progress(box);
      var go = mkBtn('Compress karo', 'tsbtn pri', async function () {
        go.disabled = true;
        try {
          var bytes = await docBytes();
          var L = lib();
          var cfg = q.value === 'high' ? { s: 2.0, j: 0.86 } : q.value === 'small' ? { s: 1.1, j: 0.5 } : { s: 1.5, j: 0.68 };
          pdfjsLib.GlobalWorkerOptions.workerSrc = 'pdfjs/pdf.worker.min.js';
          var doc = await pdfjsLib.getDocument({ data: new Uint8Array(bytes), isEvalSupported: false }).promise;
          var out = await L.PDFDocument.create();
          for (var n = 1; n <= doc.numPages; n++) {
            pg('Page ' + n + '/' + doc.numPages + '...');
            var page = await doc.getPage(n);
            var vp0 = page.getViewport({ scale: 1 });
            var vp = page.getViewport({ scale: cfg.s });
            var cv = document.createElement('canvas');
            cv.width = Math.max(1, Math.round(vp.width));
            cv.height = Math.max(1, Math.round(vp.height));
            var cx = cv.getContext('2d');
            cx.fillStyle = '#fff';
            cx.fillRect(0, 0, cv.width, cv.height);
            await page.render({ canvasContext: cx, viewport: vp }).promise;
            var dataUrl = cv.toDataURL('image/jpeg', cfg.j);
            var bin = atob(dataUrl.split(',')[1]);
            var arr = new Uint8Array(bin.length);
            for (var k = 0; k < bin.length; k++) arr[k] = bin.charCodeAt(k);
            var img = await out.embedJpg(arr);
            var np = out.addPage([vp0.width, vp0.height]);
            np.drawImage(img, { x: 0, y: 0, width: vp0.width, height: vp0.height });
          }
          try { doc.destroy(); } catch (e) { }
          pg('Save ho raha hai...');
          var nb = await out.save();
          var name = (info.name || 'PDF').replace(/\.pdf$/i, '') + ' (compressed).pdf';
          var res = await savePdf(name, nb);
          pg('');
          toast('Compress ho gaya: ' + (bytes.length / 1048576).toFixed(1) + ' MB se ' + (nb.length / 1048576).toFixed(1) + ' MB (' + whereMsg(res.ex) + ')', 4200);
          back();
        } catch (e) {
          pg('');
          toast('Compress fail: ' + (e && e.message ? e.message : e), 4000);
        }
        go.disabled = false;
      });
      box.appendChild(go);
    });
  }

  function toImgScreen(box) {
    needDoc(box, function (info) {
      box.appendChild(h('div', 'tshint', 'Har page ki image banti hai. Phone par "Pictures/RISHI PDF" folder me jayegi.'));
      var fmt = h('select', 'tssel');
      fmt.innerHTML = '<option value="png">PNG (saaf)</option><option value="jpeg">JPG (chhota)</option>';
      box.appendChild(fmt);
      var q = h('select', 'tssel');
      q.innerHTML = '<option value="2">High (2x)</option><option value="1.5" selected>Normal</option><option value="1">Chhota</option>';
      box.appendChild(q);
      var pg = progress(box);
      var go = mkBtn('Images banao', 'tsbtn pri', async function () {
        go.disabled = true;
        try {
          var bytes = await docBytes();
          pdfjsLib.GlobalWorkerOptions.workerSrc = 'pdfjs/pdf.worker.min.js';
          var doc = await pdfjsLib.getDocument({ data: new Uint8Array(bytes), isEvalSupported: false }).promise;
          var base = (info.name || 'PDF').replace(/\.pdf$/i, '');
          var last = null, made = 0;
          for (var n = 1; n <= doc.numPages; n++) {
            pg('Page ' + n + '/' + doc.numPages + '...');
            var page = await doc.getPage(n);
            var vp = page.getViewport({ scale: parseFloat(q.value) });
            var cv = document.createElement('canvas');
            cv.width = Math.max(1, Math.round(vp.width));
            cv.height = Math.max(1, Math.round(vp.height));
            var cx = cv.getContext('2d');
            cx.fillStyle = '#fff';
            cx.fillRect(0, 0, cv.width, cv.height);
            await page.render({ canvasContext: cx, viewport: vp }).promise;
            var url = cv.toDataURL(fmt.value === 'png' ? 'image/png' : 'image/jpeg', 0.92);
            var bin = atob(url.split(',')[1]);
            var arr = new Uint8Array(bin.length);
            for (var k = 0; k < bin.length; k++) arr[k] = bin.charCodeAt(k);
            var ext = fmt.value === 'png' ? '.png' : '.jpg';
            last = await window.rishiPdf.exportBytes(base + ' - page ' + n + ext, 'image', b64(arr));
            made++;
          }
          try { doc.destroy(); } catch (e) { }
          pg('');
          if (last && last.ok) {
            toast(made + ' images ban gayi (' + (last.public ? 'Pictures/RISHI PDF' : 'app folder') + ')', 4200);
          } else {
            toast('Images save nahi hui: ' + ((last && last.error) || 'unknown'), 4200);
          }
          back();
        } catch (e) {
          pg('');
          toast('Image fail: ' + (e && e.message ? e.message : e), 4000);
        }
        go.disabled = false;
      });
      box.appendChild(go);
    });
  }

  function fromImgScreen(box) {
    box.appendChild(h('div', 'tshint', 'Photos chuno - ek PDF ban jayegi (A4 page, photo poora fit).'));
    var files = [];
    var listEl = h('div', 'tslist');
    box.appendChild(listEl);
    var pickBtn = mkBtn('Photos chuno', 'tsbtn', function () {
      var inp = document.createElement('input');
      inp.type = 'file';
      inp.accept = 'image/*';
      inp.multiple = true;
      inp.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0';
      document.body.appendChild(inp);
      inp.onchange = function () {
        files = Array.prototype.slice.call(inp.files || []);
        listEl.innerHTML = '';
        files.forEach(function (f, i) {
          var row = h('div', 'tsrow');
          row.appendChild(h('div', 'tsrowname', (i + 1) + '. ' + f.name));
          row.appendChild(h('div', 'tsrowmeta', (f.size / 1048576).toFixed(2) + ' MB'));
          listEl.appendChild(row);
        });
        if (inp.parentNode) inp.parentNode.removeChild(inp);
      };
      inp.click();
    });
    box.appendChild(pickBtn);
    var pg = progress(box);
    var go = mkBtn('PDF banao', 'tsbtn pri', async function () {
      if (!files.length) { toast('Pehle photos chuno'); return; }
      go.disabled = true;
      try {
        var L = lib();
        var out = await L.PDFDocument.create();
        for (var i = 0; i < files.length; i++) {
          pg('Photo ' + (i + 1) + '/' + files.length + '...');
          var buf = new Uint8Array(await files[i].arrayBuffer());
          var img = null;
          var isPng = /png$/i.test(files[i].type) || /\.png$/i.test(files[i].name);
          try { img = isPng ? await out.embedPng(buf) : await out.embedJpg(buf); }
          catch (e) {
            var bmp = await new Promise(function (res, rej) {
              var u = URL.createObjectURL(files[i]);
              var im = new Image();
              im.onload = function () { res(im); };
              im.onerror = rej;
              im.src = u;
            });
            var cv = document.createElement('canvas');
            cv.width = bmp.width; cv.height = bmp.height;
            cv.getContext('2d').drawImage(bmp, 0, 0);
            var du = cv.toDataURL('image/jpeg', 0.92);
            var bin = atob(du.split(',')[1]);
            var arr = new Uint8Array(bin.length);
            for (var k = 0; k < bin.length; k++) arr[k] = bin.charCodeAt(k);
            img = await out.embedJpg(arr);
          }
          var A4 = [595.28, 841.89];
          var page = out.addPage(A4);
          var s = Math.min(A4[0] / img.width, A4[1] / img.height);
          var w = img.width * s, hh = img.height * s;
          page.drawImage(img, { x: (A4[0] - w) / 2, y: (A4[1] - hh) / 2, width: w, height: hh });
        }
        pg('Save ho raha hai...');
        var nb = await out.save();
        var name = 'Photos ' + stamp() + '.pdf';
        var res = await savePdf(name, nb);
        pg('');
        toast('PDF ban gayi: ' + name + ' (' + whereMsg(res.ex) + ')', 4000);
        back();
      } catch (e) {
        pg('');
        toast('PDF fail: ' + (e && e.message ? e.message : e), 4000);
      }
      go.disabled = false;
    });
    box.appendChild(go);
  }

  function pagesScreen(box) {
    needDoc(box, function (info) {
      var sel = {};
      var gridEl = h('div', 'tspages');
      box.appendChild(gridEl);
      var actions = h('div', 'tsactions');
      box.appendChild(actions);
      var pg = progress(box);
      (async function () {
        try {
          var bytes = await docBytes();
          pdfjsLib.GlobalWorkerOptions.workerSrc = 'pdfjs/pdf.worker.min.js';
          var doc = await pdfjsLib.getDocument({ data: new Uint8Array(bytes), isEvalSupported: false }).promise;
          for (var n = 1; n <= doc.numPages; n++) {
            (function (n) {
              var cell = h('div', 'tspage');
              var cv = h('canvas');
              cv.width = 120; cv.height = 160;
              cell.appendChild(cv);
              cell.appendChild(h('span', 'tspnum', String(n)));
              cell.onclick = function () {
                sel[n - 1] = !sel[n - 1];
                cell.classList.toggle('on', !!sel[n - 1]);
              };
              gridEl.appendChild(cell);
              doc.getPage(n).then(function (page) {
                var vp0 = page.getViewport({ scale: 1 });
                var vp = page.getViewport({ scale: 120 / vp0.width });
                cv.width = Math.round(vp.width);
                cv.height = Math.round(vp.height);
                var cx = cv.getContext('2d');
                cx.fillStyle = '#fff';
                cx.fillRect(0, 0, cv.width, cv.height);
                page.render({ canvasContext: cx, viewport: vp }).promise.catch(function () { });
              }).catch(function () { });
            })(n);
          }
        } catch (e) {
          toast('Pages load nahi hue: ' + (e && e.message ? e.message : e), 4000);
        }
      })();

      function picked() {
        return Object.keys(sel).filter(function (k) { return sel[k]; }).map(function (k) { return parseInt(k, 10); }).sort(function (a, b) { return a - b; });
      }
      function baseName() { return (info.name || 'PDF').replace(/\.pdf$/i, ''); }

      actions.appendChild(mkBtn('Hatao', 'tsbtn', async function () {
        var del = picked();
        if (!del.length) { toast('Pehle page chuno'); return; }
        if (del.length >= info.pages) { toast('Saare page nahi hata sakte'); return; }
        try {
          pg('Save ho raha hai...');
          var bytes = await docBytes();
          var L = lib();
          var src = await loadPdfLib(bytes);
          var keep = [];
          for (var i = 0; i < src.getPageCount(); i++) if (del.indexOf(i) < 0) keep.push(i);
          var out = await L.PDFDocument.create();
          var pages = await out.copyPages(src, keep);
          pages.forEach(function (p) { out.addPage(p); });
          var nb = await out.save();
          var res = await savePdf(baseName() + ' (' + del.length + ' page hate).pdf', nb);
          pg('');
          toast('Save ho gaya (' + whereMsg(res.ex) + ')', 3600);
          back();
        } catch (e) { pg(''); toast('Fail: ' + (e && e.message ? e.message : e), 4000); }
      }));

      actions.appendChild(mkBtn('Ghumao 90', 'tsbtn', async function () {
        var rot = picked();
        if (!rot.length) { toast('Pehle page chuno'); return; }
        try {
          pg('Save ho raha hai...');
          var bytes = await docBytes();
          var L = lib();
          var src = await loadPdfLib(bytes);
          rot.forEach(function (i) {
            var p = src.getPage(i);
            var cur = p.getRotation().angle || 0;
            p.setRotation(L.degrees((cur + 90) % 360));
          });
          var nb = await src.save();
          var res = await savePdf(baseName() + ' (ghumaya).pdf', nb);
          pg('');
          toast('Save ho gaya (' + whereMsg(res.ex) + ')', 3600);
          back();
        } catch (e) { pg(''); toast('Fail: ' + (e && e.message ? e.message : e), 4000); }
      }));

      actions.appendChild(mkBtn('Alag PDF', 'tsbtn pri', async function () {
        var ext = picked();
        if (!ext.length) { toast('Pehle page chuno'); return; }
        try {
          pg('Save ho raha hai...');
          var bytes = await docBytes();
          var L = lib();
          var src = await loadPdfLib(bytes);
          var out = await L.PDFDocument.create();
          var pages = await out.copyPages(src, ext);
          pages.forEach(function (p) { out.addPage(p); });
          var nb = await out.save();
          var res = await savePdf(baseName() + ' (' + ext.length + ' page).pdf', nb);
          pg('');
          toast('Save ho gaya (' + whereMsg(res.ex) + ')', 3600);
          back();
        } catch (e) { pg(''); toast('Fail: ' + (e && e.message ? e.message : e), 4000); }
      }));
    });
  }


  function lockScreen(box) {
    needDoc(box, function (info) {
      box.appendChild(h('div', 'tshint', 'Password lagane par PDF kholne ke liye password maangega. Password bhool gaye to file khud nahi khulegi - yaad rakhna.'));
      var p1 = h('input', 'tsinput');
      p1.type = 'password';
      p1.placeholder = 'Naya password';
      box.appendChild(p1);
      var pg = progress(box);
      var go = mkBtn('Password laga kar save karo', 'tsbtn pri', async function () {
        var pw = String(p1.value || '').trim();
        if (pw.length < 4) { toast('Kam se kam 4 akshar ka password'); return; }
        go.disabled = true;
        try {
          pg('Lock ho raha hai...');
          var bytes = await docBytes();
          var out = await qpdfFile(bytes, ['--encrypt', pw, pw, '256', '--', 'in.pdf', 'out.pdf'], 'in.pdf', 'out.pdf');
          var name = (info.name || 'PDF').replace(/\.pdf$/i, '') + ' (locked).pdf';
          var res = await savePdf(name, out);
          pg('');
          toast('Lock ho gaya: ' + name + ' (' + whereMsg(res.ex) + ')', 4200);
          back();
        } catch (e) {
          pg('');
          toast('Lock fail: ' + (e && e.message ? e.message : e), 4000);
        }
        go.disabled = false;
      });
      box.appendChild(go);

      box.appendChild(h('div', 'tshint', 'Pehle se locked PDF ka password hataana hai? Purana password daalo.'));
      var p2 = h('input', 'tsinput');
      p2.type = 'password';
      p2.placeholder = 'Purana password';
      box.appendChild(p2);
      var go2 = mkBtn('Password hatao', 'tsbtn', async function () {
        var pw = String(p2.value || '').trim();
        if (!pw) { toast('Password daalo'); return; }
        go2.disabled = true;
        try {
          pg('Lock hata raha hoon...');
          var bytes = await docBytes();
          var out = await qpdfFile(bytes, ['--password=' + pw, '--decrypt', 'in.pdf', 'out.pdf'], 'in.pdf', 'out.pdf');
          var name = (info.name || 'PDF').replace(/\.pdf$/i, '') + ' (unlocked).pdf';
          var res = await savePdf(name, out);
          pg('');
          toast('Lock hat gaya: ' + name + ' (' + whereMsg(res.ex) + ')', 4200);
          back();
        } catch (e) {
          pg('');
          toast('Password galat lagta hai ya file locked nahi hai', 4200);
        }
        go2.disabled = false;
      });
      box.appendChild(go2);
    });
  }


  function printScreen(box) {
    needDoc(box, function (info) {
      box.appendChild(h('div', 'tshint', 'Phone ke print system se print hoga - Wi-Fi printer ya "Save as PDF" dono chalenge.'));
      var pg = progress(box);
      var go = mkBtn('Print karo', 'tsbtn pri', async function () {
        go.disabled = true;
        try {
          pg('Print dialog khol raha hoon...');
          var bytes = await docBytes();
          var name = (info.name || 'PDF').replace(/\.pdf$/i, '');
          var r = await window.rishiPdf.printPdf(name + '.pdf', b64(bytes));
          pg('');
          if (r && r.ok) toast('Print dialog khul gaya', 3200);
          else toast('Print fail: ' + ((r && r.error) || 'unknown'), 4200);
          back();
        } catch (e) {
          pg('');
          toast('Print fail: ' + (e && e.message ? e.message : e), 4200);
        }
        go.disabled = false;
      });
      box.appendChild(go);
    });
  }

  function signScreen(box) {
    needDoc(box, function (info) {
      box.appendChild(h('div', 'tshint', 'Neeche apna signature banao (ungli se). Save karne par page ' + info.page + ' par lagega.'));
      var wrap = h('div', 'tssign');
      var cv = h('canvas');
      cv.width = 620; cv.height = 220;
      wrap.appendChild(cv);
      box.appendChild(wrap);
      var ctx = cv.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, cv.width, cv.height);
      ctx.strokeStyle = '#101d31';
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      var drawing = false, last = null, empty = true;
      function pos(e) {
        var r = cv.getBoundingClientRect();
        return { x: (e.clientX - r.left) * (cv.width / r.width), y: (e.clientY - r.top) * (cv.height / r.height) };
      }
      cv.addEventListener('pointerdown', function (e) { drawing = true; last = pos(e); try { cv.setPointerCapture(e.pointerId); } catch (_) { } });
      cv.addEventListener('pointermove', function (e) {
        if (!drawing) return;
        var p = pos(e);
        ctx.beginPath();
        ctx.moveTo(last.x, last.y);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
        last = p;
        empty = false;
      });
      cv.addEventListener('pointerup', function () { drawing = false; });
      cv.addEventListener('pointercancel', function () { drawing = false; });
      var row = h('div', 'tsactions');
      row.appendChild(mkBtn('Saaf karo', 'tsbtn', function () {
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, cv.width, cv.height);
        empty = true;
      }));
      box.appendChild(row);
      var pg = progress(box);
      var go = mkBtn('Signature laga kar save karo', 'tsbtn pri', async function () {
        if (empty) { toast('Pehle signature banao'); return; }
        go.disabled = true;
        try {
          pg('Save ho raha hai...');
          var bytes = await docBytes();
          var L = lib();
          var doc = await loadPdfLib(bytes);
          var idx = Math.min(Math.max((info.page || 1) - 1, 0), doc.getPageCount() - 1);
          var page = doc.getPage(idx);
          var png = cv.toDataURL('image/png');
          var bin = atob(png.split(',')[1]);
          var arr = new Uint8Array(bin.length);
          for (var k = 0; k < bin.length; k++) arr[k] = bin.charCodeAt(k);
          var img = await doc.embedPng(arr);
          var pw = page.getWidth(), ph = page.getHeight();
          var w = pw * 0.34;
          var hh = w * (img.height / img.width);
          page.drawImage(img, { x: pw - w - pw * 0.06, y: ph * 0.07, width: w, height: hh });
          var nb = await doc.save();
          var name = (info.name || 'PDF').replace(/\.pdf$/i, '') + ' (signed).pdf';
          var res = await savePdf(name, nb);
          pg('');
          toast('Signature lag gaya: ' + name + ' (' + whereMsg(res.ex) + ')', 4000);
          back();
        } catch (e) {
          pg('');
          toast('Sign fail: ' + (e && e.message ? e.message : e), 4000);
        }
        go.disabled = false;
      });
      box.appendChild(go);
    });
  }
})();
