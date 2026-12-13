#!/usr/bin/env python3
"""Run after `npx cap add android`. Adds the widget, plugin, icons, theme and permissions."""
import os, re, shutil, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MAIN = os.path.join(ROOT, 'android', 'app', 'src', 'main')
SRC = os.path.join(ROOT, 'native', 'android')
PKG = 'com/franco/longroadback'


def merge(src, dst):
    for base, _, files in os.walk(src):
        rel = os.path.relpath(base, src)
        out = os.path.join(dst, rel) if rel != '.' else dst
        os.makedirs(out, exist_ok=True)
        for f in files:
            shutil.copy2(os.path.join(base, f), os.path.join(out, f))


def read(p):
    with open(p, encoding='utf-8') as f:
        return f.read()


def write(p, s):
    with open(p, 'w', encoding='utf-8') as f:
        f.write(s)


def must_sub(pattern, repl, text, label, flags=0):
    new, n = re.subn(pattern, repl, text, count=1, flags=flags)
    if n != 1:
        sys.exit('patch.py: could not patch ' + label)
    return new


if not os.path.isdir(os.path.join(SRC, 'java', PKG)) or not os.path.isdir(os.path.join(SRC, 'res')):
    sys.exit('patch.py: native/android sources are missing from the repo')
if not os.path.isdir(MAIN):
    sys.exit('patch.py: run "npx cap add android" first')

# 1. Java sources (overwrites generated MainActivity)
merge(os.path.join(SRC, 'java', PKG), os.path.join(MAIN, 'java', PKG))

# 2. Resources, then drop adaptive icons so our PNG launcher icons are used
merge(os.path.join(SRC, 'res'), os.path.join(MAIN, 'res'))
shutil.rmtree(os.path.join(MAIN, 'res', 'mipmap-anydpi-v26'), ignore_errors=True)

# 3. Manifest: widget receiver + permissions
mp = os.path.join(MAIN, 'AndroidManifest.xml')
m = read(mp)
if 'LongRoadWidget' not in m:
    receiver = '''
        <receiver android:name=".LongRoadWidget" android:exported="false">
            <intent-filter>
                <action android:name="android.appwidget.action.APPWIDGET_UPDATE" />
            </intent-filter>
            <meta-data android:name="android.appwidget.provider" android:resource="@xml/lrb_widget_info" />
        </receiver>
    </application>'''
    m = must_sub(r'</application>', receiver, m, 'manifest receiver')
    perms = '''    <uses-permission android:name="android.permission.USE_EXACT_ALARM" />
    <uses-permission android:name="android.permission.SCHEDULE_EXACT_ALARM" android:maxSdkVersion="32" />
    <uses-permission android:name="android.permission.VIBRATE" />
</manifest>'''
    m = must_sub(r'</manifest>', perms, m, 'manifest permissions')
    write(mp, m)

# 4. Theme: dark window + dark splash
sp = os.path.join(MAIN, 'res', 'values', 'styles.xml')
s = read(sp)
if 'lrb_bg' not in s:
    s = must_sub(r'(<style name="AppTheme\.NoActionBar"[^>]*>)',
                 r'\1\n        <item name="android:windowBackground">@color/lrb_bg</item>\n        <item name="android:windowLightStatusBar">false</item>',
                 s, 'NoActionBar theme')
    s = must_sub(r'(<style name="AppTheme\.NoActionBarLaunch"[^>]*>)',
                 r'\1\n        <item name="windowSplashScreenBackground">@color/lrb_bg</item>', s, 'launch theme')
    s = s.replace('@drawable/splash', '@color/lrb_bg')
    write(sp, s)

# 5. Version from CI run number
gp = os.path.join(ROOT, 'android', 'app', 'build.gradle')
g = read(gp)
vc = os.environ.get('VERSION_CODE', '1')
g = must_sub(r'versionCode\s+\d+', 'versionCode ' + vc, g, 'versionCode')
g = must_sub(r'versionName\s+"[^"]*"', 'versionName "1.0.' + vc + '"', g, 'versionName')
write(gp, g)
print('patch.py: ok (versionCode %s)' % vc)
