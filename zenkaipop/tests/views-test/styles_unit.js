// Verify new Bar styles (Islands, Glass), Dock styles (Glass, Shelf), and Phone styles
// (iPhone, iPhone Island, Android) are wired across services, UI, Edit Desktop, and Settings.
//   node tests/views-test/styles_unit.js
const fs = require("fs")
const path = require("path")
const assert = require("assert")

const top = path.join(__dirname, "..", "..")
const read = rel => fs.readFileSync(path.join(top, rel), "utf8")

// 1. Bar styles
const barSvc = read("services/BarStyleService.qml")
assert.match(barSvc, /names:\s*\["float",\s*"straight",\s*"transparent",\s*"capsule",\s*"islands",\s*"glass"\]/)
const statusBar = read("modules/zenkai/bar/Status_Bar.qml")
assert.match(statusBar, /readonly property bool islands: status_Bar\.barStyle === 4/)
assert.match(statusBar, /readonly property bool glass: status_Bar\.barStyle === 5/)
assert.match(statusBar, /component BarIslandCard/)
for (const f of ["modules/zenkai/settings/SettingsPageBar.qml", "modules/zenkai/settings/SettingsPageQuick.qml", "modules/zenkai/editMode/EditBarLayout.qml"]) {
    const src = read(f)
    assert.match(src, /id:\s*"islands"/, f + " has islands")
    assert.match(src, /id:\s*"glass"/, f + " has glass")
}

// 2. Dock styles
const dock = read("modules/zenkai/dock/Dock.qml")
assert.match(dock, /v === "glass" \|\| v === "shelf"/)
for (const f of ["modules/zenkai/settings/SettingsPageDesktop.qml", "modules/zenkai/editMode/EditDockBoard.qml"]) {
    const src = read(f)
    assert.match(src, /id:\s*"glass"/, f + " has glass dock")
    assert.match(src, /id:\s*"shelf"/, f + " has shelf dock")
}

// 3. Phone styles (iPhone vs iPhone Island vs Android)
const settings = read("services/SettingsService.qml")
assert.match(settings, /"quick\.phoneStyle"\s*:\s*"iphone"/)
const presets = read("services/DesktopPresetService.qml")
assert.match(presets, /"quick\.phoneStyle"/)
const phone = read("modules/zenkai/phone/PhoneBody.qml")
assert.match(phone, /SettingsService\.get\("quick\.phoneStyle"\)/)
assert.match(phone, /readonly property bool isAndroid/)
assert.match(phone, /readonly property bool isIsland/)
for (const f of ["modules/zenkai/settings/SettingsPageQuick.qml", "modules/zenkai/editMode/EditViewsBoard.qml"]) {
    const src = read(f)
    assert.match(src, /id:\s*"iphone"/, f + " has iphone")
    assert.match(src, /id:\s*"island"/, f + " has island")
    assert.match(src, /id:\s*"android"/, f + " has android")
}

// 4. Edit Desktop boards wrap/scroll cleanly without overlapping adjacent controls
const editBar = read("modules/zenkai/editMode/EditBarLayout.qml")
assert.match(editBar, /title:\s*"STYLE"[\s\S]{0,400}Flow\s*\{[\s\S]{0,80}width:\s*parent\.width/, "EditBarLayout wraps STYLE options in Flow inside controls width")
const editDock = read("modules/zenkai/editMode/EditDockBoard.qml")
assert.match(editDock, /Flickable\s*\{[\s\S]{0,400}Flow\s*\{/, "EditDockBoard wraps groups in a scrollable Flickable")
const editViews = read("modules/zenkai/editMode/EditViewsBoard.qml")
assert.match(editViews, /Flickable\s*\{[\s\S]{0,400}Flow\s*\{/, "EditViewsBoard wraps groups in a scrollable Flickable")

console.log("styles_unit: all checks passed")
