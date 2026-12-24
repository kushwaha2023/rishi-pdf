/* RISHI PDF - Tauri bridge (Electron preload ka replacement) */
(function () {
  var T = window.__TAURI__ || {};
  function inv(cmd, args) {
    if (!T.core || !T.core.invoke) return Promise.reject(new Error('tauri bridge missing'));
    return T.core.invoke(cmd, args || {});
  }
  var enc = encodeURIComponent;

  function openMain() {
    return inv('pick_pdf').then(function (r) {
      if (r && r.ok && r.path) {
        location.href = 'pdfview.html?file=' + enc(r.path) + '&key=' + enc(r.path);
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
    openMain: openMain,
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
})();
