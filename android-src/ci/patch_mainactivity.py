import re, sys, glob

cands = glob.glob('src-tauri/gen/android/app/src/main/java/**/MainActivity.kt', recursive=True)
if not cands:
    print('MainActivity.kt nahi mili'); sys.exit(1)
p = cands[0]
s = open(p).read()
print('=== MainActivity.kt (pehle) ===')
print(s)

if 'rishiHandleIntent' in s:
    print('already patched')
    sys.exit(0)

# imports
if 'import android.content.Intent' not in s:
    m = re.search(r'^(package .*)$', s, re.M)
    if not m:
        print('package line nahi mili'); sys.exit(1)
    s = s[:m.end()] + '\n\nimport android.content.Intent\nimport android.net.Uri' + s[m.end():]

# onCreate me handle call
m = re.search(r'super\.onCreate\(savedInstanceState\)', s)
if not m:
    print('super.onCreate anchor nahi mila'); sys.exit(1)
s = s[:m.end()] + '\n    rishiHandleIntent(intent)' + s[m.end():]

methods = '''
    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        rishiHandleIntent(intent)
    }

    private fun rishiHandleIntent(i: Intent?) {
        try {
            if (i == null) return
            val uri: Uri? = if (i.action == Intent.ACTION_SEND) {
                @Suppress("DEPRECATION")
                (i.getParcelableExtra(Intent.EXTRA_STREAM) as? Uri)
            } else {
                i.data
            }
            if (uri != null) IntentInbox.put(uri.toString())
        } catch (t: Throwable) {
        }
    }
'''
idx = s.rstrip().rfind('}')
if idx < 0:
    print('class ka closing brace nahi mila'); sys.exit(1)
s = s[:idx] + methods + s[idx:]
open(p, 'w').write(s)
print('=== patched:', 'rishiHandleIntent' in open(p).read(), '===')
