package main

import (
	"image/color"
	"regexp"
	"strings"

	"charm.land/lipgloss/v2"
)

// toolHues mirrors the per-tool accent colors used by the desktop app, so
// each tool is recognizable in the TUI menus as well.
var toolHues = []string{
	"#89b4fa", // gear calculator
	"#cba6f7", // crank angle
	"#a6e3a1", // wheel
	"#fab387", // dyno
	"#f38ba8", // piston length
}

func toolHue(index int) color.Color {
	if index < 0 || index >= len(toolHues) {
		return lipgloss.Color("#7f849c")
	}
	return lipgloss.Color(toolHues[index])
}

// renderHints turns "[KEY] label    [KEY] label" text into keycap chips
// that wrap onto extra lines instead of breaking mid-hint. Groups are
// separated by two or more spaces.
func renderHints(p palette, width int, text string) string {
	if width < 1 {
		width = 1
	}

	chip :=
		lipgloss.NewStyle().
			Bold(true).
			Foreground(p.background).
			Background(p.accent)

	label :=
		lipgloss.NewStyle().
			Foreground(p.muted)

	var lines []string
	var current string
	currentWidth := 0

	for _, group := range splitHintGroups(text) {
		styled := renderHintGroup(group, chip, label)
		groupWidth := lipgloss.Width(styled)

		// A group wider than the whole area is split: the key chip stays on
		// its own line and the label wraps at word boundaries.
		if groupWidth > width {
			if currentWidth > 0 {
				lines = append(lines, current)
				current = ""
				currentWidth = 0
			}
			lines = append(lines, renderOversizedHint(group, chip, label, width))
			continue
		}

		if currentWidth > 0 &&
			currentWidth+2+groupWidth > width {
			lines = append(lines, current)
			current = ""
			currentWidth = 0
		}

		if currentWidth > 0 {
			current += "  "
			currentWidth += 2
		}

		current += styled
		currentWidth += groupWidth
	}

	if currentWidth > 0 {
		lines = append(lines, current)
	}

	return strings.Join(lines, "\n")
}

// renderOversizedHint lays out one hint group that is wider than the area:
// the key chip on the first line, then the label wrapped to the width.
func renderOversizedHint(group string, chip, label lipgloss.Style, width int) string {
	if strings.HasPrefix(group, "[") {
		if end := strings.Index(group, "]"); end > 0 {
			key := group[1:end]
			rest := strings.TrimSpace(group[end+1:])
			out := chip.Render(" " + key + " ")
			if rest != "" {
				out += "\n" + label.Width(width).Render(rest)
			}
			return out
		}
	}
	return label.Width(width).Render(group)
}

func splitHintGroups(text string) []string {
	var groups []string
	for _, part := range strings.Split(text, "  ") {
		part = strings.TrimSpace(part)
		if part != "" {
			groups = append(groups, part)
		}
	}
	return groups
}

func renderHintGroup(
	group string,
	chip lipgloss.Style,
	label lipgloss.Style,
) string {
	if strings.HasPrefix(group, "[") {
		if end := strings.Index(group, "]"); end > 0 {
			key := group[1:end]
			rest := strings.TrimSpace(group[end+1:])
			out := chip.Render(" " + key + " ")
			if rest != "" {
				out += " " + label.Render(rest)
			}
			return out
		}
	}
	return label.Render(group)
}

// clipScreen is the last line of defense against overflow: no rendered
// line may be wider than the terminal, and the frame may not be taller
// than the terminal, otherwise the top of the screen scrolls away.
func clipScreen(content string, width int, height int) string {
	if width < 1 || height < 1 {
		return content
	}
	return lipgloss.NewStyle().
		MaxWidth(width).
		MaxHeight(height).
		Render(content)
}

const (
	menuHintText    = "[↑↓] Select  [ENTER] Choose  [ESC] Back"
	menuPadX        = 3
	menuBorderWidth = 2
)

// menuGeometry describes where renderMenu draws its box. Mouse hit-testing
// uses the same numbers, so the two cannot drift apart.
type menuGeometry struct {
	left      int  // column of the box's left border
	width     int  // outer box width
	top       int  // row of the box's top border
	firstItem int  // row of the first menu item
	padY      int  // vertical padding inside the border
	hintGap   bool // blank row between the items and the hint line
}

// menuLayout drops vertical padding first, then the gap above the hints, when
// the menu would not fit in the terminal height.
func menuLayout(itemCount int, width int, height int) menuGeometry {
	boxWidth := 64
	if boxWidth > width {
		boxWidth = width
	}
	if boxWidth < 1 {
		boxWidth = 1
	}

	innerWidth := boxWidth - menuBorderWidth - 2*menuPadX
	if innerWidth < 1 {
		innerWidth = 1
	}
	hintLines := lipgloss.Height(
		renderHints(palette{}, innerWidth, menuHintText),
	)

	// border, title, blank, items, [blank], hints, border
	// plus one padding row above and below the content when there is room.
	rows := itemCount + hintLines + 5
	padY := 1
	hintGap := true
	if rows+2 > height {
		padY = 0
	}
	if rows > height {
		hintGap = false
		rows--
	}
	boxHeight := rows + 2*padY

	top := (height - boxHeight) / 2
	if top < 0 {
		top = 0
	}

	return menuGeometry{
		left:      (width - boxWidth) / 2,
		width:     boxWidth,
		top:       top,
		firstItem: top + 3 + padY,
		padY:      padY,
		hintGap:   hintGap,
	}
}

// homeTop is the row of the home screen's first line. The home content
// block is a fixed number of rows tall (see viewHome).
const homeBlockHeight = 16

func homeTop(height int) int {
	top := (height - homeBlockHeight) / 2
	if top < 0 {
		top = 0
	}
	return top
}

// calculatorLeftWidth is the left panel width of the two-panel tool screens
// (crank, wheel, piston). It matches the inline calculation in each view.
func calculatorLeftWidth(width int) int {
	leftWidth := width / 2
	if leftWidth < 30 {
		leftWidth = 30
	}
	if leftWidth > width-20 {
		leftWidth = width - 20
	}
	if leftWidth < 1 {
		leftWidth = 1
	}
	return leftWidth
}

// fitBarText returns a title and author that fit on one top-bar line of the
// given width. The author is dropped first, then the title is cut to fit.
func fitBarText(title, author string, width int) (string, string) {
	if lipgloss.Width(title)+1+lipgloss.Width(author) <= width {
		return title, author
	}
	limit := width - 1
	if limit < 0 {
		limit = 0
	}
	runes := []rune(title)
	for lipgloss.Width(string(runes)) > limit && len(runes) > 0 {
		runes = runes[:len(runes)-1]
	}
	return string(runes), ""
}

// toolPadY returns the vertical panel padding for a tool view. Short
// terminals drop the padding so the body keeps room for its content.
func toolPadY(height int) int {
	if height < 20 {
		return 0
	}
	return 1
}

// toolPadShift is how far tool content moves up when toolPadY drops its
// top padding. Mouse hit-tests use it to stay aligned with the render.
func toolPadShift(height int) int {
	return 1 - toolPadY(height)
}

var ansiReset = regexp.MustCompile(`\x1b\[0?m`)

// paintBG re-applies a background after every style reset in s. Lipgloss
// closes each styled span with a full reset, so any plain text or padding
// that follows an inner span would otherwise fall back to the terminal
// background and show as a black gap. A nil bg leaves s unchanged.
func paintBG(s string, bg color.Color) string {
	if bg == nil {
		return s
	}
	probe := lipgloss.NewStyle().Background(bg).Render("x")
	open := probe[:strings.Index(probe, "x")]

	var b strings.Builder
	last := 0
	for _, loc := range ansiReset.FindAllStringIndex(s, -1) {
		b.WriteString(s[last:loc[1]])
		last = loc[1]
		// A reset at the end of a line is left alone; the next line
		// opens its own background.
		if loc[1] < len(s) && s[loc[1]] != '\n' {
			b.WriteString(open)
		}
	}
	b.WriteString(s[last:])
	return b.String()
}

// solidBG returns c unless the appearance is transparent, in which case
// the terminal background shows through and no fill is applied.
func solidBG(m model, c color.Color) color.Color {
	if m.cfg.Appearance.Background == "transparent" {
		return nil
	}
	return c
}
