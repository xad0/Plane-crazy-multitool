//! Turns calculation results into display text. No UI dependency, so testable.

use pc_multitool_core::{crank, dyno, gear, piston, wheel};

/// A result as shown, to three decimal places.
pub fn fixed(number: f64) -> String {
    format!("{number:.3}")
}

/// Size of the coordinate space used by the dyno graph.
pub const PLOT_WIDTH: f64 = 1000.0;
pub const PLOT_HEIGHT: f64 = 600.0;

/// One labelled result. `copy` is the bare value (no units); empty means not copyable.
#[derive(Debug, Clone, PartialEq)]
pub struct Line {
    pub label: String,
    pub value: String,
    pub copy: String,
}

fn line(label: &str, number: f64, unit: &str) -> Line {
    let copy = fixed(number);
    Line {
        label: label.into(),
        value: format!("{copy}{unit}"),
        copy,
    }
}

fn count(label: &str, number: u32) -> Line {
    Line {
        label: label.into(),
        value: number.to_string(),
        copy: number.to_string(),
    }
}

pub fn whole(text: &str) -> Option<u32> {
    text.trim().parse().ok()
}

/// Accepts a decimal comma as well as a point.
pub fn decimal(text: &str) -> Option<f64> {
    text.trim()
        .replace(',', ".")
        .parse::<f64>()
        .ok()
        .filter(|number| number.is_finite())
}

pub fn gear_lines(result: &gear::Gear) -> Vec<Line> {
    vec![
        line("Compressor value", result.compressor_value, ""),
        count("Compressors", result.compressors),
        line("Full angle", result.full_angle, "°"),
        line("Half angle", result.half_angle, "°"),
        line("Offset", result.offset, ""),
    ]
}

pub fn small_gear_lines(result: &gear::SmallGear) -> Vec<Line> {
    vec![
        line("Compression", result.compression, ""),
        line("Primary angle", result.primary_angle, "°"),
        line("Reflected angle", result.reflected_angle, "°"),
    ]
}

pub fn crank_lines(result: &crank::Crank) -> Vec<Line> {
    // Keeps the list usable for very large cylinder counts.
    const SHOWN: usize = 64;
    let mut lines = vec![
        count("Effective positions", result.positions),
        line("Base phase spacing", result.angle, "°"),
    ];
    lines.extend(
        result
            .phases()
            .take(SHOWN)
            .enumerate()
            .map(|(index, phase)| line(&format!("Position {}", index + 1), phase, "°")),
    );
    lines
}

pub fn wheel_lines(result: &wheel::Wheel) -> Vec<Line> {
    let center = match result.center_angle {
        Some(angle) => line("Center angle", angle, "°"),
        None => Line {
            label: "Center angle".into(),
            value: "N/A".into(),
            copy: String::new(),
        },
    };
    vec![
        line("Angle lock", result.angle_lock, "°"),
        center,
        line("Offset", result.offset, ""),
        count("Compressors", result.compressors),
        line("Compressor value", result.compressor_value, ""),
    ]
}

pub fn piston_lines(length: f64) -> Vec<Line> {
    vec![line("Piston length", length, "")]
}

pub fn piston_warning(length: f64) -> &'static str {
    if length > piston::LENGTH_LIMIT {
        "VALUE EXCEEDS LIMIT"
    } else {
        ""
    }
}

/// Peaks, followed by how far they moved from the kept run when there is one.
pub fn peak_lines(samples: &[dyno::Sample], kept: &[dyno::Sample]) -> Vec<Line> {
    let mut lines = Vec::new();
    let mut push = |label: &str, number: f64, context: String| {
        let mut entry = line(label, number, "");
        entry.value = format!("{} @ {context}", entry.value);
        lines.push(entry);
    };
    if let Some(p) = dyno::peak(samples, |s| s.torque) {
        push("Peak torque", p.torque, format!("{:.1} SPS", p.sps));
    }
    if let Some(p) = dyno::peak(samples, |s| s.sps) {
        push("Peak SPS", p.sps, format!("{:.1} torque", p.torque));
    }
    if let Some(p) = dyno::peak(samples, |s| s.bhp) {
        push("Peak BHP", p.bhp, format!("{:.1} SPS", p.sps));
    }
    let mut change = |label: &str, key: fn(&dyno::Sample) -> f64| {
        let (Some(now), Some(then)) = (dyno::peak(samples, key), dyno::peak(kept, key)) else {
            return;
        };
        let (now, then) = (key(&now), key(&then));
        let difference = now - then;
        let copy = format!(
            "{}{}",
            if difference < 0.0 { "" } else { "+" },
            fixed(difference)
        );
        let share = if then.abs() > 1e-9 {
            format!(" ({:+.1}%)", difference / then.abs() * 100.0)
        } else {
            String::new()
        };
        lines.push(Line {
            label: label.into(),
            value: format!("{copy}{share}"),
            copy,
        });
    };
    change("Torque change", |s| s.torque);
    change("BHP change", |s| s.bhp);
    lines
}

/// What a hovered graph point says, and the value a click on it copies.
pub fn point_line(sample: &dyno::Sample, mode: dyno::Mode) -> Line {
    let (name, text, value) = match mode {
        dyno::Mode::BhpRpm => (
            "BHP",
            format!("{:.0} RPM · {} BHP", sample.rpm, fixed(sample.bhp)),
            sample.bhp,
        ),
        dyno::Mode::TorqueSps => (
            "torque",
            format!("{} SPS · {} torque", sample.sps, sample.torque),
            sample.torque,
        ),
    };
    Line {
        label: format!("{name} at {} SPS", sample.sps),
        value: text,
        copy: fixed(value),
    }
}

/// A typed number moved one step: whole numbers by 1, decimals by 0.1, keeping
/// the places and the comma. Anything else is left as it is.
pub fn step(text: &str, by: i32) -> String {
    let Some(number) = decimal(text) else {
        return text.into();
    };
    let places = text
        .trim()
        .split_once(['.', ','])
        .map_or(0, |(_, after)| after.len().min(6));
    let unit = if places == 0 { 1.0 } else { 0.1 };
    let mut next = number + f64::from(by) * unit;
    // Counts do not step below zero.
    if number >= 0.0 {
        next = next.max(0.0);
    }
    let out = format!("{next:.places$}");
    if text.contains(',') {
        out.replace('.', ",")
    } else {
        out
    }
}

/// Tab-separated, for pasting into a spreadsheet or back into the dyno.
pub fn table(samples: &[dyno::Sample]) -> String {
    let mut out = String::from("SPS\tTorque\tRPM\tBHP\n");
    for s in samples {
        out += &format!("{}\t{}\t{:.3}\t{:.3}\n", s.sps, s.torque, s.rpm, s.bhp);
    }
    out
}

#[derive(Debug, Default, PartialEq)]
pub struct Plot {
    /// SVG path commands for the curve.
    pub curve: String,
    /// The kept run's curve on the same axes; empty without one.
    pub kept: String,
    /// Measured points, from 0 to 1 across and up the graph.
    pub points: Vec<(f64, f64)>,
    pub x_range: String,
    pub y_range: String,
    pub grid: String,
    /// Tick position from 0 (left or bottom) to 1, with its label.
    pub x_ticks: Vec<(f64, String)>,
    pub y_ticks: Vec<(f64, String)>,
}

/// Round tick values (steps of 1, 2 or 5) that cover `low..high`.
fn ticks(low: f64, high: f64) -> Vec<f64> {
    let raw = (high - low) / 5.0;
    let magnitude = 10f64.powf(raw.log10().floor());
    let step = [1.0, 2.0, 5.0, 10.0]
        .into_iter()
        .map(|n| n * magnitude)
        .find(|&step| step >= raw)
        .unwrap_or(raw);
    if !(step.is_finite() && step > 0.0) {
        return vec![low, high];
    }
    let first = (low / step).floor();
    let count = ((high / step).ceil() - first).clamp(1.0, 20.0) as u32;
    (0..=count).map(|i| (first + f64::from(i)) * step).collect()
}

fn label(value: f64, step: f64) -> String {
    let decimals = (-step.abs().log10().floor()).clamp(0.0, 6.0) as usize;
    format!("{value:.decimals$}")
}

pub fn plot(samples: &[dyno::Sample], kept: &[dyno::Sample], mode: dyno::Mode) -> Plot {
    if samples.is_empty() && kept.is_empty() {
        return Plot::default();
    }
    // A run without samples draws nothing, not a lone origin.
    let graph = |run: &[dyno::Sample]| {
        if run.is_empty() {
            Vec::new()
        } else {
            dyno::graph_points(run, mode)
        }
    };
    let (points, kept) = (graph(samples), graph(kept));
    let (mut max_x, mut min_y, mut max_y) = (0.0_f64, 0.0_f64, 0.0_f64);
    for &(x, y) in points.iter().chain(&kept) {
        max_x = max_x.max(x);
        min_y = min_y.min(y);
        max_y = max_y.max(y);
    }
    if max_x <= 0.0 {
        max_x = 100.0;
    }
    if max_y <= min_y {
        max_y = min_y + 100.0;
    }
    let x_values = ticks(0.0, max_x);
    let y_values = ticks(min_y, max_y);
    max_x = x_values[x_values.len() - 1];
    min_y = y_values[0];
    max_y = y_values[y_values.len() - 1];
    let labelled = |values: &[f64]| -> Vec<(f64, String)> {
        let (low, high) = (values[0], values[values.len() - 1]);
        let step = values[1] - values[0];
        values
            .iter()
            .map(|&v| ((v - low) / (high - low), label(v, step)))
            .collect()
    };
    let (x_ticks, y_ticks) = (labelled(&x_values), labelled(&y_values));
    let grid = x_ticks
        .iter()
        .map(|(at, _)| format!("M {x:.1} 0 L {x:.1} {PLOT_HEIGHT}", x = at * PLOT_WIDTH))
        .chain(y_ticks.iter().map(|(at, _)| {
            format!(
                "M 0 {y:.1} L {PLOT_WIDTH} {y:.1}",
                y = (1.0 - at) * PLOT_HEIGHT
            )
        }))
        .collect::<Vec<_>>()
        .join(" ");
    let place = |(x, y): (f64, f64)| {
        (
            x / max_x * PLOT_WIDTH,
            (1.0 - (y - min_y) / (max_y - min_y)) * PLOT_HEIGHT,
        )
    };

    let path = |points: &[(f64, f64)]| {
        if points.is_empty() {
            return String::new();
        }
        dyno::curve(points, 48)
            .into_iter()
            .map(place)
            .enumerate()
            .map(|(i, (x, y))| format!("{} {x:.1} {y:.1}", if i == 0 { 'M' } else { 'L' }))
            .collect::<Vec<_>>()
            .join(" ")
    };
    let (curve, kept) = (path(&points), path(&kept));
    let dots = points
        .iter()
        .skip(1)
        .map(|&point| {
            let (x, y) = place(point);
            (x / PLOT_WIDTH, 1.0 - y / PLOT_HEIGHT)
        })
        .collect();

    let (x_name, y_name) = match mode {
        dyno::Mode::BhpRpm => ("RPM", "BHP"),
        dyno::Mode::TorqueSps => ("SPS", "Torque"),
    };
    Plot {
        curve,
        kept,
        points: dots,
        x_range: x_name.into(),
        y_range: y_name.into(),
        grid,
        x_ticks,
        y_ticks,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn copy_values_have_no_units() {
        let lines = gear_lines(&gear::calculate(12, None).unwrap());
        assert_eq!(lines[2].value, "30.000°");
        assert_eq!(lines[2].copy, "30.000");
    }

    #[test]
    fn odd_wheel_center_angle_is_not_copyable() {
        let lines = wheel_lines(&wheel::calculate(9).unwrap());
        assert_eq!(lines[1].value, "N/A");
        assert!(lines[1].copy.is_empty());
    }

    #[test]
    fn parsing() {
        assert_eq!(decimal(" 3,5 "), Some(3.5));
        assert_eq!(decimal("inf"), None);
        assert_eq!(whole("-1"), None);
    }

    #[test]
    fn crank_list_is_capped() {
        let result = crank::calculate(crank::Layout::Inline, 999).unwrap();
        assert_eq!(crank_lines(&result).len(), 66);
    }

    #[test]
    fn ticks_are_round_and_cover_the_data() {
        assert_eq!(ticks(0.0, 115.2), vec![0.0, 50.0, 100.0, 150.0]);
        let negative = ticks(-3.0, 9.0);
        assert!(negative[0] <= -3.0 && negative[negative.len() - 1] >= 9.0);
        assert_eq!(label(0.5, 0.2), "0.5");
    }

    #[test]
    fn plot_stays_inside_the_view_box() {
        let samples = dyno::samples(&[(10.0, 5.0), (20.0, -3.0), (30.0, 9.0)]);
        for mode in [dyno::Mode::BhpRpm, dyno::Mode::TorqueSps] {
            let plot = plot(&samples, &[], mode);
            assert!(plot.curve.starts_with("M "));
            let numbers = plot.curve.split(' ').filter_map(|n| n.parse::<f64>().ok());
            assert!(numbers.into_iter().all(|n| (0.0..=1000.0).contains(&n)));
        }
        assert_eq!(plot(&[], &[], dyno::Mode::BhpRpm), Plot::default());
    }

    #[test]
    fn a_copied_table_pastes_back() {
        let run = dyno::samples(&[(10.0, 8.5), (20.0, -1.0)]);
        let rows = crate::extras::import_dyno(&table(&run));
        let expected = [("10".into(), "8.5".into()), ("20".into(), "-1".into())];
        assert_eq!(rows, expected);
    }

    #[test]
    fn stepping_numbers() {
        assert_eq!(step("12", 1), "13");
        assert_eq!(step("0", -1), "0");
        assert_eq!(step("3.106", 1), "3.206");
        assert_eq!(step("1,5", -1), "1,4");
        assert_eq!(step("-2", -1), "-3");
        assert_eq!(step("", 1), "");
        assert_eq!(step("abc", 1), "abc");
    }

    #[test]
    fn a_kept_run_shares_the_axes_and_shows_the_change() {
        let now = dyno::samples(&[(10.0, 6.0)]);
        let kept = dyno::samples(&[(100.0, 4.0)]);
        let both = plot(&now, &kept, dyno::Mode::TorqueSps);
        assert_eq!(both.x_ticks.last().unwrap().1, "100");
        assert!(!both.curve.is_empty() && !both.kept.is_empty());
        let only_kept = plot(&[], &kept, dyno::Mode::TorqueSps);
        assert!(only_kept.curve.is_empty() && only_kept.points.is_empty());
        let lines = peak_lines(&now, &kept);
        assert_eq!(lines[3].value, "+2.000 (+50.0%)");
        assert_eq!(peak_lines(&now, &[]).len(), 3);
    }
}
