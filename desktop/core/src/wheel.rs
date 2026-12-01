//! Wheel lock angles and compressor values.

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Wheel {
    pub angle_lock: f64,
    /// Only even tire sizes have a center angle.
    pub center_angle: Option<f64>,
    pub offset: f64,
    pub compressors: u32,
    pub compressor_value: f64,
}

/// Sizes below 2 are rejected, matching the web app.
pub fn calculate(size: u32) -> Option<Wheel> {
    if size < 2 {
        return None;
    }
    let angle_lock = 360.0 / f64::from(size);
    let offset = 1.0 / (std::f64::consts::PI / f64::from(size)).tan();
    let compressors = (offset.floor() - 1.0).max(1.0) as u32;
    let value = (offset - f64::from(compressors) - 1.0).max(0.0);

    Some(Wheel {
        angle_lock,
        center_angle: size.is_multiple_of(2).then_some(angle_lock / 2.0),
        offset,
        compressors,
        compressor_value: (value * 1000.0).round() / 1000.0,
    })
}
