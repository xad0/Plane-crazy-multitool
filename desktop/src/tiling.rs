//! Where the Home tiles go. A layout is a tree of rows and columns with tools as
//! leaves, written like `r(0,c(3,4))`. A part the user resized carries its share
//! of the space, as in `r(0:600,1:300)`. No UI dependency.

/// Space around and between tiles, in logical pixels.
pub const GAP: f32 = 8.0;
const MIN_WIDTH: f32 = 300.0;
/// Smallest tile height in a layout the user arranged, and in the automatic grid.
const MIN_HEIGHT: f32 = 260.0;
const AUTO_MIN_HEIGHT: f32 = 380.0;
const AUTO_COLUMN: f32 = 370.0;
/// How close to the screen's edge a drop spans the whole side. Less than the
/// middle of a top tile's title, so picking a tile up does not move it.
const EDGE: f32 = 14.0;
/// The share of a part that was never resized.
const EVEN: u32 = 1000;
/// A typical window, for choosing how to split a tile before its size is known.
const NOMINAL: (f32, f32) = (1.6, 1.0);

#[derive(Debug, Clone, PartialEq)]
pub enum Node {
    Leaf(usize),
    /// Children side by side (`row`) or stacked, each with its share of the space.
    Split {
        row: bool,
        children: Vec<(u32, Node)>,
    },
}

#[derive(Debug, Clone, Copy, Default, PartialEq)]
pub struct Rect {
    pub x: f32,
    pub y: f32,
    pub width: f32,
    pub height: f32,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub enum Side {
    Left,
    Right,
    Top,
    Bottom,
}

impl Side {
    fn row(self) -> bool {
        matches!(self, Side::Left | Side::Right)
    }

    fn before(self) -> bool {
        matches!(self, Side::Left | Side::Top)
    }
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub enum Drop {
    Swap(usize),
    Beside(usize, Side),
    Edge(Side),
}

impl Node {
    pub fn leaves(&self) -> Vec<usize> {
        match self {
            Node::Leaf(tool) => vec![*tool],
            Node::Split { children, .. } => children.iter().flat_map(|(_, c)| c.leaves()).collect(),
        }
    }

    pub fn write(&self) -> String {
        match self {
            Node::Leaf(tool) => tool.to_string(),
            Node::Split { row, children } => {
                let inner: Vec<String> = children
                    .iter()
                    .map(|(share, c)| match *share {
                        EVEN => c.write(),
                        share => format!("{}:{share}", c.write()),
                    })
                    .collect();
                format!("{}({})", if *row { 'r' } else { 'c' }, inner.join(","))
            }
        }
    }

    /// `None` for anything damaged, including a tool that appears twice.
    pub fn read(text: &str) -> Option<Node> {
        fn number(text: &[u8], at: &mut usize) -> Option<u32> {
            let start = *at;
            let mut out = 0u32;
            while let Some(digit @ b'0'..=b'9') = text.get(*at) {
                out = out.checked_mul(10)?.checked_add(u32::from(digit - b'0'))?;
                *at += 1;
            }
            (*at > start).then_some(out)
        }
        fn node(text: &[u8], at: &mut usize, depth: u32) -> Option<Node> {
            match *text.get(*at)? {
                kind @ (b'r' | b'c') if depth < 16 && text.get(*at + 1) == Some(&b'(') => {
                    *at += 2;
                    let mut children = Vec::new();
                    loop {
                        let child = node(text, at, depth + 1)?;
                        let mut share = EVEN;
                        if text.get(*at) == Some(&b':') {
                            *at += 1;
                            share = number(text, at).filter(|n| (1..=1_000_000).contains(n))?;
                        }
                        children.push((share, child));
                        *at += 1;
                        match text.get(*at - 1)? {
                            b',' => {}
                            b')' => break,
                            _ => return None,
                        }
                    }
                    Some(Node::Split {
                        row: kind == b'r',
                        children,
                    })
                }
                b'0'..=b'9' => number(text, at).map(|tool| Node::Leaf(tool as usize)),
                _ => None,
            }
        }
        let mut at = 0;
        let tree = node(text.as_bytes(), &mut at, 0)?;
        let mut tools = tree.leaves();
        let count = tools.len();
        tools.sort_unstable();
        tools.dedup();
        (at == text.len() && tools.len() == count).then(|| tree.tidy())
    }

    /// Merges a split into a parent of the same direction and drops splits of one.
    fn tidy(self) -> Node {
        let Node::Split { row, children } = self else {
            return self;
        };
        let children: Vec<(u32, Node)> = children
            .into_iter()
            .map(|(share, c)| (share, c.tidy()))
            .collect();
        // Nothing here was resized, so a merged line stays in equal parts.
        let untouched = children.iter().all(|(share, c)| {
            *share == EVEN
                && match c {
                    Node::Split {
                        row: inner,
                        children,
                    } if *inner == row => children.iter().all(|part| part.0 == EVEN),
                    _ => true,
                }
        });
        let mut out = Vec::new();
        for (share, child) in children {
            match child {
                Node::Split {
                    row: inner,
                    children,
                } if inner == row => {
                    // The merged parts divide the share their group had.
                    let total: f32 = children.iter().map(|(s, _)| *s as f32).sum();
                    out.extend(children.into_iter().map(|(part, c)| {
                        if untouched {
                            return (EVEN, c);
                        }
                        let part = (share as f32 * part as f32 / total).round() as u32;
                        (part.max(1), c)
                    }));
                }
                other => out.push((share, other)),
            }
        }
        // Parts that are all the same size need no numbers.
        if out.windows(2).all(|pair| pair[0].0 == pair[1].0) {
            out.iter_mut().for_each(|part| part.0 = EVEN);
        }
        if out.len() == 1 {
            out.remove(0).1
        } else {
            Node::Split { row, children: out }
        }
    }

    fn without(&self, gone: usize) -> Option<Node> {
        match self {
            Node::Leaf(tool) => (*tool != gone).then(|| self.clone()),
            Node::Split { row, children } => {
                let children: Vec<(u32, Node)> = children
                    .iter()
                    .filter_map(|(share, c)| c.without(gone).map(|c| (*share, c)))
                    .collect();
                (!children.is_empty()).then(|| {
                    Node::Split {
                        row: *row,
                        children,
                    }
                    .tidy()
                })
            }
        }
    }

    fn relabel(&mut self, change: &impl Fn(usize) -> usize) {
        match self {
            Node::Leaf(tool) => *tool = change(*tool),
            Node::Split { children, .. } => {
                children.iter_mut().for_each(|(_, c)| c.relabel(change))
            }
        }
    }

    /// Exchanges two tools' places.
    pub fn swap(&mut self, a: usize, b: usize) {
        self.relabel(&|t| match t {
            t if t == a => b,
            t if t == b => a,
            t => t,
        });
    }

    /// Puts `new` on one side of the leaf `target`. Joining a line of equal parts
    /// keeps them equal; otherwise the two divide the target's share.
    fn insert(&mut self, target: usize, new: usize, side: Side) {
        match self {
            Node::Leaf(tool) if *tool == target => {
                let mut children = vec![(EVEN, Node::Leaf(new)), (EVEN, Node::Leaf(target))];
                if !side.before() {
                    children.reverse();
                }
                *self = Node::Split {
                    row: side.row(),
                    children,
                };
            }
            Node::Leaf(_) => {}
            Node::Split { row, children } => {
                let at = children.iter().position(|(_, c)| *c == Node::Leaf(target));
                match at {
                    Some(at) if *row == side.row() && children.iter().all(|c| c.0 == EVEN) => {
                        let at = if side.before() { at } else { at + 1 };
                        children.insert(at, (EVEN, Node::Leaf(new)));
                    }
                    _ => children
                        .iter_mut()
                        .for_each(|(_, c)| c.insert(target, new, side)),
                }
            }
        }
    }

    /// The layout after dropping `tool`. A drop that changes nothing returns it as is.
    pub fn dropped(&self, tool: usize, drop: Drop) -> Node {
        let mut out = self.clone();
        match drop {
            Drop::Swap(target) => out.swap(tool, target),
            Drop::Beside(target, side) if target != tool => {
                if let Some(mut rest) = self.without(tool) {
                    rest.insert(target, tool, side);
                    out = rest;
                }
            }
            Drop::Beside(..) => {}
            Drop::Edge(side) => {
                if let Some(rest) = self.without(tool) {
                    let mut children = vec![(EVEN, Node::Leaf(tool)), (EVEN, rest)];
                    if !side.before() {
                        children.reverse();
                    }
                    out = Node::Split {
                        row: side.row(),
                        children,
                    };
                }
            }
        }
        out.tidy()
    }

    fn smallest(&self, leaf_height: f32) -> (f32, f32) {
        match self {
            Node::Leaf(_) => (MIN_WIDTH, leaf_height),
            Node::Split { row, children } => {
                let sizes = children.iter().map(|(_, c)| c.smallest(leaf_height));
                let gaps = GAP * (children.len() - 1) as f32;
                let (width, height) = sizes.fold((0.0f32, 0.0f32), |(w, h), (cw, ch)| {
                    if *row {
                        (w + cw, h.max(ch))
                    } else {
                        (w.max(cw), h + ch)
                    }
                });
                if *row {
                    (width + gaps, height)
                } else {
                    (width, height + gaps)
                }
            }
        }
    }

    pub fn fits(&self, width: f32) -> bool {
        self.smallest(MIN_HEIGHT).0 + 2.0 * GAP <= width
    }

    /// The sizes of a split's parts along its direction.
    fn sizes(row: bool, children: &[(u32, Node)], area: Rect, leaf_height: f32) -> Vec<f32> {
        let parts: Vec<(f32, f32)> = children
            .iter()
            .map(|(weight, c)| {
                let (w, h) = c.smallest(leaf_height);
                (*weight as f32, if row { w } else { h })
            })
            .collect();
        let along = if row { area.width } else { area.height };
        share(along - GAP * (children.len() - 1) as f32, &parts)
    }

    fn place(&self, area: Rect, leaf_height: f32, out: &mut Vec<(usize, Rect)>) {
        match self {
            Node::Leaf(tool) => out.push((*tool, area)),
            Node::Split { row, children } => {
                let sizes = Node::sizes(*row, children, area, leaf_height);
                let mut offset = 0.0;
                for ((_, child), size) in children.iter().zip(sizes) {
                    child.place(part(*row, area, offset, size), leaf_height, out);
                    offset += size + GAP;
                }
            }
        }
    }

    /// The borders between neighbouring parts, outermost first.
    fn seams(&self, area: Rect, leaf_height: f32, path: &mut Vec<usize>, out: &mut Vec<Seam>) {
        let Node::Split { row, children } = self else {
            return;
        };
        let sizes = Node::sizes(*row, children, area, leaf_height);
        let mut offset = 0.0;
        for (i, ((_, child), size)) in children.iter().zip(sizes).enumerate() {
            if i > 0 {
                out.push(Seam {
                    row: *row,
                    area: part(*row, area, offset - GAP, GAP),
                    path: path.clone(),
                    after: i - 1,
                    split: area,
                });
            }
            path.push(i);
            child.seams(part(*row, area, offset, size), leaf_height, path, out);
            path.pop();
            offset += size + GAP;
        }
    }
}

/// The strip of `area` that starts `offset` along a row or column.
fn part(row: bool, area: Rect, offset: f32, size: f32) -> Rect {
    if row {
        Rect {
            x: area.x + offset,
            width: size,
            ..area
        }
    } else {
        Rect {
            y: area.y + offset,
            height: size,
            ..area
        }
    }
}

/// A border that can be dragged.
#[derive(Debug, Clone, PartialEq)]
pub struct Seam {
    /// The parts are side by side, so the border moves left and right.
    pub row: bool,
    pub area: Rect,
    path: Vec<usize>,
    after: usize,
    split: Rect,
}

/// Parts in proportion to their weights, except that nothing goes below its minimum.
fn share(total: f32, parts: &[(f32, f32)]) -> Vec<f32> {
    let mut fixed = vec![false; parts.len()];
    loop {
        let taken: f32 = (0..parts.len())
            .filter(|&i| fixed[i])
            .map(|i| parts[i].1)
            .sum();
        let weight: f32 = (0..parts.len())
            .filter(|&i| !fixed[i])
            .map(|i| parts[i].0)
            .sum();
        let unit = (total - taken) / weight.max(1.0);
        let mut changed = false;
        for (i, &(weight, minimum)) in parts.iter().enumerate() {
            if !fixed[i] && minimum > weight * unit {
                fixed[i] = true;
                changed = true;
            }
        }
        if !changed {
            return (0..parts.len())
                .map(|i| {
                    if fixed[i] {
                        parts[i].1
                    } else {
                        parts[i].0 * unit
                    }
                })
                .collect();
        }
    }
}

/// The grid used until the user arranges something, as wide as the window allows.
fn automatic(order: &[usize], width: f32) -> Option<Node> {
    let fit = ((width / AUTO_COLUMN) as usize).max(1);
    // Four tiles look better as two by two than as three and one.
    let columns = if order.len() == 4 && fit >= 2 {
        2
    } else {
        order.len().min(fit).max(1)
    };
    let children: Vec<(u32, Node)> = order
        .chunks(columns)
        .map(|line| Node::Split {
            row: true,
            children: line.iter().map(|&t| (EVEN, Node::Leaf(t))).collect(),
        })
        .map(|line| (EVEN, line))
        .collect();
    (!children.is_empty()).then(|| {
        Node::Split {
            row: false,
            children,
        }
        .tidy()
    })
}

/// The tree to show and the smallest tile height for it: the saved layout when it
/// matches the open tools and fits the width, otherwise the automatic grid.
pub fn current(layout: &str, order: &[usize], width: f32) -> Option<(Node, f32)> {
    if let Some(tree) = Node::read(layout) {
        let (mut mine, mut open) = (tree.leaves(), order.to_vec());
        mine.sort_unstable();
        open.sort_unstable();
        if mine == open && tree.fits(width) {
            return Some((tree, MIN_HEIGHT));
        }
    }
    automatic(order, width).map(|tree| (tree, AUTO_MIN_HEIGHT))
}

fn inside(width: f32, page: f32) -> Rect {
    Rect {
        x: GAP,
        y: GAP,
        width: width - 2.0 * GAP,
        height: page - 2.0 * GAP,
    }
}

/// The draggable borders of what is shown.
pub fn seams(layout: &str, order: &[usize], (width, height): (f32, f32)) -> Vec<Seam> {
    let mut out = Vec::new();
    if let Some((tree, leaf_height)) = current(layout, order, width) {
        let page = arrange(&tree, leaf_height, width, height).1;
        tree.seams(inside(width, page), leaf_height, &mut Vec::new(), &mut out);
    }
    out
}

/// The layout after moving border number `index` by `delta` pixels. Only the two
/// parts beside it change, and neither goes below its smallest size.
pub fn resize(
    layout: &str,
    order: &[usize],
    size: (f32, f32),
    index: usize,
    delta: f32,
) -> Option<String> {
    let seam = seams(layout, order, size).into_iter().nth(index)?;
    let (mut tree, leaf_height) = current(layout, order, size.0)?;
    let mut node = &mut tree;
    for &i in &seam.path {
        let Node::Split { children, .. } = node else {
            return None;
        };
        node = &mut children.get_mut(i)?.1;
    }
    let Node::Split { row, children } = node else {
        return None;
    };
    let mut sizes = Node::sizes(*row, children, seam.split, leaf_height);
    let least = |i: usize| {
        let (w, h) = children[i].1.smallest(leaf_height);
        if *row { w } else { h }
    };
    let (a, b) = (seam.after, seam.after + 1);
    let low = (least(a) - sizes[a]).min(0.0);
    let high = (sizes[b] - least(b)).max(0.0);
    let moved = delta.clamp(low, high);
    sizes[a] += moved;
    sizes[b] -= moved;
    // Pixel sizes serve as shares, so the parts stay in proportion in any window.
    for (part, size) in children.iter_mut().zip(sizes) {
        part.0 = size.round().max(1.0) as u32;
    }
    Some(tree.write())
}

/// Tile rectangles and the height of the whole page, which may need scrolling.
pub fn arrange(
    tree: &Node,
    leaf_height: f32,
    width: f32,
    height: f32,
) -> (Vec<(usize, Rect)>, f32) {
    let page = height.max(tree.smallest(leaf_height).1 + 2.0 * GAP);
    let area = inside(width, page);
    let mut out = Vec::new();
    tree.place(area, leaf_height, &mut out);
    (out, page)
}

/// How much nearer another spot must be before it replaces the current one, as a
/// share of the tile. Stops tiles jumping back and forth under a shaky pointer.
const STICK: f32 = 0.08;
/// Half the size of a tile's middle, where dropping swaps.
const MIDDLE: f32 = 0.2;

/// What letting go of `tool` at this point of the page could do, best first.
/// `held` is what the preview currently shows.
pub fn targets(
    rects: &[(usize, Rect)],
    width: f32,
    page: f32,
    tool: usize,
    (x, y): (f32, f32),
    held: Option<Drop>,
) -> Vec<Drop> {
    if rects.len() < 2 {
        return Vec::new();
    }
    let edge = [
        (x < EDGE, Side::Left),
        (x > width - EDGE, Side::Right),
        (y < EDGE, Side::Top),
        (y > page - EDGE, Side::Bottom),
    ]
    .into_iter()
    .find(|&(near, _)| near);
    if let Some((_, side)) = edge {
        return vec![Drop::Edge(side)];
    }
    // The nearest tile, so the gaps between tiles still count.
    let away = |r: &Rect| {
        let dx = (r.x - x).max(x - r.x - r.width).max(0.0);
        let dy = (r.y - y).max(y - r.y - r.height).max(0.0);
        dx.hypot(dy)
    };
    let Some(&(under, rect)) = rects
        .iter()
        .min_by(|a, b| away(&a.1).total_cmp(&away(&b.1)))
    else {
        return Vec::new();
    };
    if under == tool || away(&rect) > GAP {
        return Vec::new();
    }
    let u = ((x - rect.x) / rect.width).clamp(0.0, 1.0);
    let v = ((y - rect.y) / rect.height).clamp(0.0, 1.0);
    let mut sides = [
        (u, Side::Left),
        (1.0 - u, Side::Right),
        (v, Side::Top),
        (1.0 - v, Side::Bottom),
    ]
    .map(|(distance, side)| {
        let drop = Drop::Beside(under, side);
        let stick = if held == Some(drop) { STICK } else { 0.0 };
        (distance - stick, drop)
    });
    sides.sort_by(|a, b| a.0.total_cmp(&b.0));
    let mut out: Vec<Drop> = sides.into_iter().map(|(_, drop)| drop).collect();
    let middle = MIDDLE
        + if held == Some(Drop::Swap(under)) {
            STICK
        } else {
            0.0
        };
    if (u - 0.5).abs() < middle && (v - 0.5).abs() < middle {
        out.insert(0, Drop::Swap(under));
    }
    out
}

/// The layout that results from dragging `tool` to a point and the drop that
/// makes it, or `None` when nothing would change or nothing fits the width.
pub fn drag(
    layout: &str,
    order: &[usize],
    (width, height): (f32, f32),
    tool: usize,
    point: (f32, f32),
    held: Option<Drop>,
) -> Option<(Node, Drop)> {
    let (tree, leaf_height) = current(layout, order, width)?;
    let (rects, page) = arrange(&tree, leaf_height, width, height);
    // A side that would not fit gives way to the next nearest one.
    let (next, drop) = targets(&rects, width, page, tool, point, held)
        .into_iter()
        .map(|drop| (tree.dropped(tool, drop), drop))
        .find(|(next, _)| next.fits(width))?;
    (next != tree).then_some((next, drop))
}

/// Each tile's share of a typical window: tool, width and height.
fn spread(node: &Node, (w, h): (f32, f32), out: &mut Vec<(usize, f32, f32)>) {
    match node {
        Node::Leaf(tool) => out.push((*tool, w, h)),
        Node::Split { row, children } => {
            let total: f32 = children.iter().map(|(s, _)| *s as f32).sum();
            for (share, child) in children {
                let part = *share as f32 / total;
                let size = if *row { (w * part, h) } else { (w, h * part) };
                spread(child, size, out);
            }
        }
    }
}

/// Keeps a saved layout in step with the open tools: closed ones leave, and a new
/// one takes half of the largest tile. An empty layout stays empty (automatic).
pub fn reconcile(layout: &str, order: &[usize]) -> String {
    let Some(mut tree) = Node::read(layout) else {
        return String::new();
    };
    for gone in tree.leaves() {
        if !order.contains(&gone) {
            match tree.without(gone) {
                Some(rest) => tree = rest,
                None => return String::new(),
            }
        }
    }
    for &tool in order {
        if tree.leaves().contains(&tool) {
            continue;
        }
        let mut tiles = Vec::new();
        spread(&tree, NOMINAL, &mut tiles);
        // The last of equally large tiles, so tools are added towards the end.
        if let Some(&(target, w, h)) = tiles
            .iter()
            .max_by(|a, b| (a.1 * a.2).total_cmp(&(b.1 * b.2)))
        {
            let side = if w > h { Side::Right } else { Side::Bottom };
            tree.insert(target, tool, side);
            tree = tree.tidy();
        }
    }
    tree.write()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tree(text: &str) -> Node {
        Node::read(text).unwrap()
    }

    #[test]
    fn layouts_read_back_and_damage_is_refused() {
        for text in ["3", "r(0,1)", "r(0,c(3,r(4,5)),6)"] {
            assert_eq!(tree(text).write(), text);
        }
        assert_eq!(tree("r(0,r(1,2))").write(), "r(0,1,2)");
        for bad in ["", "r(", "r()", "r(0,0)", "x(1)", "r(0,1))", "r(0;1)"] {
            assert_eq!(Node::read(bad), None, "{bad}");
        }
        assert_eq!(Node::read(&"c(".repeat(100_000)), None);
    }

    #[test]
    fn dropping_on_every_side() {
        let row = tree("r(0,1,2)");
        let drop = |d| row.dropped(2, d).write();
        assert_eq!(drop(Drop::Beside(0, Side::Left)), "r(2,0,1)");
        assert_eq!(drop(Drop::Beside(0, Side::Top)), "r(c(2,0),1)");
        assert_eq!(drop(Drop::Beside(0, Side::Bottom)), "r(c(0,2),1)");
        assert_eq!(drop(Drop::Edge(Side::Top)), "c(2,r(0,1))");
        assert_eq!(drop(Drop::Edge(Side::Bottom)), "c(r(0,1),2)");
        assert_eq!(drop(Drop::Edge(Side::Left)), "r(2,0,1)");
        assert_eq!(drop(Drop::Swap(0)), "r(2,1,0)");
        assert_eq!(drop(Drop::Beside(2, Side::Top)), "r(0,1,2)");
    }

    #[test]
    fn tiles_fill_the_page_without_overlapping() {
        let layout = tree("r(0,c(1,r(2,3)))");
        let (rects, page) = arrange(&layout, MIN_HEIGHT, 1600.0, 900.0);
        assert_eq!(page, 900.0);
        for (i, (_, a)) in rects.iter().enumerate() {
            assert!(a.width >= MIN_WIDTH && a.height >= MIN_HEIGHT);
            assert!(a.x + a.width <= 1600.0 - GAP + 0.01);
            assert!(a.y + a.height <= 900.0 - GAP + 0.01);
            for (_, b) in &rects[i + 1..] {
                let apart = a.x + a.width <= b.x
                    || b.x + b.width <= a.x
                    || a.y + a.height <= b.y
                    || b.y + b.height <= a.y;
                assert!(apart, "{a:?} {b:?}");
            }
        }
        let (_, tall) = arrange(&tree("c(0,1,2,3)"), MIN_HEIGHT, 800.0, 600.0);
        assert!(tall > 600.0);
    }

    #[test]
    fn dragging_finds_the_side_under_the_pointer() {
        let order = [0, 1];
        let size = (1200.0, 800.0);
        let drag = |tool, point| drag("", &order, size, tool, point, None).map(|(n, _)| n.write());
        // Onto the other tile's lower part, upper part and left part.
        assert_eq!(drag(0, (900.0, 750.0)), Some("c(1,0)".into()));
        assert_eq!(drag(0, (900.0, 40.0)), Some("c(0,1)".into()));
        assert_eq!(drag(1, (40.0, 400.0)), Some("r(1,0)".into()));
        // The screen's bottom edge spans the width.
        assert_eq!(drag(0, (300.0, 795.0)), Some("c(1,0)".into()));
        // Staying on itself, even on its title, changes nothing.
        assert_eq!(drag(0, (300.0, 22.0)), None);
        // Too narrow for two side by side: the screen's left edge does nothing.
        assert_eq!(
            super::drag("c(0,1)", &order, (500.0, 800.0), 1, (3.0, 400.0), None),
            None
        );
    }

    #[test]
    fn a_side_that_does_not_fit_gives_way() {
        // Near the left side of the top tile, but there is only room to stack.
        let next = drag("c(0,1)", &[0, 1], (500.0, 800.0), 1, (40.0, 120.0), None);
        assert_eq!(next.map(|(n, _)| n.write()), Some("c(1,0)".into()));
    }

    #[test]
    fn the_shown_spot_holds_until_clearly_left() {
        let rects = [
            (0, Rect::default()),
            (
                1,
                Rect {
                    x: 400.0,
                    y: 0.0,
                    width: 400.0,
                    height: 400.0,
                },
            ),
        ];
        let top = Drop::Beside(1, Side::Top);
        let first = |point, held| targets(&rects, 900.0, 500.0, 0, point, held)[0];
        // Just past the diagonal towards the left side.
        assert_eq!(first((430.0, 40.0), None), Drop::Beside(1, Side::Left));
        assert_eq!(first((430.0, 40.0), Some(top)), top);
        // Well past it.
        assert_eq!(
            first((420.0, 200.0), Some(top)),
            Drop::Beside(1, Side::Left)
        );
    }

    #[test]
    fn borders_move_only_their_neighbours() {
        let order = [0, 1, 2];
        let size = (1208.0, 800.0);
        let widths = |layout: &str| -> Vec<f32> {
            let (tree, leaf) = current(layout, &order, size.0).unwrap();
            let (rects, _) = arrange(&tree, leaf, size.0, size.1);
            rects.iter().map(|(_, r)| r.width).collect()
        };
        assert_eq!(seams("r(0,1,2)", &order, size).len(), 2);
        assert_eq!(widths("r(0,1,2)"), [392.0, 392.0, 392.0]);
        let wider = resize("r(0,1,2)", &order, size, 0, 50.0).unwrap();
        assert_eq!(widths(&wider), [442.0, 342.0, 392.0]);
        assert_eq!(tree(&wider).write(), wider);
        // Neither neighbour goes below the smallest width.
        let far = resize("r(0,1,2)", &order, size, 0, 5000.0).unwrap();
        assert_eq!(widths(&far), [484.0, MIN_WIDTH, 392.0]);
        assert_eq!(resize("r(0,1,2)", &order, size, 2, 5.0), None);
    }

    #[test]
    fn resized_shares_survive_moves_and_damage_is_refused() {
        let sized = tree("r(0:600,c(1,2):300)");
        assert_eq!(sized.write(), "r(0:600,c(1,2):300)");
        assert_eq!(
            sized.dropped(1, Drop::Swap(0)).write(),
            "r(1:600,c(0,2):300)"
        );
        for bad in [
            "r(0:,1)",
            "r(0:0,1)",
            "r(0:x,1)",
            "0:5",
            "r(0:99999999999,1)",
        ] {
            assert_eq!(Node::read(bad), None, "{bad}");
        }
    }

    #[test]
    fn layouts_follow_the_open_tools() {
        assert_eq!(reconcile("r(0,c(1,2))", &[0, 2]), "r(0,2)");
        // A new tool halves the largest tile, across its longer side.
        assert_eq!(reconcile("0", &[0, 4]), "r(0,4)");
        assert_eq!(reconcile("r(0,1)", &[0, 1, 4]), "r(0,c(1,4))");
        assert_eq!(
            reconcile("r(0:1500,1:500)", &[0, 1, 4]),
            "r(0:750,4:750,1:500)"
        );
        assert_eq!(reconcile("c(0,1)", &[]), "");
        assert_eq!(reconcile("", &[0, 1]), "");
        // A layout for other tools is ignored in favour of the grid.
        let (shown, height) = current("c(0,1)", &[2, 3], 1200.0).unwrap();
        assert_eq!((shown.write(), height), ("r(2,3)".into(), AUTO_MIN_HEIGHT));
    }

    #[test]
    fn the_automatic_grid_matches_the_old_one() {
        let grid = |order: &[usize], width| automatic(order, width).unwrap().write();
        assert_eq!(grid(&[0, 1, 2, 3], 1800.0), "c(r(0,1),r(2,3))");
        assert_eq!(grid(&[0, 1, 2], 800.0), "c(r(0,1),2)");
        assert_eq!(grid(&[0, 1, 2], 300.0), "c(0,1,2)");
        assert_eq!(automatic(&[], 900.0), None);
    }
}
