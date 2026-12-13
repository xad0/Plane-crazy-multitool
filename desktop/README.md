# PC Multitool Desktop

This is the native desktop application for PC Multitool. The Go terminal app lives in `../legacy` and the React web app in `../web`.

## Current scope

This is the successor to the terminal app, which stays available alongside it.

- Gear (with tooth layout and reference chart), crank, wheel, piston and dyno tools.
- Click or keyboard copying of values, without units.
- A home screen to pick tools, which are then tiled to fit the window and can be reordered.
- The terminal app's themes and accent colors, field and column toggles, all saved between runs.

- Animated tiles and screens, and turnable 3D pictures: an engine for crank, a plated tyre for wheel, stacked block pistons, and extruded gears for gear train and reverse (can be switched off in Settings).
- A collapsible sidebar, a tooth layout drawing in the gear tool, gear train planner, reverse calculator, quick search, pinned values, saved builds, dyno paste from the clipboard, dyno comparison, table copy and PNG export, keyboard shortcuts (listed in Settings), Home tiles you can drag to any side of each other, inputs restored on the next start and a small always-on-top mini mode.

Calculations live in `core/`, which has no dependencies.

Still missing compared with the terminal app: transparency and layout options, first-run setup, and dyno fullscreen.

## Build and run

Install Rust 1.92 or newer, then from this directory:

```sh
cargo run --release
```

To install it so it starts from anywhere as `pc-multitool-desktop`:

```sh
cargo install --path . --locked
```

On Wayland the window's app id (class) is `pc-multitool`, for compositor rules. Mini mode cannot force itself to stay on top there; on Hyprland, a rule that floats and pins that class does it.

Use the release build for daily use: the 3D pictures are drawn by the app itself and are much slower in a debug build. They rest while another window has the focus (Settings > Motion).

Run the calculation tests:

```sh
cargo test
cargo test --manifest-path core/Cargo.toml
```

Build an optimized binary:

```sh
cargo build --release
```

The app uses Slint's Winit backend and FemtoVG/OpenGL renderer, with the software renderer available as an alternative when needed. The intent is to avoid embedding a browser runtime and avoid building with the heavier Skia renderer by default. On Linux, both Wayland and X11 support are compiled in.

On Linux, native development packages for X11, Wayland, OpenGL, and xkbcommon may be required by the host distribution. Do not add Qt, a WebView, or a general-purpose application framework unless testing demonstrates a concrete need.

## Design direction

- Dark, low-contrast surfaces with clear borders rather than a pile of shadows.
- Catppuccin Mocha Green as the initial palette; theme tokens should become centralized before the interface grows.
- Small purposeful transitions; no animated effects that delay interaction.
- Live calculations; invalid input must be explicit, never silently treated as a valid number.
- Accessible keyboard navigation, focus rings, and reduced-motion support are release requirements, not optional polish.
- Keep the interface responsive at the user's 2560×1440 / 180 Hz desktop resolution and at smaller windows.

## Dependency and release policy

Keep dependencies minimal and pin direct UI dependencies. `Cargo.lock` is committed for reproducible builds. Before shipping, audit the dependency tree and benchmark the release binary, cold start, idle RSS, and input-to-result latency on Linux, Windows, and macOS.

Binaries use Slint under its [royalty-free licence 2.0](https://slint.dev/terms-and-conditions#royalty-free), which requires the About Slint badge in Settings: keep it. `licenses.py` collects the notices of the other dependencies into each release.

## Releasing

Set the version in `Cargo.toml`, update `RELEASE_NOTES.md`, commit, then push a matching tag such as `v4.0.0`. `.github/workflows/desktop-release.yml` builds and tests both downloads and publishes them as a release. A new version number in `Cargo.toml` on `main` does the same automatically. It also attaches each program on its own, which the in-app updater downloads and checks against `SHA256SUMS.txt`. The app looks for a newer release at start (this can be turned off in Settings → About). Versions are `vX.Y.Z`: X for big releases, Y for bug fixes and similar, Z for tiny changes and patches.
