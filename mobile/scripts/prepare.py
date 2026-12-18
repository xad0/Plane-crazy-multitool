#!/usr/bin/env python3
"""Turns the freshly generated Capacitor Android project into the PC Multitool app.

Run from mobile/ after `npx cap add android`. It sets the version from package.json, signs the release build,
sets the keyboard behaviour, adds the in-app updater (native/*.java), makes the launcher icons from the web app's icon and replaces Capacitor's splash picture with a plain one.
Needs Pillow (`pip install pillow`).
"""
import json
import pathlib
import re
import sys

from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parent.parent
APP = ROOT / "android" / "app"
RES = APP / "src" / "main" / "res"
ICON = ROOT.parent / "web" / "public" / "icon.png"
BACKGROUND = (0x11, 0x11, 0x1B)  # the default theme's background

def fail(message: str) -> None:
    sys.exit(f"prepare.py: {message}")

def version() -> tuple[str, int]:
    name = json.loads((ROOT / "package.json").read_text())["version"]
    match = re.fullmatch(r"(\d+)\.(\d+)\.(\d+)", name)
    if not match:
        fail(f"version {name!r} in package.json must look like 1.2.3")
    major, minor, patch = map(int, match.groups())
    return name, major * 10000 + minor * 100 + patch

def patch_gradle() -> None:
    path = APP / "build.gradle"
    text = path.read_text()
    name, code = version()
    text, n1 = re.subn(r"versionCode\s*=?\s*\d+", f"versionCode {code}", text, count=1)
    text, n2 = re.subn(r'versionName\s*=?\s*"[^"]*"', f'versionName "{name}"', text, count=1)
    if not (n1 and n2):
        fail("could not find versionCode and versionName in app/build.gradle")
    signing = '''    signingConfigs {
        release {
            storeFile file(System.getenv("KEYSTORE_FILE"))
            storePassword System.getenv("KEYSTORE_PASSWORD")
            keyAlias System.getenv("KEY_ALIAS")
            keyPassword System.getenv("KEY_PASSWORD")
        }
    }
    buildTypes {'''
    text, n3 = re.subn(r"    buildTypes \{", lambda _: signing, text, count=1)
    # No shrinking: the app is small, and shrinking can break the web view bridge.
    text, n4 = re.subn(r"minifyEnabled true", "minifyEnabled false\n            signingConfig signingConfigs.release", text, count=1)
    if not (n3 and n4):
        fail("could not find the release build type in app/build.gradle")
    path.write_text(text)

def manifest() -> None:
    # Shrink the page when the keyboard opens, so the field being typed in stays visible.
    path = APP / "src" / "main" / "AndroidManifest.xml"
    text = path.read_text()
    if "windowSoftInputMode" not in text:
        text, count = re.subn(r"<activity\b", '<activity\n            android:windowSoftInputMode="adjustResize"', text, count=1)
        if not count:
            fail("could not find the activity in AndroidManifest.xml")
    # The in-app updater hands a downloaded APK to Android's installer, which needs this permission.
    if "REQUEST_INSTALL_PACKAGES" not in text:
        text, count = re.subn(r"</manifest>", '    <uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES" />\n</manifest>', text, count=1)
        if not count:
            fail("could not find </manifest> in AndroidManifest.xml")
    path.write_text(text)

def native_code() -> None:
    # Replaces MainActivity (pins the web view's text zoom so the phone's font size doesn't enlarge the app, and
    # gives the web app window.PCUpdater) and adds the Updater class next to it.
    found = list((APP / "src" / "main" / "java").rglob("MainActivity.java"))
    if len(found) != 1:
        fail("could not find MainActivity.java")
    folder = found[0].parent
    package = re.search(r"^package\s+([\w.]+);", found[0].read_text(), re.M)
    if not package:
        fail("could not read the package of MainActivity.java")
    for name in ("MainActivity.java", "Updater.java"):
        source = (ROOT / "native" / name).read_text()
        (folder / name).write_text(source.replace("__PACKAGE__", package.group(1)))

def icons() -> None:
    if not ICON.exists():
        fail(f"missing {ICON}")
    source = Image.open(ICON).convert("RGBA")
    # Legacy icons are 48dp; the adaptive foreground is a 108dp canvas whose middle 66dp is always visible.
    densities = {"mdpi": 1.0, "hdpi": 1.5, "xhdpi": 2.0, "xxhdpi": 3.0, "xxxhdpi": 4.0}
    for density, scale in densities.items():
        folder = RES / f"mipmap-{density}"
        legacy = round(48 * scale)
        for file in ("ic_launcher.png", "ic_launcher_round.png"):
            source.resize((legacy, legacy), Image.LANCZOS).save(folder / file)
        canvas = round(108 * scale)
        inner = round(66 * scale * 0.92)
        foreground = Image.new("RGBA", (canvas, canvas), (0, 0, 0, 0))
        foreground.paste(source.resize((inner, inner), Image.LANCZOS), ((canvas - inner) // 2, (canvas - inner) // 2))
        foreground.save(folder / "ic_launcher_foreground.png")
    colors = RES / "values" / "ic_launcher_background.xml"
    colors.write_text('<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#11111B</color>\n</resources>\n')

def splash() -> None:
    for path in RES.glob("drawable*/splash.png"):
        with Image.open(path) as old:
            size = old.size
        Image.new("RGB", size, BACKGROUND).save(path)

if __name__ == "__main__":
    if not APP.exists():
        fail("run `npx cap add android` first")
    patch_gradle()
    manifest()
    native_code()
    icons()
    splash()
    print(f"prepared android app {version()[0]}")
