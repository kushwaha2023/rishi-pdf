/* RISHI PDF - Home screen (phone ki PDFs, Recent, Favorite) */
(function () {
  var isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '') || window.matchMedia('(max-width: 760px)').matches;
  if (!isMobile) return;
  var homeEl = document.getElementById('home');
  if (!homeEl) return;

  var listEl = document.getElementById('homeList');
  var emptyEl = document.getElementById('homeEmpty');
  var tabsEl = document.getElementById('homeTabs');
  var subEl = document.getElementById('homeSub');
  var idx = { fav: [], recent: [] };
  var items = [];      // app library (phone me import ki hui PDFs)
  var dev = [];        // device storage se mili PDFs (agar access hai)
  var tab = 'home';
  var sortMode = 'date';
  var filterMode = 'all';
  var selMode = false;
  var sel = {};
  var lang = 'hing';
  var thumbs = {};
  var needPerm = false;
  var settingsObj = null;
  var askedNow = false;
  var appVer = '';
  try { window.rishiPdf.appVersion().then(function (v) { appVer = v; paint(); }).catch(function () { }); } catch (e) { }
  var jobs = [];
  var pending = {};
  var active = 0;

  function fmtSize(b) {
    if (b === undefined || b === null) return '';
    if (b < 1024) return b + ' B';
    if (b < 1048576) return Math.round(b / 1024) + ' KB';
    if (b < 1073741824) return (b / 1048576).toFixed(1) + ' MB';
    return (b / 1073741824).toFixed(2) + ' GB';
  }
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function fmtDate(ms) {
    if (!ms) return '';
    var d = new Date(ms), n = new Date();
    var one = 86400000;
    var d0 = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    var n0 = new Date(n.getFullYear(), n.getMonth(), n.getDate()).getTime();
    if (d0 === n0) return 'Aaj';
    if (n0 - d0 === one) return 'Kal';
    return d.getDate() + ' ' + MON[d.getMonth()] + (d.getFullYear() !== n.getFullYear() ? ' ' + d.getFullYear() : '');
  }

  function byName(name) {
    for (var i = 0; i < items.length; i++) if (items[i].name === name) return items[i];
    for (var j = 0; j < dev.length; j++) if (dev[j].name === name) return dev[j];
    return null;
  }
  function isFav(name) { return (idx.fav || []).indexOf(name) >= 0; }

  function saveIndex() { try { window.rishiPdf.settingsSet({ libIndex: idx }); } catch (_) {} }
  function markRecent(name) {
    idx.recent = (idx.recent || []).filter(function (r) { return r && r.name !== name; });
    idx.recent.unshift({ name: name, ts: Date.now() });
    idx.recent = idx.recent.slice(0, 80);
    saveIndex();
  }
  function toggleFav(name) {
    idx.fav = idx.fav || [];
    var k = idx.fav.indexOf(name);
    if (k >= 0) idx.fav.splice(k, 1); else idx.fav.push(name);
    saveIndex();
    paint();
  }

  // ---------- thumbnails ----------
  function wantThumb(canvas, item) {
    var c = thumbs[item.path];
    if (c) { drawThumb(canvas, c); return; }
    if (pending[item.path]) { pending[item.path].push(canvas); return; }
    pending[item.path] = [canvas];
    jobs.push({ canvas: canvas, item: item });
    pump();
  }
  function pump() {
    while (active < 2 && jobs.length) {
      (function (job) {
        active++;
        var done = false;
        var finish = function (img) {
          if (done) return;
          done = true;
          if (img) thumbs[job.item.path] = img;
          var waiters = pending[job.item.path] || [job.canvas];
          delete pending[job.item.path];
          for (var i = 0; i < waiters.length; i++) {
            if (img && waiters[i] && waiters[i].isConnected !== false) drawThumb(waiters[i], img);
          }
          active--;
          pump();
        };
        renderThumb(job.item).then(finish).catch(function () { finish(null); });
        setTimeout(function () { if (!done) finish(null); }, 20000);
      })(jobs.shift());
    }
  }
  function drawThumb(canvas, img) {
    var ctx = canvas.getContext('2d');
    var W = canvas.width, H = canvas.height;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, W, H);
    var s = Math.min(W / img.width, H / img.height);
    var w = img.width * s, h = img.height * s;
    ctx.drawImage(img, (W - w) / 2, (H - h) / 2, w, h);
  }
  function renderThumb(item) {
    return window.rishiPdf.bytes(item.path).then(function (r) {
      if (!r || !r.ok) return null;
      pdfjsLib.GlobalWorkerOptions.workerSrc = 'pdfjs/pdf.worker.min.js';
      return pdfjsLib.getDocument({ data: r.data, isEvalSupported: false }).promise.then(function (doc) {
        return doc.getPage(1).then(function (page) {
          var vp0 = page.getViewport({ scale: 1 });
          var vp = page.getViewport({ scale: 240 / vp0.width });
          var cv = document.createElement('canvas');
          cv.width = Math.max(1, Math.round(vp.width));
          cv.height = Math.max(1, Math.round(vp.height));
          var cx = cv.getContext('2d');
          cx.fillStyle = '#fff';
          cx.fillRect(0, 0, cv.width, cv.height);
          return page.render({ canvasContext: cx, viewport: vp }).promise.then(function () {
            var img = new Image();
            img.src = cv.toDataURL('image/jpeg', 0.72);
            return new Promise(function (res) { img.onload = function () { res(img); }; img.onerror = function () { res(null); }; });
          });
        }).then(function (img) { try { doc.destroy(); } catch (_) {} return img; });
      });
    }).catch(function () { return null; });
  }


  // ---------- multi-select ----------
  var selbar = null;
  function selCount() { return Object.keys(sel).length; }
  function setSel(on) {
    selMode = !!on;
    if (!selMode) sel = {};
    document.body.classList.toggle('selecting', selMode);
    if (pageElsRows()) { }
    Array.prototype.forEach.call(document.querySelectorAll('#homeList .hrow'), function (r) {
      r.classList.toggle('selon', !!(r.__path && sel[r.__path]));
    });
    updateSelBar();
  }
  function pageElsRows() { return document.querySelectorAll('#homeList .hrow'); }
  function toggleSel(item, row) {
    if (sel[item.path]) delete sel[item.path]; else sel[item.path] = item;
    if (row) row.classList.toggle('selon', !!sel[item.path]);
    if (!selCount()) { setSel(false); return; }
    updateSelBar();
  }
  function updateSelBar() {
    if (!selMode) {
      if (selbar && selbar.parentNode) selbar.parentNode.removeChild(selbar);
      selbar = null;
      return;
    }
    if (!selbar) {
      selbar = document.createElement('div');
      selbar.id = 'selbar';
      homeEl.insertBefore(selbar, listEl);
    }
    selbar.innerHTML = '';
    var n = mEl('span', 'seln', selCount() + ' chuni');
    selbar.appendChild(n);
    var bDel = mEl('button', 'selb', 'Delete');
    bDel.onclick = function () {
      var arr = Object.keys(sel).map(function (k) { return sel[k]; });
      if (!arr.length) return;
      selbar.innerHTML = '';
      selbar.appendChild(mEl('div', 'mlabel', arr.length + ' PDF delete karni hai? Phone ki files bhi jaayengi.'));
      var yes = mEl('button', 'selb danger', 'Haan, delete karo');
      yes.onclick = function () {
        var done = 0, left = arr.length;
        arr.forEach(function (it) {
          window.rishiPdf.deletePdf(it.path).then(function (r) {
            if (r && r.ok) done++;
            if (--left === 0) { tst(done + ' delete ho gayi'); setSel(false); refresh(); }
          });
        });
      };
      selbar.appendChild(yes);
      var no = mEl('button', 'selb', 'Cancel');
      no.onclick = function () { updateSelBar(); };
      selbar.appendChild(no);
    };
    selbar.appendChild(bDel);
    var bFav = mEl('button', 'selb', 'Favourite');
    bFav.onclick = function () {
      Object.keys(sel).forEach(function (k) { if (!isFav(sel[k].name)) toggleFav(sel[k].name); });
      tst('Favourite me daal diya'); setSel(false); refresh();
    };
    selbar.appendChild(bFav);
    var bShare = mEl('button', 'selb', 'Share');
    bShare.onclick = function () {
      var arr = Object.keys(sel).map(function (k) { return sel[k]; });
      arr.forEach(function (it) { window.rishiPdf.sharePdf(it.path); });
      setSel(false);
    };
    selbar.appendChild(bShare);
    var bX = mEl('button', 'selb', 'Band karo');
    bX.onclick = function () { setSel(false); };
    selbar.appendChild(bX);
  }

  // ---------- rows ----------
  var STAR = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8L3.6 9.7l5.8-.8L12 3.6z"/></svg>';
  var STAR_ON = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8L3.6 9.7l5.8-.8L12 3.6z"/></svg>';

  function rowEl(item, ts) {
    var row = document.createElement('div');
    row.className = 'hrow';
    var cv = document.createElement('canvas');
    cv.className = 'hthumb';
    cv.width = 104; cv.height = 140;
    var meta = document.createElement('div');
    meta.className = 'hmeta';
    var nm = document.createElement('div');
    nm.className = 'hname';
    nm.textContent = item.name.replace(/\.pdf$/i, '');
    var sb = document.createElement('div');
    sb.className = 'hsub';
    var bits = [];
    if (item.size) bits.push(fmtSize(item.size));
    var when = ts || item.mtime;
    if (when) bits.push(fmtDate(when));
    if (item.src === 'dev') bits.push('Phone');
    sb.textContent = bits.join(' \u00b7 ');
    meta.appendChild(nm);
    meta.appendChild(sb);
    var star = document.createElement('button');
    star.className = 'hstar' + (isFav(item.name) ? ' on' : '');
    star.innerHTML = isFav(item.name) ? STAR_ON : STAR;
    star.onclick = function (e) { e.stopPropagation(); toggleFav(item.name); };
    var more = document.createElement('button');
    more.className = 'hmore';
    more.innerHTML = '&#8942;';
    more.onclick = function (e) { e.stopPropagation(); itemMenu(item); };
    row.appendChild(cv);
    row.appendChild(meta);
    row.appendChild(star);
    row.appendChild(more);
    row.__path = item.path;
    var pressTimer = null;
    row.addEventListener('touchstart', function () {
      if (selMode) return;
      pressTimer = setTimeout(function () { setSel(true); toggleSel(item, row); }, 480);
    }, { passive: true });
    row.addEventListener('touchmove', function () { if (pressTimer) clearTimeout(pressTimer); }, { passive: true });
    row.addEventListener('touchend', function () { if (pressTimer) clearTimeout(pressTimer); }, { passive: true });
    row.onclick = function () {
      if (selMode) { toggleSel(item, row); return; }
      openItem(item);
    };
    cv.__item = item;
    if (tio) tio.observe(cv); else wantThumb(cv, item);
    return row;
  }


  // ---------- row ka ⋮ menu: rename / info / delete ----------
  function fmtBytes(n) {
    if (!n) return '0 B';
    var u = ['B', 'KB', 'MB', 'GB'], i = 0, v = n;
    while (v >= 1024 && i < u.length - 1) { v = v / 1024; i++; }
    return (i === 0 ? v : v.toFixed(1)) + ' ' + u[i];
  }
  function itemMenu(item) {
    if (!window.__rishiTools || !window.__rishiTools.show) return;
    window.__rishiTools.show('File', function (box) {
      var t = mEl('div', 'mlabel', item.name);
      box.appendChild(t);
      var open = mEl('button', 'mbtn', 'Kholo');
      open.onclick = function () { window.__rishiTools.close(); openItem(item); };
      box.appendChild(open);

      var fav = mEl('button', 'mbtn', isFav(item.name) ? 'Favourite se hatao' : 'Favourite me daalo');
      fav.onclick = function () { toggleFav(item.name); window.__rishiTools.close(); refresh(); };
      box.appendChild(fav);

      var ren = mEl('button', 'mbtn', 'Naam badlo');
      ren.onclick = function () {
        var cur = item.name.replace(/\.pdf$/i, '');
        var inp = mEl('input', 'minp');
        inp.value = cur;
        box.appendChild(inp);
        inp.focus();
        var go = mEl('button', 'mbtn', 'Naam save karo');
        go.onclick = function () {
          var nm = (inp.value || '').trim();
          if (!nm) { tst('Naam khaali hai'); return; }
          window.rishiPdf.renamePdf(item.path, nm).then(function (r) {
            if (r && r.ok) { tst('Naam badal gaya'); window.__rishiTools.close(); refresh(); }
            else tst((r && r.error) || 'naam nahi badla');
          });
        };
        box.appendChild(go);
        ren.style.display = 'none';
      };
      box.appendChild(ren);

      var share = mEl('button', 'mbtn', 'Share');
      share.onclick = function () {
        window.rishiPdf.sharePdf(item.path).then(function (r) {
          if (!r || !r.ok) tst('share nahi khul paya');
          else window.__rishiTools.close();
        });
      };
      box.appendChild(share);

      var info = mEl('button', 'mbtn', 'Info');      info.onclick = function () {
        window.rishiPdf.fileInfo(item.path).then(function (r) {
          var lines = [
            'Naam: ' + item.name,
            'Size: ' + fmtBytes((r && r.size) || item.size || 0),
            'Jagah: ' + (item.src === 'dev' ? 'Phone ki file' : 'App ke andar'),
            'Path: ' + item.path
          ];
          tst(lines.join('\n'));
        });
      };
      box.appendChild(info);

      var del = mEl('button', 'mbtn danger', 'Delete');
      del.onclick = function () {
        box.innerHTML = '';
        box.appendChild(mEl('div', 'mlabel', item.src === 'dev'
          ? 'Phone se bhi delete karni hai?'
          : 'App se delete karni hai?'));
        if (item.src === 'dev') {
          var b1 = mEl('button', 'mbtn danger', 'Haan — phone se bhi delete');
          b1.onclick = function () {
            window.rishiPdf.deletePdf(item.path).then(function (r) {
              if (r && r.ok) { tst('Delete ho gayi'); window.__rishiTools.close(); refresh(); }
              else tst((r && r.error) || 'delete nahi hui');
            });
          };
          box.appendChild(b1);
          var b2 = mEl('button', 'mbtn', 'Sirf app se hatao (file rahegi)');
          b2.onclick = function () {
            hideFromApp(item);
            window.__rishiTools.close();
            refresh();
          };
          box.appendChild(b2);
        } else {
          var b3 = mEl('button', 'mbtn danger', 'Haan, delete karo');
          b3.onclick = function () {
            window.rishiPdf.deletePdf(item.path).then(function (r) {
              if (r && r.ok) { tst('Delete ho gayi'); window.__rishiTools.close(); refresh(); }
              else tst((r && r.error) || 'delete nahi hui');
            });
          };
          box.appendChild(b3);
        }
        var cancel = mEl('button', 'mbtn', 'Cancel');
        cancel.onclick = function () { window.__rishiTools.close(); };
        box.appendChild(cancel);
      };
      box.appendChild(del);
    });
  }

  // sirf list se chhupao (file phone par rahegi)
  function hideFromApp(item) {
    try {
      var k = 'rishi.hidden';
      var arr = JSON.parse(localStorage.getItem(k) || '[]');
      if (arr.indexOf(item.path) < 0) arr.push(item.path);
      localStorage.setItem(k, JSON.stringify(arr));
    } catch (e) { }
    tst('App ki list se hata diya');
  }

  // ---------- list batching + lazy thumbnails ----------
  var BATCH = 30;
  var pendingRows = [];
  var sentinel = null;

  var tio = null;
  if (typeof IntersectionObserver !== 'undefined') {
    tio = new IntersectionObserver(function (entries) {
      for (var i = 0; i < entries.length; i++) {
        var e = entries[i];
        if (!e.isIntersecting) continue;
        tio.unobserve(e.target);
        if (e.target.__item) wantThumb(e.target, e.target.__item);
      }
    }, { rootMargin: '200px' });
  }

  var rio = null;
  if (typeof IntersectionObserver !== 'undefined') {
    rio = new IntersectionObserver(function (entries) {
      for (var i = 0; i < entries.length; i++) {
        if (entries[i].isIntersecting) { rio.unobserve(entries[i].target); appendBatch(); break; }
      }
    }, { rootMargin: '300px' });
  }

  function appendBatch() {
    if (sentinel && sentinel.parentNode) sentinel.parentNode.removeChild(sentinel);
    sentinel = null;
    var slice = pendingRows.splice(0, BATCH);
    for (var i = 0; i < slice.length; i++) {
      var it = slice[i];
      if (it.header) {
        var hd = document.createElement('div');
        hd.className = 'hsec';
        hd.textContent = it.header;
        listEl.appendChild(hd);
        continue;
      }
      try { listEl.appendChild(rowEl(it.item, it.ts)); }
      catch (e) { if (window.__rishiToast) window.__rishiToast('List me dikkat: ' + (e && e.message ? e.message : e), 4000); }
    }
    if (pendingRows.length) {
      sentinel = document.createElement('div');
      sentinel.className = 'hsentinel';
      sentinel.textContent = 'Aur ' + pendingRows.length + ' - scroll karo';
      listEl.appendChild(sentinel);
      if (rio) rio.observe(sentinel); else setTimeout(appendBatch, 60);
    }
  }

  function resetList(list) {
    pending = {};
    jobs = [];
    listEl.innerHTML = '';
    pendingRows = list.slice();
    if (rio && sentinel) { try { rio.unobserve(sentinel); } catch (e) { } }
    sentinel = null;
    if (pendingRows.length) appendBatch();
  }

  function rowsFor() {
    if (tab === 'recent') {
      var out = [];
      (idx.recent || []).forEach(function (r) {
        if (!r || !r.name) return;
        var it = byName(r.name);
        if (it) out.push({ item: it, ts: r.ts });
      });
      return out;
    }
    if (tab === 'fav') {
      var all = items.concat(dev);
      var fav = [];
      (idx.fav || []).forEach(function (n) {
        var it = byName(n);
        if (it) fav.push({ item: it });
      });
      return fav;
    }
    return items.map(function (i) { return { item: i }; });
  }

  function permCard() {
    var d = document.createElement('div');
    d.className = 'hperm';
    var tx = document.createElement('div');
    tx.className = 'hptxt';
    var b1 = document.createElement('b');
    b1.textContent = 'Phone ki saari PDFs dikhane ke liye';
    var b2 = document.createElement('span');
    b2.textContent = 'Downloads, Documents, WhatsApp - sab yahan aa jayengi';
    tx.appendChild(b1);
    tx.appendChild(b2);
    var btn = document.createElement('button');
    btn.textContent = 'Access do';
    btn.onclick = function () { window.rishiPdf.requestAllFiles(); };
    d.appendChild(tx);
    d.appendChild(btn);
    return d;
  }

  function updatePermCard() {
    var cur = listEl.querySelector('.hperm');
    if (tab === 'home' && needPerm) {
      if (!cur) listEl.insertBefore(permCard(), listEl.firstChild);
    } else if (cur && cur.parentNode) {
      cur.parentNode.removeChild(cur);
    }
  }

  function sortItems(arr) {
    var f = arr.slice();
    if (sortMode === 'name') f.sort(function (a, b) { return (a.item.name || '').localeCompare(b.item.name || ''); });
    else if (sortMode === 'size') f.sort(function (a, b) { return (b.item.size || 0) - (a.item.size || 0); });
    else f.sort(function (a, b) { return (b.ts || b.item.mtime || 0) - (a.ts || a.item.mtime || 0); });
    return f;
  }
  function passFilter(r) {
    if (filterMode === 'app') return r.item.src !== 'dev';
    if (filterMode === 'phone') return r.item.src === 'dev';
    if (filterMode === 'fav') return isFav(r.item.name);
    return true;
  }
  function paint() {
    var list = [];
    var libCount = 0;
    sortItems(rowsFor().filter(passFilter)).forEach(function (r) { list.push({ item: r.item, ts: r.ts }); libCount++; });
    var devCount = 0;
    var devShown = dev.filter(function (d) {
      if (filterMode === 'app') return false;
      if (filterMode === 'fav') return isFav(d.name);
      return true;
    });
    if (tab === 'home' && devShown.length) {
      list.push({ header: 'Phone ki PDFs (' + devShown.length + ')' });
      var devRows = devShown.map(function (d) { return { item: { name: d.name, path: d.path, size: d.size, mtime: d.mtime, src: 'dev' }, ts: null }; });
      devRows = sortMode === 'name'
        ? devRows.sort(function (a, b) { return (a.item.name || '').localeCompare(b.item.name || ''); })
        : sortMode === 'size'
          ? devRows.sort(function (a, b) { return (b.item.size || 0) - (a.item.size || 0); })
          : devRows.sort(function (a, b) { return (b.item.mtime || 0) - (a.item.mtime || 0); });
      devRows.forEach(function (r) { list.push(r); devCount++; });
    }
    resetList(list);
    var total = libCount + devCount;
    emptyEl.style.display = total ? 'none' : 'flex';
    emptyEl.dataset.tab = tab;
    Array.prototype.forEach.call(tabsEl.querySelectorAll('button'), function (b) {
      b.classList.toggle('on', b.getAttribute('data-tab') === tab);
    });
    if (subEl) {
      var n = items.length + dev.length;
      var bits2 = [];
      if (n) bits2.push(n + (n === 1 ? ' PDF' : ' PDFs'));
      if (appVer) bits2.push('v' + appVer);
      subEl.textContent = bits2.join(' \u00b7 ');
    }
    updatePermCard();
    if (window.__rishiI18n) { try { window.__rishiI18n.apply(lang); } catch (_) { } }
    pump();
  }

  // ---------- open / show ----------
  function openItem(item) {
    markRecent(item.name);
    document.body.classList.add('has-doc');
    homeEl.style.display = 'none';
    if (window.__rishiLoadDoc) window.__rishiLoadDoc({ src: item.path, key: item.path, name: item.name });
  }


  // ---------- safe area (status bar / nav bar) ----------
  function applyInsets() {
    // Ye call app ko kabhi na girade: bridge na ho, command fail ho, ya native
    // side exception de - sab me insets 0 maan kar chalta rahe.
    try {
      var br = window.rishiPdf;
      if (!br || typeof br.screenInsets !== 'function') return;
      br.screenInsets().then(function (r) {
        if (!r || !r.ok) return;
        var top = Math.max(0, r.top || 0), bot = Math.max(0, r.bottom || 0);
        if (top > 0) document.documentElement.style.setProperty('--sat', top + 'px');
        if (bot > 0) document.documentElement.style.setProperty('--sab', bot + 'px');
      }).catch(function () { });
    } catch (e) { }
  }

  // ---------- menu ----------
  function mEl(tag, cls, txt) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (txt !== undefined) e.textContent = txt;
    return e;
  }
  function tst(msg) { if (window.__rishiToast) window.__rishiToast(msg); }
  function chipsRow(items, cur, onPick) {
    var row = mEl('div', 'mchips');
    items.forEach(function (it) {
      var b = mEl('button', 'mchip' + (it[0] === cur ? ' on' : ''), it[1]);
      b.onclick = function () {
        Array.prototype.forEach.call(row.children, function (c) { c.classList.remove('on'); });
        b.classList.add('on');
        onPick(it[0]);
      };
      row.appendChild(b);
    });
    return row;
  }
  function menuScreen(box) {
    box.appendChild(mEl('div', 'mlabel', 'Folder se import'));
    var folders = [
      ['/storage/emulated/0/Download', 'Download'],
      ['/storage/emulated/0/Documents', 'Documents'],
      ['/storage/emulated/0/Android/media/com.whatsapp/WhatsApp/Media/WhatsApp Documents', 'WhatsApp']
    ];
    folders.forEach(function (f) {
      var b = mEl('button', 'mbtn', f[1] + ' se PDFs laao');
      b.onclick = function () {
        tst('La rahe hain...');
        window.rishiPdf.importFolder(f[0]).then(function (r) {
          if (r && r.ok) { tst((r.copied || 0) + ' PDF aayi'); window.__rishiTools.close(); refresh(); }
          else tst((r && r.error) || 'import nahi hua');
        });
      };
      box.appendChild(b);
    });

    box.appendChild(mEl('div', 'mlabel', 'Sort'));
    box.appendChild(chipsRow([['date', 'Naya pehle'], ['name', 'Naam'], ['size', 'Size']], sortMode, function (v) {
      sortMode = v; paint();
    }));
    box.appendChild(mEl('div', 'mlabel', 'Filter'));
    box.appendChild(chipsRow([['all', 'Sab'], ['app', 'App ki'], ['phone', 'Phone ki'], ['fav', 'Favourite']], filterMode, function (v) {
      filterMode = v; paint();
    }));
    box.appendChild(mEl('div', 'mlabel', 'Page ka rang'));
    box.appendChild(chipsRow([['normal', 'Normal'], ['dark', 'Dark'], ['sepia', 'Sepia']],
      (settingsObj && settingsObj.theme) || (window.__rishiGetTheme ? window.__rishiGetTheme() : 'normal'), function (v) {
        settingsObj.theme = v;
        try { window.rishiPdf.settingsSet({ theme: v }); } catch (e) { }
        // asli page par lagao (sirf setting save karke chhodna hi 2.1.7 ki galti thi)
        try { if (window.__rishiSetTheme) window.__rishiSetTheme(v); } catch (e) { }
        tst('Page ka rang: ' + v);
      }));

    box.appendChild(mEl('div', 'mlabel', 'Bhasha'));
    box.appendChild(chipsRow([['hing', 'Hinglish'], ['hi', 'हिंदी'], ['en', 'English']], lang, function (v) {
      lang = v;
      settingsObj.lang = v;
      try { window.rishiPdf.settingsSet({ lang: v }); } catch (e) { }
      var sel = document.getElementById('lang');
      if (sel) sel.value = v;
      if (window.__rishiI18n) { try { window.__rishiI18n.apply(v); } catch (e) { } }
      paint();
      tst(v === 'hi' ? 'भाषा: हिंदी' : v === 'en' ? 'Language: English' : 'Bhasha: Hinglish');
    }));

    var b1 = mEl('button', 'tsbtn', 'Settings');
    b1.onclick = function () { if (window.__rishiTools) window.__rishiTools.push('Settings', settingsScreen); };
    box.appendChild(b1);
    var b2 = mEl('button', 'tsbtn', 'About');
    b2.onclick = function () { if (window.__rishiTools) window.__rishiTools.push('About', aboutScreen); };
    box.appendChild(b2);
  }

  function settingsScreen(box) {
    box.appendChild(mEl('div', 'tshint', 'Reader ke options. Badlav agle PDF kholne par lagenge.'));
    [['pdfhl', 'Highlight aur notes panel'], ['pdfpen', 'Pencil (draw)'], ['pdfbook', 'Book view button']].forEach(function (t) {
      var row = mEl('div', 'mtog');
      row.appendChild(mEl('span', '', t[1]));
      var cb = mEl('input');
      cb.type = 'checkbox';
      cb.checked = !(settingsObj && settingsObj[t[0]] === false);
      cb.onchange = function () {
        var o = {}; o[t[0]] = cb.checked;
        settingsObj[t[0]] = cb.checked;
        try { window.rishiPdf.settingsSet(o); } catch (e) { }
      };
      row.appendChild(cb);
      box.appendChild(row);
    });
  }

  function aboutScreen(box) {
    var d = mEl('div', 'mabout');
    d.innerHTML = '<b>RISHI PDF</b><br>Phone aur Windows ke liye PDF reader.<br><br>' +
      'Sab kuch phone me hi hota hai - koi account nahi, koi login nahi, PDF internet par nahi jati.<br><br>' +
      'Version: <b id="mver">...</b>';
    box.appendChild(d);
    window.rishiPdf.appVersion().then(function (v) {
      var e = document.getElementById('mver');
      if (e) e.textContent = v;
    }).catch(function () { });
  }

  function refresh() {
    // pichhli scan ki list turant dikhao (360 PDFs par bhi khaali screen na aaye)
    if (!dev.length) {
      try {
        var cached = JSON.parse(localStorage.getItem('rishi.dev') || 'null');
        if (cached && cached.items && cached.items.length) { dev = cached.items; paint(); }
      } catch (e) { }
    }
    return window.rishiPdf.libraryList().then(function (r) {
      items = (r && r.items) || [];
      return window.rishiPdf.settings();
    }).then(function (s) {
      if (s && s.libIndex && typeof s.libIndex === 'object') {
        idx = { fav: Array.isArray(s.libIndex.fav) ? s.libIndex.fav : [], recent: Array.isArray(s.libIndex.recent) ? s.libIndex.recent : [] };
      }
      settingsObj = s || {};
      if (s && s.lang) lang = s.lang;
      paint();
      return window.rishiPdf.deviceScan();
    }).then(function (d) {
      if (d && d.items && d.items.length) {
        dev = d.items;
        try { localStorage.setItem('rishi.dev', JSON.stringify({ t: Date.now(), items: dev.slice(0, 800) })); } catch (e) { }
        paint();
      }
      return window.rishiPdf.allFilesStatus();
    }).then(function (st2) {
      needPerm = !(st2 && st2.granted);
      if (needPerm && settingsObj && !settingsObj.allFilesAsked && !askedNow) {
        askedNow = true;
        try { window.rishiPdf.settingsSet({ allFilesAsked: true }); } catch (_) { }
        window.rishiPdf.requestAllFiles();
      }
      updatePermCard();
    }).catch(function () { paint(); });
  }

  function show() {
    document.body.classList.remove('has-doc');
    homeEl.style.display = 'flex';
    refresh();
  }

  function opened(name) {
    markRecent(name);
    document.body.classList.add('has-doc');
    homeEl.style.display = 'none';
  }

  window.__rishiHome = { show: show, opened: opened, refresh: refresh };

  // tabs
  Array.prototype.forEach.call(tabsEl.querySelectorAll('button'), function (b) {
    b.onclick = function () { tab = b.getAttribute('data-tab'); paint(); };
  });
  var menuBtn = document.getElementById('homeMenu');
  if (menuBtn) menuBtn.onclick = function () { if (window.__rishiTools) window.__rishiTools.show('Menu', menuScreen); };
  var openBtn = document.getElementById('homeOpen');
  if (openBtn) openBtn.onclick = function () { window.rishiPdf.openMain().catch(function () {}); };
  var backBtn = document.getElementById('mback');
  if (backBtn) backBtn.onclick = function () { show(); };

  // i18n ke liye: bhasha badalne par Home dobara paint
  document.addEventListener('change', function (e) {
    if (e.target && e.target.id === 'lang') { lang = e.target.value; paint(); }
  });

  document.addEventListener('visibilitychange', function () {
    if (!document.hidden && homeEl.style.display !== 'none') refresh();
  });

  setTimeout(applyInsets, 60);
  window.addEventListener('resize', applyInsets);
  window.addEventListener('orientationchange', function () { setTimeout(applyInsets, 300); });

  if (window.__wantHome) show();
})();
