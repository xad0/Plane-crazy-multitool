//! Crank phase spacing.

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Layout {
    Inline,
    V,
    Boxer,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Crank {
    /// Number of distinct crank positions.
    pub positions: u32,
    /// Degrees between neighbouring positions.
    pub angle: f64,
}

impl Crank {
    pub fn phases(&self) -> impl Iterator<Item = f64> + '_ {
        (0..self.positions).map(|index| f64::from(index) * self.angle)
    }
}

pub fn calculate(layout: Layout, cylinders: u32) -> Option<Crank> {
    if cylinders == 0 {
        return None;
    }
    let positions = match layout {
        Layout::Inline => cylinders,
        Layout::V | Layout::Boxer => cylinders.div_ceil(2),
    };
    Some(Crank {
        positions,
        angle: 360.0 / f64::from(positions),
    })
}
