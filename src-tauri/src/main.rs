#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use serde_json::{json, Value};
use std::fs;
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Manager, WebviewWindow};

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

#[tauri::command]
fn fullscreen(window: WebviewWindow, on: bool) -> bool {
    window.set_fullscreen(on).is_ok()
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

fn main() {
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
            translate
        ])
        .run(tauri::generate_context!())
        .expect("RISHI PDF start nahi hua");
}
