import re, sys, os

p = 'src-tauri/gen/android/app/src/main/AndroidManifest.xml'
s = open(p).read()

if 'rishi.fileprovider' not in s:
    provider = '''        <provider
            android:name="androidx.core.content.FileProvider"
            android:authorities="in.rishi.pdf.fileprovider"
            android:exported="false"
            android:grantUriPermissions="true">
            <meta-data
                android:name="android.support.FILE_PROVIDER_PATHS"
                android:resource="@xml/file_paths" />
        </provider>
'''
    j = s.rfind('</application>')
    if j < 0:
        print('</application> nahi mila'); sys.exit(1)
    s = s[:j] + provider + s[j:]
    open(p, 'w').write(s)

print('fileprovider:', 'rishi.fileprovider' in open(p).read())

# res/xml/file_paths.xml
base = os.path.dirname(p)
xmldir = os.path.join(base, 'res', 'xml')
os.makedirs(xmldir, exist_ok=True)
fp = os.path.join(xmldir, 'file_paths.xml')
if not os.path.exists(fp):
    open(fp, 'w').write('''<?xml version="1.0" encoding="utf-8"?>
<paths>
    <external-path name="ext" path="." />
    <external-files-path name="extfiles" path="." />
    <files-path name="files" path="." />
    <cache-path name="cache" path="." />
</paths>
''')
print('file_paths.xml:', os.path.exists(fp))
