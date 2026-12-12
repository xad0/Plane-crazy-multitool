#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod extras;
mod format;
mod keys;
mod png;
mod scene;
mod settings;
mod tiling;
mod update;

use std::cell::RefCell;
use std::rc::Rc;
use std::sync::{Arc, Mutex, PoisonError};

use arboard::Clipboard;
use pc_multitool_core::{crank, dyno, gear, piston, train, wheel};
use settings::{Settings, TOOL_COUNT};
use slint::winit_030::{EventResult, WinitWindowAccessor, winit};
use slint::{ComponentHandle, Model, ModelRc, SharedString, VecModel};

slint::include_modules!();

const MAX_REFERENCE_ROWS: usize = 200;

fn rows(lines: Vec<format::Line>) -> ModelRc<ResultRow> {
    let rows: Vec<ResultRow> = lines
        .into_iter()
        .map(|line| ResultRow {
            label: line.label.into(),
            value: line.value.into(),
            copy: line.copy.into(),
        })
        .collect();
    ModelRc::new(VecModel::from(rows))
}

fn small_size(ui: &Store) -> Option<gear::SmallSize> {
    match ui.get_gear_size() {
        1 => Some(gear::SmallSize::Small),
        2 => Some(gear::SmallSize::Micro),
        _ => None,
    }
}

fn update_small_gear(ui: &Store, size: gear::SmallSize) {
    let result =
        format::whole(&ui.get_gear_teeth()).and_then(|teeth| gear::calculate_small(size, teeth));
    match result {
        Some(result) => {
            ui.set_gear_rows(rows(format::small_gear_lines(&result)));
            ui.set_gear_message(SharedString::new());
        }
        None => {
            ui.set_gear_rows(rows(Vec::new()));
            ui.set_gear_message(
                std::format!("Enter a whole tooth count from 3 to {}.", size.largest()).into(),
            );
        }
    }
}

fn update_gear(ui: &Store) {
    if let Some(size) = small_size(ui) {
        return update_small_gear(ui, size);
    }
    let teeth = format::whole(&ui.get_gear_teeth()).filter(|teeth| *teeth >= 3);
    let manual = if ui.get_gear_auto() {
        None
    } else {
        match format::whole(&ui.get_gear_compressors()).filter(|count| *count > 0) {
            Some(count) => Some(count),
            None => {
                ui.set_gear_rows(rows(Vec::new()));
                ui.set_gear_message("Enter a positive whole compressor count.".into());
                return;
            }
        }
    };
    let Some(result) = teeth.and_then(|teeth| gear::calculate(teeth, manual)) else {
        ui.set_gear_rows(rows(Vec::new()));
        ui.set_gear_message("Enter a whole tooth count of 3 or more.".into());
        return;
    };

    if manual.is_none() {
        ui.set_gear_compressors(result.compressors.to_string().into());
    }
    let fields: Vec<bool> = ui.get_fields().iter().collect();
    let shown = format::gear_lines(&result)
        .into_iter()
        .enumerate()
        .filter(|(index, _)| fields.get(*index).copied().unwrap_or(true))
        .map(|(_, line)| line)
        .collect();
    ui.set_gear_rows(rows(shown));
    let warn = fields.get(5).copied().unwrap_or(true);
    ui.set_gear_message(if warn && result.needs_more_compressors() {
        "MORE COMPRESSORS NEEDED".into()
    } else {
        SharedString::new()
    });
}

fn update_reference(ui: &Store) {
    if let Some(size) = small_size(ui) {
        // The four columns reuse the first four fields of a row.
        let table: Vec<ReferenceRow> = (3..=size.largest())
            .filter_map(|teeth| gear::calculate_small(size, teeth))
            .map(|g| ReferenceRow {
                teeth: g.teeth.to_string().into(),
                full: format::fixed(g.primary_angle).into(),
                half: format::fixed(g.reflected_angle).into(),
                offset: format::fixed(g.compression).into(),
                ..Default::default()
            })
            .collect();
        ui.set_reference_rows(ModelRc::new(VecModel::from(table)));
        return;
    }
    let smallest = format::whole(&ui.get_reference_min()).unwrap_or(4);
    let largest = format::whole(&ui.get_reference_max()).unwrap_or(20);
    let table: Vec<ReferenceRow> = gear::reference(smallest, largest, MAX_REFERENCE_ROWS)
        .into_iter()
        .map(|g| ReferenceRow {
            teeth: g.teeth.to_string().into(),
            full: format::fixed(g.full_angle).into(),
            half: format::fixed(g.half_angle).into(),
            offset: format::fixed(g.offset).into(),
            value: format::fixed(g.compressor_value).into(),
            compressors: g.compressors.to_string().into(),
        })
        .collect();
    ui.set_reference_rows(ModelRc::new(VecModel::from(table)));
}

fn update_crank(ui: &Store) {
    let layout = match ui.get_crank_layout() {
        1 => crank::Layout::V,
        2 => crank::Layout::Boxer,
        _ => crank::Layout::Inline,
    };
    let result = format::whole(&ui.get_crank_cylinders())
        .filter(|count| *count <= 999)
        .and_then(|count| crank::calculate(layout, count));
    match result {
        Some(result) => {
            ui.set_crank_rows(rows(format::crank_lines(&result)));
            ui.set_crank_message(SharedString::new());
        }
        None => {
            ui.set_crank_rows(rows(Vec::new()));
            ui.set_crank_message("Enter a cylinder count from 1 to 999.".into());
        }
    }
}

fn update_wheel(ui: &Store) {
    let result = format::whole(&ui.get_wheel_size())
        .filter(|size| *size <= 9999)
        .and_then(wheel::calculate);
    match result {
        Some(result) => {
            ui.set_wheel_rows(rows(format::wheel_lines(&result)));
            ui.set_wheel_message(SharedString::new());
        }
        None => {
            ui.set_wheel_rows(rows(Vec::new()));
            ui.set_wheel_message("Enter a whole tire size from 2 to 9999.".into());
        }
    }
}

fn update_piston(ui: &Store) {
    let length = (|| {
        piston::length(
            format::decimal(&ui.get_piston_distance())?,
            format::whole(&ui.get_piston_count())?,
            format::decimal(&ui.get_piston_value())?,
        )
    })();
    match length {
        Some(length) => {
            ui.set_piston_rows(rows(format::piston_lines(length)));
            let warning = if ui.get_piston_warning() {
                format::piston_warning(length)
            } else {
                ""
            };
            ui.set_piston_message(warning.into());
        }
        None => {
            ui.set_piston_rows(rows(Vec::new()));
            ui.set_piston_message("Enter non-negative values and at least one piston.".into());
        }
    }
}

/// The valid `(sps, torque)` pairs among typed rows.
fn measured<'a>(rows: impl Iterator<Item = (&'a str, &'a str)>) -> Vec<dyno::Sample> {
    let measurements: Vec<(f64, f64)> = rows
        .filter_map(|(sps, torque)| Some((format::decimal(sps)?, format::decimal(torque)?)))
        .collect();
    dyno::samples(&measurements)
}

fn dyno_samples(inputs: &VecModel<DynoInput>) -> Vec<dyno::Sample> {
    let typed: Vec<DynoInput> = inputs.iter().collect();
    measured(
        typed
            .iter()
            .map(|row| (row.sps.as_str(), row.torque.as_str())),
    )
}

/// `kept` is the run being compared against; empty when there is none.
fn update_dyno(ui: &Store, inputs: &VecModel<DynoInput>, kept: &[dyno::Sample]) {
    let samples = dyno_samples(inputs);
    let mode = if ui.get_dyno_mode() == 1 {
        dyno::Mode::TorqueSps
    } else {
        dyno::Mode::BhpRpm
    };
    let plot = format::plot(&samples, kept, mode);
    ui.set_dyno_curve(plot.curve.into());
    ui.set_dyno_kept_curve(plot.kept.into());
    let points: Vec<Point> = plot
        .points
        .iter()
        .zip(&samples)
        .map(|(&(x, y), sample)| {
            let line = format::point_line(sample, mode);
            Point {
                x: x as f32,
                y: y as f32,
                name: line.label.into(),
                text: line.value.into(),
                copy: line.copy.into(),
            }
        })
        .collect();
    ui.set_dyno_points(ModelRc::new(VecModel::from(points)));
    ui.set_dyno_x_range(plot.x_range.into());
    ui.set_dyno_y_range(plot.y_range.into());
    ui.set_dyno_grid(plot.grid.into());
    let ticks = |values: Vec<(f64, String)>| {
        let ticks: Vec<Tick> = values
            .into_iter()
            .map(|(at, text)| Tick {
                at: at as f32,
                text: text.into(),
            })
            .collect();
        ModelRc::new(VecModel::from(ticks))
    };
    ui.set_dyno_x_ticks(ticks(plot.x_ticks));
    ui.set_dyno_y_ticks(ticks(plot.y_ticks));
    ui.set_dyno_peaks(rows(format::peak_lines(&samples, kept)));
}

fn empty_dyno_row() -> DynoInput {
    DynoInput {
        sps: SharedString::new(),
        torque: SharedString::new(),
    }
}

fn text_row(label: &str, value: String, copy: String) -> format::Line {
    format::Line {
        label: label.into(),
        value,
        copy,
    }
}

fn update_train(ui: &Store) {
    let pair = |a: SharedString, b: SharedString| Some((format::whole(&a)?, format::whole(&b)?));
    let second_empty = ui.get_train_c().is_empty() && ui.get_train_d().is_empty();
    let stages = pair(ui.get_train_a(), ui.get_train_b()).and_then(|first| {
        if second_empty {
            Some(vec![first])
        } else {
            Some(vec![first, pair(ui.get_train_c(), ui.get_train_d())?])
        }
    });
    let Some(total) = stages.and_then(|stages| train::ratio(&stages)) else {
        ui.set_train_rows(rows(Vec::new()));
        ui.set_train_message("Enter whole tooth counts above 0, in pairs.".into());
        return;
    };
    let number = |label: &str, n: f64, unit: &str| {
        let copy = format::fixed(n);
        text_row(label, std::format!("{copy}{unit}"), copy)
    };
    ui.set_train_message(SharedString::new());
    ui.set_train_rows(rows(vec![
        number("Reduction", total, " : 1"),
        number("Output speed", 1.0 / total, " x input"),
        number("Output torque (no losses)", total, " x input"),
    ]));
}

/// Turns a tool's inputs into its picture.
fn picture(
    tool: i32,
    inputs: &[f32],
    colours: &[slint::Color],
    turn: f64,
    camera: scene::Camera,
    size: (f64, f64),
) -> slint::Image {
    let value = |i: usize| inputs.get(i).copied().map_or(0.0, f64::from);
    let whole = |i: usize| value(i).round().clamp(0.0, 10_000.0) as u32;
    let scene = match tool {
        0 => scene::tooth_ring(camera, whole(0)),
        1 => {
            let layout = match whole(0) {
                1 => scene::EngineLayout::V,
                2 => scene::EngineLayout::Boxer,
                _ => scene::EngineLayout::Inline,
            };
            scene::engine(camera, layout, whole(1), turn)
        }
        2 => scene::wheel(camera, whole(0), turn),
        4 => scene::pistons(camera, whole(1), value(0), value(2), turn),
        5 => {
            let second = Some((whole(2), whole(3))).filter(|&(a, b)| a > 0 && b > 0);
            scene::train(camera, (whole(0), whole(1)), second, turn)
        }
        6 => scene::three_gears(camera, [whole(0), whole(1), whole(2)], turn),
        _ => return slint::Image::default(),
    };
    let raster = scene.render(size.0, size.1, |paint| {
        let themed = match paint {
            scene::Paint::Tint | scene::Paint::Glass => colours.first(),
            scene::Paint::Accent => colours.get(1),
            scene::Paint::Light => colours.get(2),
            _ => None,
        };
        match (themed, paint) {
            (Some(colour), _) => [colour.red(), colour.green(), colour.blue()],
            (None, scene::Paint::Stone) => [150, 150, 158],
            (None, scene::Paint::Wood) => [196, 156, 98],
            (None, _) => [130, 136, 158],
        }
    });
    if raster.pixels.is_empty() {
        return slint::Image::default();
    }
    let buffer = slint::SharedPixelBuffer::<slint::Rgba8Pixel>::clone_from_slice(
        &raster.pixels,
        raster.width,
        raster.height,
    );
    slint::Image::from_rgba8_premultiplied(buffer)
}

/// Smallest gear the reverse tool suggests or accepts.
const SMALLEST: u32 = 4;

fn update_reverse(ui: &Store) {
    let mut lines = Vec::new();
    let mut picks = Vec::new();
    let mut best = (0, 0, 0);
    let mut problem = String::new();
    // A blank box means "pick for me"; anything else must be a usable count.
    let mut chosen = |text: SharedString| -> Option<Option<u32>> {
        if text.trim().is_empty() {
            return Some(None);
        }
        let teeth = format::whole(&text).filter(|n| (SMALLEST..=200).contains(n));
        if teeth.is_none() {
            problem = "Gears need a whole tooth count from 4 to 200.".into();
        }
        teeth.map(Some)
    };
    let count = usize::try_from(ui.get_reverse_count()).unwrap_or(5);
    let limit = u32::try_from(ui.get_reverse_limit()).unwrap_or(60);
    let driver = chosen(ui.get_reverse_input());
    let middle = chosen(ui.get_reverse_middle());
    if let (Some(target), Some(driver), Some(middle)) =
        (format::decimal(&ui.get_reverse_ratio()), driver, middle)
    {
        // The middle gear cancels out of the ratio, so the smallest one will do.
        let middle = middle.unwrap_or(SMALLEST);
        let pairs = match driver {
            Some(driver) => train::driven_for(driver, target, SMALLEST, 200, count),
            None => {
                let near = train::suggest(target, SMALLEST, limit, count);
                let far = near
                    .first()
                    .is_some_and(|p| (p.2 - target).abs() > target * 0.02);
                if far {
                    train::suggest(target, SMALLEST, 200, count)
                } else {
                    near
                }
            }
        };
        if let Some(&(first, last, reached)) = pairs.first() {
            if (reached - target).abs() > target * 0.005 {
                problem = std::format!("Closest these gears reach is {}.", format::fixed(reached));
            }
            best = (first as i32, middle as i32, last as i32);
            picks = pairs
                .iter()
                .map(|(first, last, ratio)| Pick {
                    driver: first.to_string().into(),
                    middle: middle.to_string().into(),
                    driven: last.to_string().into(),
                    ratio: format::fixed(*ratio).into(),
                })
                .collect();
            lines.push(text_row(
                "Output direction",
                "same as input".into(),
                String::new(),
            ));
            let speed = f64::from(first) / f64::from(middle);
            let number = format::fixed(speed);
            lines.push(text_row(
                "Middle gear speed",
                std::format!("{number} x input"),
                number,
            ));
        }
    }
    if problem.is_empty() && best.0 == 0 {
        problem = "Enter a ratio above 0.".into();
    }
    ui.set_reverse_message(problem.into());
    ui.set_reverse_driver(best.0);
    ui.set_reverse_idler(best.1);
    ui.set_reverse_driven(best.2);
    ui.set_reverse_picks(ModelRc::new(VecModel::from(picks)));
    ui.set_reverse_rows(rows(lines));
}

fn current_build(ui: &Store, inputs: &VecModel<DynoInput>) -> extras::Build {
    extras::Build {
        name: extras::clean(ui.get_build_name().trim()),
        inputs: [
            ui.get_gear_teeth(),
            ui.get_gear_compressors(),
            if ui.get_gear_auto() { "1" } else { "0" }.into(),
            ui.get_crank_layout().to_string().into(),
            ui.get_crank_cylinders(),
            ui.get_wheel_size(),
            ui.get_piston_distance(),
            ui.get_piston_count(),
            ui.get_piston_value(),
            ui.get_train_a(),
            ui.get_train_b(),
            ui.get_train_c(),
            ui.get_train_d(),
            ui.get_reverse_ratio(),
            ui.get_reverse_input(),
            ui.get_reverse_middle(),
            ui.get_dyno_mode().to_string().into(),
            ui.get_gear_size().to_string().into(),
        ]
        .iter()
        .map(ToString::to_string)
        .collect(),
        dyno: inputs
            .iter()
            .map(|row| (row.sps.to_string(), row.torque.to_string()))
            .collect(),
    }
}

fn set_dyno_rows(inputs: &VecModel<DynoInput>, values: &[(String, String)]) {
    let mut new_rows: Vec<DynoInput> = values
        .iter()
        .map(|(sps, torque)| DynoInput {
            sps: sps.into(),
            torque: torque.into(),
        })
        .collect();
    if new_rows.is_empty() {
        new_rows.push(empty_dyno_row());
    }
    inputs.set_vec(new_rows);
}

fn load_build(
    ui: &Store,
    inputs: &VecModel<DynoInput>,
    kept: &[dyno::Sample],
    build: &extras::Build,
) {
    let value = |index: usize| -> SharedString {
        build.inputs.get(index).map_or("", String::as_str).into()
    };
    // Builds saved before gear sizes are 0.5.
    ui.set_gear_size(value(17).parse().unwrap_or(0));
    ui.set_gear_teeth(value(0));
    ui.set_gear_compressors(value(1));
    ui.set_gear_auto(value(2) == "1");
    ui.set_crank_layout(value(3).parse().unwrap_or(0));
    ui.set_crank_cylinders(value(4));
    ui.set_wheel_size(value(5));
    ui.set_piston_distance(value(6));
    ui.set_piston_count(value(7));
    ui.set_piston_value(value(8));
    // Builds saved by older versions stop at the piston.
    if build.inputs.len() > 9 {
        ui.set_train_a(value(9));
        ui.set_train_b(value(10));
        ui.set_train_c(value(11));
        ui.set_train_d(value(12));
        ui.set_reverse_ratio(value(13));
        ui.set_reverse_input(value(14));
        ui.set_reverse_middle(value(15));
        ui.set_dyno_mode(value(16).parse().unwrap_or(0));
        update_train(ui);
        update_reverse(ui);
    }
    set_dyno_rows(inputs, &build.dyno);
    update_gear(ui);
    update_reference(ui);
    update_crank(ui);
    update_wheel(ui);
    update_piston(ui);
    update_dyno(ui, inputs, kept);
}

fn show_builds(ui: &Store, builds: &[extras::Build], favourites: &[String]) {
    let pinned: Vec<bool> = builds
        .iter()
        .map(|b| favourites.contains(&b.name))
        .collect();
    ui.set_pinned(ModelRc::new(VecModel::from(pinned)));
    // In the order they were pinned.
    let shown: Vec<Favourite> = favourites
        .iter()
        .filter_map(|name| {
            let at = builds.iter().position(|b| &b.name == name)?;
            Some(Favourite {
                name: name.as_str().into(),
                at: i32::try_from(at).ok()?,
            })
        })
        .collect();
    ui.set_favourites(ModelRc::new(VecModel::from(shown)));
    let names: Vec<SharedString> = builds.iter().map(|b| b.name.as_str().into()).collect();
    ui.set_builds(ModelRc::new(VecModel::from(names)));
}

/// Fills a tool's inputs from the words of a quick search, in screen order.
fn run_search(store: &Store, tool: usize, values: &[String]) {
    type Setter = fn(&Store<'_>, SharedString);
    let setters: &[Setter] = match tool {
        0 => &[|s, v| s.set_gear_teeth(v)],
        1 => &[|s, v| s.set_crank_cylinders(v)],
        2 => &[|s, v| s.set_wheel_size(v)],
        4 => &[
            |s, v| s.set_piston_distance(v),
            |s, v| s.set_piston_count(v),
            |s, v| s.set_piston_value(v),
        ],
        5 => &[
            |s, v| s.set_train_a(v),
            |s, v| s.set_train_b(v),
            |s, v| s.set_train_c(v),
            |s, v| s.set_train_d(v),
        ],
        6 => &[
            |s, v| s.set_reverse_ratio(v),
            |s, v| s.set_reverse_input(v),
            |s, v| s.set_reverse_middle(v),
        ],
        _ => &[],
    };
    for (set, value) in setters.iter().zip(values) {
        set(store, value.as_str().into());
    }
    match tool {
        0 => update_gear(store),
        1 => update_crank(store),
        2 => update_wheel(store),
        4 => update_piston(store),
        5 => update_train(store),
        6 => update_reverse(store),
        _ => {}
    }
}

/// Writes the part of the window showing the graph to the Pictures folder.
/// The rectangle is in logical pixels.
fn save_picture(
    window: &slint::Window,
    (x, y): (f32, f32),
    (width, height): (f32, f32),
) -> Result<std::path::PathBuf, Box<dyn std::error::Error>> {
    let shot = window.take_snapshot()?;
    let scale = window.scale_factor();
    let pixels = |value: f32, limit: u32| ((value * scale).round().max(0.0) as u32).min(limit);
    let (left, top) = (pixels(x, shot.width()), pixels(y, shot.height()));
    let (right, bottom) = (
        pixels(x + width, shot.width()),
        pixels(y + height, shot.height()),
    );
    let stride = shot.width() as usize * 4;
    let cropped: Vec<u8> = (top..bottom)
        .flat_map(|row| {
            let start = row as usize * stride;
            &shot.as_bytes()[start + left as usize * 4..start + right as usize * 4]
        })
        .copied()
        .collect();
    let data = png::encode(
        right.saturating_sub(left) as usize,
        bottom.saturating_sub(top) as usize,
        &cropped,
    )
    .ok_or("the graph is not visible")?;
    let home = std::env::var_os(if cfg!(windows) { "USERPROFILE" } else { "HOME" })
        .map(std::path::PathBuf::from)
        .ok_or("no home folder")?;
    let pictures = home.join("Pictures");
    let folder = if pictures.is_dir() { pictures } else { home };
    let seconds = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)?
        .as_secs();
    Ok(write_new(&folder, &std::format!("dyno-{seconds}"), &data)?)
}

/// Writes `name.png`, or `name-2.png` and so on, never over an existing file.
fn write_new(
    folder: &std::path::Path,
    name: &str,
    data: &[u8],
) -> std::io::Result<std::path::PathBuf> {
    use std::io::{ErrorKind, Write};
    let mut number = 1;
    loop {
        let suffix = if number > 1 {
            std::format!("-{number}")
        } else {
            String::new()
        };
        let path = folder.join(std::format!("{name}{suffix}.png"));
        match std::fs::File::create_new(&path) {
            Ok(mut file) => return file.write_all(data).map(|()| path),
            Err(error) if error.kind() == ErrorKind::AlreadyExists && number < 1000 => number += 1,
            Err(error) => return Err(error),
        }
    }
}

fn order(tiles: &ModelRc<i32>) -> Vec<usize> {
    tiles
        .iter()
        .filter_map(|t| usize::try_from(t).ok())
        .collect()
}

/// The tool being dragged and the drop its preview shows.
type Held = std::cell::Cell<Option<(usize, tiling::Drop)>>;

/// Where a tool's tile goes, as it would be after the drag in progress. A tool of
/// -1 asks for the size of the whole page.
fn tile_rect(
    layout: &str,
    order: &[usize],
    tool: i32,
    (width, height): (f32, f32),
    drag: Option<(usize, (f32, f32))>,
    held: &Held,
) -> TileRect {
    let moved = drag.and_then(|(from, point)| {
        let last = held.get().filter(|h| h.0 == from).map(|h| h.1);
        let next = tiling::drag(layout, order, (width, height), from, point, last);
        // A pointer resting on the dragged tile keeps nothing in mind.
        held.set(next.as_ref().map(|(_, drop)| (from, *drop)));
        next.map(|(tree, _)| tree)
    });
    let shown = match moved {
        Some(tree) => tiling::current(&tree.write(), order, width),
        None => tiling::current(layout, order, width),
    };
    let Some((tree, leaf_height)) = shown else {
        return TileRect::default();
    };
    let (rects, page) = tiling::arrange(&tree, leaf_height, width, height);
    let rect = if tool < 0 {
        tiling::Rect {
            width,
            height: page,
            ..Default::default()
        }
    } else {
        rects
            .iter()
            .find(|(t, _)| usize::try_from(tool) == Ok(*t))
            .map_or_else(Default::default, |&(_, rect)| rect)
    };
    TileRect {
        x: rect.x,
        y: rect.y,
        width: rect.width,
        height: rect.height,
    }
}

/// Pushes saved preferences into the UI.
fn apply(ui: &AppWindow, settings: &Settings) {
    let theme = ui.global::<Theme>();
    theme.set_index(settings.theme);
    theme.set_accent_index(settings.accent);
    let store = ui.global::<Store>();
    let model = |values: Vec<bool>| ModelRc::new(VecModel::from(values));
    store.set_open(model(
        (0..TOOL_COUNT)
            .map(|tool| settings.tiles.contains(&tool))
            .collect(),
    ));
    store.set_layout(settings.layout.as_str().into());
    let layouts: Vec<SharedString> = settings
        .saved_layouts
        .iter()
        .map(|s| s.name.as_str().into())
        .collect();
    store.set_layouts(ModelRc::new(VecModel::from(layouts)));
    let tiles: Vec<i32> = settings.tiles.iter().map(|&tool| tool as i32).collect();
    store.set_tiles(ModelRc::new(VecModel::from(tiles)));
    let slots: Vec<i32> = (0..TOOL_COUNT)
        .map(|tool| {
            let place = settings.tiles.iter().position(|&t| t == tool);
            place.map_or(-1, |place| place as i32)
        })
        .collect();
    // The model is updated in place: replacing it would rebuild the tiles and lose their glide.
    let current = store.get_slots();
    match current.as_any().downcast_ref::<VecModel<i32>>() {
        Some(model) => {
            for (tool, &slot) in slots.iter().enumerate() {
                if model.row_data(tool) != Some(slot) {
                    model.set_row_data(tool, slot);
                }
            }
        }
        None => store.set_slots(ModelRc::new(VecModel::from(slots))),
    }
    theme.set_motion(settings.motion);
    store.set_background_motion(settings.background_motion);
    store.set_fields(model(settings.fields.to_vec()));
    store.set_columns(model(settings.columns.to_vec()));
    store.set_collapsed(settings.collapsed);
    store.set_show_chart(settings.chart);
    store.set_show_drawing(settings.drawing);
    store.set_chart_size(settings.chart_size);
    store.set_restore(settings.restore);
    store.set_mini_on_top(settings.mini_on_top);
    store.set_check_updates(settings.check_updates);
    store.set_pictures(model(settings.pictures.to_vec()));
    store.set_spin(model(settings.spin.to_vec()));
    store.set_hues(ModelRc::new(VecModel::from(settings.hues.to_vec())));
    store.set_dyno_show_points(settings.dyno_points);
    store.set_dyno_show_grid(settings.dyno_grid);
    store.set_dyno_line(settings.dyno_line);
    store.set_reverse_count(settings.reverse_count);
    store.set_reverse_limit(settings.reverse_limit);
    store.set_piston_warning(settings.piston_warning);
    store.set_gear_zoom_out(settings.gear_zoom_out);
    let poses: Vec<Pose> = settings
        .locks
        .iter()
        .map(|view| {
            let [turn, yaw, pitch, zoom] = view.unwrap_or([0.0, 0.0, 0.0, 1.0]);
            Pose {
                locked: view.is_some(),
                turn,
                yaw,
                pitch,
                zoom,
            }
        })
        .collect();
    store.set_poses(model_of(poses));
    // The gear drawing keeps its camera in the store.
    if let Some([_, yaw, pitch, _]) = settings.locks[0] {
        store.set_view_yaw(yaw);
        store.set_view_pitch(pitch);
    }
}

fn model_of<T: Clone + 'static>(values: Vec<T>) -> ModelRc<T> {
    ModelRc::new(VecModel::from(values))
}

/// Works every result out again, after a preference that changes how they read.
fn refresh(store: &Store) {
    store.invoke_gear_changed();
    store.invoke_reference_changed();
    store.invoke_crank_changed();
    store.invoke_wheel_changed();
    store.invoke_piston_changed();
    store.invoke_train_changed();
    store.invoke_reverse_changed();
    store.invoke_dyno_mode_changed();
}

fn persist(ui: &AppWindow, settings: &Settings) {
    let Some(path) = settings::path() else {
        return;
    };
    if let Err(error) = settings.save(&path) {
        ui.global::<Store>()
            .set_status(std::format!("Could not save settings: {error}").into());
    }
}

/// Asks GitHub for a newer release without holding up the window. `asked` is
/// false for the check at start, which stays quiet unless there is one.
fn look_for_update(ui: &AppWindow, found: &Arc<Mutex<Option<String>>>, asked: bool) {
    let store = ui.global::<Store>();
    if store.get_update_busy() {
        return;
    }
    store.set_update_busy(true);
    if asked {
        store.set_update_status("Checking…".into());
    }
    let (weak, found) = (ui.as_weak(), found.clone());
    std::thread::spawn(move || {
        let result = update::check(env!("CARGO_PKG_VERSION"));
        let _ = weak.upgrade_in_event_loop(move |ui| {
            let store = ui.global::<Store>();
            store.set_update_busy(false);
            match result {
                Ok(Some(tag)) => {
                    let notice = std::format!("{tag} is available.");
                    store.set_update_status(notice.clone().into());
                    store.set_status(std::format!("{notice} See Settings → About.").into());
                    store.set_update_ready(update::ASSET.is_some());
                    *found.lock().unwrap_or_else(PoisonError::into_inner) = Some(tag);
                }
                Ok(None) if asked => {
                    store.set_update_status("You have the latest version.".into());
                }
                Err(error) if asked => {
                    store.set_update_status(std::format!("Could not check: {error}").into());
                }
                _ => {}
            }
        });
    });
}

/// Downloads and swaps in the release, then tells `restart` where it is.
fn install_update(ui: &AppWindow, found: &Arc<Mutex<Option<String>>>) {
    let store = ui.global::<Store>();
    let tag = found.lock().unwrap_or_else(PoisonError::into_inner).clone();
    let Some(tag) = tag.filter(|_| !store.get_update_busy()) else {
        return;
    };
    store.set_update_busy(true);
    store.set_update_status(std::format!("Downloading {tag}…").into());
    let weak = ui.as_weak();
    std::thread::spawn(move || {
        let result = update::install(&tag);
        let _ = weak.upgrade_in_event_loop(move |ui| {
            let store = ui.global::<Store>();
            store.set_update_busy(false);
            let problem = match result {
                Ok(program) => match std::process::Command::new(program).spawn() {
                    // Closing the window lets `main` save what was typed.
                    Ok(_) => return drop(slint::quit_event_loop()),
                    Err(error) => std::format!("Updated. Start the app again ({error})."),
                },
                Err(error) => std::format!("Update failed: {error}"),
            };
            store.set_update_status(problem.into());
        });
    });
}

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let ui = AppWindow::new()?;
    // Names the window for launchers and compositor rules.
    slint::set_xdg_app_id("pc-multitool")?;
    let settings = Rc::new(RefCell::new(
        settings::path().map_or_else(Settings::default, |path| Settings::load(&path)),
    ));
    let store = ui.global::<Store>();
    {
        let settings = settings.borrow();
        store.set_reference_min(settings.reference_min.clone().into());
        store.set_reference_max(settings.reference_max.clone().into());
        apply(&ui, &settings);
    }

    // Changes preferences, shows them and saves them.
    let change = {
        let (weak, settings) = (ui.as_weak(), settings.clone());
        Rc::new(move |edit: &dyn Fn(&mut Settings)| {
            let Some(ui) = weak.upgrade() else {
                return;
            };
            edit(&mut settings.borrow_mut());
            let settings = settings.borrow();
            apply(&ui, &settings);
            persist(&ui, &settings);
        })
    };
    let index = |value: i32| usize::try_from(value).unwrap_or(usize::MAX);

    // The last picture of each tool, reused while nothing about it changes.
    let drawn = std::cell::RefCell::new(std::collections::HashMap::new());
    store.on_scene(
        move |tool, inputs, colours, turn, yaw, pitch, width, height| {
            let inputs: Vec<f32> = inputs.iter().collect();
            let colours: Vec<slint::Color> = colours.iter().collect();
            let numbers = [turn, yaw, pitch, width, height];
            let key: Vec<u32> = numbers
                .iter()
                .chain(&inputs)
                .map(|n| n.to_bits())
                .chain(colours.iter().map(|c| c.as_argb_encoded()))
                .collect();
            if let Some((_, image)) = drawn.borrow().get(&tool).filter(|(last, _)| *last == key) {
                return slint::Image::clone(image);
            }
            let camera = scene::Camera {
                yaw: yaw.into(),
                pitch: pitch.into(),
            };
            let size = (width.into(), height.into());
            let image = picture(tool, &inputs, &colours, turn.into(), camera, size);
            drawn.borrow_mut().insert(tool, (key, image.clone()));
            image
        },
    );
    store.on_number(|text| format::decimal(&text).map_or(0.0, |n| n as f32));
    store.on_step(|text, by| format::step(&text, by).into());
    store.on_stretch(|commands, height| extras::stretch(&commands, height.into()).into());
    store.on_lock_view({
        let change = change.clone();
        move |tool, turn, yaw, pitch, zoom| {
            change(&|s| {
                if let Some(lock) = s.locks.get_mut(index(tool)) {
                    *lock = Some([turn, yaw, pitch, zoom]);
                }
            });
        }
    });
    store.on_unlock_view({
        let change = change.clone();
        move |tool| {
            change(&|s| {
                if let Some(lock) = s.locks.get_mut(index(tool)) {
                    *lock = None;
                }
            });
        }
    });
    store.on_toggle_motion({
        let change = change.clone();
        move || change(&|s| s.motion = !s.motion)
    });
    store.on_toggle_background_motion({
        let change = change.clone();
        move || change(&|s| s.background_motion = !s.background_motion)
    });
    store.on_toggle_sidebar({
        let change = change.clone();
        move || change(&|s| s.collapsed = !s.collapsed)
    });
    store.on_toggle_chart({
        let change = change.clone();
        move || change(&|s| s.chart = !s.chart)
    });
    store.on_toggle_drawing({
        let change = change.clone();
        move || change(&|s| s.drawing = !s.drawing)
    });
    store.on_set_chart_size({
        let change = change.clone();
        move |size| change(&|s| s.chart_size = size.clamp(0, 2))
    });
    let held = Rc::new(Held::default());
    let shown = held.clone();
    store.on_tile_rect(
        move |layout, tiles, tool, width, height, from, drag_x, drag_y| {
            tile_rect(
                &layout,
                &order(&tiles),
                tool,
                (width, height),
                usize::try_from(from)
                    .ok()
                    .map(|from| (from, (drag_x, drag_y))),
                &shown,
            )
        },
    );
    store.on_drop_at({
        let (change, weak) = (change.clone(), ui.as_weak());
        move |tool, width, height, x, y| {
            let Some(ui) = weak.upgrade() else {
                return;
            };
            let store = ui.global::<Store>();
            // The same memory as the preview, so the tile lands where it was shown.
            let last = held.take().filter(|h| h.0 == index(tool)).map(|h| h.1);
            if let Some((tree, _)) = tiling::drag(
                &store.get_layout(),
                &order(&store.get_tiles()),
                (width, height),
                index(tool),
                (x, y),
                last,
            ) {
                change(&|s| s.arrange(&tree));
            }
        }
    });
    store.on_border(|layout, tiles, number, width, height| {
        tiling::seams(&layout, &order(&tiles), (width, height))
            .get(usize::try_from(number).unwrap_or(usize::MAX))
            .map(|seam| Border {
                x: seam.area.x,
                y: seam.area.y,
                width: seam.area.width,
                height: seam.area.height,
                row: seam.row,
            })
            .unwrap_or_default()
    });
    store.on_resized(|layout, tiles, number, width, height, by| {
        usize::try_from(number)
            .ok()
            .and_then(|n| tiling::resize(&layout, &order(&tiles), (width, height), n, by))
            .map_or(layout, Into::into)
    });
    store.on_keep_layout({
        let change = change.clone();
        move |layout| {
            if tiling::Node::read(&layout).is_some() {
                change(&|s| s.layout = layout.to_string());
            }
        }
    });
    store.on_layout_save({
        let (change, weak) = (change.clone(), ui.as_weak());
        move || {
            let Some(ui) = weak.upgrade() else {
                return;
            };
            let store = ui.global::<Store>();
            let name = extras::clean(store.get_layout_name().trim());
            if name.is_empty() {
                store.set_status("Give the layout a name first.".into());
                return;
            }
            change(&|s| s.save_layout(&name));
            store.set_status(std::format!("Saved layout {name}").into());
        }
    });
    store.on_layout_apply({
        let change = change.clone();
        move |at| change(&|s| s.apply_layout(index(at)))
    });
    store.on_layout_delete({
        let change = change.clone();
        move |at| {
            change(&|s| {
                if index(at) < s.saved_layouts.len() {
                    s.saved_layouts.remove(index(at));
                }
            });
        }
    });
    store.on_reset_layout({
        let change = change.clone();
        move || change(&|s| s.layout.clear())
    });
    store.on_orbit_gear({
        let weak = ui.as_weak();
        move |dx, dy| {
            let Some(ui) = weak.upgrade() else {
                return;
            };
            let store = ui.global::<Store>();
            let view = (store.get_view_yaw().into(), store.get_view_pitch().into());
            let (yaw, pitch) = extras::orbit(view, dx.into(), dy.into());
            store.set_view_yaw(yaw as f32);
            store.set_view_pitch(pitch as f32);
        }
    });
    store.on_reset_gear_view({
        let weak = ui.as_weak();
        move || {
            let Some(ui) = weak.upgrade() else {
                return;
            };
            let store = ui.global::<Store>();
            store.set_view_yaw(0.0);
            store.set_view_pitch(0.0);
        }
    });
    // Slint only reports Alt along with a click, so follow it from the window.
    // Shortcuts are read here too, so they work wherever the focus is.
    ui.window().on_winit_window_event({
        let weak = ui.as_weak();
        let ctrl = std::cell::Cell::new(false);
        move |_, event| {
            if let winit::event::WindowEvent::Focused(focused) = event
                && let Some(ui) = weak.upgrade()
            {
                ui.global::<Store>().set_focused(*focused);
            }
            match event {
                winit::event::WindowEvent::ModifiersChanged(modifiers) => {
                    let state = modifiers.state();
                    // AltGr arrives as Ctrl + Alt on Windows and types characters.
                    ctrl.set(state.control_key() && !state.alt_key());
                }
                winit::event::WindowEvent::Focused(false) => ctrl.set(false),
                winit::event::WindowEvent::KeyboardInput {
                    event,
                    is_synthetic: false,
                    ..
                } if event.state.is_pressed() && !event.repeat => {
                    if let winit::keyboard::PhysicalKey::Code(code) = event.physical_key
                        && let Some(action) = keys::action(code, ctrl.get())
                        && let Some(ui) = weak.upgrade()
                    {
                        keys::run(&ui, action);
                        return EventResult::PreventDefault;
                    }
                }
                _ => {}
            }
            let alt = match event {
                winit::event::WindowEvent::ModifiersChanged(modifiers) => {
                    Some(modifiers.state().alt_key())
                }
                winit::event::WindowEvent::Focused(false) => Some(false),
                _ => None,
            };
            if let (Some(alt), Some(ui)) = (alt, weak.upgrade()) {
                ui.global::<Store>().set_alt_down(alt);
            }
            EventResult::Propagate
        }
    });
    store.on_toggle_tool({
        let change = change.clone();
        move |tool| change(&|s| s.toggle_tool(index(tool)))
    });
    store.on_move_tool({
        let change = change.clone();
        move |tool, delta| change(&|s| s.move_tool(index(tool), delta as isize))
    });
    store.on_toggle_field({
        let (change, weak) = (change.clone(), ui.as_weak());
        move |field| {
            change(&|s| {
                if let Some(on) = s.fields.get_mut(index(field)) {
                    *on = !*on;
                }
            });
            if let Some(ui) = weak.upgrade() {
                update_gear(&ui.global::<Store>());
            }
        }
    });
    store.on_toggle_column({
        let change = change.clone();
        move |column| {
            change(&|s| {
                if let Some(on) = s.columns.get_mut(index(column)) {
                    *on = !*on;
                }
            })
        }
    });
    store.on_appearance_changed({
        let (change, weak) = (change.clone(), ui.as_weak());
        move || {
            let Some(ui) = weak.upgrade() else {
                return;
            };
            let theme = ui.global::<Theme>();
            let (name, accent) = (theme.get_index(), theme.get_accent_index());
            change(&|s| {
                s.theme = name;
                s.accent = accent;
            });
        }
    });
    store.on_set_option({
        let (change, weak) = (change.clone(), ui.as_weak());
        move |name, tool, value| {
            let tool = usize::try_from(tool).unwrap_or(0);
            change(&|s| s.set(&name, tool, value));
            if let Some(ui) = weak.upgrade() {
                refresh(&ui.global::<Store>());
            }
        }
    });
    store.on_reset({
        let (change, weak) = (change.clone(), ui.as_weak());
        move || {
            change(&|s| *s = Settings::default());
            if let Some(ui) = weak.upgrade() {
                let store = ui.global::<Store>();
                store.set_gear_size(0);
                store.set_reference_min("4".into());
                store.set_reference_max("20".into());
                refresh(&store);
            }
        }
    });

    // Connects a UI callback to a function that recalculates one tool.
    macro_rules! recalculate {
        ($register:ident, $update:ident) => {{
            let weak = ui.as_weak();
            store.$register(move || {
                if let Some(ui) = weak.upgrade() {
                    $update(&ui.global::<Store>());
                }
            });
            $update(&store);
        }};
    }
    recalculate!(on_gear_changed, update_gear);
    recalculate!(on_crank_changed, update_crank);
    recalculate!(on_wheel_changed, update_wheel);
    recalculate!(on_piston_changed, update_piston);
    recalculate!(on_train_changed, update_train);
    recalculate!(on_reverse_changed, update_reverse);

    update_reference(&store);
    store.on_reference_changed({
        let (change, weak) = (change.clone(), ui.as_weak());
        move || {
            let Some(ui) = weak.upgrade() else {
                return;
            };
            let store = ui.global::<Store>();
            update_reference(&store);
            let (min, max) = (store.get_reference_min(), store.get_reference_max());
            change(&|s| {
                s.reference_min = min.to_string();
                s.reference_max = max.to_string();
            });
        }
    });

    // The run the dyno is compared against, until cleared or the app closes.
    let kept = Rc::new(RefCell::new(Vec::<dyno::Sample>::new()));

    // Dyno rows live in one model. Adding or removing replaces its contents.
    let inputs = Rc::new(VecModel::from(vec![empty_dyno_row(); 5]));
    store.set_dyno_inputs(ModelRc::from(inputs.clone()));
    store.on_dyno_edited({
        let (weak, inputs, kept) = (ui.as_weak(), inputs.clone(), kept.clone());
        move |index, sps, torque| {
            let Ok(index) = usize::try_from(index) else {
                return;
            };
            if index < inputs.row_count() {
                inputs.set_row_data(index, DynoInput { sps, torque });
            }
            if let Some(ui) = weak.upgrade() {
                update_dyno(&ui.global::<Store>(), &inputs, &kept.borrow());
            }
        }
    });
    store.on_dyno_add({
        let inputs = inputs.clone();
        move || inputs.push(empty_dyno_row())
    });
    store.on_dyno_remove({
        let (weak, inputs, kept) = (ui.as_weak(), inputs.clone(), kept.clone());
        move |index| {
            let Ok(index) = usize::try_from(index) else {
                return;
            };
            if inputs.row_count() > 1 && index < inputs.row_count() {
                let mut remaining: Vec<DynoInput> = inputs.iter().collect();
                remaining.remove(index);
                inputs.set_vec(remaining);
            }
            if let Some(ui) = weak.upgrade() {
                update_dyno(&ui.global::<Store>(), &inputs, &kept.borrow());
            }
        }
    });
    store.on_dyno_mode_changed({
        let (weak, inputs, kept) = (ui.as_weak(), inputs.clone(), kept.clone());
        move || {
            if let Some(ui) = weak.upgrade() {
                update_dyno(&ui.global::<Store>(), &inputs, &kept.borrow());
            }
        }
    });

    // Kept alive so Linux clipboard contents survive while the app is open.
    let clipboard = Rc::new(RefCell::new(None::<Clipboard>));
    // The last copied value and its name.
    let last_copied = Rc::new(RefCell::new((String::new(), String::new())));
    store.on_copy({
        let (weak, clipboard, last) = (ui.as_weak(), clipboard.clone(), last_copied.clone());
        move |value: SharedString, name: SharedString| {
            let mut slot = clipboard.borrow_mut();
            if slot.is_none() {
                *slot = Clipboard::new().ok();
            }
            let copied = slot
                .as_mut()
                .is_some_and(|c| c.set_text(value.to_string()).is_ok());
            *last.borrow_mut() = (value.to_string(), name.to_string());
            if let Some(ui) = weak.upgrade() {
                ui.global::<Store>().set_status(if copied {
                    std::format!("Copied {value}").into()
                } else {
                    "Clipboard unavailable.".into()
                });
            }
        }
    });

    // Pinned values last until the app closes.
    let pins = Rc::new(VecModel::<PinnedValue>::default());
    store.set_pins(ModelRc::from(pins.clone()));
    store.on_pin_last({
        let (weak, pins, last) = (ui.as_weak(), pins.clone(), last_copied.clone());
        move || {
            let (value, name) = last.borrow().clone();
            let Some(ui) = weak.upgrade() else {
                return;
            };
            let store = ui.global::<Store>();
            if value.is_empty() {
                store.set_status("Copy a value first, then pin it.".into());
            } else if !pins
                .iter()
                .any(|pin| pin.value == value.as_str() && pin.label == name.as_str())
            {
                pins.push(PinnedValue {
                    label: name.into(),
                    value: value.into(),
                });
            }
        }
    });
    store.on_unpin({
        let pins = pins.clone();
        move |pin| {
            if let Ok(pin) = usize::try_from(pin)
                && pin < pins.row_count()
            {
                pins.remove(pin);
            }
        }
    });

    store.on_search({
        let weak = ui.as_weak();
        move |text| {
            let Some(ui) = weak.upgrade() else {
                return;
            };
            let store = ui.global::<Store>();
            let Some((tool, values)) = extras::search(&text) else {
                store.set_status("Try: gear 24, train 12 36, ratio 1.5, dyno".into());
                return;
            };
            run_search(&store, tool, &values);
            store.set_solo(tool as i32);
            store.set_screen(1);
        }
    });

    store.on_dyno_paste({
        let (weak, inputs, clipboard) = (ui.as_weak(), inputs.clone(), clipboard.clone());
        let kept = kept.clone();
        move || {
            let mut slot = clipboard.borrow_mut();
            if slot.is_none() {
                *slot = Clipboard::new().ok();
            }
            let text = slot.as_mut().and_then(|c| c.get_text().ok());
            let values = extras::import_dyno(&text.unwrap_or_default());
            let Some(ui) = weak.upgrade() else {
                return;
            };
            let store = ui.global::<Store>();
            if values.is_empty() {
                store.set_status("Clipboard has no lines with SPS and torque.".into());
                return;
            }
            set_dyno_rows(&inputs, &values);
            update_dyno(&store, &inputs, &kept.borrow());
            store.set_status(std::format!("Imported {} rows.", values.len()).into());
        }
    });

    store.on_dyno_clear({
        let (weak, inputs, kept) = (ui.as_weak(), inputs.clone(), kept.clone());
        move || {
            set_dyno_rows(&inputs, &vec![(String::new(), String::new()); 5]);
            if let Some(ui) = weak.upgrade() {
                update_dyno(&ui.global::<Store>(), &inputs, &kept.borrow());
            }
        }
    });
    store.on_dyno_keep({
        let (weak, inputs, kept) = (ui.as_weak(), inputs.clone(), kept.clone());
        move || {
            let Some(ui) = weak.upgrade() else {
                return;
            };
            let store = ui.global::<Store>();
            let run = dyno_samples(&inputs);
            if run.is_empty() {
                store.set_status("Enter SPS and torque before keeping a run.".into());
                return;
            }
            *kept.borrow_mut() = run;
            store.set_dyno_kept_name("kept run".into());
            update_dyno(&store, &inputs, &kept.borrow());
            store.set_status("Kept. Change the rows to compare against it.".into());
        }
    });
    store.on_dyno_forget({
        let (weak, inputs, kept) = (ui.as_weak(), inputs.clone(), kept.clone());
        move || {
            let Some(ui) = weak.upgrade() else {
                return;
            };
            let store = ui.global::<Store>();
            kept.borrow_mut().clear();
            store.set_dyno_kept_name(SharedString::new());
            update_dyno(&store, &inputs, &[]);
        }
    });
    store.on_dyno_copy_table({
        let (weak, inputs, clipboard) = (ui.as_weak(), inputs.clone(), clipboard.clone());
        move || {
            let Some(ui) = weak.upgrade() else {
                return;
            };
            let samples = dyno_samples(&inputs);
            let mut slot = clipboard.borrow_mut();
            if slot.is_none() {
                *slot = Clipboard::new().ok();
            }
            let copied = !samples.is_empty()
                && slot
                    .as_mut()
                    .is_some_and(|c| c.set_text(format::table(&samples)).is_ok());
            ui.global::<Store>().set_status(if copied {
                std::format!("Copied {} rows with RPM and BHP.", samples.len()).into()
            } else {
                "Nothing to copy, or the clipboard is unavailable.".into()
            });
        }
    });
    store.on_dyno_save_picture({
        let weak = ui.as_weak();
        move |x, y, width, height| {
            let Some(ui) = weak.upgrade() else {
                return;
            };
            let message = match save_picture(ui.window(), (x, y), (width, height)) {
                Ok(path) => std::format!("Saved {}", path.display()),
                Err(error) => std::format!("Could not save the picture: {error}"),
            };
            ui.global::<Store>().set_status(message.into());
        }
    });

    // Saved builds live next to the settings file.
    let builds_path = settings::path().map(|path| path.with_file_name("builds.tsv"));
    let builds = Rc::new(RefCell::new(
        builds_path
            .as_ref()
            .and_then(|path| std::fs::read_to_string(path).ok())
            .map_or_else(Vec::new, |text| extras::parse(&text)),
    ));
    show_builds(&store, &builds.borrow(), &settings.borrow().favourites);
    let store_builds = {
        let (weak, builds, settings) = (ui.as_weak(), builds.clone(), settings.clone());
        Rc::new(move |message: String| {
            let Some(ui) = weak.upgrade() else {
                return;
            };
            let store = ui.global::<Store>();
            show_builds(&store, &builds.borrow(), &settings.borrow().favourites);
            let saved = builds_path
                .as_ref()
                .map(|path| extras::save(path, &builds.borrow()));
            store.set_status(match saved {
                Some(Ok(())) => message.into(),
                _ => "Could not save builds.".into(),
            });
        })
    };
    store.on_build_save({
        let (weak, inputs) = (ui.as_weak(), inputs.clone());
        let (builds, written) = (builds.clone(), store_builds.clone());
        move || {
            let Some(ui) = weak.upgrade() else {
                return;
            };
            let build = current_build(&ui.global::<Store>(), &inputs);
            if build.name.is_empty() {
                ui.global::<Store>()
                    .set_status("Give the build a name first.".into());
                return;
            }
            let name = build.name.clone();
            let replaced = {
                let mut all = builds.borrow_mut();
                match all.iter_mut().find(|b| b.name == name) {
                    Some(existing) => {
                        *existing = build;
                        true
                    }
                    None => {
                        all.push(build);
                        false
                    }
                }
            };
            let verb = if replaced { "Updated" } else { "Saved" };
            written(std::format!("{verb} {name}"));
        }
    });
    store.on_build_load({
        let (weak, inputs, builds) = (ui.as_weak(), inputs.clone(), builds.clone());
        let kept = kept.clone();
        move |at| {
            let build = usize::try_from(at)
                .ok()
                .and_then(|at| builds.borrow().get(at).cloned());
            if let (Some(ui), Some(build)) = (weak.upgrade(), build) {
                let store = ui.global::<Store>();
                load_build(&store, &inputs, &kept.borrow(), &build);
                store.set_screen(0);
                store.set_editing(false);
                store.set_status(std::format!("Loaded {}", build.name).into());
            }
        }
    });
    store.on_build_compare({
        let (weak, inputs, builds, kept) =
            (ui.as_weak(), inputs.clone(), builds.clone(), kept.clone());
        move |at| {
            let build = usize::try_from(at)
                .ok()
                .and_then(|at| builds.borrow().get(at).cloned());
            let (Some(ui), Some(build)) = (weak.upgrade(), build) else {
                return;
            };
            let store = ui.global::<Store>();
            let run = measured(build.dyno.iter().map(|(s, t)| (s.as_str(), t.as_str())));
            if run.is_empty() {
                store.set_status(std::format!("{} has no dyno data.", build.name).into());
                return;
            }
            *kept.borrow_mut() = run;
            store.set_dyno_kept_name(build.name.as_str().into());
            update_dyno(&store, &inputs, &kept.borrow());
            store.set_solo(3);
            store.set_screen(1);
        }
    });
    store.on_build_delete({
        let (builds, written) = (builds.clone(), store_builds.clone());
        let (change, settings) = (change.clone(), settings.clone());
        move |at| {
            let Ok(at) = usize::try_from(at) else {
                return;
            };
            if at >= builds.borrow().len() {
                return;
            }
            let name = builds.borrow_mut().remove(at).name;
            if settings.borrow().favourites.contains(&name) {
                change(&|s| s.toggle_favourite(&name));
            }
            written(std::format!("Deleted {name}"));
        }
    });

    store.on_build_pin({
        let (weak, builds) = (ui.as_weak(), builds.clone());
        let (change, settings) = (change.clone(), settings.clone());
        move |at| {
            let name = usize::try_from(at)
                .ok()
                .and_then(|at| builds.borrow().get(at).map(|b| b.name.clone()));
            let (Some(ui), Some(name)) = (weak.upgrade(), name) else {
                return;
            };
            change(&|s| s.toggle_favourite(&name));
            let store = ui.global::<Store>();
            show_builds(&store, &builds.borrow(), &settings.borrow().favourites);
        }
    });

    // Mini mode: a small window kept above others (not on every Wayland setup).
    let full_size = RefCell::new(None);
    store.on_set_mini({
        let weak = ui.as_weak();
        move |mini| {
            let Some(ui) = weak.upgrade() else {
                return;
            };
            let store = ui.global::<Store>();
            let window = ui.window();
            if mini {
                *full_size.borrow_mut() = Some(window.size());
                store.set_mini_tool(store.get_tiles().row_data(0).unwrap_or(0));
                store.set_mini(true);
                window.set_size(slint::LogicalSize::new(320.0, 440.0));
            } else {
                store.set_mini(false);
                if let Some(size) = full_size.borrow_mut().take() {
                    window.set_size(size);
                }
            }
        }
    });

    store.set_version(env!("CARGO_PKG_VERSION").into());

    let demo = std::env::var("PC_MULTITOOL_SCREEN")
        .ok()
        .and_then(|screen| screen.parse::<i32>().ok());

    // What was typed comes back next time. Written when it changes, not only on
    // exit, so closing from a terminal or a crash loses a few seconds at most.
    let session_path = settings::path()
        .filter(|_| demo.is_none())
        .map(|path| path.with_file_name("session.tsv"));
    if let Some(last) = session_path
        .as_ref()
        .filter(|_| settings.borrow().restore)
        .and_then(|path| std::fs::read_to_string(path).ok())
        .and_then(|text| extras::parse(&text).into_iter().next())
    {
        load_build(&store, &inputs, &[], &last);
        store.set_build_name(SharedString::new());
    }
    let written = Rc::new(RefCell::new(Vec::new()));
    let remember = {
        let (weak, inputs) = (ui.as_weak(), inputs.clone());
        Rc::new(move || {
            let (Some(ui), Some(path)) = (weak.upgrade(), session_path.as_ref()) else {
                return;
            };
            let store = ui.global::<Store>();
            let mut build = current_build(&store, &inputs);
            build.name = "session".into();
            let builds = vec![build];
            if *written.borrow() != builds && extras::save(path, &builds).is_ok() {
                *written.borrow_mut() = builds;
            }
        })
    };
    let autosave = slint::Timer::default();
    autosave.start(
        slint::TimerMode::Repeated,
        std::time::Duration::from_secs(3),
        {
            let remember = remember.clone();
            move || remember()
        },
    );

    // Used by the startup check: opens a view (see the numbers below) with every tool and demo data.
    if let Some(screen) = demo {
        let mut demo = settings.borrow().clone();
        demo.tiles = (0..TOOL_COUNT).collect();
        apply(&ui, &demo);
        if screen == 4 {
            store.invoke_set_mini(true);
        } else if screen == 1 {
            store.set_editing(true);
        } else if screen == 5 {
            store.set_screen(1);
        } else if screen == 6 {
            store.set_screen(4);
        } else {
            store.set_screen(screen);
        }
        for (row, (sps, torque)) in [("10", "8"), ("20", "12"), ("30", "9")]
            .into_iter()
            .enumerate()
        {
            inputs.set_row_data(
                row,
                DynoInput {
                    sps: sps.into(),
                    torque: torque.into(),
                },
            );
        }
        update_dyno(&store, &inputs, &[]);
    }

    let found = Arc::new(Mutex::new(None));
    store.on_check_update({
        let (weak, found) = (ui.as_weak(), found.clone());
        move || {
            if let Some(ui) = weak.upgrade() {
                look_for_update(&ui, &found, true);
            }
        }
    });
    store.on_install_update({
        let (weak, found) = (ui.as_weak(), found.clone());
        move || {
            if let Some(ui) = weak.upgrade() {
                install_update(&ui, &found);
            }
        }
    });
    // The startup check of the screens stays off the network.
    if demo.is_none() {
        update::clean_up();
        if settings.borrow().check_updates {
            look_for_update(&ui, &found, false);
        }
    }

    ui.run()?;
    remember();
    Ok(())
}

#[cfg(test)]
mod save_tests {
    #[test]
    fn a_second_graph_never_replaces_the_first() {
        let folder = std::env::temp_dir().join(std::format!("pcm-png-{}", std::process::id()));
        std::fs::create_dir_all(&folder).unwrap();
        let first = super::write_new(&folder, "dyno-1", b"a").unwrap();
        let second = super::write_new(&folder, "dyno-1", b"b").unwrap();
        assert_ne!(first, second);
        assert_eq!(std::fs::read(first).unwrap(), b"a");
        std::fs::remove_dir_all(folder).unwrap();
    }
}
