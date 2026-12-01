<div align="center">

# PC Multitool Desktop

**Engineering calculators for Plane Crazy, in a native desktop app.**

Gears, cranks, wheels, pistons and gearboxes, with a dyno graph and 3D pictures of what you are working out.<br>
Linux and Windows. No browser, no installer.

[![License: PolyForm Perimeter 1.0.1](https://img.shields.io/badge/License-PolyForm_Perimeter_1.0.1-blue)](LICENSE)

[**Download**](https://github.com/xad0/Plane-crazy-multitool/releases) · [Tools](#tools) · [Using it](#using-it) · [Build from source](#build-from-source) · [Web app](https://xad0.github.io/Plane-crazy-multitool/) · [Legacy terminal version](legacy/README.md)

<img src="docs/images/home.png" alt="Home screen with crank, wheel, gear train and piston tiles, each with a 3D picture" width="90%">

<em>Your own home screen of tools</em>

</div>

## Highlights

- **See it in 3D.** Turn any model, or **Lock** it to hold that exact position.
- **Arrange it your way.** Drag tiles to any side of each other, and drag the borders to resize them. Save arrangements under names and switch between them.
- **Tune with the dyno.** Compare runs, paste from a spreadsheet, export PNG.
- **Copy and pin results** with a click.

<p align="center">
  <img src="docs/images/gear.png" alt="Gear tool with reference chart, tooth drawing and calculator" width="49%">
  <img src="docs/images/crank.png" alt="Crank tool with a 3D inline six engine" width="49%">
</p>

<p align="center">
  <img src="docs/images/dyno.png" alt="Dyno graph of BHP against RPM with its measurements" width="90%">
  <br>
  <em>The dyno graph and its measurements</em>
</p>

## Download

Get the archive for your system from the [releases page](https://github.com/xad0/Plane-crazy-multitool/releases), unpack it and run `pc-multitool-desktop`.

On Windows the program is not signed, so you may see a warning: choose **More info > Run anyway**.

## Tools

| Tool | What it works out |
|---|---|
| Gear | Angles, offset, value and compressors for a tooth count, with a reference chart and tooth drawing |
| Crank | Phase angles for inline, V and boxer engines |
| Wheel | Offset and value for a wheel of a given number of modules |
| Dyno | BHP and torque curves and peaks from your measurements |
| Piston | Piston length from crank distance, piston count and value |
| Gear train | Overall ratio, output speed and direction |
| Reverse | Three-gear combinations that reach the ratio you want |

## Using it

- **Home:** pick tools under **Edit home**. Drag a tile by its title (or Alt + drag) to the left, right, top or bottom of another, onto its middle to swap, or to the screen edge to span that side.
- **Sizes:** drag the border between two tiles. In an arranged Home, a newly opened tool takes half of the largest tile. **Back to the automatic arrangement** in Settings undoes your layout.
- **Copy:** click any value. **Pin last** keeps it at the bottom until you close the app.
- **Quick search:** `gear 24`, `train 12 36`, `ratio 1.5`, `dyno`.
- **Dyno:** paste rows from a spreadsheet, keep a run to compare against, copy the table or save the graph as a PNG.
- **Layouts:** under **Edit home**, save the open tools and their places under a name, and click the name to switch back.
- **Builds:** save the current inputs under a name and load or compare them later. **Pin** a build to load it from the sidebar.
- **3D pictures:** hover to enlarge, scroll to zoom, drag to turn, double-click to reset. **Lock** holds a model exactly as it is, also after a restart. A locked picture stays enlarged; each tool's Settings page can make it zoom out instead.
- **Settings:** pages for the app (theme, accent, window) and one for every tool (its colour, picture, graph or suggestion options).

| Keys | Action |
|---|---|
| Ctrl+1 … Ctrl+7 | Open a tool |
| Ctrl+H or Esc | Home |
| Ctrl+E | Edit home |
| Ctrl+T, Ctrl+B, Ctrl+, | Tools, Builds, Settings |
| Ctrl+K | Quick search |
| Ctrl+M | Mini mode |
| Ctrl+L | Lock or unlock the picture (on Home, the one under the mouse) |
| ↑ ↓ in a number box | One step up or down |

Settings and saved builds are kept in `%APPDATA%\pc-multitool-desktop` on Windows and `~/.config/pc-multitool-desktop` on Linux.

## Build from source

You need Rust 1.92 or newer:

```sh
cd desktop
cargo run --release
```

More for developers in [desktop/README.md](desktop/README.md).

## License

PC Multitool Desktop is **source-available** under the [PolyForm Perimeter License 1.0.1](https://polyformproject.org/licenses/perimeter/1.0.1).

You may view, use, modify and redistribute the software, subject to the licence terms. The key restriction is that you may not provide a product that competes with PC Multitool. Competition is defined in the licence and can include products that offer substitute functionality through a different platform, programming language, interface or distribution method.

PolyForm Perimeter is **not an OSI-approved open-source licence**. The complete legal terms are in [LICENSE](LICENSE).

Made with [Slint](https://slint.dev). The app includes the [JetBrains Mono Nerd Font](desktop/ui/fonts/LICENSE). Notices for third-party software come with each download.
