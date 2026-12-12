//! Saved preferences, stored as simple `key=value` lines. No UI dependency.

use std::{fs, io, path::Path, path::PathBuf};

use crate::tiling::{self, Node};

pub const TOOL_COUNT: usize = 7;
const THEMES: i32 = 7;
const ACCENTS: i32 = 7;

#[derive(Debug, Clone, PartialEq)]
pub struct Settings {
    pub theme: i32,
    pub accent: i32,
    /// Open tools in tile order.
    pub tiles: Vec<usize>,
    pub fields: [bool; 6],
    pub columns: [bool; 6],
    pub reference_min: String,
    pub reference_max: String,
    pub collapsed: bool,
    pub chart: bool,
    pub drawing: bool,
    /// 0 small, 1 medium, 2 large.
    pub chart_size: i32,
    /// Transitions and moving pictures.
    pub motion: bool,
    /// Keep pictures moving while another window has the focus.
    pub background_motion: bool,
    /// The user's arrangement of the tiles; empty for the automatic grid.
    pub layout: String,
    /// Bring back the last typed inputs at start.
    pub restore: bool,
    /// Look for a newer release at start.
    pub check_updates: bool,
    pub mini_on_top: bool,
    /// Per tool: show its 3D picture, and let it turn by itself.
    pub pictures: [bool; TOOL_COUNT],
    pub spin: [bool; TOOL_COUNT],
    /// Per tool title colour.
    pub hues: [i32; TOOL_COUNT],
    pub dyno_points: bool,
    pub dyno_grid: bool,
    /// 0 thin, 1 normal, 2 thick.
    pub dyno_line: i32,
    /// How many combinations the reverse tool lists.
    pub reverse_count: i32,
    /// Largest gear it tries before looking further.
    pub reverse_limit: i32,
    pub piston_warning: bool,
    /// A locked gear drawing shrinks when the pointer leaves it.
    pub gear_zoom_out: bool,
    /// Per tool: the locked 3D view as turn, yaw, pitch and zoom.
    pub locks: [Option<[f32; 4]>; TOOL_COUNT],
    pub saved_layouts: Vec<SavedLayout>,
    /// Names of the builds pinned to the sidebar.
    pub favourites: Vec<String>,
}

/// A named arrangement of Home.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SavedLayout {
    pub name: String,
    pub tiles: Vec<usize>,
    pub layout: String,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            theme: 3,
            accent: 0,
            tiles: Vec::new(),
            fields: [true; 6],
            columns: [true; 6],
            reference_min: "4".into(),
            reference_max: "20".into(),
            collapsed: false,
            chart: true,
            drawing: true,
            chart_size: 1,
            motion: true,
            background_motion: false,
            layout: String::new(),
            restore: true,
            check_updates: true,
            mini_on_top: true,
            pictures: [true; TOOL_COUNT],
            spin: [true; TOOL_COUNT],
            hues: [0, 4, 1, 3, 2, 5, 6],
            dyno_points: true,
            dyno_grid: true,
            dyno_line: 1,
            reverse_count: 5,
            reverse_limit: 60,
            piston_warning: true,
            gear_zoom_out: false,
            locks: [None; TOOL_COUNT],
            saved_layouts: Vec::new(),
            favourites: Vec::new(),
        }
    }
}

fn flags<const N: usize>(text: &str) -> Option<[bool; N]> {
    let bits: Vec<bool> = text.chars().map(|c| c == '1').collect();
    bits.try_into().ok()
}

fn bits(flags: &[bool]) -> String {
    flags.iter().map(|&on| if on { '1' } else { '0' }).collect()
}

impl Settings {
    pub fn toggle_tool(&mut self, tool: usize) {
        if let Some(index) = self.tiles.iter().position(|&t| t == tool) {
            self.tiles.remove(index);
        } else if tool < TOOL_COUNT {
            self.tiles.push(tool);
        }
        self.layout = tiling::reconcile(&self.layout, &self.tiles);
    }

    pub fn move_tool(&mut self, tool: usize, delta: isize) {
        let Some(from) = self.tiles.iter().position(|&t| t == tool) else {
            return;
        };
        if let Some(to) = from
            .checked_add_signed(delta)
            .filter(|&to| to < self.tiles.len())
        {
            if let Some(mut tree) = Node::read(&self.layout) {
                tree.swap(tool, self.tiles[to]);
                self.layout = tree.write();
            }
            self.tiles.swap(from, to);
        }
    }

    /// Takes a new arrangement of the open tools, and their order from it.
    pub fn arrange(&mut self, tree: &Node) {
        self.tiles = tree.leaves();
        self.layout = tree.write();
    }

    /// Keeps the open tools and their arrangement; the same name replaces.
    pub fn save_layout(&mut self, name: &str) {
        let saved = SavedLayout {
            name: name.into(),
            tiles: self.tiles.clone(),
            layout: self.layout.clone(),
        };
        match self.saved_layouts.iter_mut().find(|s| s.name == name) {
            Some(existing) => *existing = saved,
            None => self.saved_layouts.push(saved),
        }
    }

    pub fn apply_layout(&mut self, at: usize) {
        if let Some(saved) = self.saved_layouts.get(at) {
            self.tiles.clone_from(&saved.tiles);
            self.layout.clone_from(&saved.layout);
        }
    }

    pub fn toggle_favourite(&mut self, name: &str) {
        if let Some(at) = self.favourites.iter().position(|f| f == name) {
            self.favourites.remove(at);
        } else {
            self.favourites.push(name.into());
        }
    }

    /// One preference by name; `tool` is only used by the per-tool ones.
    /// Values out of range are brought into it.
    pub fn set(&mut self, name: &str, tool: usize, value: i32) {
        let on = value != 0;
        match name {
            "restore" => self.restore = on,
            "check_updates" => self.check_updates = on,
            "mini_on_top" => self.mini_on_top = on,
            "picture" if tool < TOOL_COUNT => self.pictures[tool] = on,
            "spin" if tool < TOOL_COUNT => self.spin[tool] = on,
            "hue" if tool < TOOL_COUNT => self.hues[tool] = value.clamp(0, ACCENTS - 1),
            "dyno_points" => self.dyno_points = on,
            "dyno_grid" => self.dyno_grid = on,
            "dyno_line" => self.dyno_line = value.clamp(0, 2),
            "reverse_count" => self.reverse_count = value.clamp(1, 8),
            "reverse_limit" => self.reverse_limit = value.clamp(20, 200),
            "piston_warning" => self.piston_warning = on,
            "gear_zoom_out" => self.gear_zoom_out = on,
            _ => {}
        }
    }

    /// Unknown or damaged lines keep their defaults.
    pub fn parse(text: &str) -> Self {
        let mut settings = Self::default();
        for (key, value) in text.lines().filter_map(|line| line.split_once('=')) {
            match key {
                "theme" => {
                    if let Ok(n) = value.parse::<i32>() {
                        settings.theme = n.clamp(0, THEMES - 1);
                    }
                }
                "accent" => {
                    if let Ok(n) = value.parse::<i32>() {
                        settings.accent = n.clamp(0, ACCENTS - 1);
                    }
                }
                // "tiles" is the old numbering: 1 (reference) and 6 (gear view) are now part of gear.
                "tiles" | "tools" => {
                    settings.tiles.clear();
                    let old = key == "tiles";
                    for tool in value
                        .split(',')
                        .filter_map(|n| n.parse::<usize>().ok())
                        .map(|n| match n {
                            1 | 6 if old => 0,
                            2..=5 if old => n - 1,
                            7.. if old => n - 2,
                            _ => n,
                        })
                    {
                        if tool < TOOL_COUNT && !settings.tiles.contains(&tool) {
                            settings.tiles.push(tool);
                        }
                    }
                }
                "fields" => settings.fields = flags(value).unwrap_or(settings.fields),
                "columns" => settings.columns = flags(value).unwrap_or(settings.columns),
                "reference_min" => settings.reference_min = value.into(),
                "reference_max" => settings.reference_max = value.into(),
                "collapsed" => settings.collapsed = value == "1",
                "chart" => settings.chart = value == "1",
                "drawing" => settings.drawing = value == "1",
                "motion" => settings.motion = value == "1",
                "background_motion" => settings.background_motion = value == "1",
                "layout" => {
                    settings.layout = Node::read(value).map_or_else(String::new, |t| t.write());
                }
                "chart_size" => {
                    if let Ok(n) = value.parse::<i32>() {
                        settings.chart_size = n.clamp(0, 2);
                    }
                }
                "lock" => {
                    let mut parts = value.split(',');
                    let tool = parts.next().and_then(|n| n.parse::<usize>().ok());
                    let mut view: Vec<f32> = parts
                        .filter_map(|n| n.parse().ok())
                        .filter(|n: &f32| n.is_finite())
                        .collect();
                    // Locks saved before pictures could zoom have no zoom.
                    if view.len() == 3 {
                        view.push(1.0);
                    }
                    if let (Some(tool), Ok(view)) = (tool, <[f32; 4]>::try_from(view))
                        && tool < TOOL_COUNT
                    {
                        let [turn, yaw, pitch, zoom] = view;
                        settings.locks[tool] = Some([turn, yaw, pitch, zoom.clamp(0.55, 2.5)]);
                    }
                }
                "saved" => {
                    // name|tools|arrangement
                    let mut parts = value.splitn(3, '|');
                    if let (Some(name), Some(tools), Some(layout)) =
                        (parts.next(), parts.next(), parts.next())
                        && !name.is_empty()
                    {
                        let mut tiles = Vec::new();
                        for tool in tools.split(',').filter_map(|n| n.parse().ok()) {
                            if tool < TOOL_COUNT && !tiles.contains(&tool) {
                                tiles.push(tool);
                            }
                        }
                        settings.saved_layouts.push(SavedLayout {
                            name: name.into(),
                            tiles,
                            layout: Node::read(layout).map_or_else(String::new, |t| t.write()),
                        });
                    }
                }
                "favourite" if !value.is_empty() => settings.favourites.push(value.into()),
                "pictures" => settings.pictures = flags(value).unwrap_or(settings.pictures),
                "spin" => settings.spin = flags(value).unwrap_or(settings.spin),
                "hues" => {
                    for (tool, hue) in value.split(',').enumerate() {
                        if let Ok(hue) = hue.parse() {
                            settings.set("hue", tool, hue);
                        }
                    }
                }
                _ => {
                    if let Ok(n) = value.parse() {
                        settings.set(key, 0, n);
                    }
                }
            }
        }
        settings
    }

    pub fn serialize(&self) -> String {
        let tiles: Vec<String> = self.tiles.iter().map(usize::to_string).collect();
        let hues: Vec<String> = self.hues.iter().map(i32::to_string).collect();
        let more = format!(
            "restore={}\nmini_on_top={}\npictures={}\nspin={}\nhues={}\ndyno_points={}\ndyno_grid={}\ndyno_line={}\nreverse_count={}\nreverse_limit={}\npiston_warning={}\ngear_zoom_out={}\ncheck_updates={}\n",
            u8::from(self.restore),
            u8::from(self.mini_on_top),
            bits(&self.pictures),
            bits(&self.spin),
            hues.join(","),
            u8::from(self.dyno_points),
            u8::from(self.dyno_grid),
            self.dyno_line,
            self.reverse_count,
            self.reverse_limit,
            u8::from(self.piston_warning),
            u8::from(self.gear_zoom_out),
            u8::from(self.check_updates),
        );
        let main = format!(
            "theme={}\naccent={}\ntools={}\nfields={}\ncolumns={}\nreference_min={}\nreference_max={}\ncollapsed={}\nchart={}\ndrawing={}\nchart_size={}\nmotion={}\nbackground_motion={}\nlayout={}\n",
            self.theme,
            self.accent,
            tiles.join(","),
            bits(&self.fields),
            bits(&self.columns),
            self.reference_min,
            self.reference_max,
            u8::from(self.collapsed),
            u8::from(self.chart),
            u8::from(self.drawing),
            self.chart_size,
            u8::from(self.motion),
            u8::from(self.background_motion),
            self.layout
        );
        let locks: String = self
            .locks
            .iter()
            .enumerate()
            .filter_map(|(tool, view)| {
                view.map(|[turn, yaw, pitch, zoom]| {
                    format!("lock={tool},{turn},{yaw},{pitch},{zoom}\n")
                })
            })
            .collect();
        let saved: String = self
            .saved_layouts
            .iter()
            .map(|s| {
                let tools: Vec<String> = s.tiles.iter().map(usize::to_string).collect();
                format!("saved={}|{}|{}\n", s.name, tools.join(","), s.layout)
            })
            .collect();
        let favourites: String = self
            .favourites
            .iter()
            .map(|name| format!("favourite={name}\n"))
            .collect();
        main + &more + &locks + &saved + &favourites
    }

    pub fn load(path: &Path) -> Self {
        fs::read_to_string(path).map_or_else(|_| Self::default(), |text| Self::parse(&text))
    }

    /// Writes through a temporary file so a crash cannot leave half a file.
    pub fn save(&self, path: &Path) -> io::Result<()> {
        if let Some(directory) = path.parent() {
            fs::create_dir_all(directory)?;
        }
        let temporary = path.with_extension("tmp");
        fs::write(&temporary, self.serialize())?;
        fs::rename(temporary, path)
    }
}

/// `PC_MULTITOOL_CONFIG` overrides the per-user location.
pub fn path() -> Option<PathBuf> {
    let var = |name| std::env::var_os(name).map(PathBuf::from);
    if let Some(path) = var("PC_MULTITOOL_CONFIG") {
        return Some(path);
    }
    let base = if cfg!(windows) {
        var("APPDATA")
    } else if cfg!(target_os = "macos") {
        var("HOME").map(|home| home.join("Library/Application Support"))
    } else {
        var("XDG_CONFIG_HOME").or_else(|| var("HOME").map(|home| home.join(".config")))
    };
    base.map(|base| base.join("pc-multitool-desktop/settings.conf"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn everything_survives_a_save_and_load() {
        let settings = Settings {
            theme: 5,
            accent: 2,
            tiles: vec![4, 0],
            fields: [true, false, true, false, true, false],
            columns: [false, true, true, true, true, false],
            reference_min: "7".into(),
            reference_max: "40".into(),
            collapsed: true,
            chart: false,
            drawing: false,
            chart_size: 2,
            motion: false,
            background_motion: true,
            layout: "r(0,3)".into(),
            restore: false,
            check_updates: false,
            mini_on_top: false,
            pictures: [false, true, false, true, false, true, false],
            spin: [true, false, true, false, true, false, true],
            hues: [6, 5, 4, 3, 2, 1, 0],
            dyno_points: false,
            dyno_grid: false,
            dyno_line: 2,
            reverse_count: 8,
            reverse_limit: 100,
            piston_warning: false,
            gear_zoom_out: true,
            locks: [
                None,
                Some([1.5, -0.6, 0.25, 1.4]),
                None,
                None,
                None,
                None,
                None,
            ],
            saved_layouts: vec![SavedLayout {
                name: "engine = big".into(),
                tiles: vec![1, 0],
                layout: String::new(),
            }],
            favourites: vec!["Truck".into()],
        };
        let path = std::env::temp_dir().join(format!("pcm-{}/settings.conf", std::process::id()));
        settings.save(&path).unwrap();
        assert_eq!(Settings::load(&path), settings);
        fs::remove_dir_all(path.parent().unwrap()).unwrap();
    }

    #[test]
    fn layouts_are_saved_replaced_and_applied() {
        let mut settings = Settings {
            tiles: vec![2, 0],
            layout: "r(2:600,0:400)".into(),
            ..Settings::default()
        };
        settings.save_layout("drive");
        settings.save_layout("drive");
        assert_eq!(settings.saved_layouts.len(), 1);
        let mut read = Settings::parse(&settings.serialize());
        assert_eq!(read.saved_layouts, settings.saved_layouts);
        read.tiles = vec![4];
        read.layout.clear();
        read.apply_layout(0);
        read.apply_layout(9);
        assert_eq!((read.tiles, read.layout), (vec![2, 0], settings.layout));
    }

    #[test]
    fn damaged_input_is_safe() {
        let settings = Settings::parse("theme=99\ntools=1,1,99,x\nfields=1\nnonsense");
        assert_eq!(settings.theme, 6);
        assert_eq!(settings.tiles, vec![1]);
        assert_eq!(settings.fields, [true; 6]);
    }

    #[test]
    fn options_stay_in_range() {
        let mut settings = Settings::default();
        settings.set("hue", 2, -4);
        settings.set("spin", 99, 0);
        settings.set("reverse_count", 0, 0);
        assert_eq!(settings.hues[2], 0);
        assert_eq!(settings.spin, [true; TOOL_COUNT]);
        assert_eq!(settings.reverse_count, 1);
    }

    #[test]
    fn locks_without_a_zoom_still_load() {
        let settings = Settings::parse("lock=1,2,0.5,0.25\nlock=2,1,0,0,9\nlock=3,1,2");
        assert_eq!(settings.locks[1], Some([2.0, 0.5, 0.25, 1.0]));
        assert_eq!(settings.locks[2], Some([1.0, 0.0, 0.0, 2.5]));
        assert_eq!(settings.locks[3], None);
    }

    #[test]
    fn old_tile_numbers_are_migrated() {
        assert_eq!(Settings::parse("tiles=1,0,6,2,7,8").tiles, vec![0, 1, 5, 6]);
    }

    #[test]
    fn tools_toggle_and_move() {
        let mut settings = Settings::default();
        settings.toggle_tool(0);
        settings.toggle_tool(3);
        settings.move_tool(3, -1);
        settings.move_tool(3, -1);
        assert_eq!(settings.tiles, vec![3, 0]);
        settings.toggle_tool(3);
        assert_eq!(settings.tiles, vec![0]);
        settings.toggle_tool(1);
        settings.toggle_tool(2);
        settings.arrange(&Node::read("c(2,r(1,0))").unwrap());
        assert_eq!(settings.tiles, [2, 1, 0]);
        // The saved arrangement follows swaps and closed tools.
        settings.move_tool(2, 1);
        assert_eq!(settings.layout, "c(1,r(2,0))");
        settings.toggle_tool(2);
        assert_eq!(settings.layout, "c(1,0)");
        assert_eq!(Settings::parse(&settings.serialize()), settings);
    }
}
