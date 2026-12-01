PC Multitool is now a native desktop app, written in Rust. The original Go terminal app remains available as the legacy v3.x edition. Its existing packages are mirrored on this release for convenience; they are not converted into or updated as the desktop app.

## Desktop downloads

- **Windows:** `pc-multitool-desktop-v4.0.0-windows-x86_64.zip`. Unzip and run `pc-multitool-desktop.exe`. No installer. It is not signed, so Windows may warn you: choose **More info > Run anyway**.
- **Linux (x86_64):** `pc-multitool-desktop-v4.0.0-linux-x86_64.tar.gz`. Unpack and run `./pc-multitool-desktop`.

## Legacy terminal downloads

The following are unchanged v3.0.0 packages for existing terminal-app users:

- **Linux x86-64:** `PC-Multitool-Linux-x64-v3.0.0.zip`
- **Windows x86-64:** `PC-Multitool-Windows-x64-v3.0.0.zip` or `PC-Multitool-Setup-v3.0.0.exe`
- **macOS:** `PC-Multitool-macOS-x64-v3.0.0.zip` or `PC-Multitool-macOS-arm64-v3.0.0.zip`

The original [v3.0.0 release](https://github.com/xad0/Plane-crazy-multitool/releases/tag/v3.0.0) is still available. The terminal edition keeps its own updater and release track.

`SHA256SUMS.txt` contains checksums for every package attached to this release.

## In this version

- Gear, crank, wheel, dyno, piston, gear train and reverse tools
- Home screen with tiles you can drag to any side of each other
- Turnable 3D pictures, themes and animations
- Settings in pages, with options for every tool
- Dyno comparison, paste, table copy and PNG export
- Saved builds, pinned values, quick search, keyboard shortcuts, mini mode

## Known limits

- Windows desktop builds have only been tested automatically.
- The piston picture assumes each piston extends by the shown piston length.
- On Wayland, mini mode cannot keep itself on top; use a window rule for the class `pc-multitool`.
- The desktop 3D pictures use a fair amount of CPU while moving. They rest when the window is not focused.
