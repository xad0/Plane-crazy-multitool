PC Multitool is now a native desktop app, written in Rust. The terminal version stays available as the legacy option (v3.x), and is the one to use on macOS. It does not update itself to this app: download it here.

## Download

- **Windows:** `...windows-x86_64.zip`. Unzip and run `pc-multitool-desktop.exe`. No installer. It is not signed, so Windows may warn you: choose **More info > Run anyway**.
- **Linux (x86_64):** `...linux-x86_64.tar.gz`. Unpack and run `./pc-multitool-desktop`.
- `SHA256SUMS.txt` has the checksums.

## In this version

- Gear, crank, wheel, dyno, piston, gear train and reverse tools
- Home screen with tiles you can drag to any side of each other
- Turnable 3D pictures, themes and animations
- Settings in pages, with options for every tool
- Dyno comparison, paste, table copy and PNG export
- Saved builds, pinned values, quick search, keyboard shortcuts, mini mode

## Known limits

- Windows has only been tested automatically.
- The piston picture assumes each piston extends by the shown piston length.
- On Wayland, mini mode cannot keep itself on top; use a window rule for the class `pc-multitool`.
- The 3D pictures use a fair amount of CPU while moving. They rest when the window is not focused.
