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

/// Gear sizes other than the standard 0.5, with their own formulas.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SmallSize {
    /// 0.3 gears.
    Small,
    /// 0.15 gears.
    Micro,
}

impl SmallSize {
    pub fn largest(self) -> u32 {
        match self {
            SmallSize::Small => 10,
            SmallSize::Micro => 20,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct SmallGear {
    pub teeth: u32,
    pub primary_angle: f64,
    pub reflected_angle: f64,
    pub compression: f64,
}

/// Returns `None` outside 3 teeth to the size's largest gear.
pub fn calculate_small(size: SmallSize, teeth: u32) -> Option<SmallGear> {
    (3..=size.largest()).contains(&teeth).then(|| SmallGear {
        teeth,
        primary_angle: 90.0 - 360.0 / f64::from(teeth),
        reflected_angle: 90.0 - 180.0 / f64::from(teeth),
        // Compression rises in equal steps and reaches 1 on the largest gear.
        compression: f64::from(teeth) / f64::from(size.largest()),
    })
}
