# RISHI PDF

Windows aur Android ke liye PDF reader. Padhne, mark karne aur note karne ke liye. Koi account nahi, koi login nahi.

## Kaunsa version kya hai

| Version | Platform | Engine | Status |
| --- | --- | --- | --- |
| **2.0.x** | Windows (x64) | Tauri + WebView2 | **Current** - chhota installer (~2.25 MB) |
| **1.0.x** | Windows (x64) | Electron | Legacy - bada installer (~152 MB) |
| **2.1.x** | Android (arm64) | Tauri + Android WebView | APK, sideload |

Dono Windows lines alag hain. Naya install karne ke liye 2.0.x use karein.

## Kya kya kar sakta hai

- **PDF kholna** - Open button (Windows) ya file picker (Android)
- **Last page yaad** - file band karke dobara kholiye, wahin se khulega (page, zoom, rotation, bookmarks)
- **Book view** - do page saath, beech me spiral binding, page palatne ka animation
- **Pencil / highlight** - highlight, underline, pen, eraser; annotations file ke saath save
- **Notes** - har page par notes, notes ko PDF me export
- **Bookmarks, search, thumbnails, zoom, rotate, fit**
- **Reading mode, split view (do PDF saath), fullscreen**
- **Page theme** - normal, dark, sepia
- **Teen bhasha** - Hinglish, हिंदी, English

Android par mobile UI: upar page counter pill aur menu, neeche View / Edit / Manage / Share / Tools bar.

## Offline kya hai, online kya

- **Offline**: PDF kholna, padhna, highlight/pencil/notes, bookmarks, search, export, save - sab phone/PC par hota hai, kuch bahar nahi jaata.
- **Online (sirf jab aap dabayein)**:
  - **Translate** - selected text Google Translate (gtx) ya MyMemory ko bheja jaata hai. Bina internet translate nahi chalega.
  - **Update check** - app khulte hi `tauri-version.json` fetch hota hai (GitHub se). Ye sirf version number padhta hai.

## Install

**Windows (2.0.x)**: [Releases](https://github.com/kushwaha2023/rishi-pdf/releases) se `RISHI-PDF-Setup-*.exe` download karein. Installer unsigned hai, isliye Windows SmartScreen ya antivirus warning de sakta hai - file sirf isi repo se lein aur apni zaroorat ke hisaab se aage badhein. WebView2 runtime na ho to installer khud le aata hai.

**Android (2.1.x)**: [Releases](https://github.com/kushwaha2023/rishi-pdf/releases) se APK download karein, phone ki settings me "Unknown sources / Install unknown apps" allow karein, phir APK tap karke install karein. APK fixed key se signed hai (fingerprint README ke neeche), arm64 phones ke liye.

## Update

Windows app khulte hi naya version check karta hai. Naya version hone par upar patli bar dikhti hai. Abhi wahan se **release page** khulta hai - installer wahan se download karke chalana hota hai. App khud installer download karke nahi chalata.

Android APK ke liye abhi in-app update nahi hai - naya APK Releases se download karein (signature same hone se seedha update ho jaata hai, uninstall ki zaroorat nahi).

## Developer

**Ankush Kushwaha** - [@rishikesh_191](https://instagram.com/rishikesh_191)

Android signing key SHA-256 fingerprint: `A9:04:12:D8:44:19:5B:FC:0E:3A:72:45:98:D8:57:27:1A:7A:FB:13:BB:AE:90:9D:EA:8A:BC:20:74:FE:23:23`
