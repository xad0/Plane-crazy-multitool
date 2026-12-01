//! Piston length.

/// Lengths above this get a warning.
pub const LENGTH_LIMIT: f64 = 4.0;

/// Returns `None` for negative or non-finite input, or zero pistons.
pub fn length(crank_distance: f64, pistons: u32, value: f64) -> Option<f64> {
    let valid = |number: f64| number.is_finite() && number >= 0.0;
    if !valid(crank_distance) || !valid(value) || pistons == 0 {
        return None;
    }
    Some(value * crank_distance / f64::from(pistons)).filter(|length| length.is_finite())
}
