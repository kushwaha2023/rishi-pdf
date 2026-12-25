/* RISHI PDF - Tauri bridge (Electron preload ka replacement) */
(function () {
  var T = window.__TAURI__ || {};
  function inv(cmd, args) {
    if (!T.core || !T.core.invoke) return Promise.reject(new Error('tauri bridge missing'));
    return T.core.invoke(cmd, args || {});
  }
  var enc = encodeURIComponent;


  var isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');

  function openMainMobile() {
    return new Promise(function (resolve) {
      var inp = document.createElement('input');
      inp.type = 'file';
      inp.accept = 'application/pdf,.pdf';
      inp.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0';
      document.body.appendChild(inp);
      inp.onchange = function () {
        var f = inp.files && inp.files[0];
        if (!f) { if (inp.parentNode) inp.parentNode.removeChild(inp); resolve({ ok: false, cancel: true }); return; }
        f.arrayBuffer().then(function (buf) {
          var bytes = new Uint8Array(buf);
          if (inp.parentNode) inp.parentNode.removeChild(inp);
          var key = 'mem:' + f.name + ':' + bytes.length;
          return window.rishiPdf.libraryPut(f.name, bytes).then(function (r) {
            if (r && r.ok && r.path) {
              if (window.__rishiHome) window.__rishiHome.opened(r.name);
              if (!window.__rishiLoadDoc) { resolve({ ok: false, error: 'viewer ready nahi' }); return; }
              return window.__rishiLoadDoc({ src: r.path, key: r.path, name: r.name, data: bytes }).then(function () {
                resolve({ ok: true, name: r.name });
              });
            }
            if (!window.__rishiLoadDoc) { resolve({ ok: false, error: (r && r.error) || 'viewer ready nahi' }); return; }
            return window.__rishiLoadDoc({ src: key, key: key, name: f.name, data: bytes }).then(function () {
              resolve({ ok: true, name: f.name, saved: false });
            });
          });
        }).catch(function (e) { resolve({ ok: false, error: String(e) }); });
      };
      inp.click();
    });
  }

  function openMain() {
    return inv('pick_pdf').then(function (r) {
      if (r && r.ok && r.path) {
        location.href = 'index.html?file=' + enc(r.path) + '&key=' + enc(r.path);
      }
      return r || { ok: false };
    });
  }

  function htmlToLines(html) {
    var s = String(html || '')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<\/(p|div|h1|h2|h3|li|tr)>/gi, '\n')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&middot;/g, '-');
    return s.split('\n').map(function (x) { return x.replace(/\s+/g, ' ').trim(); }).filter(function (x) { return x.length > 0; });
  }

  async function notesToPdf(html, name) {
    var lines = htmlToLines(html);
    var lib = window.PDFLib;
    if (!lib) return { ok: false, error: 'pdf-lib load nahi hua' };
    var doc = await lib.PDFDocument.create();
    var font = await doc.embedFont(lib.StandardFonts.Helvetica);
    var size = 11, lh = 16, margin = 48, maxW = 595 - margin * 2;
    var page = doc.addPage([595, 842]);
    var y = 842 - margin;
    for (var i = 0; i < lines.length; i++) {
      var words = lines[i].split(' ');
      var line = '';
      var flush = function () {
        if (!line) return;
        if (y < margin) { page = doc.addPage([595, 842]); y = 842 - margin; }
        page.drawText(line, { x: margin, y: y, size: size, font: font, color: lib.rgb(0.1, 0.1, 0.12) });
        y -= lh;
        line = '';
      };
      for (var w = 0; w < words.length; w++) {
        var t = line ? line + ' ' + words[w] : words[w];
        var safe = t.replace(/[^\x20-\x7E]/g, '?');
        if (font.widthOfTextAtSize(safe, size) > maxW) { flush(); line = words[w]; } else { line = t; }
      }
      flush();
      y -= 4;
    }
    var bytes = await doc.save();
    return await inv('save_bytes', { name: name, bytes: Array.from(bytes) });
  }

  window.rishiPdf = {
    bytes: function (src) {
      return inv('read_bytes', { path: src }).then(function (b) {
        return { ok: true, data: new Uint8Array(b) };
      }).catch(function (e) { return { ok: false, error: String(e) }; });
    },
    annotsGet: function (key) {
      return inv('annots_get', { key: key }).then(function (v) { return Array.isArray(v) ? v : []; }).catch(function () { return []; });
    },
    annotsSet: function (key, list) {
      return inv('annots_set', { key: key, list: list }).catch(function () { return false; });
    },
    settings: function () { return inv('settings_get').catch(function () { return {}; }); },
    settingsSet: function (patch) { return inv('settings_set', { patch: patch }).catch(function () { return false; }); },
    stateGet: function (key) { return inv('state_get', { key: key }).catch(function () { return {}; }); },
    stateSet: function (key, val) { return inv('state_set', { key: key, val: val }).catch(function () { return false; }); },
    pickPdf: function () { return inv('pick_pdf').catch(function () { return { ok: false }; }); },
    openMain: isMobile ? openMainMobile : openMain,
    save: function (src, name) { return inv('copy_pdf', { src: src, name: name }).catch(function (e) { return { ok: false, error: String(e) }; }); },
    notesExport: function (html, name, kind) {
      if (kind === 'print') return Promise.resolve({ ok: false, error: 'print hata diya gaya hai' });
      return notesToPdf(html, name).catch(function (e) { return { ok: false, error: String(e) }; });
    },
    fullscreen: function (on) { return inv('fullscreen', { on: !!on }).catch(function () { return false; }); },
    translate: function (texts, target) { return inv('translate', { texts: texts, target: target }).catch(function () { return texts; }); },
    recent: function () { return Promise.resolve([]); },
    libraryList: function () {
      return inv('library_list').then(function (r) { return r && r.items ? r : { ok: false, items: [] }; })
        .catch(function () { return { ok: false, items: [] }; });
    },
    libraryPut: function (name, bytes) {
      var CH = 6 * 1024 * 1024;
      var b64 = function (slice) {
        var s = '';
        for (var i = 0; i < slice.length; i += 0x8000) {
          s += String.fromCharCode.apply(null, slice.subarray(i, Math.min(i + 0x8000, slice.length)));
        }
        return btoa(s);
      };
      return inv('library_put_start', { name: name }).then(function (r) {
        if (!r || !r.ok) return { ok: false, error: (r && r.error) || 'save shuru nahi hua' };
        var id = r.id, chain = Promise.resolve();
        for (var off = 0; off < bytes.length; off += CH) {
          (function (off) {
            chain = chain.then(function () {
              return inv('library_put_chunk', { id: id, b64: b64(bytes.subarray(off, Math.min(off + CH, bytes.length))) })
                .then(function (c) { if (!c || !c.ok) throw new Error((c && c.error) || 'chunk fail'); });
            });
          })(off);
        }
        return chain.then(function () { return inv('library_put_end', { id: id, name: r.name || name }); });
      }).catch(function (e) { return { ok: false, error: String(e) }; });
    },
    deviceScan: function () {
      return inv('device_scan').catch(function () { return { ok: false, items: [] }; });
    },
    allFilesStatus: function () {
      return inv('all_files_status').catch(function () { return { ok: false, granted: false }; });
    },
    requestAllFiles: function () {
      return inv('request_all_files').catch(function (e) { return { ok: false, error: String(e) }; });
    },
    exportCopy: function (src, name, kind) {
      return inv('export_copy', { src: src, name: name, kind: kind }).catch(function (e) { return { ok: false, error: String(e) }; });
    },
    exportBytes: function (name, kind, b64) {
      return inv('export_bytes', { name: name, kind: kind, b64: b64 }).catch(function (e) { return { ok: false, error: String(e) }; });
    },
    screenInsets: function () {
      return inv('screen_insets').catch(function () { return { ok: false, top: 0, bottom: 0 }; });
    },
    sharePdf: function (path) {
      return inv('share_pdf', { path: path }).catch(function (e) { return { ok: false, error: String(e) }; });
    },
    importFolder: function (root) {
      return inv('import_folder', { root: root }).catch(function (e) { return { ok: false, error: String(e) }; });
    },
    takeIntentUri: function () {
      return inv('take_intent_uri').catch(function () { return { ok: false, uri: '' }; });
    },
    readUri: function (uri) {
      return inv('read_uri', { uri: uri }).catch(function (e) { return { ok: false, error: String(e) }; });
    },
    fileInfo: function (path) {
      return inv('file_info', { path: path }).catch(function (e) { return { ok: false, error: String(e) }; });
    },
    deletePdf: function (path) {
      return inv('delete_pdf', { path: path }).catch(function (e) { return { ok: false, error: String(e) }; });
    },
    renamePdf: function (path, name) {
      return inv('rename_pdf', { path: path, name: name }).catch(function (e) { return { ok: false, error: String(e) }; });
    },
    exitApp: function () {
      try { return inv('app_exit').catch(function () { return { ok: false }; }); }
      catch (e) { return Promise.resolve({ ok: false }); }
    },
    logError: function (msg) {
      try { return inv('log_error', { msg: String(msg) }).catch(function () { return { ok: false }; }); }
      catch (e) { return Promise.resolve({ ok: false }); }
    },
    printPdf: function (name, b64) {
      return inv('print_bytes', { name: name, b64: b64 }).catch(function (e) { return { ok: false, error: String(e) }; });
    },
    appVersion: function () { return inv('app_version').catch(function () { return '2.0.0'; }); }
  };

  // ---------- in-app update ----------
  function initUpdate() {
    var bar = document.getElementById('updbar');
    var txt = document.getElementById('updtxt');
    var go = document.getElementById('updgo');
    var x = document.getElementById('updclose');
    var chk = document.getElementById('updcheck');
    var verlab = document.getElementById('verlab');
    if (!bar || !txt || !go) return;
    if (isMobile) { bar.style.display = 'none'; return; }
    var info = null, busy = false;

    function show(msg) { txt.textContent = msg; bar.style.display = 'flex'; }
    function hide() { if (!busy) bar.style.display = 'none'; }

    function fail(r) {
      busy = false;
      go.disabled = false;
      go.textContent = 'Download link kholo';
      show('Update fail: ' + ((r && r.error) || 'unknown'));
      go.onclick = function () { if (info && info.url) inv('open_url', { url: info.url }); };
      x.style.display = '';
    }

    async function check(manual) {
      if (manual) show('Check ho raha hai...');
      var r = await inv('check_update').catch(function (e) { return { ok: false, error: String(e) }; });
      if (!r || !r.ok) {
        if (manual) { show('Update check fail: ' + ((r && r.error) || 'unknown')); setTimeout(hide, 6000); }
        return r;
      }
      if (verlab) verlab.textContent = 'v' + r.current;
      if (!r.hasUpdate) {
        if (manual) { show('Aap latest version par hain (v' + r.current + ')'); setTimeout(hide, 5000); }
        return r;
      }
      info = r;
      go.disabled = false;
      go.textContent = 'Download page kholo';
      go.onclick = start;
      x.style.display = '';
      show('Naya version v' + r.latest + ' available (abhi v' + r.current + ') - release page se installer download karein');
      return r;
    }

    async function start() {
      if (!info) return;
      show('Release page khul raha hai...');
      await inv('open_url', { url: info.url }).catch(function () {});
    }

    if (window.__TAURI__ && window.__TAURI__.event) {
      window.__TAURI__.event.listen('update-progress', function (e) {
        var p = (e && e.payload) || {};
        if (p.total) show('Download ho raha hai... ' + Math.round((p.done * 100) / p.total) + '%');
        else show('Download ho raha hai... ' + Math.round((p.done || 0) / 1048576) + ' MB');
      });
    }

    if (x) x.onclick = hide;
    if (chk) chk.onclick = function () { check(true); };
    check(false);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { setTimeout(initUpdate, 1200); });
  } else {
    setTimeout(initUpdate, 1200);
  }
})();
