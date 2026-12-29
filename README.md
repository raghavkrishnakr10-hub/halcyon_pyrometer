# Halcyon Pyrometer

A single-screen 2D space-themed HTML5 Canvas game set in a sheltered cove tidepool environment. Regulate dual kiln zones by matching filament colors across two pyrometer nodes, protect three fragile cores from melting, manage your dual-battery dash system, and navigate receding moon-tide eddies in Level 2.

## How to Run

Open `index.html` directly in any modern browser, or serve the folder locally:

```bash
npx serve .
```

## Controls

| Action | Input |
| --- | --- |
| Move | `WASD` or `Arrow Keys` |
| High-Speed Dash | `Shift` (uses 1 battery cell) |
| Select Pyrometer Node | `1`, `2`, `Tab`, or `Click` |
| Change Filament Color | `C` (`Shift+C` reverse), `Right-Click`, or click color swatches |
| Verify Filament Match | `M` or `Enter` |
| Advance / Next Level | `N` |
| Beginner Guide | `H` |
| Instant Restart | `R` or click `↻ RESTART` in the HUD |

## Levels

- **Level 1 — Sheltered Cove**: Calm tidepool (no eddies), `3` matches required, `1.0x` thermal drift.
- **Level 2 — Receding Moon-Tide**: Active moving moon-tide eddies with swirl drag and solid collision, `4` matches required, `1.55x` thermal drift.

## Win & Lose Conditions

- **Victory**: Complete all required filament matches while keeping all 3 fragile cores intact.
- **Defeat**: Any fragile core exceeds its `760°K` melting threshold.

## Project Structure

- `index.html` — Main HTML document and `<canvas>` entry point
- `styles/main.css` — Responsive 16:9 viewport layout without scrollbars or distortion
- `src/main.js` — Complete game loop, rendering, physics, audio, UI/HUD, and level logic
