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
          if (window.__rishiLoadDoc) {
            window.__rishiLoadDoc({ src: key, key: key, name: f.name, data: bytes }).then(function () { resolve({ ok: true, name: f.name }); });
          } else { resolve({ ok: false, error: 'viewer ready nahi' }); }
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
      go.textContent = 'Update karo';
      go.onclick = start;
      x.style.display = '';
      show('Naya version v' + r.latest + ' available (abhi v' + r.current + ')');
      return r;
    }

    async function start() {
      if (!info || busy) return;
      busy = true;
      go.disabled = true;
      x.style.display = 'none';
      show('Download ho raha hai...');
      var d = await inv('download_installer', { url: info.url, version: info.latest }).catch(function (e) { return { ok: false, error: String(e) }; });
      if (!d || !d.ok) { fail(d); return; }
      show('Install ho raha hai...');
      var r = await inv('run_installer', { path: d.path }).catch(function (e) { return { ok: false, error: String(e) }; });
      if (!r || !r.ok) { fail(r); return; }
      show('Installer khul gaya - app band ho rahi hai');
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
