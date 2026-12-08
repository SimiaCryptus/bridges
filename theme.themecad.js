// ThemeCAD theme module for Bridges — open in https://pcad.cognotik.com/
// or solve directly with: node .themecad/themecad.mjs solve theme.themecad.js --strict --json
export default {
  project: 'Bridges',

  output: {
    css: 'styles/tokens.css',
    manifest: 'src/render/theme-manifest.js',
    prefix: 'color-',
    format: 'oklch',
    scope: ':root',
    switchMode: ['attribute'],
    defaultTheme: 'mainMenu',
    fallback: false,
  },

  pcad: `# Bridges — parametric OKLab colour system (8 Canonical Core + 2 Tier C signature themes)
# Controls both the HUD/Settings stylesheets and the Three.js 3D board via CSS custom properties.
space oklab
units none deg
gamut srgb

var s1Step        = 0.025  locked  # canvas -> surface1 (HUD panel & settings dialog)
var s2Step        = 0.065  locked  # canvas -> surface2 (buttons & inputs)
var s3Step        = 0.11   locked  # canvas -> surface3 (button hover & active controls)
var hoverStep     = 0.06   locked  # brand -> brandHover lightness delta
var accentDH      = 150    locked  # colour-theory hue harmony from brand (180 comp, +-150 split, +-120 triadic)
var accentC       = 0.14   locked  # secondary accent chroma
var accentL       = 0.78   locked  # target lightness for secondary accent
var textL         = 0.94   locked  # target lightness for primary body text
var mutedL        = 0.74   locked  # target lightness for muted labels & hints
var borderL       = 0.56   locked  # target lightness for UI borders
var onBrandL      = 0.18   locked  # target lightness for text on primary buttons
var onAccentL     = 0.18   locked  # target lightness for text on accent surfaces
var linkL         = 0.82   locked  # target lightness for links
var statusL       = 0.80   locked  # target lightness for status badges & warnings
var textFloor     = 7      locked  # AAA body text
var mutedFloor    = 4.5    locked  # AA muted labels & hints
var borderFloor   = 3      locked  # UI borders
var onBrandFloor  = 4.5    locked  # AA text on primary buttons
var onAccentFloor = 4.5    locked  # AA text on accent surfaces
var linkFloor     = 4.5    locked  # AA link contrast against canvas
var statusFloor   = 4.5    locked  # AA status badges & low-clock warning

# ---- inputs (mainMenu = default dark, preserves original Bridges Slate palette) -------
point canvas       at #14171c              anchor      # html/body & 3D scene background
point brand        at #7cc4ff              anchor      # primary buttons, focus, active accents
point player0      at #e5484d              anchor      # Player 1 cells, links, bridges, swatch
point player1      at #3b82f6              anchor      # Player 2 cells, links, bridges, swatch
point player2      at #eab308              anchor      # Player 3 cells, links, bridges, swatch
point sceneTable   at #1b1f26              anchor      # 3D table plane
point sceneRail    at #2b313b              anchor      # 3D neutral border rails (Go mode)
point sceneEmpty   at #3a4250              anchor      # 3D unclaimed board tiles
point sceneCut     at #0a0a0c              anchor      # 3D severed chord decal under bridge
point sceneSky     at #dde6ff              anchor      # Hemisphere sky light
point sceneGround  at #30281c              anchor      # Hemisphere ground light
point sceneSun     at #ffffff              anchor      # Directional key light
point readingGray  at oklch(92% 0.014 256) orientation # Hue/chroma family for text & borders
point statusGreen  at oklch(80% 0.14 148)  orientation # Hue family for clean badge
point statusAmber  at oklch(82% 0.13 80)   orientation # Hue family for pinched/warn badge
point statusRed    at oklch(74% 0.17 24)   orientation # Hue family for low-clock danger

# ---- derived outputs (seeds = mainMenu) ------------------------------------
point surface1   at oklch(23% 0.012 256)  derived  # HUD panel & settings dialog
point surface2   at oklch(27% 0.012 256)  derived  # buttons & select controls
point surface3   at oklch(32% 0.012 256)  derived  # button hover & active states
point text       at oklch(94% 0.014 256)  derived  # primary HUD copy
point textMuted  at oklch(74% 0.014 256)  derived  # secondary captions & hints
point border     at oklch(56% 0.014 256)  derived  # panel & control outlines
point brandHover at oklch(85% 0.11 245)   derived  # hover state for primary brand controls
point accent     at oklch(78% 0.14 39)    derived  # colour-theory harmony secondary accent
point onBrand    at oklch(18% 0.015 245)  derived  # text on primary / active buttons
point onAccent   at oklch(18% 0.015 39)   derived  # text on accent surfaces
point link       at oklch(82% 0.12 245)   derived  # interactive link foreground
point success    at oklch(80% 0.14 148)   derived  # clean-board badge foreground
point warning    at oklch(82% 0.13 80)    derived  # pinched-board & warning foreground
point danger     at oklch(74% 0.17 24)    derived  # low-clock danger foreground

# ---- surfaces: lightness offsets from canvas, canvas hue & chroma -------
dL canvas surface1 = s1Step
dL canvas surface2 = s2Step
dL canvas surface3 = s3Step
lock H canvas surface1 surface2 surface3 weight 0.3
lock C canvas surface1 surface2 surface3 weight 0.3

# ---- reading family: tinted neutral text, muted & borders ---------------
lock H readingGray text textMuted border weight 0.3
lock C readingGray text textMuted border weight 0.3
L text      = textL   weight 0.2
L textMuted = mutedL  weight 0.2
L border    = borderL weight 0.2
contrast text canvas      >= textFloor
contrast textMuted canvas >= mutedFloor
contrast border canvas    >= borderFloor

# ---- brand hover & link -------------------------------------------------
dL brand brandHover = hoverStep
lock H brand brandHover weight 0.4
lock C brand brandHover weight 0.15

lock H brand link weight 0.3
C link = 0.12 weight 0.2
L link = linkL weight 0.2
contrast link canvas >= linkFloor

# ---- colour-theory secondary accent -------------------------------------
dH brand accent = accentDH
C accent = accentC
L accent = accentL weight 0.2
contrast accent canvas >= 4.5

# ---- on-brand & on-accent foregrounds -----------------------------------
lock H brand onBrand weight 0.2
C onBrand = 0.015
L onBrand = onBrandL weight 0.2
contrast onBrand brand >= onBrandFloor

lock H readingGray onAccent weight 0.2
C onAccent = 0.015
L onAccent = onAccentL weight 0.2
contrast onAccent accent >= onAccentFloor

# ---- semantic status colours --------------------------------------------
lock H statusGreen success weight 0.4
C success = 0.14 weight 0.2
L success = statusL weight 0.2
contrast success canvas >= statusFloor

lock H statusAmber warning weight 0.4
C warning = 0.13 weight 0.2
L warning = statusL weight 0.2
contrast warning canvas >= statusFloor

lock H statusRed danger weight 0.4
C danger = 0.16 weight 0.2
L danger = statusL weight 0.2
contrast danger canvas >= statusFloor

# =========================================================================
# CANONICAL CORE — DARK THEMES
# =========================================================================

theme mainMenu {
  canvas at #14171c
  brand  at #7cc4ff
}

theme hydroZone {
  canvas       at oklch(22% 0.062 252)
  brand        at oklch(84% 0.135 202)
  player0      at oklch(66% 0.19 28)
  player1      at oklch(76% 0.15 198)
  player2      at oklch(84% 0.15 88)
  sceneTable   at oklch(26% 0.065 252)
  sceneRail    at oklch(42% 0.075 245)
  sceneEmpty   at oklch(36% 0.058 248)
  sceneCut     at oklch(14% 0.04 252)
  sceneSky     at oklch(92% 0.045 235)
  sceneGround  at oklch(24% 0.05 255)
  sceneSun     at oklch(98% 0.015 220)
  readingGray  at oklch(94% 0.022 242)
  var s1Step   = 0.035
  var s2Step   = 0.075
  var s3Step   = 0.12
  var hoverStep = 0.05
  var accentDH = 180
  var accentC  = 0.14
  var accentL  = 0.80
  var linkL    = 0.84
  var statusL  = 0.82
  surface1   at oklch(25.5% 0.062 252)
  surface2   at oklch(29.5% 0.062 252)
  surface3   at oklch(34% 0.062 252)
  text       at oklch(94% 0.022 242)
  textMuted  at oklch(76% 0.022 242)
  border     at oklch(58% 0.022 242)
  brandHover at oklch(89% 0.12 202)
  accent     at oklch(80% 0.14 22)
  onBrand    at oklch(18% 0.015 202)
  onAccent   at oklch(18% 0.015 22)
  link       at oklch(84% 0.12 202)
  success    at oklch(82% 0.14 148)
  warning    at oklch(82% 0.13 80)
  danger     at oklch(78% 0.16 24)
}

theme jungleBiome {
  canvas       at oklch(21% 0.036 158)
  brand        at oklch(88% 0.18 130)
  player0      at oklch(62% 0.18 28)
  player1      at oklch(68% 0.14 236)
  player2      at oklch(84% 0.16 92)
  sceneTable   at oklch(25% 0.040 158)
  sceneRail    at oklch(38% 0.048 154)
  sceneEmpty   at oklch(36% 0.036 156)
  sceneCut     at oklch(12% 0.025 160)
  sceneSky     at oklch(93% 0.038 152)
  sceneGround  at oklch(24% 0.032 156)
  sceneSun     at oklch(97% 0.035 95)
  readingGray  at oklch(94% 0.016 158)
  var s1Step   = 0.035
  var s2Step   = 0.075
  var s3Step   = 0.12
  var hoverStep = 0.05
  var accentDH = 120
  var accentC  = 0.13
  var accentL  = 0.78
  var linkL    = 0.84
  var statusL  = 0.80
  surface1   at oklch(24.5% 0.036 158)
  surface2   at oklch(28.5% 0.036 158)
  surface3   at oklch(33% 0.036 158)
  text       at oklch(94% 0.016 158)
  textMuted  at oklch(74% 0.016 158)
  border     at oklch(56% 0.016 158)
  brandHover at oklch(93% 0.14 130)
  accent     at oklch(78% 0.13 250)
  onBrand    at oklch(18% 0.015 130)
  onAccent   at oklch(18% 0.015 250)
  link       at oklch(84% 0.12 130)
  success    at oklch(80% 0.14 148)
  warning    at oklch(80% 0.13 80)
  danger     at oklch(76% 0.16 24)
}

theme synthwave {
  canvas       at oklch(18% 0.055 292)
  brand        at oklch(74% 0.22 338)
  player0      at oklch(66% 0.24 345)
  player1      at oklch(78% 0.15 202)
  player2      at oklch(88% 0.18 96)
  sceneTable   at oklch(22% 0.062 294)
  sceneRail    at oklch(36% 0.09 305)
  sceneEmpty   at oklch(32% 0.055 288)
  sceneCut     at oklch(10% 0.04 295)
  sceneSky     at oklch(74% 0.14 275)
  sceneGround  at oklch(18% 0.07 315)
  sceneSun     at oklch(94% 0.04 210)
  readingGray  at oklch(94% 0.022 292)
  var s1Step    = 0.035
  var s2Step    = 0.075
  var s3Step    = 0.12
  var hoverStep = 0.06
  var accentDH  = -140
  var accentC   = 0.15
  var accentL   = 0.82
  var onBrandL  = 0.14
  var onAccentL = 0.14
  var linkL     = 0.80
  var statusL   = 0.80
  surface1   at oklch(21.5% 0.055 292)
  surface2   at oklch(25.5% 0.055 292)
  surface3   at oklch(30% 0.055 292)
  text       at oklch(94% 0.022 292)
  textMuted  at oklch(74% 0.022 292)
  border     at oklch(56% 0.022 292)
  brandHover at oklch(80% 0.18 338)
  accent     at oklch(82% 0.15 198)
  onBrand    at oklch(14% 0.015 338)
  onAccent   at oklch(14% 0.015 198)
  link       at oklch(80% 0.14 338)
  success    at oklch(80% 0.14 148)
  warning    at oklch(80% 0.13 80)
  danger     at oklch(76% 0.16 24)
}

theme hardcoreMode {
  canvas       at #000000
  brand        at #00ff66
  player0      at #ff2e2e
  player1      at #00d4ff
  player2      at #ffe600
  sceneTable   at #141414
  sceneRail    at #d4d4d4
  sceneEmpty   at #383838
  sceneCut     at #000000
  sceneSky     at #ffffff
  sceneGround  at #404040
  sceneSun     at #ffffff
  readingGray  at oklch(100% 0 0)
  var s1Step    = 0.16
  var s2Step    = 0.24
  var s3Step    = 0.32
  var hoverStep = -0.08
  var accentDH  = 180
  var accentC   = 0.18
  var accentL   = 0.72
  var textL     = 0.99
  var mutedL    = 0.84
  var borderL   = 0.72
  var onBrandL  = 0.12
  var onAccentL = 0.12
  var linkL     = 0.88
  var statusL   = 0.84
  surface1   at oklch(16% 0 0)
  surface2   at oklch(24% 0 0)
  surface3   at oklch(32% 0 0)
  text       at oklch(99% 0 0)
  textMuted  at oklch(84% 0 0)
  border     at oklch(72% 0 0)
  brandHover at oklch(79% 0.22 148)
  accent     at oklch(72% 0.18 328)
  onBrand    at oklch(12% 0.015 150)
  onAccent   at oklch(12% 0.005 0)
  link       at oklch(88% 0.14 148)
  success    at oklch(84% 0.16 148)
  warning    at oklch(88% 0.15 88)
  danger     at oklch(76% 0.20 24)
}

# =========================================================================
# CANONICAL CORE — LIGHT THEMES
# =========================================================================

theme newGame {
  canvas       at #f4f1ea
  brand        at oklch(48% 0.15 256)
  player0      at #d62828
  player1      at #1d4ed8
  player2      at #f59e0b
  sceneTable   at #e8e3d8
  sceneRail    at #b8ad9c
  sceneEmpty   at #ffffff
  sceneCut     at #2b2620
  sceneSky     at #ffffff
  sceneGround  at #c8bfa8
  sceneSun     at #fffaf0
  readingGray  at oklch(24% 0.016 78)
  var s1Step    = -0.025
  var s2Step    = -0.06
  var s3Step    = -0.10
  var hoverStep = -0.06
  var accentDH  = 165
  var accentC   = 0.13
  var accentL   = 0.44
  var textL     = 0.22
  var mutedL    = 0.44
  var borderL   = 0.54
  var onBrandL  = 0.98
  var onAccentL = 0.98
  var linkL     = 0.44
  var statusL   = 0.44
  surface1   at oklch(93% 0.012 85)
  surface2   at oklch(89.5% 0.012 85)
  surface3   at oklch(85.5% 0.012 85)
  text       at oklch(22% 0.016 78)
  textMuted  at oklch(44% 0.016 78)
  border     at oklch(54% 0.016 78)
  brandHover at oklch(42% 0.15 256)
  accent     at oklch(44% 0.13 61)
  onBrand    at oklch(98% 0.015 256)
  onAccent   at oklch(98% 0.015 61)
  link       at oklch(44% 0.14 256)
  success    at oklch(44% 0.14 148)
  warning    at oklch(44% 0.13 72)
  danger     at oklch(44% 0.16 24)
}

theme questLog {
  canvas       at oklch(92% 0.032 68)
  brand        at oklch(48% 0.145 36)
  player0      at oklch(52% 0.18 26)
  player1      at oklch(46% 0.15 242)
  player2      at oklch(66% 0.15 80)
  sceneTable   at oklch(86% 0.038 66)
  sceneRail    at oklch(60% 0.062 56)
  sceneEmpty   at oklch(98% 0.014 74)
  sceneCut     at oklch(24% 0.032 48)
  sceneSky     at oklch(98% 0.018 75)
  sceneGround  at oklch(76% 0.044 64)
  sceneSun     at oklch(99% 0.016 80)
  readingGray  at oklch(24% 0.025 52)
  var s1Step    = -0.03
  var s2Step    = -0.065
  var s3Step    = -0.105
  var hoverStep = -0.06
  var accentDH  = 180
  var accentC   = 0.13
  var accentL   = 0.42
  var textL     = 0.22
  var mutedL    = 0.43
  var borderL   = 0.52
  var onBrandL  = 0.98
  var onAccentL = 0.98
  var linkL     = 0.42
  var statusL   = 0.42
  surface1   at oklch(89% 0.032 68)
  surface2   at oklch(85.5% 0.032 68)
  surface3   at oklch(81.5% 0.032 68)
  text       at oklch(22% 0.025 52)
  textMuted  at oklch(43% 0.025 52)
  border     at oklch(52% 0.025 52)
  brandHover at oklch(42% 0.14 36)
  accent     at oklch(42% 0.13 216)
  onBrand    at oklch(98% 0.015 36)
  onAccent   at oklch(98% 0.015 216)
  link       at oklch(42% 0.13 36)
  success    at oklch(42% 0.14 148)
  warning    at oklch(42% 0.13 70)
  danger     at oklch(42% 0.16 24)
}

theme powerUp {
  canvas       at oklch(93% 0.028 128)
  brand        at oklch(44% 0.125 148)
  player0      at oklch(54% 0.19 28)
  player1      at oklch(46% 0.15 258)
  player2      at oklch(68% 0.15 86)
  sceneTable   at oklch(87% 0.034 130)
  sceneRail    at oklch(58% 0.052 138)
  sceneEmpty   at oklch(99% 0.010 126)
  sceneCut     at oklch(22% 0.025 142)
  sceneSky     at oklch(99% 0.012 125)
  sceneGround  at oklch(78% 0.038 132)
  sceneSun     at oklch(99% 0.015 95)
  readingGray  at oklch(24% 0.022 145)
  var s1Step    = -0.03
  var s2Step    = -0.065
  var s3Step    = -0.105
  var hoverStep = -0.06
  var accentDH  = 180
  var accentC   = 0.14
  var accentL   = 0.43
  var textL     = 0.22
  var mutedL    = 0.44
  var borderL   = 0.54
  var onBrandL  = 0.98
  var onAccentL = 0.98
  var linkL     = 0.42
  var statusL   = 0.43
  surface1   at oklch(90% 0.028 128)
  surface2   at oklch(86.5% 0.028 128)
  surface3   at oklch(82.5% 0.028 128)
  text       at oklch(22% 0.022 145)
  textMuted  at oklch(44% 0.022 145)
  border     at oklch(54% 0.022 145)
  brandHover at oklch(38% 0.12 148)
  accent     at oklch(43% 0.14 328)
  onBrand    at oklch(98% 0.015 148)
  onAccent   at oklch(98% 0.015 328)
  link       at oklch(42% 0.12 148)
  success    at oklch(43% 0.14 148)
  warning    at oklch(43% 0.13 72)
  danger     at oklch(43% 0.16 24)
}

# =========================================================================
# TIER C — BRIDGES SIGNATURE THEMES
# =========================================================================

theme rosewood {
  canvas       at oklch(20% 0.050 350)
  brand        at oklch(82% 0.12 64)
  player0      at oklch(60% 0.20 20)
  player1      at oklch(70% 0.13 196)
  player2      at oklch(84% 0.14 82)
  sceneTable   at oklch(24% 0.055 352)
  sceneRail    at oklch(40% 0.060 20)
  sceneEmpty   at oklch(34% 0.045 354)
  sceneCut     at oklch(12% 0.030 350)
  sceneSky     at oklch(94% 0.038 35)
  sceneGround  at oklch(24% 0.045 352)
  sceneSun     at oklch(97% 0.022 65)
  readingGray  at oklch(94% 0.016 15)
  var s1Step    = 0.035
  var s2Step    = 0.075
  var s3Step    = 0.12
  var hoverStep = 0.05
  var accentDH  = 150
  var accentC   = 0.12
  var accentL   = 0.78
  var linkL     = 0.82
  var statusL   = 0.80
  surface1   at oklch(23.5% 0.050 350)
  surface2   at oklch(27.5% 0.050 350)
  surface3   at oklch(32% 0.050 350)
  text       at oklch(94% 0.016 15)
  textMuted  at oklch(74% 0.016 15)
  border     at oklch(56% 0.016 15)
  brandHover at oklch(87% 0.11 64)
  accent     at oklch(78% 0.12 214)
  onBrand    at oklch(18% 0.015 64)
  onAccent   at oklch(18% 0.015 214)
  link       at oklch(82% 0.12 64)
  success    at oklch(80% 0.14 148)
  warning    at oklch(80% 0.13 80)
  danger     at oklch(76% 0.16 24)
}

theme sakura {
  canvas       at oklch(94% 0.022 14)
  brand        at oklch(46% 0.155 348)
  player0      at oklch(54% 0.20 16)
  player1      at oklch(48% 0.13 218)
  player2      at oklch(68% 0.15 80)
  sceneTable   at oklch(89% 0.026 14)
  sceneRail    at oklch(62% 0.045 8)
  sceneEmpty   at oklch(99% 0.008 16)
  sceneCut     at oklch(24% 0.026 350)
  sceneSky     at oklch(99% 0.010 18)
  sceneGround  at oklch(80% 0.030 12)
  sceneSun     at oklch(99% 0.012 60)
  readingGray  at oklch(24% 0.020 350)
  var s1Step    = -0.028
  var s2Step    = -0.062
  var s3Step    = -0.10
  var hoverStep = -0.06
  var accentDH  = -150
  var accentC   = 0.12
  var accentL   = 0.44
  var textL     = 0.22
  var mutedL    = 0.44
  var borderL   = 0.54
  var onBrandL  = 0.98
  var onAccentL = 0.98
  var linkL     = 0.44
  var statusL   = 0.44
  surface1   at oklch(91.2% 0.022 14)
  surface2   at oklch(87.8% 0.022 14)
  surface3   at oklch(84% 0.022 14)
  text       at oklch(22% 0.020 350)
  textMuted  at oklch(44% 0.020 350)
  border     at oklch(54% 0.020 350)
  brandHover at oklch(40% 0.15 348)
  accent     at oklch(44% 0.12 198)
  onBrand    at oklch(98% 0.015 348)
  onAccent   at oklch(98% 0.015 198)
  link       at oklch(44% 0.13 348)
  success    at oklch(44% 0.14 148)
  warning    at oklch(44% 0.13 72)
  danger     at oklch(44% 0.16 24)
}

solver gauss-newton iterations 200 tolerance 1e-6`,

  preview: {
    html: `<div class="panel">
  <div class="head"><strong>Bridges</strong><span class="badge clean">clean</span></div>
  <div class="seat active"><i class="dot p0"></i><b>Player 1</b><span class="muted">4 to connect</span></div>
  <div class="seat"><i class="dot p1"></i><b>Player 2</b><span class="muted">5 to connect</span></div>
  <div class="seat"><i class="dot p2"></i><b>Player 3</b><span class="danger">0:08</span></div>
  <div class="actions">
    <span class="btn">Undo</span>
    <span class="btn primary">Settings</span>
    <span class="btn accent">Theme</span>
  </div>
</div>
<div class="panel">
  <span class="badge pinched">pinched · deg 4</span>
  <p class="warn">Changing board or rules starts a new game.</p>
</div>`,
    css: `body { margin: 0; padding: 20px; font: 14px/1.5 system-ui, sans-serif; background: var(--color-canvas); color: var(--color-text); }
.panel { background: var(--color-surface-1); border: 1px solid color-mix(in oklab, var(--color-border) 45%, transparent); border-radius: 12px; padding: 12px; margin-bottom: 12px; }
.head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; }
.seat { display: flex; align-items: center; gap: 8px; padding: 4px 6px; border-radius: 6px; margin: 4px 0; }
.seat.active { background: color-mix(in oklab, var(--color-text) 8%, transparent); outline: 1px solid color-mix(in oklab, var(--color-border) 45%, transparent); }
.dot { width: 12px; height: 12px; border-radius: 50%; display: inline-block; }
.p0 { background: var(--color-player-0); }
.p1 { background: var(--color-player-1); }
.p2 { background: var(--color-player-2); }
.muted { color: var(--color-text-muted); margin-left: auto; font-size: 12px; }
.danger { color: var(--color-danger); margin-left: auto; font-weight: 600; }
.actions { display: flex; gap: 8px; margin-top: 10px; }
.btn { background: var(--color-surface-2); border: 1px solid color-mix(in oklab, var(--color-border) 45%, transparent); border-radius: 8px; padding: 5px 10px; font-size: 13px; }
.btn.primary { background: var(--color-brand); color: var(--color-on-brand); border-color: transparent; font-weight: 600; }
.btn.accent { background: color-mix(in oklab, var(--color-accent) 18%, transparent); color: var(--color-accent); border-color: color-mix(in oklab, var(--color-accent) 45%, transparent); }
.badge { padding: 2px 8px; border-radius: 999px; font-size: 12px; font-weight: 600; }
.badge.clean { background: color-mix(in oklab, var(--color-success) 18%, var(--color-surface-1)); color: var(--color-success); }
.badge.pinched { background: color-mix(in oklab, var(--color-warning) 18%, var(--color-surface-1)); color: var(--color-warning); }
.warn { color: var(--color-warning); font-size: 12px; margin: 8px 0 0; }`,
  },
};
