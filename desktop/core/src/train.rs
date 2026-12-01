//! Gear trains and reverse lookups.

use crate::gear;

/// Radius from the centre to a tooth, in tooth spacings: the circumradius of a
/// regular polygon with side 1. The gear offset equals this minus one.
pub fn radius(teeth: u32) -> Option<f64> {
    (teeth >= 3).then(|| 0.5 / (std::f64::consts::PI / f64::from(teeth)).sin())
}

/// Overall reduction of meshing (driver, driven) stages. Above 1 means slower, more torque.
pub fn ratio(stages: &[(u32, u32)]) -> Option<f64> {
    if stages.is_empty() || stages.iter().any(|&(a, b)| a == 0 || b == 0) {
        return None;
    }
    Some(
        stages
            .iter()
            .map(|&(driver, driven)| f64::from(driven) / f64::from(driver))
            .product(),
    )
}

/// The tooth pairs closest to `target`, best first, preferring small gears.
pub fn suggest(target: f64, smallest: u32, largest: u32, limit: usize) -> Vec<(u32, u32, f64)> {
    if !target.is_finite() || target <= 0.0 {
        return Vec::new();
    }
    let range = smallest.max(3)..=largest.min(200);
    let mut pairs: Vec<(u32, u32, f64)> = range
        .clone()
        .flat_map(|driver| {
            range
                .clone()
                .map(move |driven| (driver, driven, f64::from(driven) / f64::from(driver)))
        })
        .collect();
    pairs.sort_by(|a, b| {
        let error = |p: &(u32, u32, f64)| ((p.2 - target).abs() * 1e9).round();
        error(a)
            .total_cmp(&error(b))
            .then((a.0 + a.1).cmp(&(b.0 + b.1)))
    });
    pairs.truncate(limit);
    pairs
}

/// The driven gears closest to `target` for one driver, best first.
pub fn driven_for(
    driver: u32,
    target: f64,
    smallest: u32,
    largest: u32,
    limit: usize,
) -> Vec<(u32, u32, f64)> {
    if driver == 0 || !target.is_finite() || target <= 0.0 {
        return Vec::new();
    }
    let mut pairs: Vec<(u32, u32, f64)> = (smallest.max(3)..=largest.min(200))
        .map(|driven| (driver, driven, f64::from(driven) / f64::from(driver)))
        .collect();
    pairs.sort_by(|a, b| (a.2 - target).abs().total_cmp(&(b.2 - target).abs()));
    pairs.truncate(limit);
    pairs
}

/// The tooth count (3 to 500) whose offset is closest to `offset`.
pub fn teeth_for_offset(offset: f64) -> Option<gear::Gear> {
    if !offset.is_finite() {
        return None;
    }
    (3..=500)
        .filter_map(|teeth| gear::calculate(teeth, None))
        .min_by(|a, b| {
            (a.offset - offset)
                .abs()
                .total_cmp(&(b.offset - offset).abs())
        })
}
