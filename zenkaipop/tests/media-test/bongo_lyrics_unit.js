// Verify BongoCat + MediaLyricsStrip components and their wiring in MediaPopup and DockMediaCard.
//   deno run --unstable-detect-cjs --allow-read tests/media-test/bongo_lyrics_unit.js
"use strict"

const fs = require("fs")
const path = require("path")
const assert = require("assert")

const top = path.join(__dirname, "..", "..")
const read = rel => fs.readFileSync(path.join(top, rel), "utf8")
const stripComments = s => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'])\/\/.*$/gm, "$1")

const bongo = read("modules/zenkai/mediaControls/BongoCat.qml")
const strip = read("modules/zenkai/mediaControls/MediaLyricsStrip.qml")
const popup = read("modules/zenkai/mediaControls/MediaPopup.qml")
const dockCard = read("modules/zenkai/dock/DockMediaCard.qml")

// 1. No hardcoded hex literals and no GPU blur/shape effects in new components
for (const [name, src] of [["BongoCat.qml", bongo], ["MediaLyricsStrip.qml", strip]]) {
    const clean = stripComments(src)
    const hexes = clean.match(/"#[0-9a-fA-F]{3,8}"/g) || []
    assert.deepStrictEqual(hexes, [], name + " must use Theme tokens instead of hex literals")
    assert.ok(!/QtQuick\.Shapes|MultiEffect|FastBlur|GaussianBlur/.test(clean), name + " avoids heavy GPU blur/shape effects")

    const noStr = clean.replace(/"(?:[^"\\]|\\.)*"/g, '""')
    for (const [o, c] of [["{", "}"], ["(", ")"], ["[", "]"]])
        assert.strictEqual(noStr.split(o).length, noStr.split(c).length, name + ": unbalanced " + o + c)
    const ids = [...clean.matchAll(/\bid:\s*(\w+)/g)].map(m => m[1])
    assert.strictEqual(new Set(ids).size, ids.length, name + ": duplicate id")
}

// 2. BongoCat reacts to playback, stops idle wakeups when paused/closed, and honors low-end settings
assert.match(bongo, /readonly property bool animating:\s*root\.active\s*&&\s*root\.playing\s*&&\s*SettingsService\.animationsEnabled/)
assert.match(bongo, /running:\s*root\.animating/)
assert.match(bongo, /onPlayingChanged:\s*if\s*\(!playing\)\s*beatStep\s*=\s*0/)
assert.match(bongo, /onActiveChanged:\s*if\s*\(!active\)\s*beatStep\s*=\s*0/)
assert.match(bongo, /SettingsService\.reducedEffects\s*\?\s*230\s*:\s*175/)
assert.match(bongo, /SettingsService\.animMs\(/)

// 3. MediaLyricsStrip integrates cleanly with LyricsService & LyricsMath and only runs while open
assert.match(strip, /LyricsService\.request\(/)
assert.match(strip, /LyricsService\.refresh\(\)/)
assert.match(strip, /LyricsService\.syncTotal\s*\/\s*1000/)
assert.match(strip, /LM\.observe\(/)
assert.match(strip, /LM\.pollTrust\(/)
assert.match(strip, /LM\.estimate\(/)
assert.match(strip, /LM\.lineIndexAt\(/)
assert.match(strip, /readonly property bool working:\s*root\.active\s*&&\s*root\.hasTrack/)

// 4. Both MediaPopup and DockMediaCard embed BongoCat and MediaLyricsStrip
assert.match(popup, /BongoCat\s*\{[\s\S]*playing:\s*root\.playing[\s\S]*active:\s*root\.open/)
assert.match(popup, /MediaLyricsStrip\s*\{[\s\S]*player:\s*root\.p[\s\S]*active:\s*root\.open/)

assert.match(dockCard, /import qs\.modules\.zenkai\.mediaControls/)
assert.match(dockCard, /BongoCat\s*\{[\s\S]*playing:\s*root\.playing[\s\S]*active:\s*root\.open/)
assert.match(dockCard, /MediaLyricsStrip\s*\{[\s\S]*player:\s*root\.player[\s\S]*active:\s*root\.open/)

console.log("bongo_lyrics_unit: all checks passed")
