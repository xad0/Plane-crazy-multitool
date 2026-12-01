//! Gear angles, offset and compressor values.

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Gear {
    pub teeth: u32,
    pub full_angle: f64,
    pub half_angle: f64,
    pub offset: f64,
    pub compressors: u32,
    pub compressor_value: f64,
}

impl Gear {
    /// True when the last compressor would need a value above 1.
    pub fn needs_more_compressors(&self) -> bool {
        self.compressor_value > 1.0
    }
}

/// Returns `None` below 3 teeth. A missing or zero override means automatic.
pub fn calculate(teeth: u32, compressor_override: Option<u32>) -> Option<Gear> {
    if teeth < 3 {
        return None;
    }
    let full_angle = 360.0 / f64::from(teeth);
    let half_angle = full_angle / 2.0;
    let offset = half_angle.to_radians().cos() / full_angle.to_radians().sin() - 1.0;
    if !offset.is_finite() {
        return None;
    }
    let compressors = compressor_override
        .filter(|count| *count > 0)
        .unwrap_or_else(|| offset.ceil().max(1.0) as u32);

    Some(Gear {
        teeth,
        full_angle,
        half_angle,
        offset,
        compressors,
        compressor_value: offset - f64::from(compressors - 1),
    })
}

/// Rows for the reference table, inclusive, capped at `limit` rows.
pub fn reference(smallest: u32, largest: u32, limit: usize) -> Vec<Gear> {
    (smallest.max(3)..=largest)
        .take(limit)
        .filter_map(|teeth| calculate(teeth, None))
        .collect()
}
