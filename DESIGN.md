# Hub design

Hebrew-first (RTL) catalog of interactive artifacts. The artifacts' own screenshots are the picture; the hub stays a quiet frame around them.

Direction: built from the existing brand (map hero, teal accent, sun logo) and the artifacts' own type (Frank Ruhl Libre + Heebo). Not compared against external sites.

Tokens live in [`assets/styles.css`](assets/styles.css) `:root`. Pages use the names, never raw values.

## Color

| Token | Light | Dark | Role |
|---|---|---|---|
| `--bg` | `#f4f1ea` | `#0f1412` | page ground (warm paper / map night) |
| `--surface` | `#fffdf8` | `#18201d` | cards, shell bar, menu |
| `--ink` | `#1c1a16` | `#ecebe6` | text |
| `--muted` | `#5c574d` | `#a7aca5` | secondary text, meta |
| `--line` | `#ddd6c8` | `#2c3531` | borders, dividers |
| `--accent` | `#0b6b63` | `#6fd3c7` | links, kind badge, current item, focus ring |
| `--on-accent` | `#ffffff` | `#0b1f1d` | text on accent |
| `--veil` | `rgb(10 16 14 / .86)` | same | hover layer over card images (white text) |
| `--hero-ground` | `#14231f` | same | hero band under the map image |

Only one accent. No gradients except the image-to-ground fades.

## Typography

| Use | Family | Size / line-height | Weight |
|---|---|---|---|
| Hero title | Frank Ruhl Libre | `clamp(32px, 6vw, 52px)` / 1.1 | 700 |
| Card title | Frank Ruhl Libre | 24px / 1.1 | 700 |
| Shell title | Frank Ruhl Libre | 19px / 1.1 | 700 |
| Hook | Heebo | 17px / 1.35 | 700 |
| Body | Heebo | 16px / 1.55 | 400 |
| Small, meta | Heebo | 13–15px / 1.4 | 400–500 |

Fallbacks: `Georgia, serif` and `system-ui, "Arial Hebrew", sans-serif`.

## Spacing and shape

- Scale: 4, 8, 12, 16, 20, 24, 32, 48 px. Gutters 16px; content width 1240px.
- Radius: `--radius` 14px (cards, panels), 10px (buttons, menu items), 999px (badges).
- Shadow: only on the mobile switcher sheet.
- Shell bar height `--bar` 56px. Side menu 260px.

## Components

| Component | Rules |
|---|---|
| Card | 16:10 screenshot, kind badge + title on a bottom fade. Fine pointer: hover/focus raises the veil with hook, up to 3 highlights and the CTA. Touch: the same text sits under the image. Whole card is one link to `#<id>`. |
| Shell | Opens on `#<id>`. Desktop: side menu (thumbnail, title, kind) + top bar (title, full screen, open ↗). ≤760px: bar with back →, title, "תוצרים", open ↗; the menu becomes a bottom sheet. |
| Buttons | 44px min height. Primary = accent fill; default = surface + line. Visible focus ring 3px accent. |
| Badge (`kind`) | accent fill, 13px bold, pill. |

## Imagery

- Each artifact ships `preview` (16:10, ≥640×400, webp). Without one the card shows a solid surface with the title.
- Hero: `assets/hero-map.webp` at 45% opacity over `--hero-ground`.
- No icon set; arrows are text glyphs (← ↗ →).

## Motion

Veil fade 250ms, image zoom 1.05 over 500ms. All off under `prefers-reduced-motion`.
