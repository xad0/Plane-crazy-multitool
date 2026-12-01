//! Dyno samples, peaks and shape-preserving curve interpolation.

pub const RPM_PER_SPS: f64 = 3.84;
/// Same constant as the terminal and web apps.
pub const BHP_DIVISOR: f64 = 52.52;

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Sample {
    pub sps: f64,
    pub torque: f64,
    pub rpm: f64,
    pub bhp: f64,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Mode {
    BhpRpm,
    TorqueSps,
}

impl Sample {
    /// `None` for negative SPS or non-finite numbers.
    pub fn new(sps: f64, torque: f64) -> Option<Self> {
        let rpm = sps * RPM_PER_SPS;
        let bhp = torque * rpm / BHP_DIVISOR;
        let finite = [sps, torque, rpm, bhp].iter().all(|n| n.is_finite());
        (finite && sps >= 0.0).then_some(Self {
            sps,
            torque,
            rpm,
            bhp,
        })
    }

    /// The (x, y) position of this sample in a graph mode.
    pub fn plot(&self, mode: Mode) -> (f64, f64) {
        match mode {
            Mode::BhpRpm => (self.rpm, self.bhp),
            Mode::TorqueSps => (self.sps, self.torque),
        }
    }
}

/// Valid `(sps, torque)` measurements, ordered by RPM. No origin is added.
pub fn samples(measurements: &[(f64, f64)]) -> Vec<Sample> {
    let mut samples: Vec<Sample> = measurements
        .iter()
        .filter_map(|&(sps, torque)| Sample::new(sps, torque))
        .collect();
    samples.sort_by(|a, b| a.rpm.total_cmp(&b.rpm));
    samples
}

/// The first sample with the highest value of `key`.
pub fn peak(samples: &[Sample], key: impl Fn(&Sample) -> f64) -> Option<Sample> {
    samples
        .iter()
        .copied()
        .reduce(|best, next| if key(&next) > key(&best) { next } else { best })
}

/// Graph points including the origin, as both other apps draw them.
pub fn graph_points(samples: &[Sample], mode: Mode) -> Vec<(f64, f64)> {
    std::iter::once((0.0, 0.0))
        .chain(samples.iter().map(|sample| sample.plot(mode)))
        .collect()
}

/// PCHIP slopes. `None` unless there are two or more strictly increasing x values.
pub fn pchip_slopes(points: &[(f64, f64)]) -> Option<Vec<f64>> {
    let n = points.len();
    if n < 2 {
        return None;
    }
    let h: Vec<f64> = points.windows(2).map(|w| w[1].0 - w[0].0).collect();
    if h.iter().any(|&width| width <= 0.0) {
        return None;
    }
    let delta: Vec<f64> = points
        .windows(2)
        .zip(&h)
        .map(|(w, &width)| (w[1].1 - w[0].1) / width)
        .collect();
    if n == 2 {
        return Some(vec![delta[0]; 2]);
    }

    let endpoint = |h0: f64, h1: f64, d0: f64, d1: f64| {
        let d = ((2.0 * h0 + h1) * d0 - h0 * d1) / (h0 + h1);
        if d == 0.0 || d0 == 0.0 || d * d0 < 0.0 {
            0.0
        } else if d0 * d1 < 0.0 && d.abs() > (3.0 * d0).abs() {
            3.0 * d0
        } else {
            d
        }
    };

    let mut slopes = vec![0.0; n];
    slopes[0] = endpoint(h[0], h[1], delta[0], delta[1]);
    for i in 1..n - 1 {
        let (d0, d1) = (delta[i - 1], delta[i]);
        if d0 == 0.0 || d1 == 0.0 || d0 * d1 <= 0.0 {
            continue;
        }
        let w1 = 2.0 * h[i] + h[i - 1];
        let w2 = h[i] + 2.0 * h[i - 1];
        slopes[i] = (w1 + w2) / (w1 / d0 + w2 / d1);
    }
    slopes[n - 1] = endpoint(h[n - 2], h[n - 3], delta[n - 2], delta[n - 3]);
    Some(slopes)
}

/// Samples the curve, `steps` per segment. Falls back to the input points when
/// interpolation is not possible (for example duplicate x values).
pub fn curve(points: &[(f64, f64)], steps: u32) -> Vec<(f64, f64)> {
    let Some(slopes) = pchip_slopes(points) else {
        return points.to_vec();
    };
    let steps = steps.max(1);
    let mut out = vec![points[0]];
    for (segment, m) in points.windows(2).zip(slopes.windows(2)) {
        let ((x1, y1), (x2, y2)) = (segment[0], segment[1]);
        let width = x2 - x1;
        for step in 1..=steps {
            let t = f64::from(step) / f64::from(steps);
            let (t2, t3) = (t * t, t * t * t);
            let y = (2.0 * t3 - 3.0 * t2 + 1.0) * y1
                + (t3 - 2.0 * t2 + t) * width * m[0]
                + (-2.0 * t3 + 3.0 * t2) * y2
                + (t3 - t2) * width * m[1];
            out.push((x1 + width * t, y.clamp(y1.min(y2), y1.max(y2))));
        }
    }
    out
}
