//! A very small flat-shaded 3D renderer for the tool pictures. No UI dependency.
//!
//! Solids are built from extruded polygons with bevelled edges, turned by the
//! camera, lit per corner and drawn into pixels with a depth buffer.

use std::f64::consts::{FRAC_PI_2, FRAC_PI_4, PI, TAU};

type Point = [f64; 3];

fn add(a: Point, b: Point) -> Point {
    [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
}
fn sub(a: Point, b: Point) -> Point {
    [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
}
fn mul(a: Point, k: f64) -> Point {
    [a[0] * k, a[1] * k, a[2] * k]
}
fn dot(a: Point, b: Point) -> f64 {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}
fn cross(a: Point, b: Point) -> Point {
    [
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0],
    ]
}
fn unit(a: Point) -> Point {
    let length = dot(a, a).sqrt();
    if length > 0.0 {
        mul(a, 1.0 / length)
    } else {
        a
    }
}

/// Which colour of the theme a face takes.
#[derive(Debug, Clone, Copy, PartialEq)]
pub enum Paint {
    Tint,
    Accent,
    Light,
    Metal,
    Stone,
    Wood,
    /// See-through, for cylinder walls.
    Glass,
}

/// A flat triangle, already turned to the camera.
struct Triangle {
    points: [Point; 3],
    paint: Paint,
    /// Brightness at each corner, 0 to about 1.2.
    light: [f64; 3],
    /// White highlight at each corner, 0 to 1.
    shine: [f64; 3],
}

/// Pixels with premultiplied alpha, four bytes each.
pub struct Raster {
    pub width: u32,
    pub height: u32,
    pub pixels: Vec<u8>,
}

#[derive(Debug, Clone, Copy)]
pub struct Camera {
    pub yaw: f64,
    pub pitch: f64,
}

impl Camera {
    /// x right, y up, z towards the viewer.
    fn turn(&self, [x, y, z]: Point) -> Point {
        let (sin, cos) = self.yaw.sin_cos();
        let (x, z) = (x * cos + z * sin, z * cos - x * sin);
        let (sin, cos) = self.pitch.sin_cos();
        [x, y * cos - z * sin, y * sin + z * cos]
    }
}

/// Collects solids, then draws them into a `width` by `height` picture.
pub struct Scene {
    camera: Camera,
    triangles: Vec<Triangle>,
    /// Points that must stay in view. Fixed per picture so it does not wobble.
    frame: Vec<Point>,
}

impl Scene {
    fn new(camera: Camera) -> Self {
        Self {
            camera,
            triangles: Vec::new(),
            frame: Vec::new(),
        }
    }

    fn frame_box(&mut self, low: Point, high: Point) {
        for x in [low[0], high[0]] {
            for y in [low[1], high[1]] {
                for z in [low[2], high[2]] {
                    self.frame.push(self.camera.turn([x, y, z]));
                }
            }
        }
    }

    /// Brightness and highlight of a surface whose turned normal is `normal`.
    fn lit(normal: Point, paint: Paint) -> (f64, f64) {
        let key = unit([-0.45, 0.65, 0.62]);
        let fill = unit([0.7, -0.2, 0.5]);
        let diffuse = dot(normal, key).max(0.0);
        let light = 0.4 + 0.62 * diffuse + 0.14 * dot(normal, fill).max(0.0);
        // Half way between the light and the viewer.
        let half = unit(add(key, [0.0, 0.0, 1.0]));
        let strength = match paint {
            Paint::Metal | Paint::Light => 0.35,
            Paint::Stone | Paint::Wood => 0.06,
            Paint::Glass => 0.0,
            Paint::Tint | Paint::Accent => 0.2,
        };
        (light, strength * dot(normal, half).max(0.0).powi(24))
    }

    /// A flat or rounded polygon, cut into triangles around its middle. It must
    /// be visible from that middle, which all the shapes here are. `normal`
    /// decides whether it faces the viewer; `normals` light each corner.
    fn polygon(&mut self, corners: &[Point], normal: Point, normals: &[Point], paint: Paint) {
        // Turned away, unless it is see-through.
        if unit(self.camera.turn(normal))[2] <= 0.0 && paint != Paint::Glass {
            return;
        }
        let n = corners.len();
        let mut turned: Vec<(Point, (f64, f64))> = corners
            .iter()
            .enumerate()
            .map(|(i, &p)| {
                let corner = normals.get(i).copied().unwrap_or(normal);
                let lit = Self::lit(unit(self.camera.turn(corner)), paint);
                (self.camera.turn(p), lit)
            })
            .collect();
        if n > 4 {
            let sum = turned.iter().fold(([0.0; 3], 0.0, 0.0), |sum, &(p, lit)| {
                (add(sum.0, p), sum.1 + lit.0, sum.2 + lit.1)
            });
            let share = 1.0 / n as f64;
            let middle = (mul(sum.0, share), (sum.1 * share, sum.2 * share));
            turned.push(middle);
        }
        let mut push = |a: usize, b: usize, c: usize| {
            let three = [turned[a], turned[b], turned[c]];
            self.triangles.push(Triangle {
                points: three.map(|v| v.0),
                paint,
                light: three.map(|v| v.1.0),
                shine: three.map(|v| v.1.1),
            });
        };
        if n > 4 {
            for i in 0..n {
                push(n, i, (i + 1) % n);
            }
        } else {
            for i in 1..n.saturating_sub(1) {
                push(0, i, i + 1);
            }
        }
    }

    /// A prism: `outline` goes anticlockwise round the base, `up` leads to the top.
    /// `bevel` cuts the edges of both ends; `round` smooths the sides.
    fn solid(&mut self, outline: &[Point], up: Point, paint: Paint, bevel: f64, round: bool) {
        let n = outline.len();
        if n < 3 {
            return;
        }
        let height = dot(up, up).sqrt();
        let axis = unit(up);
        let bevel = bevel.min(height * 0.3).max(0.0);
        // Outward direction of the side after each corner.
        let out: Vec<Point> = (0..n)
            .map(|i| unit(cross(sub(outline[(i + 1) % n], outline[i]), axis)))
            .collect();
        // Outward direction at each corner.
        let corner: Vec<Point> = (0..n)
            .map(|i| unit(add(out[(i + n - 1) % n], out[i])))
            .collect();
        let inset: Vec<Point> = (0..n)
            .map(|i| {
                let (before, after) = (out[(i + n - 1) % n], out[i]);
                let spread = (1.0 + dot(before, after)).max(0.5);
                sub(outline[i], mul(add(before, after), bevel / spread))
            })
            .collect();
        let low: Vec<Point> = outline.iter().map(|&p| add(p, mul(axis, bevel))).collect();
        let high: Vec<Point> = outline
            .iter()
            .map(|&p| add(p, sub(up, mul(axis, bevel))))
            .collect();
        let top: Vec<Point> = inset.iter().map(|&p| add(p, up)).collect();
        for i in 0..n {
            let j = (i + 1) % n;
            let normals = if round {
                [corner[i], corner[j], corner[j], corner[i]]
            } else {
                [out[i]; 4]
            };
            self.polygon(&[low[i], low[j], high[j], high[i]], out[i], &normals, paint);
            if bevel > 0.0 {
                let (a, b) = if round {
                    (corner[i], corner[j])
                } else {
                    (out[i], out[i])
                };
                for (ring, edge, end) in [(&top, &high, axis), (&inset, &low, mul(axis, -1.0))] {
                    let slope = unit(add(out[i], end));
                    let normals = [
                        unit(add(a, end)),
                        unit(add(b, end)),
                        unit(add(b, end)),
                        unit(add(a, end)),
                    ];
                    self.polygon(
                        &[edge[i], edge[j], ring[j], ring[i]],
                        slope,
                        &normals,
                        paint,
                    );
                }
            }
        }
        self.polygon(&top, axis, &[], paint);
        let base: Vec<Point> = inset.iter().rev().copied().collect();
        self.polygon(&base, mul(axis, -1.0), &[], paint);
    }

    /// A box around `centre` with half sizes along three axes.
    fn block(&mut self, centre: Point, a: Point, b: Point, c: Point, paint: Paint) {
        let base = sub(centre, c);
        let outline = [
            sub(sub(base, a), b),
            sub(add(base, a), b),
            add(add(base, a), b),
            add(sub(base, a), b),
        ];
        let thin = [a, b, c]
            .map(|half| dot(half, half).sqrt())
            .into_iter()
            .fold(f64::MAX, f64::min);
        self.solid(&outline, mul(c, 2.0), paint, thin * 0.3, false);
    }

    /// A round disc or drum facing along z, its back at `centre`.
    fn disc(&mut self, centre: Point, radius: f64, depth: f64, paint: Paint) {
        let sides = (radius * 24.0).clamp(24.0, 64.0) as u32;
        self.solid(
            &circle(centre, radius, sides, 0.0),
            [0.0, 0.0, depth],
            paint,
            (radius * 0.12).min(0.07),
            true,
        );
    }

    fn cube(&mut self, centre: Point, half: Point, paint: Paint) {
        self.block(
            centre,
            [half[0], 0.0, 0.0],
            [0.0, half[1], 0.0],
            [0.0, 0.0, half[2]],
            paint,
        );
    }

    /// A round bar from `from` to `to`.
    fn rod(&mut self, from: Point, to: Point, radius: f64, paint: Paint) {
        let along = sub(to, from);
        let side = if along[0].abs() < 0.9 * dot(along, along).sqrt() {
            [1.0, 0.0, 0.0]
        } else {
            [0.0, 1.0, 0.0]
        };
        let a = unit(cross(along, side));
        let b = unit(cross(along, a));
        let outline: Vec<Point> = (0..24)
            .map(|i| {
                let (sin, cos) = (TAU * f64::from(i) / 24.0).sin_cos();
                add(from, add(mul(a, radius * cos), mul(b, radius * sin)))
            })
            .collect();
        self.solid(&outline, along, paint, (radius * 0.2).min(0.08), true);
    }

    /// Draws the scene. `colour` gives each paint its red, green and blue.
    /// Edges are smoothed by drawing larger and averaging, unless the picture is huge.
    pub fn render(
        &self,
        width: f64,
        height: f64,
        colour: impl Fn(Paint) -> [u8; 3] + Sync,
    ) -> Raster {
        let (width, height) = (
            width.clamp(0.0, 4096.0) as u32,
            height.clamp(0.0, 4096.0) as u32,
        );
        let empty = Raster {
            width: 0,
            height: 0,
            pixels: Vec::new(),
        };
        if width < 2 || height < 2 || self.frame.is_empty() || self.triangles.is_empty() {
            return empty;
        }
        let range = |axis: usize| {
            self.frame
                .iter()
                .fold((f64::MAX, f64::MIN), |(low, high), p| {
                    (low.min(p[axis]), high.max(p[axis]))
                })
        };
        let ((left, right), (bottom, top)) = (range(0), range(1));
        let smooth: u32 = if u64::from(width) * u64::from(height) <= 1_200_000 {
            2
        } else {
            1
        };
        let (w, h) = ((width * smooth) as usize, (height * smooth) as usize);
        let scale = (w as f64 * 0.94 / (right - left).max(1e-6))
            .min(h as f64 * 0.94 / (top - bottom).max(1e-6));
        let (mid_x, mid_y) = ((left + right) / 2.0, (bottom + top) / 2.0);
        let on_screen = |p: Point| {
            [
                w as f64 / 2.0 + (p[0] - mid_x) * scale,
                h as f64 / 2.0 - (p[1] - mid_y) * scale,
                p[2],
            ]
        };

        // Worked out once, then shared by every strip of rows that needs it.
        // See-through faces go last and do not hide each other.
        let mut faces = Vec::with_capacity(self.triangles.len());
        for glass in [false, true] {
            for triangle in self
                .triangles
                .iter()
                .filter(|t| (t.paint == Paint::Glass) == glass)
            {
                let [a, b, c] = triangle.points.map(on_screen);
                let area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
                let first = (a[1].min(b[1]).min(c[1]) - 0.5).ceil().max(0.0);
                let last = (a[1].max(b[1]).max(c[1]) - 0.5).floor().min(h as f64 - 1.0);
                if area.abs() < 1e-9 || first > last {
                    continue;
                }
                // Depth, light and highlight each vary as a plane over the screen.
                let slopes = |v: [f64; 3]| {
                    (
                        ((v[1] - v[0]) * (c[1] - a[1]) - (v[2] - v[0]) * (b[1] - a[1])) / area,
                        ((v[2] - v[0]) * (b[0] - a[0]) - (v[1] - v[0]) * (c[0] - a[0])) / area,
                    )
                };
                faces.push(Face {
                    corners: [a, b, c],
                    rows: (first as usize, last as usize),
                    depth: slopes([a[2], b[2], c[2]]),
                    light: (triangle.light[0], slopes(triangle.light)),
                    shine: (triangle.shine[0], slopes(triangle.shine)),
                    base: colour(triangle.paint).map(f32::from),
                    glass,
                });
            }
        }

        // The finished picture is cut into strips of rows, drawn side by side.
        let threads = std::thread::available_parallelism().map_or(1, |n| n.get().min(6));
        let (width_out, height_out) = (width as usize, height as usize);
        let rows_out = if w * h < 200_000 || threads == 1 {
            height_out
        } else {
            height_out.div_ceil(threads * 4)
        };
        let smooth = smooth as usize;
        let mut out = vec![0u8; width_out * height_out * 4];
        let strips = out.chunks_mut(rows_out * width_out * 4).enumerate();
        let draw = |(strip, out): (usize, &mut [u8])| {
            let top_row = strip * rows_out * smooth;
            let count = out.len() / 4 * smooth * smooth;
            // Kept from the last strip: asking the system for new memory every
            // time costs more than clearing what is already there.
            let (mut pixels, mut depth) = BUFFERS.take();
            pixels.clear();
            pixels.resize(count, [0u8; 4]);
            // Larger is nearer.
            depth.clear();
            depth.resize(count, f32::MIN);
            fill(&faces, top_row, w, &mut pixels, &mut depth);
            if smooth == 1 {
                out.copy_from_slice(pixels.as_flattened());
            } else {
                halve(&pixels, w, out);
            }
            BUFFERS.set((pixels, depth));
        };
        if rows_out >= height_out {
            strips.for_each(draw);
        } else {
            let queue = std::sync::Mutex::new(strips);
            let work = || {
                loop {
                    let next = queue.lock().ok().and_then(|mut queue| queue.next());
                    let Some(strip) = next else {
                        break;
                    };
                    draw(strip);
                }
            };
            std::thread::scope(|scope| {
                // This thread draws too, and keeps its buffers for next time.
                for _ in 1..threads {
                    scope.spawn(work);
                }
                work();
            });
        }
        Raster {
            width,
            height,
            pixels: out,
        }
    }
}

/// A triangle as it lands on the screen.
struct Face {
    corners: [Point; 3],
    /// The first and last pixel rows it touches.
    rows: (usize, usize),
    /// How depth grows to the right and downwards.
    depth: (f64, f64),
    /// The value at the first corner, then how it grows.
    light: (f64, (f64, f64)),
    shine: (f64, (f64, f64)),
    base: [f32; 3],
    glass: bool,
}

/// Fills the faces into the rows that start at `top_row`.
fn fill(faces: &[Face], top_row: usize, w: usize, pixels: &mut [[u8; 4]], depth: &mut [f32]) {
    let bottom_row = top_row + pixels.len() / w - 1;
    for face in faces {
        let (first, last) = (face.rows.0.max(top_row), face.rows.1.min(bottom_row));
        if first > last {
            continue;
        }
        let [a, b, c] = face.corners;
        let (dzdx, dzdy) = face.depth;
        let (light0, (dldx, dldy)) = face.light;
        let (shine0, (dsdx, dsdy)) = face.shine;
        let shade = |light: f32, shine: f32| {
            let light = light.clamp(0.0, 1.4);
            let shine = shine.clamp(0.0, 1.0) * 255.0;
            let [r, g, b] = face.base.map(|c| (c * light + shine).min(255.0) as u8);
            [r, g, b, 255]
        };
        // Flat faces, which are most of a gear, are one colour.
        let flat = (dldx == 0.0 && dldy == 0.0 && dsdx == 0.0 && dsdy == 0.0)
            .then(|| shade(light0 as f32, shine0 as f32));
        for row in first..=last {
            let y = row as f64 + 0.5;
            let (mut from, mut to) = (f64::MAX, f64::MIN);
            for (p, q) in [(a, b), (b, c), (c, a)] {
                if (p[1] - y) * (q[1] - y) <= 0.0 && p[1] != q[1] {
                    let x = p[0] + (y - p[1]) / (q[1] - p[1]) * (q[0] - p[0]);
                    (from, to) = (from.min(x), to.max(x));
                }
            }
            let start = (from - 0.5 - 1e-6).ceil().max(0.0) as usize;
            let end = (to - 0.5 + 1e-6).floor();
            if from > to || end < 0.0 {
                continue;
            }
            let end = (end as usize + 1).min(w);
            if start >= end {
                continue;
            }
            let line = (row - top_row) * w;
            let depths = &mut depth[line + start..line + end];
            let span = &mut pixels[line + start..line + end];
            // Where each value starts on this row; it then grows evenly.
            let (dx, dy) = (start as f64 + 0.5 - a[0], y - a[1]);
            let z = (a[2] + dzdx * dx + dzdy * dy) as f32;
            let light = (light0 + dldx * dx + dldy * dy) as f32;
            let shine = (shine0 + dsdx * dx + dsdy * dy) as f32;
            let (dz, dl, ds) = (dzdx as f32, dldx as f32, dsdx as f32);
            let mut step = 0.0f32;
            for (nearest, pixel) in depths.iter_mut().zip(span) {
                let here = z + dz * step;
                if here > *nearest {
                    let colour = match flat {
                        Some(colour) => colour,
                        None => shade(light + dl * step, shine + ds * step),
                    };
                    if face.glass {
                        const ALPHA: u32 = 26;
                        let under = *pixel;
                        *pixel = std::array::from_fn(|i| {
                            ((u32::from(colour[i]) * ALPHA + u32::from(under[i]) * (255 - ALPHA))
                                / 255) as u8
                        });
                    } else {
                        *nearest = here;
                        *pixel = colour;
                    }
                }
                step += 1.0;
            }
        }
    }
}

type Buffers = (Vec<[u8; 4]>, Vec<f32>);

thread_local! {
    static BUFFERS: std::cell::Cell<Buffers> = const { std::cell::Cell::new((Vec::new(), Vec::new())) };
}

/// Averages each 2 by 2 block, two channels at a time.
fn halve(pixels: &[[u8; 4]], width: usize, out: &mut [u8]) {
    const EVEN: u32 = 0x00ff_00ff;
    let mut out = out.as_chunks_mut::<4>().0.iter_mut();
    for pair in pixels.chunks_exact(width * 2) {
        let (top, bottom) = pair.split_at(width);
        for (a, b) in top.as_chunks::<2>().0.iter().zip(bottom.as_chunks::<2>().0) {
            let block = [a[0], a[1], b[0], b[1]].map(u32::from_ne_bytes);
            // Most of a picture is empty or one flat colour.
            let Some(out) = out.next() else {
                return;
            };
            if block[0] == block[1] && block[0] == block[2] && block[0] == block[3] {
                *out = a[0];
                continue;
            }
            let (mut even, mut odd) = (0, 0);
            for pixel in block {
                even += pixel & EVEN;
                odd += (pixel >> 8) & EVEN;
            }
            let mixed = ((even >> 2) & EVEN) | (((odd >> 2) & EVEN) << 8);
            *out = mixed.to_ne_bytes();
        }
    }
}

/// Points on a circle in the x/y plane.
fn circle(centre: Point, radius: f64, sides: u32, turn: f64) -> Vec<Point> {
    (0..sides)
        .map(|i| {
            let (sin, cos) = (turn + TAU * f64::from(i) / f64::from(sides)).sin_cos();
            add(centre, [radius * cos, radius * sin, 0.0])
        })
        .collect()
}

/// Large tooth counts are drawn with this many teeth to stay light.
const MOST_TEETH: u32 = 96;
/// Gear radius per tooth.
const MODULE: f64 = 0.5;

fn gear(scene: &mut Scene, centre: Point, teeth: u32, turn: f64, paint: Paint) {
    let shown = teeth.clamp(3, MOST_TEETH);
    let radius = f64::from(teeth) * MODULE / 2.0;
    let pitch = TAU / f64::from(shown);
    let tooth = (radius * pitch * 0.29).min(radius * 0.18);
    let outline: Vec<Point> = (0..shown)
        .flat_map(|i| {
            // Root, two tips, root: tooth 0 points along `turn`. Narrow enough
            // that meshing teeth never overlap.
            [(-0.29, -1.0), (-0.13, 1.0), (0.13, 1.0), (0.29, -1.0)].map(|(at, height)| {
                let (sin, cos) = (turn + (f64::from(i) + at) * pitch).sin_cos();
                let reach = radius + height * tooth;
                add(centre, [reach * cos, reach * sin, -0.6])
            })
        })
        .collect();
    scene.solid(&outline, [0.0, 0.0, 1.2], paint, tooth * 0.22, false);
    // A raised web with holes, a hub, a shaft end and one marked hole.
    let front = add(centre, [0.0, 0.0, 0.6]);
    scene.disc(front, radius * 0.68, 0.22, paint);
    let web = add(front, [0.0, 0.0, 0.2]);
    let holes = if radius < 2.5 { 3 } else { 5 };
    for i in 0..holes {
        let (sin, cos) = (turn + TAU * f64::from(i) / f64::from(holes)).sin_cos();
        let at = add(web, [radius * 0.45 * cos, radius * 0.45 * sin, 0.0]);
        let paint = if i == 0 { Paint::Accent } else { Paint::Metal };
        scene.disc(at, radius * 0.12, 0.08, paint);
    }
    scene.disc(web, radius * 0.24, 0.55, Paint::Metal);
    scene.disc(add(web, [0.0, 0.0, 0.55]), radius * 0.11, 0.2, Paint::Light);
}

/// Where the next gear of a chain sits and how it is turned, so the teeth mesh.
/// `angle` points from the first gear to the second.
fn mate(from: Point, a: u32, turn: f64, b: u32, angle: f64) -> (Point, f64) {
    let (a_shown, b_shown) = (a.clamp(3, MOST_TEETH), b.clamp(3, MOST_TEETH));
    let distance = f64::from(a + b) * MODULE / 2.0;
    let (sin, cos) = angle.sin_cos();
    let centre = add(from, [distance * cos, distance * sin, 0.0]);
    // How far past a tooth the contact point is, as a share of the tooth spacing.
    let passed = (angle - turn) * f64::from(a_shown) / TAU;
    let other = angle + PI - (0.5 - passed) * TAU / f64::from(b_shown);
    (centre, other)
}

fn frame_gear(scene: &mut Scene, centre: Point, teeth: u32) {
    let reach = f64::from(teeth) * MODULE / 2.0 * 1.2;
    scene.frame_box(
        sub(centre, [reach, reach, 0.6]),
        add(centre, [reach, reach, 1.5]),
    );
}

/// Gears meshing in one line, each pair touching. `turn` is the first gear's angle.
fn line_of_gears(scene: &mut Scene, teeth: &[u32], turn: f64, paints: &[Paint]) {
    let (mut centre, mut angle) = ([0.0; 3], turn);
    for (i, &count) in teeth.iter().enumerate() {
        if i > 0 {
            (centre, angle) = mate(centre, teeth[i - 1], angle, count, 0.0);
        }
        frame_gear(scene, centre, count);
        gear(scene, centre, count, angle, paints[i % paints.len()]);
    }
}

/// One or two stages; the second driver shares the first driven gear's shaft.
pub fn train(camera: Camera, first: (u32, u32), second: Option<(u32, u32)>, turn: f64) -> Scene {
    let mut scene = Scene::new(camera);
    let valid = |n: u32| (1..=400).contains(&n);
    if valid(first.0) && valid(first.1) {
        // The input turns at a steady speed whatever its size.
        let (centre, angle) = mate([0.0; 3], first.0, turn, first.1, 0.0);
        frame_gear(&mut scene, [0.0; 3], first.0);
        frame_gear(&mut scene, centre, first.1);
        gear(&mut scene, [0.0; 3], first.0, turn, Paint::Tint);
        gear(&mut scene, centre, first.1, angle, Paint::Light);
        if let Some((c, d)) = second.filter(|&(c, d)| valid(c) && valid(d)) {
            let shaft = add(centre, [0.0, 0.0, 2.2]);
            // Turns with the gear behind it.
            let carried = angle;
            let (last, last_angle) = mate(shaft, c, carried, d, -FRAC_PI_4);
            scene.rod(centre, shaft, 0.5, Paint::Metal);
            frame_gear(&mut scene, shaft, c);
            frame_gear(&mut scene, last, d);
            gear(&mut scene, shaft, c, carried, Paint::Metal);
            gear(&mut scene, last, d, last_angle, Paint::Tint);
        }
    }
    scene
}

/// Driver, middle and driven in one line.
pub fn three_gears(camera: Camera, teeth: [u32; 3], turn: f64) -> Scene {
    let mut scene = Scene::new(camera);
    if teeth.iter().all(|n| (1..=400).contains(n)) {
        line_of_gears(
            &mut scene,
            &teeth,
            turn,
            &[Paint::Tint, Paint::Metal, Paint::Light],
        );
    }
    scene
}

/// A tyre of `size` modules: two flat plates per module around the ring.
pub fn wheel(camera: Camera, size: u32, turn: f64) -> Scene {
    let mut scene = Scene::new(camera);
    if size >= 2 {
        let plates = size.min(60) * 2;
        let radius = 5.0;
        let step = TAU / f64::from(plates);
        let half = radius * (step / 2.0).tan() * 0.94;
        scene.frame_box([-5.6, -5.6, -1.6], [5.6, 5.6, 1.6]);
        for i in 0..plates {
            let (sin, cos) = (turn + f64::from(i) * step).sin_cos();
            let out = [cos, sin, 0.0];
            let paint = match i {
                0 => Paint::Accent,
                _ if i % 2 == 0 => Paint::Tint,
                _ => Paint::Light,
            };
            scene.block(
                mul(out, radius),
                mul(out, 0.18),
                mul([-sin, cos, 0.0], half),
                [0.0, 0.0, 1.4],
                paint,
            );
        }
        for i in 0..size.min(12) {
            let (sin, cos) = (turn + TAU * f64::from(i) / f64::from(size.min(12))).sin_cos();
            scene.rod(
                [0.0; 3],
                [cos * (radius - 0.2), sin * (radius - 0.2), 0.0],
                0.18,
                Paint::Metal,
            );
        }
        scene.disc([0.0, 0.0, -0.7], 1.1, 1.4, Paint::Metal);
        scene.disc([0.0, 0.0, 0.7], 0.55, 0.3, Paint::Tint);
        for i in 0..5 {
            let (sin, cos) = (turn + TAU * f64::from(i) / 5.0).sin_cos();
            scene.disc([0.82 * cos, 0.82 * sin, 0.7], 0.13, 0.14, Paint::Light);
        }
    }
    scene
}

pub const MOST_PISTONS: u32 = 8;

/// Where the moving parts of the piston picture are, in block widths.
#[derive(Debug, PartialEq)]
pub struct Linkage {
    /// How far each piston is pushed out right now.
    pub extension: f64,
    /// The end of the piston chain, where the connecting rod starts.
    pub wrist: f64,
    pub pin: (f64, f64),
    pub axle: f64,
    pub radius: f64,
    pub rod: f64,
}

const BODY: f64 = 1.0;
const HEAD: f64 = 0.25;

/// A true slider and crank. All pistons together travel `distance * value`, the
/// crank's diameter, so each one pushes the calculator's piston length.
pub fn linkage(count: u32, distance: f64, value: f64, turn: f64) -> Linkage {
    let count = count.clamp(1, MOST_PISTONS);
    let stroke = (distance * value).clamp(0.0, 24.0);
    let radius = stroke / 2.0;
    // Long enough that the chain can never reach the wheel.
    let rod = 2.5 * radius + 1.5;
    let rest = f64::from(count) * (BODY + HEAD);
    let axle = rest + radius + rod;
    let (sin, cos) = turn.sin_cos();
    let pin = (axle + radius * cos, radius * sin);
    let wrist = pin.0 - (rod * rod - pin.1 * pin.1).sqrt();
    Linkage {
        extension: (wrist - rest).max(0.0) / f64::from(count),
        wrist,
        pin,
        axle,
        radius,
        rod,
    }
}

/// Block pistons in one line, push faces towards each other in pairs, driving a crank.
pub fn pistons(camera: Camera, count: u32, distance: f64, value: f64, turn: f64) -> Scene {
    let mut scene = Scene::new(camera);
    let count = count.min(MOST_PISTONS);
    if count == 0 || !(distance >= 0.0 && value >= 0.0) {
        return scene;
    }
    let link = linkage(count, distance, value, turn);
    let wheel = link.radius + 0.3;
    let tall = wheel.max(0.6);
    scene.frame_box([0.0, -tall, -0.9], [link.axle + wheel, tall, 0.5]);
    let mut x = 0.0;
    for i in 0..count {
        // Even pistons push to the right, odd ones back to the left.
        let forward = i % 2 == 0;
        let (body, arm, head) = if forward {
            (x, x + BODY, x + BODY + link.extension)
        } else {
            (x + HEAD + link.extension, x + HEAD, x)
        };
        scene.cube(
            [body + BODY / 2.0, 0.0, 0.0],
            [BODY / 2.0, 0.5, 0.5],
            Paint::Stone,
        );
        // Iron bands round the body.
        for at in [0.12, BODY - 0.12] {
            scene.cube([body + at, 0.0, 0.0], [0.07, 0.53, 0.53], Paint::Metal);
        }
        if link.extension > 0.005 {
            scene.cube(
                [arm + link.extension / 2.0, 0.0, 0.0],
                [link.extension / 2.0, 0.14, 0.14],
                Paint::Metal,
            );
        }
        let paint = if forward { Paint::Wood } else { Paint::Accent };
        scene.cube([head + HEAD / 2.0, 0.0, 0.0], [HEAD / 2.0, 0.5, 0.5], paint);
        x += BODY + HEAD + link.extension;
    }
    // The wheel sits wholly behind the plane the rod moves in.
    let centre = [link.axle, 0.0, -0.6];
    scene.disc(centre, wheel, 0.2, Paint::Tint);
    scene.disc(
        add(centre, [0.0, 0.0, 0.2]),
        wheel * 0.78,
        0.06,
        Paint::Metal,
    );
    for i in 0..5 {
        let (sin, cos) = (turn + TAU * f64::from(i) / 5.0).sin_cos();
        let at = add(centre, [wheel * 0.5 * cos, wheel * 0.5 * sin, 0.26]);
        scene.disc(at, wheel * 0.12, 0.07, Paint::Tint);
    }
    scene.rod(
        [link.axle, 0.0, -0.9],
        [link.axle, 0.0, -0.2],
        0.18,
        Paint::Metal,
    );
    let pin = [link.pin.0, link.pin.1, 0.0];
    scene.rod(
        [pin[0], pin[1], -0.3],
        [pin[0], pin[1], 0.2],
        0.14,
        Paint::Accent,
    );
    scene.rod([link.wrist, 0.0, 0.0], pin, 0.11, Paint::Light);
    // Eyes at both ends of the rod.
    for end in [[link.wrist, 0.0, 0.0], pin] {
        scene.disc(add(end, [0.0, 0.0, -0.13]), 0.22, 0.26, Paint::Light);
        scene.disc(add(end, [0.0, 0.0, 0.13]), 0.09, 0.08, Paint::Metal);
    }
    scene
}

/// The gear tool's drawing: one short round peg per tooth, tooth 0 on top and
/// marked, counting clockwise. The scale does not change while it is turned.
pub fn tooth_ring(camera: Camera, teeth: u32) -> Scene {
    let mut scene = Scene::new(camera);
    if !(3..=200).contains(&teeth) {
        return scene;
    }
    let size = (PI * 380.0 / f64::from(teeth) * 0.4).min(22.0);
    // Not turned by the camera, so the picture keeps its size.
    scene.frame = vec![[-440.0, -440.0, 0.0], [440.0, 440.0, 0.0]];
    for i in 0..teeth {
        let at = FRAC_PI_2 - TAU * f64::from(i) / f64::from(teeth);
        let centre = [380.0 * at.cos(), 380.0 * at.sin(), -size * 1.5];
        let paint = if i == 0 { Paint::Accent } else { Paint::Light };
        scene.solid(
            &circle(centre, size, 32, 0.0),
            [0.0, 0.0, size * 3.0],
            paint,
            size * 0.18,
            true,
        );
    }
    // Face on, a peg shows its colour at full strength: white stays white.
    for triangle in &mut scene.triangles {
        triangle.light = triangle.light.map(|light| light * 1.2);
    }
    scene
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub enum EngineLayout {
    Inline,
    V,
    Boxer,
}

pub const MOST_CYLINDERS: u32 = 16;

/// An engine with its crankshaft along x. V and boxer engines share a crank
/// position between the two cylinders of a pair, as the calculator does.
pub fn engine(camera: Camera, layout: EngineLayout, cylinders: u32, turn: f64) -> Scene {
    let mut scene = Scene::new(camera);
    let cylinders = cylinders.min(MOST_CYLINDERS);
    if cylinders == 0 {
        return scene;
    }
    let paired = layout != EngineLayout::Inline;
    let positions = if paired {
        cylinders.div_ceil(2)
    } else {
        cylinders
    };
    // Bank angle from straight up, towards the viewer.
    let banks: &[f64] = match layout {
        EngineLayout::Inline => &[0.0],
        EngineLayout::V => &[FRAC_PI_4, -FRAC_PI_4],
        EngineLayout::Boxer => &[FRAC_PI_2, -FRAC_PI_2],
    };
    let (throw, link, spacing) = (0.7, 2.2, 1.7);
    let length = f64::from(positions) * spacing;
    let x_of = |position: u32| (f64::from(position) + 0.5) * spacing - length / 2.0;
    let reach = throw + link + 1.0;
    let (low_y, high_y, wide) = match layout {
        EngineLayout::Inline => (-1.2, reach, 1.2),
        EngineLayout::V => (-1.2, reach * 0.8, reach * 0.8),
        EngineLayout::Boxer => (-1.2, 1.2, reach),
    };
    scene.frame_box(
        [-length / 2.0 - 0.8, low_y, -wide],
        [length / 2.0 + 0.8, high_y, wide],
    );

    for position in 0..positions {
        let angle = turn + TAU * f64::from(position) / f64::from(positions);
        let x = x_of(position);
        // Crank pin in the y/z plane, measured from straight up.
        let pin = [x, throw * angle.cos(), throw * angle.sin()];
        scene.rod(
            [x - 0.35, 0.0, 0.0],
            [x - 0.35, pin[1], pin[2]],
            0.2,
            Paint::Metal,
        );
        scene.rod(
            [x + 0.35, 0.0, 0.0],
            [x + 0.35, pin[1], pin[2]],
            0.2,
            Paint::Metal,
        );
        scene.rod(
            [x - 0.4, pin[1], pin[2]],
            [x + 0.4, pin[1], pin[2]],
            0.18,
            Paint::Accent,
        );
        // Main shaft towards the next throw.
        scene.rod(
            [x - spacing / 2.0, 0.0, 0.0],
            [x - 0.35, 0.0, 0.0],
            0.24,
            Paint::Metal,
        );
        scene.rod(
            [x + 0.35, 0.0, 0.0],
            [x + spacing / 2.0, 0.0, 0.0],
            0.24,
            Paint::Metal,
        );
        for (side, &bank) in banks.iter().enumerate() {
            let number = if paired {
                position * 2 + side as u32
            } else {
                position
            };
            if number >= cylinders {
                continue;
            }
            let axis = [0.0, bank.cos(), bank.sin()];
            // Slider and crank: the wrist stays on the cylinder axis.
            let pin_flat = [0.0, pin[1], pin[2]];
            let along = dot(pin_flat, axis);
            let off = sub(pin_flat, mul(axis, along));
            let wrist = along + (link * link - dot(off, off)).max(0.0).sqrt();
            // Two rods sharing a pin sit side by side.
            let beside = match (paired, side) {
                (false, _) => 0.0,
                (true, 0) => -0.13,
                (true, _) => 0.13,
            };
            let on_axis = |distance: f64| add([x, 0.0, 0.0], mul(axis, distance));
            scene.rod(
                add(pin, [beside, 0.0, 0.0]),
                add(on_axis(wrist), [beside, 0.0, 0.0]),
                0.11,
                Paint::Light,
            );
            let paint = if number == 0 {
                Paint::Accent
            } else {
                Paint::Tint
            };
            scene.rod(on_axis(wrist - 0.25), on_axis(wrist + 0.4), 0.58, paint);
            for ring in [0.12, 0.26] {
                let from = on_axis(wrist + ring);
                scene.rod(from, on_axis(wrist + ring + 0.06), 0.61, Paint::Metal);
            }
            // The big end around the crank pin.
            scene.rod(
                add(pin, [beside - 0.1, 0.0, 0.0]),
                add(pin, [beside + 0.1, 0.0, 0.0]),
                0.26,
                Paint::Light,
            );
            scene.rod(
                on_axis(link - throw - 0.35),
                on_axis(link + throw + 0.55),
                0.68,
                Paint::Glass,
            );
        }
    }
    scene
}

#[cfg(test)]
mod tests {
    use super::*;

    const CAMERA: Camera = Camera {
        yaw: -0.5,
        pitch: 0.35,
    };

    /// Something was drawn and nothing runs off the edge.
    fn fits(scene: Scene) -> bool {
        let raster = scene.render(400.0, 300.0, |_| [200, 200, 200]);
        let alpha = |x: u32, y: u32| raster.pixels[((y * raster.width + x) * 4 + 3) as usize];
        !raster.pixels.is_empty()
            && raster.pixels.iter().any(|&byte| byte != 0)
            && (0..400).all(|x| alpha(x, 0) == 0 && alpha(x, 299) == 0)
            && (0..300).all(|y| alpha(0, y) == 0 && alpha(399, y) == 0)
    }

    #[test]
    fn every_picture_stays_in_its_box() {
        for step in 0..12 {
            let turn = f64::from(step) * 0.55;
            for layout in [EngineLayout::Inline, EngineLayout::V, EngineLayout::Boxer] {
                assert!(fits(engine(CAMERA, layout, 6, turn)));
            }
            assert!(fits(pistons(CAMERA, 2, 1.0, 3.106, turn)));
            assert!(fits(wheel(CAMERA, 10, turn)));
            assert!(fits(three_gears(CAMERA, [8, 8, 12], turn)));
            assert!(fits(train(CAMERA, (10, 20), Some((8, 24)), turn)));
            assert!(fits(tooth_ring(
                Camera {
                    yaw: turn,
                    pitch: 0.6
                },
                12
            )));
        }
    }

    #[test]
    fn the_rod_keeps_its_length_and_the_pistons_push_the_calculated_amount() {
        for (count, distance, value) in [(1, 1.0, 2.0), (2, 1.0, 3.106), (5, 4.0, 2.5)] {
            let (mut least, mut most) = (f64::MAX, f64::MIN);
            for step in 0..=360 {
                let link = linkage(count, distance, value, f64::from(step).to_radians());
                let length = (link.pin.0 - link.wrist).hypot(link.pin.1);
                assert!((length - link.rod).abs() < 1e-9);
                // The chain never reaches the wheel.
                assert!(link.wrist < link.axle - link.radius - 0.3);
                least = least.min(link.extension);
                most = most.max(link.extension);
            }
            assert!(least.abs() < 1e-9);
            assert!((most - distance * value / f64::from(count)).abs() < 1e-9);
        }
    }

    #[test]
    fn a_wheel_has_two_plates_per_module() {
        let flat = Camera {
            yaw: 0.0,
            pitch: 0.0,
        };
        // Head on, every plate shows the same number of triangles. The hub cap
        // and bolts are the only other unpainted-metal parts, and are fixed.
        let count = |size| {
            wheel(flat, size, 0.0)
                .triangles
                .iter()
                .filter(|t| t.paint != Paint::Metal)
                .count()
        };
        let per_plate = (count(14) - count(13)) / 2;
        assert!(per_plate > 0);
        assert_eq!(count(20) - count(15), 10 * per_plate);
    }

    #[test]
    fn the_nearer_surface_wins_whatever_the_order() {
        let flat = Camera {
            yaw: 0.0,
            pitch: 0.0,
        };
        for near_first in [true, false] {
            let mut scene = Scene::new(flat);
            scene.frame_box([-1.0, -1.0, 0.0], [1.0, 1.0, 0.0]);
            for near in [near_first, !near_first] {
                let (z, paint) = if near {
                    (1.0, Paint::Accent)
                } else {
                    (0.0, Paint::Tint)
                };
                scene.cube([0.0, 0.0, z], [0.5, 0.5, 0.1], paint);
            }
            let raster = scene.render(20.0, 20.0, |paint| {
                if paint == Paint::Accent {
                    [0, 200, 0]
                } else {
                    [200, 0, 0]
                }
            });
            let middle = &raster.pixels[(10 * 20 + 10) * 4..][..4];
            // Highlights add a little white, so compare rather than expect none.
            assert!(middle[1] > middle[0].saturating_add(60));
        }
    }

    #[test]
    fn meshing_gears_sit_one_pitch_radius_apart() {
        let (centre, _) = mate([0.0; 3], 10, 0.0, 20, 0.0);
        assert!((centre[0] - 30.0 * MODULE / 2.0).abs() < 1e-9);
    }

    #[test]
    fn extreme_typing_never_panics() {
        let draw = |scene: Scene| {
            scene.render(160.0, 120.0, |_| [255; 3]);
            scene.render(2.0, 2.0, |_| [255; 3]);
        };
        let numbers = [0.0, 1e-30, 4.0, 1e9, 1e39, f64::INFINITY, f64::NAN, -3.0];
        for a in numbers {
            for b in numbers {
                draw(pistons(CAMERA, 3, a, b, 1.0));
            }
        }
        for n in [0, 1, 2, 3, 17, 200, 401, 10_000, u32::MAX] {
            draw(wheel(CAMERA, n, 0.5));
            draw(tooth_ring(CAMERA, n));
            draw(engine(CAMERA, EngineLayout::V, n, 0.5));
            draw(pistons(CAMERA, n, 1.0, 2.0, 0.5));
            draw(train(CAMERA, (n, 4), Some((400, n)), 0.5));
            draw(three_gears(CAMERA, [n, 4, 400], 0.5));
        }
    }

    type Build = fn(f64) -> Scene;

    #[test]
    #[ignore = "timing, run by hand with --release -- --ignored --nocapture"]
    fn picture_timing() {
        let scenes: [(&str, Build); 5] = [
            ("engine 16", |t| engine(CAMERA, EngineLayout::V, 16, t)),
            ("wheel 60", |t| wheel(CAMERA, 60, t)),
            ("pistons 8", |t| pistons(CAMERA, 8, 2.0, 3.0, t)),
            ("train 200", |t| {
                train(CAMERA, (200, 4), Some((200, 200)), t)
            }),
            ("reverse", |t| three_gears(CAMERA, [4, 4, 6], t)),
        ];
        for (name, build) in scenes {
            for (w, h) in [(600.0, 600.0), (1900.0, 1100.0)] {
                let start = std::time::Instant::now();
                for i in 0..20 {
                    build(f64::from(i) * 0.1).render(w, h, |_| [200; 3]);
                }
                println!("{name} {w}x{h}: {:?}", start.elapsed() / 20);
            }
        }
    }

    #[test]
    fn bad_input_draws_nothing() {
        let blank = |scene: Scene| scene.render(100.0, 100.0, |_| [255; 3]).pixels.is_empty();
        assert!(blank(engine(CAMERA, EngineLayout::V, 0, 0.0)));
        assert!(blank(wheel(CAMERA, 1, 0.0)));
        assert!(blank(pistons(CAMERA, 0, 1.0, 1.0, 0.0)));
        assert!(blank(three_gears(CAMERA, [0, 8, 8], 0.0)));
        assert!(blank(tooth_ring(CAMERA, 2)));
        let engine = engine(CAMERA, EngineLayout::V, 6, 0.0);
        assert!(engine.render(0.0, 0.0, |_| [255; 3]).pixels.is_empty());
    }
}
