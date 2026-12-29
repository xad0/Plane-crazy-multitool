<div align="center">

# PC Multitool

**Engineering calculators and tuning tools for [Plane Crazy](https://www.roblox.com/games/166986752/Plane-Crazy).**

Use the native desktop app, the original terminal interface, or the web app.

[![Latest release](https://img.shields.io/github/v/release/xad0/Plane-crazy-multitool?label=latest%20release)](https://github.com/xad0/Plane-crazy-multitool/releases/latest)
[![Total downloads](https://img.shields.io/github/downloads/xad0/Plane-crazy-multitool/total)](https://github.com/xad0/Plane-crazy-multitool/releases)
[![License](https://img.shields.io/badge/License-PolyForm_Perimeter_1.0.1-blue)](LICENSE)

[**Latest desktop + legacy downloads**](https://github.com/xad0/Plane-crazy-multitool/releases/latest) · [**Web app**](https://xad0.github.io/Plane-crazy-multitool/) · [**Terminal guide**](legacy/README.md)

<img src="docs/images/home.png" alt="PC Multitool desktop home screen with calculator tiles and 3D models" width="90%">

</div>

PC Multitool has four ways to use it. They share the same purpose, but have separate interfaces and release tracks.

## Choose an edition

| Edition | Platforms | Best for | Get it |
|---|---|---|---|
| **Desktop (v4.x)** | Linux x86-64, Windows x86-64 | Main native app, graphical tools, 3D previews and dyno | [Latest desktop release](https://github.com/xad0/Plane-crazy-multitool/releases/latest) |
| **Terminal (v3.x, legacy)** | Linux, Windows, macOS | Keyboard-driven terminal interface | [Legacy downloads in the latest desktop release](https://github.com/xad0/Plane-crazy-multitool/releases/latest) · [Guide](legacy/README.md) |
| **Web** | Any modern browser | Quick calculations without installing anything | [Open the latest web app](https://xad0.github.io/Plane-crazy-multitool/) |
| **Android** | Android 8+ | The web app as an installable phone app, portrait and landscape | [Android releases](https://github.com/xad0/Plane-crazy-multitool/releases?q=android) · [Guide](mobile/README.md) |

The desktop app is the main edition going forward. Its [latest release](https://github.com/xad0/Plane-crazy-multitool/releases/latest) also includes the legacy terminal downloads. The original [v3.0.0 terminal release](https://github.com/xad0/Plane-crazy-multitool/releases/tag/v3.0.0) remains available separately.

Android releases use their own `android-vX.Y.Z` tags and are deliberately not marked as GitHub's latest release, so they do not interfere with the desktop app's updater. The Android link above filters the releases list; choose the newest Android entry there. The web app is deployed separately and does not need a release download.

## Desktop app

The Rust + Slint desktop app includes:

- **Gear and gear train** calculators, with geometry, ratios and output speed.
- **Crank and wheel** calculators.
- **Piston** length calculator.
- **Dyno** graphs with run comparison, spreadsheet paste, table copy and PNG export.
- **Reverse** gear-combination search for a target ratio.
- **3D previews**, draggable home-screen tiles, saved layouts and builds.
- Themes, per-tool settings, quick search, pinned results and keyboard shortcuts.

<p align="center">
  <img src="docs/images/gear.png" alt="Desktop gear calculator with reference chart and tooth drawing" width="49%">
  <img src="docs/images/crank.png" alt="Desktop crank calculator with a 3D engine preview" width="49%">
</p>

<p align="center">
  <img src="docs/images/dyno.png" alt="Desktop dyno graph with measurements" width="90%">
  <br>
  <em>Dyno measurements and graph</em>
</p>

### Desktop installation

**Linux (x86-64):** download the `linux-x86_64.tar.gz` archive from the [latest desktop release](https://github.com/xad0/Plane-crazy-multitool/releases/latest), extract it, then run:

```sh
./pc-multitool-desktop
```

**Windows (x86-64):** download the `windows-x86_64.zip` archive from the [latest desktop release](https://github.com/xad0/Plane-crazy-multitool/releases/latest), extract it, then run `pc-multitool-desktop.exe`. The executable is not code-signed, so Windows SmartScreen may show a warning.

There is currently no v4 desktop build for macOS. Use the terminal edition or the web app on macOS.

## Terminal edition

The original Go terminal interface is kept under `legacy/` and its v3 release builds remain available. It includes the keyboard-driven calculator workflow, themes and configurable appearance.

- Download the platform package from the **Legacy terminal downloads** section of the [latest desktop release](https://github.com/xad0/Plane-crazy-multitool/releases/latest). These are the unchanged v3.0.0 builds.
- Read the [terminal edition guide](legacy/README.md) for installation, updates and controls.

Do not use the v4 desktop release executable for the terminal app; they are separate programs.

## Web app

The browser edition is hosted on GitHub Pages and updated by deployments from the main branch:

**[Open PC Multitool Web](https://xad0.github.io/Plane-crazy-multitool/)**

No installation is required. Its interface and available tools are not necessarily identical to the desktop or terminal editions.

## Android app

The Android app packages the web app in a native Android shell. It has its own version and release tags, separate from desktop releases.

- **[Get the newest Android APK](https://github.com/xad0/Plane-crazy-multitool/releases?q=android)** — open the newest Android release in the filtered list and download its APK.
- See the [Android guide](mobile/README.md) for installation, updates and signing details.

## Build from source

The repository keeps the editions separate:

- `desktop/` — Rust + Slint desktop app. Requires Rust 1.92 or newer. From that directory, run `cargo run --release`.
- `legacy/` — Go terminal app. See [legacy/README.md](legacy/README.md) for its build instructions.
- `web/` — browser app and GitHub Pages source.
- `mobile/` — Android wrapper for the web app.

## Repository layout

```text
.
├── desktop/     # Rust desktop app
├── legacy/      # Original Go terminal app (v3.x)
├── web/         # Browser app and GitHub Pages source
├── mobile/      # Android wrapper
├── docs/        # Screenshots and documentation
└── .github/     # CI, Pages and release workflows
```

## License

PC Multitool is **source-available** under the [PolyForm Perimeter License 1.0.1](https://polyformproject.org/licenses/perimeter/1.0.1). You may view, use, modify and redistribute the software subject to the licence terms. The key restriction is that you may not provide a product that competes with PC Multitool.

PolyForm Perimeter is **not an OSI-approved open-source licence**. See [LICENSE](LICENSE) for the complete terms.

The desktop app uses [Slint](https://slint.dev) and includes the JetBrains Mono Nerd Font. Third-party notices are included with the desktop downloads.
