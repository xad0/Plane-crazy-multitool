//! Quick search, dyno import, gear drawing and saved builds. No UI dependency.

use std::{fs, io, path::Path};

/// Rescales every y in "M x y L x y ... Z" commands drawn for a height of 600.
pub fn stretch(commands: &str, height: f64) -> String {
    let mut is_y = false;
    let words: Vec<String> = commands
        .split_whitespace()
        .map(|word| match word.parse::<f64>() {
            Ok(number) => {
                let scaled = if is_y {
                    format!("{:.1}", number * height / 600.0)
                } else {
                    word.to_string()
                };
                is_y = !is_y;
                scaled
            }
            Err(_) => word.to_string(),
        })
        .collect();
    words.join(" ")
}

/// A tool name, optionally followed by its inputs: "gear 24", "train 12 36",
/// "ratio 1.5", "dyno". Tool ids match the UI.
pub fn search(text: &str) -> Option<(usize, Vec<String>)> {
    let mut words = text.split_whitespace();
    let (tool, most) = match words.next()?.to_lowercase().as_str() {
        "gear" | "g" | "view" | "v" => (0, 1),
        "crank" | "c" => (1, 1),
        "wheel" | "w" => (2, 1),
        "dyno" | "d" => (3, 0),
        "piston" | "pistons" | "p" => (4, 3),
        "train" | "t" => (5, 4),
        "reverse" | "ratio" | "r" => (6, 3),
        _ => return None,
    };
    let values: Vec<String> = words.map(|word| word.replace(',', ".")).collect();
    let numbers = values
        .iter()
        .all(|value| value.parse::<f64>().is_ok_and(f64::is_finite));
    (values.len() <= most && numbers).then_some((tool, values))
}

/// Reads "sps torque" pairs, one per line. Headers and bad lines are skipped.
/// Columns split on tabs, semicolons or spaces; with none of those, on a comma.
pub fn import_dyno(text: &str) -> Vec<(String, String)> {
    text.lines()
        .filter_map(|line| {
            let line = line.trim();
            let strong = |c: char| c == ';' || c.is_whitespace();
            let parts: Vec<&str> = if line.contains(strong) {
                line.split(strong).collect()
            } else {
                line.split(',').collect()
            };
            let mut numbers = parts
                .iter()
                .map(|p| p.trim_matches(','))
                .filter(|p| !p.is_empty())
                .map(|p| p.replace(',', "."));
            let (sps, torque) = (numbers.next()?, numbers.next()?);
            let ok = |n: &str| n.parse::<f64>().is_ok_and(f64::is_finite);
            (ok(&sps) && ok(&torque)).then_some((sps, torque))
        })
        .take(200)
        .collect()
}

/// The view after pulling the pointer by `dx`, `dy` pixels, like orbiting in 3D.
pub fn orbit((yaw, pitch): (f64, f64), dx: f64, dy: f64) -> (f64, f64) {
    (
        (yaw + dx * 0.01).rem_euclid(std::f64::consts::TAU),
        (pitch - dy * 0.01).clamp(-1.45, 1.45),
    )
}

#[derive(Debug, Clone, Default, PartialEq)]
pub struct Build {
    pub name: String,
    /// Gear teeth, compressors, auto, crank layout, cylinders, wheel,
    /// piston distance, piston count, piston value, then (newer files) train
    /// a to d, reverse ratio, driver, middle, the dyno mode and the gear size.
    pub inputs: Vec<String>,
    pub dyno: Vec<(String, String)>,
}

/// Removes the characters the build file uses as separators.
pub fn clean(text: &str) -> String {
    text.chars()
        .filter(|c| !matches!(c, '\t' | '\n' | '\r' | '|' | ':'))
        .collect()
}

pub fn serialize(builds: &[Build]) -> String {
    builds
        .iter()
        .map(|build| {
            let dyno: Vec<String> = build
                .dyno
                .iter()
                .map(|(s, t)| format!("{}:{}", clean(s), clean(t)))
                .collect();
            let mut fields = vec![clean(&build.name), dyno.join("|")];
            fields.extend(build.inputs.iter().map(|v| clean(v)));
            fields.join("\t") + "\n"
        })
        .collect()
}

pub fn parse(text: &str) -> Vec<Build> {
    text.lines()
        .filter_map(|line| {
            let fields: Vec<&str> = line.split('\t').collect();
            (fields.len() >= 11 && !fields[0].is_empty()).then(|| Build {
                name: fields[0].into(),
                dyno: fields[1]
                    .split('|')
                    .filter_map(|pair| pair.split_once(':'))
                    .map(|(s, t)| (s.into(), t.into()))
                    .collect(),
                inputs: fields[2..].iter().map(|&v| v.into()).collect(),
            })
        })
        .collect()
}

pub fn save(path: &Path, builds: &[Build]) -> io::Result<()> {
    if let Some(directory) = path.parent() {
        fs::create_dir_all(directory)?;
    }
    let temporary = path.with_extension("tmp");
    fs::write(&temporary, serialize(builds))?;
    fs::rename(temporary, path)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn stretching_moves_only_heights() {
        assert_eq!(
            stretch("M 10 300 L 20 600 Z", 1200.0),
            "M 10 600.0 L 20 1200.0 Z"
        );
    }

    #[test]
    fn search_commands() {
        let found =
            |tool, values: &[&str]| Some((tool, values.iter().map(|&v| v.into()).collect()));
        assert_eq!(search("Gear 24"), found(0, &["24"]));
        assert_eq!(search("r 1,5"), found(6, &["1.5"]));
        assert_eq!(search("dyno"), found(3, &[]));
        assert_eq!(search("train 12 36"), found(5, &["12", "36"]));
        assert_eq!(search("piston 2 3 1,5"), found(4, &["2", "3", "1.5"]));
        assert_eq!(search("gear x"), None);
        assert_eq!(search("gear 1 2"), None);
        assert_eq!(search(""), None);
    }

    #[test]
    fn dyno_import_formats() {
        let rows = import_dyno("sps,torque\n10,5\n20;7,5\n30\t9\n40, 2\nbad\n");
        let expected = [("10", "5"), ("20", "7.5"), ("30", "9"), ("40", "2")];
        assert_eq!(rows.len(), 4);
        for (row, (s, t)) in rows.iter().zip(expected) {
            assert_eq!((row.0.as_str(), row.1.as_str()), (s, t));
        }
    }

    #[test]
    fn orbiting_stops_before_edge_over_the_top() {
        assert_eq!(orbit((0.0, 0.0), 0.0, -10_000.0).1, 1.45);
    }

    #[test]
    fn builds_round_trip() {
        let builds = vec![Build {
            name: "drag car".into(),
            inputs: (0..9).map(|n| n.to_string()).collect(),
            dyno: vec![("10".into(), "5".into()), (String::new(), String::new())],
        }];
        assert_eq!(parse(&serialize(&builds)), builds);
        assert!(parse("junk\n").is_empty());
        let mut newer = builds.clone();
        newer[0].inputs.extend((9..17).map(|n| n.to_string()));
        assert_eq!(parse(&serialize(&newer)), newer);
    }
}
