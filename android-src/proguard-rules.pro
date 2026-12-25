# R8/ProGuard: ye classes sirf Rust (JNI) se bulaayi jaati hain, Java se koi
# reference nahi hota. Isliye R8 inhe "unused" samajh kar methods hata deta tha
# (2.1.6 ka crash isi wajah se tha: ScreenInsets.insets gayab).
-keep class in.rishi.pdf.ScreenInsets { public static *; }
-keep class in.rishi.pdf.PrintHelper { *; }
-keep class in.rishi.pdf.MainActivity { *; }
-dontwarn in.rishi.pdf.**
-keep class in.rishi.pdf.IntentInbox { public static *; }
-keep class in.rishi.pdf.UriReader { public static *; }
-keep class in.rishi.pdf.ShareHelper { public static *; }
