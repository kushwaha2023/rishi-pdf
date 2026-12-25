
use serde_json::{json, Value};
use std::fs;
use std::path::{Path, PathBuf};
use std::io::Write;
use tauri::{AppHandle, Emitter, Manager, WebviewWindow};

fn data_dir(app: &AppHandle) -> PathBuf {
    let d = match app.path().app_data_dir() {
        Ok(p) => p,
        Err(_) => PathBuf::from("."),
    };
    let _ = fs::create_dir_all(&d);
    d
}

fn read_json(p: &Path) -> Value {
    fs::read_to_string(p)
        .ok()
        .and_then(|s| serde_json::from_str::<Value>(&s).ok())
        .unwrap_or_else(|| json!({}))
}

fn write_json(p: &Path, v: &Value) -> bool {
    if let Some(parent) = p.parent() {
        let _ = fs::create_dir_all(parent);
    }
    match serde_json::to_vec_pretty(v) {
        Ok(b) => fs::write(p, b).is_ok(),
        Err(_) => false,
    }
}

#[tauri::command]
fn read_bytes(path: String) -> Result<Vec<u8>, String> {
    fs::read(&path).map_err(|e| format!("{}", e))
}

#[cfg(not(target_os = "android"))]
#[tauri::command]
fn pick_pdf() -> Value {
    match rfd::FileDialog::new()
        .add_filter("PDF", &["pdf"])
        .pick_file()
    {
        Some(p) => json!({
            "ok": true,
            "path": p.to_string_lossy(),
            "name": p.file_name().map(|s| s.to_string_lossy().to_string()).unwrap_or_else(|| "PDF".to_string())
        }),
        None => json!({ "ok": false, "cancel": true }),
    }
}

#[cfg(target_os = "android")]
#[tauri::command]
fn pick_pdf() -> Value {
    // Android par file picking webview ke <input type=file> se hoti hai
    json!({ "ok": false, "unsupported": true })
}

#[cfg(target_os = "android")]
#[tauri::command]
fn save_bytes(app: AppHandle, name: String, bytes: Vec<u8>) -> Value {
    let mut n = name.clone();
    if !n.to_lowercase().ends_with(".pdf") { n.push_str(".pdf"); }
    let dir = data_dir(&app).join("saved");
    let _ = fs::create_dir_all(&dir);
    let p = dir.join(&n);
    match fs::write(&p, &bytes) {
        Ok(_) => json!({ "ok": true, "path": p.to_string_lossy() }),
        Err(e) => json!({ "ok": false, "error": format!("{}", e) }),
    }
}

#[cfg(not(target_os = "android"))]
#[tauri::command]
fn save_bytes(name: String, bytes: Vec<u8>) -> Value {
    let mut n = name.clone();
    if !n.to_lowercase().ends_with(".pdf") {
        n.push_str(".pdf");
    }
    match rfd::FileDialog::new()
        .set_file_name(&n)
        .add_filter("PDF", &["pdf"])
        .save_file()
    {
        Some(p) => match fs::write(&p, &bytes) {
            Ok(_) => json!({ "ok": true, "path": p.to_string_lossy() }),
            Err(e) => json!({ "ok": false, "error": format!("{}", e) }),
        },
        None => json!({ "ok": false, "cancel": true }),
    }
}

#[cfg(target_os = "android")]
#[tauri::command]
fn copy_pdf(_src: String, name: String) -> Value {
    json!({ "ok": false, "error": "desktop only", "name": name })
}

#[cfg(not(target_os = "android"))]
#[tauri::command]
fn copy_pdf(src: String, name: String) -> Value {
    match fs::read(&src) {
        Ok(b) => save_bytes(name, b),
        Err(e) => json!({ "ok": false, "error": format!("{}", e) }),
    }
}

#[tauri::command]
fn settings_get(app: AppHandle) -> Value {
    read_json(&data_dir(&app).join("settings.json"))
}

#[tauri::command]
fn settings_set(app: AppHandle, patch: Value) -> bool {
    let p = data_dir(&app).join("settings.json");
    let mut cur = read_json(&p);
    if !cur.is_object() {
        cur = json!({});
    }
    if let Some(src) = patch.as_object() {
        for (k, v) in src.iter() {
            cur[k.as_str()] = v.clone();
        }
    }
    write_json(&p, &cur)
}

#[tauri::command]
fn state_get(app: AppHandle, key: String) -> Value {
    let p = data_dir(&app).join("pdf-state.json");
    let cur = read_json(&p);
    cur.get(key.as_str()).cloned().unwrap_or_else(|| json!({}))
}

#[tauri::command]
fn state_set(app: AppHandle, key: String, val: Value) -> bool {
    let p = data_dir(&app).join("pdf-state.json");
    let mut cur = read_json(&p);
    if !cur.is_object() {
        cur = json!({});
    }
    cur[key.as_str()] = val;
    write_json(&p, &cur)
}

#[tauri::command]
fn annots_get(app: AppHandle, key: String) -> Value {
    let p = data_dir(&app).join("pdf-annots.json");
    let cur = read_json(&p);
    cur.get(key.as_str()).cloned().unwrap_or_else(|| json!([]))
}

#[tauri::command]
fn annots_set(app: AppHandle, key: String, list: Value) -> bool {
    let p = data_dir(&app).join("pdf-annots.json");
    let mut cur = read_json(&p);
    if !cur.is_object() {
        cur = json!({});
    }
    cur[key.as_str()] = list;
    write_json(&p, &cur)
}

#[cfg(not(target_os = "android"))]
#[tauri::command]
fn fullscreen(window: WebviewWindow, on: bool) -> bool {
    window.set_fullscreen(on).is_ok()
}

#[cfg(target_os = "android")]
#[tauri::command]
fn fullscreen(_on: bool) -> bool {
    false
}

#[tauri::command]
fn app_version() -> String {
    env!("CARGO_PKG_VERSION").to_string()
}

#[tauri::command]
async fn translate(texts: Vec<String>, target: String) -> Result<Vec<String>, String> {
    let client = reqwest::Client::builder()
        .build()
        .map_err(|e| e.to_string())?;
    let mut out: Vec<String> = Vec::new();
    for t in texts.iter() {
        let mut done = String::new();
        let url = format!(
            "https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl={}&dt=t&q={}",
            target,
            urlencoding::encode(t)
        );
        if let Ok(resp) = client.get(&url).header("User-Agent", "Mozilla/5.0").send().await {
            if let Ok(v) = resp.json::<Value>().await {
                if let Some(arr) = v.get(0).and_then(|x| x.as_array()) {
                    for seg in arr {
                        if let Some(s) = seg.get(0).and_then(|x| x.as_str()) {
                            done.push_str(s);
                        }
                    }
                }
            }
        }
        if done.is_empty() {
            let u2 = format!(
                "https://api.mymemory.translated.net/get?q={}&langpair=auto|{}",
                urlencoding::encode(t),
                target
            );
            if let Ok(resp) = client.get(&u2).send().await {
                if let Ok(v) = resp.json::<Value>().await {
                    if let Some(s) = v
                        .get("responseData")
                        .and_then(|d| d.get("translatedText"))
                        .and_then(|x| x.as_str())
                    {
                        done = s.to_string();
                    }
                }
            }
        }
        out.push(if done.is_empty() { t.clone() } else { done });
    }
    Ok(out)
}

fn now_ms() -> u128 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0)
}

fn ver_parts(v: &str) -> Vec<u64> {
    v.trim_start_matches('v')
        .split('.')
        .map(|x| x.parse::<u64>().unwrap_or(0))
        .collect()
}

fn ver_gt(a: &str, b: &str) -> bool {
    let (x, y) = (ver_parts(a), ver_parts(b));
    for i in 0..3 {
        let p = *x.get(i).unwrap_or(&0);
        let q = *y.get(i).unwrap_or(&0);
        if p > q { return true; }
        if p < q { return false; }
    }
    false
}

#[tauri::command]
async fn check_update() -> Value {
    let current = env!("CARGO_PKG_VERSION").to_string();
    let url = format!(
        "https://raw.githubusercontent.com/kushwaha2023/rishi-pdf/main/tauri-version.json?t={}",
        now_ms()
    );
    let client = match reqwest::Client::builder().build() {
        Ok(c) => c,
        Err(e) => return json!({ "ok": false, "error": format!("{}", e), "current": current }),
    };
    let resp = match client
        .get(&url)
        .header("Cache-Control", "no-cache")
        .header("User-Agent", "RISHI-PDF")
        .send()
        .await
    {
        Ok(r) => r,
        Err(e) => return json!({ "ok": false, "error": format!("{}", e), "current": current }),
    };
    let v: Value = match resp.json().await {
        Ok(v) => v,
        Err(e) => return json!({ "ok": false, "error": format!("{}", e), "current": current }),
    };
    let latest = v.get("version").and_then(|x| x.as_str()).unwrap_or("").to_string();
    let notes = v.get("notes").and_then(|x| x.as_str()).unwrap_or("").to_string();
    let dl = v.get("url").and_then(|x| x.as_str()).unwrap_or("").to_string();
    let has = !latest.is_empty() && ver_gt(&latest, &current);
    json!({ "ok": true, "current": current, "latest": latest, "hasUpdate": has, "notes": notes, "url": dl })
}

#[tauri::command]
async fn download_installer(app: AppHandle, url: String, version: String) -> Value {
    let client = match reqwest::Client::builder().build() {
        Ok(c) => c,
        Err(e) => return json!({ "ok": false, "error": format!("{}", e) }),
    };
    let mut resp = match client.get(&url).header("User-Agent", "RISHI-PDF").send().await {
        Ok(r) => r,
        Err(e) => return json!({ "ok": false, "error": format!("{}", e) }),
    };
    if !resp.status().is_success() {
        return json!({ "ok": false, "error": format!("HTTP {}", resp.status()) });
    }
    let total = resp.content_length().unwrap_or(0);
    let path = std::env::temp_dir().join(format!("RISHI-PDF-Setup-{}.exe", version));
    let mut file = match std::fs::File::create(&path) {
        Ok(f) => f,
        Err(e) => return json!({ "ok": false, "error": format!("{}", e) }),
    };
    let mut done: u64 = 0;
    loop {
        match resp.chunk().await {
            Ok(Some(chunk)) => {
                if let Err(e) = file.write_all(&chunk) {
                    return json!({ "ok": false, "error": format!("{}", e) });
                }
                done += chunk.len() as u64;
                let _ = app.emit("update-progress", json!({ "done": done, "total": total }));
            }
            Ok(None) => break,
            Err(e) => return json!({ "ok": false, "error": format!("{}", e) }),
        }
    }
    json!({ "ok": true, "path": path.to_string_lossy(), "size": done })
}

#[tauri::command]
fn run_installer(app: AppHandle, path: String) -> Value {
    match std::process::Command::new(&path).spawn() {
        Ok(_) => {
            let h = app.clone();
            std::thread::spawn(move || {
                std::thread::sleep(std::time::Duration::from_millis(900));
                h.exit(0);
            });
            json!({ "ok": true })
        }
        Err(e) => json!({ "ok": false, "error": format!("{}", e) }),
    }
}

#[tauri::command]
fn open_url(url: String) -> bool {
    #[cfg(windows)]
    {
        let u = url.replace('&', "^&");
        return std::process::Command::new("cmd")
            .args(["/C", "start", "", &u])
            .spawn()
            .is_ok();
    }
    #[cfg(not(windows))]
    {
        let _ = url;
        false
    }
}


// ---------- library: phone me rakhi PDFs ----------
fn sanitize_pdf_name(n: &str) -> String {
    let base = n.rsplit(|c| c == '/' || c == '\\').next().unwrap_or(n);
    let mut out: String = base
        .chars()
        .map(|c| if c.is_control() || "<>:\"|?*".contains(c) { '_' } else { c })
        .collect();
    out = out.trim().trim_start_matches('.').to_string();
    if out.is_empty() {
        out = "PDF".to_string();
    }
    if !out.to_lowercase().ends_with(".pdf") {
        out.push_str(".pdf");
    }
    out
}

fn library_dir(app: &AppHandle) -> PathBuf {
    let d = data_dir(app).join("library");
    let _ = fs::create_dir_all(&d);
    d
}

fn file_item(p: &Path) -> Value {
    let md = fs::metadata(p).ok();
    let size = md.as_ref().map(|m| m.len()).unwrap_or(0);
    let mtime = md
        .as_ref()
        .and_then(|m| m.modified().ok())
        .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0);
    json!({
        "name": p.file_name().map(|s| s.to_string_lossy().to_string()).unwrap_or_default(),
        "path": p.to_string_lossy(),
        "size": size,
        "mtime": mtime
    })
}

#[tauri::command]
fn library_list(app: AppHandle) -> Value {
    let dir = library_dir(&app);
    let mut items: Vec<Value> = Vec::new();
    if let Ok(rd) = fs::read_dir(&dir) {
        for e in rd.flatten() {
            let p = e.path();
            if !p.is_file() {
                continue;
            }
            if !e.file_name().to_string_lossy().to_lowercase().ends_with(".pdf") {
                continue;
            }
            items.push(file_item(&p));
        }
    }
    items.sort_by(|a, b| {
        let am = a.get("mtime").and_then(|x| x.as_u64()).unwrap_or(0);
        let bm = b.get("mtime").and_then(|x| x.as_u64()).unwrap_or(0);
        bm.cmp(&am)
    });
    json!({ "ok": true, "items": items })
}

#[tauri::command]
fn library_put_start(app: AppHandle, name: String) -> Value {
    let dir = library_dir(&app);
    let id = format!("up{}", now_ms());
    let tmp = dir.join(format!(".{}.part", id));
    match fs::File::create(&tmp) {
        Ok(_) => json!({ "ok": true, "id": id, "name": sanitize_pdf_name(&name) }),
        Err(e) => json!({ "ok": false, "error": format!("{}", e) }),
    }
}

#[tauri::command]
fn library_put_chunk(app: AppHandle, id: String, b64: String) -> Value {
    use base64::Engine;
    let dir = library_dir(&app);
    let tmp = dir.join(format!(".{}.part", id));
    let bytes = match base64::engine::general_purpose::STANDARD.decode(b64.as_bytes()) {
        Ok(b) => b,
        Err(e) => return json!({ "ok": false, "error": format!("{}", e) }),
    };
    let mut f = match fs::OpenOptions::new().append(true).open(&tmp) {
        Ok(f) => f,
        Err(e) => return json!({ "ok": false, "error": format!("{}", e) }),
    };
    match f.write_all(&bytes) {
        Ok(_) => json!({ "ok": true, "written": bytes.len() }),
        Err(e) => json!({ "ok": false, "error": format!("{}", e) }),
    }
}

#[tauri::command]
fn library_put_end(app: AppHandle, id: String, name: String) -> Value {
    let dir = library_dir(&app);
    let tmp = dir.join(format!(".{}.part", id));
    if !tmp.exists() {
        return json!({ "ok": false, "error": "upload adhura hai" });
    }
    let mut target = dir.join(sanitize_pdf_name(&name));
    if target.exists() {
        let tlen = fs::metadata(&target).map(|m| m.len()).unwrap_or(0);
        let nlen = fs::metadata(&tmp).map(|m| m.len()).unwrap_or(1);
        if tlen == nlen {
            let _ = fs::remove_file(&target);
        } else {
            let stem = target
                .file_stem()
                .map(|s| s.to_string_lossy().to_string())
                .unwrap_or_else(|| "PDF".to_string());
            for i in 2..999 {
                let cand = dir.join(format!("{} ({}).pdf", stem, i));
                if !cand.exists() {
                    target = cand;
                    break;
                }
            }
        }
    }
    match fs::rename(&tmp, &target) {
        Ok(_) => {
            let mut it = file_item(&target);
            if let Some(o) = it.as_object_mut() {
                o.insert("ok".to_string(), json!(true));
            }
            it
        }
        Err(e) => json!({ "ok": false, "error": format!("{}", e) }),
    }
}

#[cfg(target_os = "android")]
fn scan_pdfs(root: &Path, depth: usize, out: &mut Vec<Value>, limit: usize) {
    if depth == 0 || out.len() >= limit {
        return;
    }
    let rd = match fs::read_dir(root) {
        Ok(r) => r,
        Err(_) => return,
    };
    for e in rd.flatten() {
        if out.len() >= limit {
            return;
        }
        let name = e.file_name().to_string_lossy().to_string();
        if name.starts_with('.') {
            continue;
        }
        if name == "DCIM" || name == "Movies" || name == "Music" || name == "Notifications" || name == "Voice Notes" {
            continue;
        }
        let p = e.path();
        match e.file_type() {
            Ok(t) if t.is_dir() => scan_pdfs(&p, depth - 1, out, limit),
            Ok(t) if t.is_file() => {
                if name.to_lowercase().ends_with(".pdf") {
                    out.push(file_item(&p));
                }
            }
            _ => {}
        }
    }
}

#[tauri::command]
async fn device_scan() -> Value {
    #[cfg(target_os = "android")]
    {
        let mut items: Vec<Value> = Vec::new();
        let mut readable = false;
        for root in [
            "/storage/emulated/0/Download",
            "/storage/emulated/0/Documents",
            "/storage/emulated/0/Android/media/com.whatsapp/WhatsApp/Media/WhatsApp Documents",
            "/storage/emulated/0/Android/media",
            "/storage/emulated/0",
        ] {
            if fs::read_dir(root).is_ok() {
                readable = true;
                scan_pdfs(Path::new(root), 6, &mut items, 600);
            }
        }
        items.sort_by(|a, b| {
            let am = a.get("mtime").and_then(|x| x.as_u64()).unwrap_or(0);
            let bm = b.get("mtime").and_then(|x| x.as_u64()).unwrap_or(0);
            bm.cmp(&am)
        });
        items.dedup_by(|a, b| a.get("path") == b.get("path"));
        json!({ "ok": true, "readable": readable, "items": items })
    }
    #[cfg(not(target_os = "android"))]
    {
        json!({ "ok": true, "readable": false, "items": [] })
    }
}


// ---------- Android: All-files access (phone ki saari PDFs) ----------
#[cfg(target_os = "android")]
fn jni_call<F>(f: F) -> Value
where
    F: FnOnce(&mut jni::JNIEnv, &jni::objects::JObject) -> Result<Value, String>,
{
    use jni::objects::JObject;
    let r = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| -> Result<Value, String> {
        let ctx = ndk_context::android_context();
        let vm = unsafe { jni::JavaVM::from_raw(ctx.vm().cast()) }.map_err(|e| format!("vm: {}", e))?;
        let mut env = vm.attach_current_thread().map_err(|e| format!("attach: {}", e))?;
        let act = unsafe { JObject::from_raw(ctx.context() as jni::sys::jobject) };
        let out = f(&mut env, &act);
        if out.is_err() {
            // Java exception pending chhod diya to ART poora process abort kar deta hai
            // (2.1.6 me yahi hua: NoSuchMethodError -> app band).
            if env.exception_check().unwrap_or(false) {
                let _ = env.exception_clear();
            }
        }
        out
    }));
    match r {
        Ok(Ok(v)) => v,
        Ok(Err(e)) => json!({ "ok": false, "error": e }),
        Err(_) => json!({ "ok": false, "error": "android bridge nahi mila" }),
    }
}

#[tauri::command]
async fn all_files_status() -> Value {
    #[cfg(target_os = "android")]
    {
        use jni::objects::JValue;
        return jni_call(|env, _act| {
            match env.call_static_method(
                "android/os/Environment",
                "isExternalStorageManager",
                "()Z",
                &[] as &[JValue],
            ) {
                Ok(v) => match v.z() {
                    Ok(b) => Ok(json!({ "ok": true, "granted": b })),
                    Err(e) => Ok(json!({ "ok": false, "error": format!("{}", e) })),
                },
                Err(e) => {
                    let _ = env.exception_clear();
                    Ok(json!({ "ok": false, "error": format!("{}", e) }))
                }
            }
        });
    }
    #[cfg(not(target_os = "android"))]
    {
        json!({ "ok": true, "granted": false })
    }
}

#[tauri::command]
async fn request_all_files() -> Value {
    #[cfg(target_os = "android")]
    {
        use jni::objects::{JObject, JValue};
        return jni_call(|env, act| {
            let action: JObject = env
                .new_string("android.settings.MANAGE_APP_ALL_FILES_ACCESS_PERMISSION")
                .map_err(|e| format!("{}", e))?
                .into();
            let intent = env
                .new_object(
                    "android/content/Intent",
                    "(Ljava/lang/String;)V",
                    &[JValue::Object(&action)],
                )
                .map_err(|e| format!("{}", e))?;
            env.call_method(
                &intent,
                "addFlags",
                "(I)Landroid/content/Intent;",
                &[JValue::Int(0x1000_0000u32 as i32)],
            )
            .map_err(|e| format!("{}", e))?;
            let uri_s: JObject = env
                .new_string("package:in.rishi.pdf")
                .map_err(|e| format!("{}", e))?
                .into();
            let uri = env
                .call_static_method(
                    "android/net/Uri",
                    "parse",
                    "(Ljava/lang/String;)Landroid/net/Uri;",
                    &[JValue::Object(&uri_s)],
                )
                .map_err(|e| format!("{}", e))?
                .l()
                .map_err(|e| format!("{}", e))?;
            env.call_method(
                &intent,
                "setData",
                "(Landroid/net/Uri;)Landroid/content/Intent;",
                &[JValue::Object(&uri)],
            )
            .map_err(|e| format!("{}", e))?;
            env.call_method(
                act,
                "startActivity",
                "(Landroid/content/Intent;)V",
                &[JValue::Object(&intent)],
            )
            .map_err(|e| format!("{}", e))?;
            Ok(json!({ "ok": true }))
        });
    }
    #[cfg(not(target_os = "android"))]
    {
        json!({ "ok": false, "error": "sirf phone par" })
    }
}


// ---------- exports: Documents / Pictures me save ----------
#[cfg(target_os = "android")]
fn public_out_dir(kind: &str) -> Option<PathBuf> {
    let base = if kind == "image" {
        "/storage/emulated/0/Pictures"
    } else {
        "/storage/emulated/0/Documents"
    };
    let d = Path::new(base).join("RISHI PDF");
    if fs::create_dir_all(&d).is_ok() {
        Some(d)
    } else {
        None
    }
}

fn unique_in(dir: &Path, name: &str) -> PathBuf {
    let p = dir.join(name);
    if !p.exists() {
        return p;
    }
    let stem = p
        .file_stem()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| "file".to_string());
    let ext = p
        .extension()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_default();
    for i in 2..999 {
        let cand = if ext.is_empty() {
            dir.join(format!("{} ({})", stem, i))
        } else {
            dir.join(format!("{} ({}).{}", stem, i, ext))
        };
        if !cand.exists() {
            return cand;
        }
    }
    p
}

#[cfg_attr(not(target_os = "android"), allow(unused_variables))]
fn save_public(app: &AppHandle, name: &str, kind: &str, data: &[u8]) -> Value {
    #[cfg(target_os = "android")]
    {
        if let Some(d) = public_out_dir(kind) {
            let target = unique_in(&d, name);
            return match fs::write(&target, data) {
                Ok(_) => json!({ "ok": true, "path": target.to_string_lossy(), "public": true }),
                Err(e) => json!({ "ok": false, "error": format!("{}", e) }),
            };
        }
    }
    let d = data_dir(app).join("exports");
    let _ = fs::create_dir_all(&d);
    let target = unique_in(&d, name);
    match fs::write(&target, data) {
        Ok(_) => json!({ "ok": true, "path": target.to_string_lossy(), "public": false }),
        Err(e) => json!({ "ok": false, "error": format!("{}", e) }),
    }
}

#[tauri::command]
fn export_copy(app: AppHandle, src: String, name: String, kind: String) -> Value {
    match fs::read(&src) {
        Ok(b) => save_public(&app, &name, &kind, &b),
        Err(e) => json!({ "ok": false, "error": format!("{}", e) }),
    }
}

#[tauri::command]
fn export_bytes(app: AppHandle, name: String, kind: String, b64: String) -> Value {
    use base64::Engine;
    match base64::engine::general_purpose::STANDARD.decode(b64.as_bytes()) {
        Ok(b) => save_public(&app, &name, &kind, &b),
        Err(e) => json!({ "ok": false, "error": format!("{}", e) }),
    }
}


// ---------- Android print ----------
#[tauri::command]
async fn print_bytes(app: AppHandle, name: String, b64: String) -> Value {
    use base64::Engine;
    let data = match base64::engine::general_purpose::STANDARD.decode(b64.as_bytes()) {
        Ok(b) => b,
        Err(e) => return json!({ "ok": false, "error": format!("{}", e) }),
    };
    let dir = data_dir(&app).join("print");
    let _ = fs::create_dir_all(&dir);
    let path = unique_in(&dir, &sanitize_pdf_name(&name));
    if let Err(e) = fs::write(&path, &data) {
        return json!({ "ok": false, "error": format!("{}", e) });
    }
    #[cfg(target_os = "android")]
    {
        use jni::objects::{JObject, JValue};
        let p = path.to_string_lossy().to_string();
        let job = name.clone();
        return jni_call(move |env, act| {
            let loader = env
                .call_method(act, "getClassLoader", "()Ljava/lang/ClassLoader;", &[])
                .map_err(|e| format!("{}", e))?
                .l()
                .map_err(|e| format!("{}", e))?;
            let cls_name: JObject = env
                .new_string("in.rishi.pdf.PrintHelper")
                .map_err(|e| format!("{}", e))?
                .into();
            let cls = env
                .call_method(
                    &loader,
                    "loadClass",
                    "(Ljava/lang/String;)Ljava/lang/Class;",
                    &[JValue::Object(&cls_name)],
                )
                .map_err(|e| format!("class: {}", e))?
                .l()
                .map_err(|e| format!("class: {}", e))?;
            let jpath: JObject = env.new_string(p).map_err(|e| format!("{}", e))?.into();
            let jname: JObject = env.new_string(job).map_err(|e| format!("{}", e))?.into();
            let cls = unsafe { jni::objects::JClass::from_raw(cls.into_raw()) };
            env.call_static_method(
                cls,
                "printPdf",
                "(Landroid/content/Context;Ljava/lang/String;Ljava/lang/String;)V",
                &[JValue::Object(act), JValue::Object(&jpath), JValue::Object(&jname)],
            )
            .map_err(|e| format!("print: {}", e))?;
            Ok(json!({ "ok": true }))
        });
    }
    #[cfg(not(target_os = "android"))]
    {
        json!({ "ok": false, "error": "sirf phone par" })
    }
}


// ---------- Android: status bar / nav bar ki height ----------
// ---------- crash / error log ----------
// ---------- folder se import (PDFs library me copy) ----------
#[tauri::command]
async fn import_folder(app: AppHandle, root: String) -> Value {
    let dir = library_dir(&app);
    let _ = fs::create_dir_all(&dir);
    let mut found: Vec<Value> = Vec::new();
    #[cfg(target_os = "android")]
    {
        scan_pdfs(Path::new(&root), 4, &mut found, 400);
    }
    #[cfg(not(target_os = "android"))]
    {
        let _ = &root;
    }
    let mut copied = 0u32;
    let mut failed = 0u32;
    for it in &found {
        let src = it.get("path").and_then(|v| v.as_str()).unwrap_or("");
        if src.is_empty() {
            continue;
        }
        let name = Path::new(src)
            .file_name()
            .map(|x| x.to_string_lossy().to_string())
            .unwrap_or_else(|| "pdf.pdf".to_string());
        let dest = dir.join(&name);
        if dest.exists() {
            continue;
        }
        match fs::copy(src, &dest) {
            Ok(_) => copied += 1,
            Err(_) => failed += 1,
        }
    }
    json!({ "ok": true, "found": found.len(), "copied": copied, "failed": failed })
}

// ---------- Share (doosre app me PDF bhejo) ----------
#[tauri::command]
async fn share_pdf(path: String) -> Value {
    #[cfg(target_os = "android")]
    {
        use jni::objects::{JObject, JValue};
        return jni_call(|env, act| {
            let loader = env
                .call_method(act, "getClassLoader", "()Ljava/lang/ClassLoader;", &[])
                .map_err(|e| format!("{}", e))?
                .l()
                .map_err(|e| format!("{}", e))?;
            let cls_name: JObject = env.new_string("in.rishi.pdf.ShareHelper")
                .map_err(|e| format!("{}", e))?
                .into();
            let cls = env
                .call_method(&loader, "loadClass", "(Ljava/lang/String;)Ljava/lang/Class;", &[JValue::Object(&cls_name)])
                .map_err(|e| format!("class: {}", e))?
                .l()
                .map_err(|e| format!("class: {}", e))?;
            let cls = unsafe { jni::objects::JClass::from_raw(cls.into_raw()) };
            let jpath: JObject = env.new_string(&path).map_err(|e| format!("{}", e))?.into();
            let jmime: JObject = env.new_string("application/pdf").map_err(|e| format!("{}", e))?.into();
            let out = env
                .call_static_method(
                    cls,
                    "share",
                    "(Landroid/content/Context;Ljava/lang/String;Ljava/lang/String;)Z",
                    &[JValue::Object(act), JValue::Object(&jpath), JValue::Object(&jmime)],
                )
                .map_err(|e| format!("share: {}", e))?;
            let ok: bool = match out {
                jni::objects::JValue::Bool(b) => b != 0,
                _ => false,
            };
            Ok(json!({ "ok": ok }))
        });
    }
    #[cfg(not(target_os = "android"))]
    {
        let _ = path;
        json!({ "ok": false, "error": "sirf phone par" })
    }
}

// ---------- Open with / Share se aayi PDF ----------
#[tauri::command]
async fn take_intent_uri() -> Value {
    #[cfg(target_os = "android")]
    {
        use jni::objects::{JObject, JValue, JString};
        return jni_call(|env, act| {
            let loader = env
                .call_method(act, "getClassLoader", "()Ljava/lang/ClassLoader;", &[])
                .map_err(|e| format!("{}", e))?
                .l()
                .map_err(|e| format!("{}", e))?;
            let cls_name: JObject = env.new_string("in.rishi.pdf.IntentInbox")
                .map_err(|e| format!("{}", e))?
                .into();
            let cls = env
                .call_method(&loader, "loadClass", "(Ljava/lang/String;)Ljava/lang/Class;", &[JValue::Object(&cls_name)])
                .map_err(|e| format!("class: {}", e))?
                .l()
                .map_err(|e| format!("class: {}", e))?;
            let cls = unsafe { jni::objects::JClass::from_raw(cls.into_raw()) };
            let out = env
                .call_static_method(cls, "take", "()Ljava/lang/String;", &[])
                .map_err(|e| format!("take: {}", e))?
                .l()
                .map_err(|e| format!("take: {}", e))?;
            let js = JString::from(out);
            let txt: String = env.get_string(&js).map_err(|e| format!("{}", e))?.into();
            Ok(json!({ "ok": true, "uri": txt }))
        });
    }
    #[cfg(not(target_os = "android"))]
    {
        json!({ "ok": false, "uri": "" })
    }
}

#[tauri::command]
async fn read_uri(uri: String) -> Value {
    #[cfg(target_os = "android")]
    {
        use jni::objects::{JObject, JValue, JString};
        return jni_call(|env, act| {
            let loader = env
                .call_method(act, "getClassLoader", "()Ljava/lang/ClassLoader;", &[])
                .map_err(|e| format!("{}", e))?
                .l()
                .map_err(|e| format!("{}", e))?;
            let cls_name: JObject = env.new_string("in.rishi.pdf.UriReader")
                .map_err(|e| format!("{}", e))?
                .into();
            let cls = env
                .call_method(&loader, "loadClass", "(Ljava/lang/String;)Ljava/lang/Class;", &[JValue::Object(&cls_name)])
                .map_err(|e| format!("class: {}", e))?
                .l()
                .map_err(|e| format!("class: {}", e))?;
            let cls = unsafe { jni::objects::JClass::from_raw(cls.into_raw()) };
            let jarg: JObject = env.new_string(&uri).map_err(|e| format!("{}", e))?.into();
            let out = env
                .call_static_method(
                    cls,
                    "readB64",
                    "(Landroid/content/Context;Ljava/lang/String;)Ljava/lang/String;",
                    &[JValue::Object(act), JValue::Object(&jarg)],
                )
                .map_err(|e| format!("read: {}", e))?
                .l()
                .map_err(|e| format!("read: {}", e))?;
            let js = JString::from(out);
            let txt: String = env.get_string(&js).map_err(|e| format!("{}", e))?.into();
            if txt.is_empty() {
                return Ok(json!({ "ok": false, "error": "file padhi nahi ja saki" }));
            }
            Ok(json!({ "ok": true, "b64": txt }))
        });
    }
    #[cfg(not(target_os = "android"))]
    {
        let _ = uri;
        json!({ "ok": false, "error": "sirf phone par" })
    }
}

// ---------- file info / delete / rename ----------
#[tauri::command]
fn file_info(path: String) -> Value {
    let p = Path::new(&path);
    match fs::metadata(p) {
        Ok(m) => {
            let size = m.len();
            let mtime = m
                .modified()
                .ok()
                .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
                .map(|d| d.as_secs())
                .unwrap_or(0);
            let name = p.file_name().map(|x| x.to_string_lossy().to_string()).unwrap_or_default();
            json!({ "ok": true, "name": name, "size": size, "mtime": mtime, "path": path })
        }
        Err(e) => json!({ "ok": false, "error": format!("{}", e) }),
    }
}

#[tauri::command]
fn delete_pdf(path: String) -> Value {
    let p = Path::new(&path);
    if !p.exists() {
        return json!({ "ok": false, "error": "file mili nahi" });
    }
    match fs::remove_file(p) {
        Ok(_) => json!({ "ok": true, "path": path }),
        Err(e) => json!({ "ok": false, "error": format!("{}", e) }),
    }
}

#[tauri::command]
fn rename_pdf(path: String, name: String) -> Value {
    let p = Path::new(&path);
    let dir = match p.parent() {
        Some(d) => d.to_path_buf(),
        None => return json!({ "ok": false, "error": "path galat" }),
    };
    let mut clean: String = name
        .chars()
        .filter(|c| !matches!(c, '/' | '\\' | ':' | '*' | '?' | '"' | '<' | '>' | '|'))
        .collect();
    clean = clean.trim().to_string();
    if clean.is_empty() {
        return json!({ "ok": false, "error": "naam khaali" });
    }
    if !clean.to_lowercase().ends_with(".pdf") {
        clean.push_str(".pdf");
    }
    let dest = dir.join(&clean);
    if dest.exists() {
        return json!({ "ok": false, "error": "is naam ki file pehle se hai" });
    }
    match fs::rename(p, &dest) {
        Ok(_) => json!({ "ok": true, "path": dest.to_string_lossy().to_string(), "name": clean }),
        Err(e) => json!({ "ok": false, "error": format!("{}", e) }),
    }
}

// ---------- app band karna (Android back ke liye) ----------
#[tauri::command]
async fn app_exit() -> Value {
    #[cfg(target_os = "android")]
    {
        let _ = jni_call(|env, act| {
            env.call_method(act, "finish", "()V", &[] as &[jni::objects::JValue])
                .map_err(|e| format!("finish: {}", e))?;
            Ok(json!({ "ok": true }))
        });
    }
    std::process::exit(0);
}

#[tauri::command]
fn log_error(app: AppHandle, msg: String) -> Value {
    let ts = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    let line = format!("[{}] {}\n", ts, msg);
    let mut targets = vec![data_dir(&app).join("crash.log")];
    if cfg!(target_os = "android") {
        targets.push(PathBuf::from("/storage/emulated/0/Documents/RISHI PDF/crash.log"));
    }
    let mut files: Vec<String> = Vec::new();
    for t in targets {
        if let Some(p) = t.parent() {
            let _ = std::fs::create_dir_all(p);
        }
        if let Ok(mut f) = std::fs::OpenOptions::new().create(true).append(true).open(&t) {
            use std::io::Write;
            if f.write_all(line.as_bytes()).is_ok() {
                files.push(t.to_string_lossy().to_string());
            }
        }
    }
    json!({ "ok": !files.is_empty(), "files": files })
}

#[tauri::command]
async fn screen_insets() -> Value {
    #[cfg(target_os = "android")]
    {
        use jni::objects::{JObject, JValue, JString};
        return jni_call(|env, act| {
            let loader = env
                .call_method(act, "getClassLoader", "()Ljava/lang/ClassLoader;", &[])
                .map_err(|e| format!("{}", e))?
                .l()
                .map_err(|e| format!("{}", e))?;
            let cls_name: JObject = env
                .new_string("in.rishi.pdf.ScreenInsets")
                .map_err(|e| format!("{}", e))?
                .into();
            let cls = env
                .call_method(
                    &loader,
                    "loadClass",
                    "(Ljava/lang/String;)Ljava/lang/Class;",
                    &[JValue::Object(&cls_name)],
                )
                .map_err(|e| format!("class: {}", e))?
                .l()
                .map_err(|e| format!("class: {}", e))?;
            let cls = unsafe { jni::objects::JClass::from_raw(cls.into_raw()) };
            let out = env
                .call_static_method(
                    cls,
                    "insets",
                    "(Landroid/content/Context;)Ljava/lang/String;",
                    &[JValue::Object(act)],
                )
                .map_err(|e| format!("insets: {}", e))?
                .l()
                .map_err(|e| format!("insets: {}", e))?;
            let js = JString::from(out);
            let txt: String = env
                .get_string(&js)
                .map_err(|e| format!("{}", e))?
                .into();
            let mut it = txt.split(',');
            let top = it.next().and_then(|x| x.trim().parse::<i64>().ok()).unwrap_or(0);
            let bottom = it.next().and_then(|x| x.trim().parse::<i64>().ok()).unwrap_or(0);
            Ok(json!({ "ok": true, "top": top, "bottom": bottom }))
        });
    }
    #[cfg(not(target_os = "android"))]
    {
        json!({ "ok": false, "top": 0, "bottom": 0 })
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            read_bytes,
            pick_pdf,
            save_bytes,
            copy_pdf,
            settings_get,
            settings_set,
            state_get,
            state_set,
            annots_get,
            annots_set,
            fullscreen,
            app_version,
            translate,
            check_update,
            download_installer,
            run_installer,
            open_url,
            library_list,
            library_put_start,
            library_put_chunk,
            library_put_end,
            device_scan,
            all_files_status,
            request_all_files,
            export_copy,
            export_bytes,
            print_bytes,
            app_exit,
            import_folder,
            share_pdf,
            take_intent_uri,
            read_uri,
            file_info,
            delete_pdf,
            rename_pdf,
            log_error,
            screen_insets
        ])
        .run(tauri::generate_context!())
        .expect("RISHI PDF start nahi hua");
}
