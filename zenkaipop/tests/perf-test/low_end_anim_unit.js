// Verify low-end / reduced-effects animation smoothing and offscreen FBO gating.
//   deno run --unstable-detect-cjs --allow-read tests/perf-test/low_end_anim_unit.js
"use strict"

const fs = require("fs")
const path = require("path")
const assert = require("assert")

const top = path.join(__dirname, "..", "..")
const read = rel => fs.readFileSync(path.join(top, rel), "utf8")

// 1. SettingsService exposes central animation tier helpers + FBO oversampling
const settings = read("services/SettingsService.qml")
assert.match(settings, /readonly property bool animationsEnabled:\s*root\.flag\("effects\.enabled"\)/)
assert.match(settings, /readonly property real animScale:\s*!root\.animationsEnabled\s*\?\s*0\.0\s*:\s*\(root\.reducedEffects\s*\?\s*0\.72\s*:\s*1\.0\)/)
assert.match(settings, /readonly property int fboOversample:\s*root\.reducedEffects\s*\?\s*1\s*:\s*2/)
assert.match(settings, /function animMs\(ms\)\s*\{\s*return root\.animationsEnabled\s*\?\s*Math\.max\(1,\s*Math\.round\(ms \* root\.animScale\)\)\s*:\s*0\s*\}/)

function simAnimMs(enabled, reduced, ms) {
    if (!enabled) return 0
    const scale = reduced ? 0.72 : 1.0
    return Math.max(1, Math.round(ms * scale))
}
assert.strictEqual(simAnimMs(false, false, 240), 0)
assert.strictEqual(simAnimMs(false, true, 240), 0)
assert.strictEqual(simAnimMs(true, true, 240), 173)
assert.strictEqual(simAnimMs(true, true, 1), 1)
assert.strictEqual(simAnimMs(true, false, 240), 240)

// 2. Interactive controls keep animations enabled on low-end (only snapped off when effects.enabled is false)
for (const rel of [
    "modules/common/widgets/Pill.qml",
    "modules/zenkai/phone/ZenkaiKey.qml",
    "modules/zenkai/bar/WorkspaceBadges.qml",
    "modules/zenkai/bar/TrayButton.qml"
]) {
    const src = read(rel)
    assert.match(src, /import qs\.services/, rel + " imports qs.services")
    assert.match(src, /SettingsService\.animationsEnabled/, rel + " gates on animationsEnabled")
    assert.match(src, /SettingsService\.animMs\(/, rel + " scales duration via animMs")
}

for (const rel of [
    "modules/common/widgets/Pill.qml",
    "modules/zenkai/phone/ZenkaiKey.qml",
    "modules/zenkai/bar/ZenkaiPopup.qml",
    "modules/zenkai/bar/WorkspaceBadges.qml"
]) {
    const src = read(rel)
    assert.match(src, /SettingsService\.reducedEffects[^?\n]*\?\s*Easing\.OutCubic\s*:\s*Easing\.OutBack/, rel + " uses OutCubic fallback under reducedEffects")
}

// 3. Offscreen FBOs gate on visibility and use SettingsService.fboOversample (1x low-end, 2x full)
const wp = read("modules/zenkai/wallpaperSelector/WallpaperFace.qml")
assert.match(wp, /layer\.enabled:\s*face\.visible/)
assert.match(wp, /SettingsService\.fboOversample/)
assert.match(wp, /animate:\s*face\.visible\s*&&\s*!face\.viewing/)
assert.match(wp, /running:\s*pageSpin\.visible\s*&&\s*face\.visible\s*&&\s*SettingsService\.animationsEnabled/)

const sf = read("modules/zenkai/settings/SettingsFace.qml")
assert.match(sf, /layer\.enabled:\s*face\.active/)
assert.match(sf, /SettingsService\.fboOversample/)

const epb = read("modules/zenkai/editMode/EditPresetBoard.qml")
assert.match(epb, /layer\.enabled:\s*tile\.visible\s*&&\s*photo\.status\s*===\s*Image\.Ready/)
assert.match(epb, /SettingsService\.fboOversample/)

// 4. Dock disables 32px Gaussian blur in reducedEffects and softens preset/magnifier timings
const dock = read("modules/zenkai/dock/Dock.qml")
assert.match(dock, /blurEnabled:\s*!SettingsService\.reducedEffects/)
assert.match(dock, /blurMax:\s*SettingsService\.reducedEffects\s*\?\s*0\s*:\s*32/)
assert.match(dock, /easing\.type:\s*SettingsService\.reducedEffects\s*\?\s*Easing\.OutCubic\s*:\s*Easing\.OutBack/)
assert.match(dock, /Behavior on magPointer[\s\S]{0,120}SettingsService\.animMs\(70\)/)

// 5. Overview tiles avoid live ScreencopyView resize transitions in reducedEffects
const tile = read("modules/zenkai/overview/OverviewWindowTile.qml")
assert.match(tile, /Behavior on width\s*\{\s*enabled:\s*SettingsService\.animationsEnabled\s*&&\s*!SettingsService\.reducedEffects/)
assert.match(tile, /Behavior on height\s*\{\s*enabled:\s*SettingsService\.animationsEnabled\s*&&\s*!SettingsService\.reducedEffects/)

// 6. Phones collapse multi-step elastic bounces into single smooth OutCubic slide in reducedEffects
const lp = read("modules/zenkai/launcher/LauncherPhone.qml")
assert.match(lp, /easing\.type:\s*SettingsService\.reducedEffects\s*\?\s*Easing\.OutCubic\s*:\s*Easing\.OutElastic/)
assert.match(lp, /to:\s*SettingsService\.reducedEffects\s*\?\s*0\s*:\s*-root\.bounce/)

const qp = read("modules/zenkai/quickPanel/QuickPanel.qml")
assert.match(qp, /easing\.type:\s*root\.launching\s*\?\s*Easing\.BezierSpline\s*:\s*\(SettingsService\.reducedEffects\s*\?\s*Easing\.OutCubic\s*:\s*Easing\.OutElastic\)/)

// 7. Infinite pulses/spinners reset cleanly when stopped
const rec = read("modules/zenkai/onScreenDisplay/RecordingIndicator.qml")
assert.match(rec, /onRunningChanged:\s*if\s*\(!running\)\s*dot\.opacity\s*=\s*1/)
const disc = read("modules/zenkai/bar/DiscordMemberRow.qml")
assert.match(disc, /onRunningChanged:\s*if\s*\(!running\)\s*bar\.level\s*=/)
const tray = read("modules/zenkai/editMode/EditTray.qml")
assert.match(tray, /onRunningChanged:\s*if\s*\(!running\)\s*busyGlyph\.rotation\s*=\s*0/)

console.log("low_end_anim_unit: all checks passed")
