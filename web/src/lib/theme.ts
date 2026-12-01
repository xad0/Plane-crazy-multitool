// Palettes match the desktop and terminal apps.
export type ThemeName = "catppuccin-latte" | "catppuccin-frappe" | "catppuccin-macchiato" | "catppuccin-mocha" | "nord" | "gruvbox" | "solid";
export type Palette = { bg: string; surface: string; panel: string; text: string; muted: string; border: string };

export const THEMES: Record<ThemeName, Palette> = {
  "catppuccin-latte":     { bg: "#eff1f5", surface: "#e6e9ef", panel: "#ccd0da", text: "#4c4f69", muted: "#6c6f85", border: "#9ca0b0" },
  "catppuccin-frappe":    { bg: "#303446", surface: "#292c3c", panel: "#414559", text: "#c6d0f5", muted: "#a5adce", border: "#737994" },
  "catppuccin-macchiato": { bg: "#24273a", surface: "#1e2030", panel: "#363a4f", text: "#cad3f5", muted: "#a5adcb", border: "#6e738d" },
  "catppuccin-mocha":     { bg: "#11111b", surface: "#181825", panel: "#1e1e2e", text: "#cdd6f4", muted: "#7f849c", border: "#45475a" },
  nord:                   { bg: "#2e3440", surface: "#3b4252", panel: "#434c5e", text: "#eceff4", muted: "#88c0d0", border: "#4c566a" },
  gruvbox:                { bg: "#1d2021", surface: "#282828", panel: "#3c3836", text: "#ebdbb2", muted: "#a89984", border: "#504945" },
  solid:                  { bg: "#080808", surface: "#101010", panel: "#151515", text: "#eeeeee", muted: "#777777", border: "#303030" },
};

export const THEME_OPTIONS: Array<[ThemeName, string]> = [
  ["catppuccin-latte", "Catppuccin Latte"], ["catppuccin-frappe", "Catppuccin Frappé"], ["catppuccin-macchiato", "Catppuccin Macchiato"],
  ["catppuccin-mocha", "Catppuccin Mocha"], ["nord", "Nord"], ["gruvbox", "Gruvbox"], ["solid", "Solid"],
];

// Index order is shared with the desktop app: 0 green, 1 blue, 2 purple, 3 red, 4 orange, 5 cyan, 6 pink.
export const ACCENTS = ["green", "blue", "purple", "red", "orange", "cyan", "pink"] as const;
export type Accent = typeof ACCENTS[number];

const DARK_HUES = ["#a6e3a1", "#89b4fa", "#cba6f7", "#f38ba8", "#fab387", "#89dceb", "#f5c2e7"];
// The light theme needs darker hues to stay readable.
const LIGHT_HUES = ["#40a02b", "#1e66f5", "#8839ef", "#d20f39", "#fe640b", "#04a5e5", "#ea76cb"];

export const hueColor = (theme: ThemeName, index: number) => (theme === "catppuccin-latte" ? LIGHT_HUES : DARK_HUES)[index] ?? DARK_HUES[0];

export function applyTheme(theme: ThemeName, accent: Accent, motion: boolean) {
  const root = document.documentElement, palette = THEMES[theme] ?? THEMES["catppuccin-mocha"];
  const light = theme === "catppuccin-latte";
  root.dataset.theme = theme;
  root.dataset.motion = motion ? "on" : "off";
  root.style.colorScheme = light ? "light" : "dark";
  for (const [name, value] of Object.entries(palette)) root.style.setProperty(`--${name}`, value);
  for (let i = 0; i < ACCENTS.length; i++) root.style.setProperty(`--hue-${i}`, hueColor(theme, i));
  root.style.setProperty("--accent", hueColor(theme, Math.max(0, ACCENTS.indexOf(accent))));
  root.style.setProperty("--on-accent", light ? "#ffffff" : "#11111b");
  root.style.setProperty("--warn", light ? "#df8e1d" : "#f9e2af");
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", palette.bg);
}
