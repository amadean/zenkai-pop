// Unit test for hardware video decode detection and selector logic
// (VideoHwdecMath.js + wiring in SettingsService, WallpaperService,
// MpvpaperWallpaper, SettingsPageDesktop, DesktopPresetService).
//   node tests/wallpaper-hwdec-test/hwdec_unit.js
const fs = require("fs")
const path = require("path")
const assert = require("assert")

const top = path.join(__dirname, "..", "..")
const mathSrc = fs.readFileSync(path.join(top, "modules", "common", "functions", "VideoHwdecMath.js"), "utf8")
    .replace(".pragma library", "")

const M = {}
new Function(
    "M",
    mathSrc + "\n"
    + "M.normalizeMode = normalizeMode;\n"
    + "M.parseRenderNodes = parseRenderNodes;\n"
    + "M.parseVainfoOutput = parseVainfoOutput;\n"
    + "M.selectProbeResult = selectProbeResult;\n"
    + "M.parseProbeLines = parseProbeLines;\n"
    + "M.resolveHwdec = resolveHwdec;\n"
    + "M.buildMpvOptions = buildMpvOptions;\n"
)(M)

// 1. normalizeMode
assert.strictEqual(M.normalizeMode("auto"), "auto")
assert.strictEqual(M.normalizeMode("vaapi"), "vaapi")
assert.strictEqual(M.normalizeMode("software"), "software")
assert.strictEqual(M.normalizeMode("bogus"), "auto")
assert.strictEqual(M.normalizeMode(undefined), "auto")

// 2. parseRenderNodes ordering & deduplication
assert.deepStrictEqual(
    M.parseRenderNodes("/dev/dri/renderD129\n/dev/dri/renderD128\n/dev/dri/renderD128\n"),
    ["/dev/dri/renderD128", "/dev/dri/renderD129"]
)
assert.deepStrictEqual(M.parseRenderNodes(""), [])

// 3. parseVainfoOutput
const intelOut = [
    "Trying display: drm",
    "vainfo: VA-API version: 1.24 (libva 2.24.0)",
    "vainfo: Driver version: Intel iHD driver for Intel(R) Gen Graphics - 26.3.5 ()",
    "vainfo: Supported profile and entrypoints",
    "      VAProfileH264Main               : VAEntrypointVLD",
    "      VAProfileHEVCMain               : VAEntrypointVLD"
].join("\n")
const parsedIntel = M.parseVainfoOutput("/dev/dri/renderD128", 0, intelOut)
assert.strictEqual(parsedIntel.ok, true)
assert.strictEqual(parsedIntel.vldSupported, true)
assert.strictEqual(parsedIntel.isIntel, true)
assert.strictEqual(parsedIntel.vaapiVersion, "1.24")

const nvdecOut = [
    "Trying display: drm",
    "vainfo: VA-API version: 1.24 (libva 2.24.0)",
    "vainfo: Driver version: VA-API NVDEC driver [direct backend]",
    "      VAProfileH264Main               : VAEntrypointVLD"
].join("\n")
const parsedNv = M.parseVainfoOutput("/dev/dri/renderD129", 0, nvdecOut)
assert.strictEqual(parsedNv.ok, true)
assert.strictEqual(parsedNv.vldSupported, true)
assert.strictEqual(parsedNv.isIntel, false)

const noVldOut = "vainfo: Driver version: Intel iHD driver\nVAProfileNone : VAEntrypointVideoProc\n"
assert.strictEqual(M.parseVainfoOutput("/dev/dri/renderD128", 0, noVldOut).vldSupported, false)
assert.strictEqual(M.parseVainfoOutput("/dev/dri/renderD128", 1, intelOut).ok, false)

// 4. Hybrid Intel + NVIDIA probe: Intel VA-API prefers renderD128 even if renderD129 appeared first
const hybridProbe = M.parseProbeLines([
    "vainfo=yes",
    "node=/dev/dri/renderD129",
    "probe=/dev/dri/renderD129\t0\tyes\tVA-API NVDEC driver [direct backend]\t1.24",
    "node=/dev/dri/renderD128",
    "probe=/dev/dri/renderD128\t0\tyes\tIntel iHD driver for Intel(R) Gen Graphics - 26.3.5 ()\t1.24"
].join("\n"))
assert.strictEqual(hybridProbe.intelAvailable, true)
assert.strictEqual(hybridProbe.device, "/dev/dri/renderD128")

// 5. resolveHwdec: Auto, Intel VA-API, Software
const rAuto = M.resolveHwdec("auto", hybridProbe, false)
assert.strictEqual(rAuto.hwdec, "vaapi-safe,vaapi-copy")
assert.strictEqual(rAuto.vaapiDevice, "/dev/dri/renderD128")
assert.strictEqual(rAuto.driverEnv, "iHD")
assert.strictEqual(rAuto.fallback, false)

const rVaapi = M.resolveHwdec("vaapi", hybridProbe, false)
assert.strictEqual(rVaapi.hwdec, "vaapi,vaapi-copy")
assert.strictEqual(rVaapi.vaapiDevice, "/dev/dri/renderD128")
assert.strictEqual(rVaapi.driverEnv, "iHD")
assert.strictEqual(rVaapi.effective, "vaapi")
assert.strictEqual(rVaapi.fallback, false)

const rSw = M.resolveHwdec("software", hybridProbe, false)
assert.strictEqual(rSw.hwdec, "no")
assert.strictEqual(rSw.vaapiDevice, "")
assert.strictEqual(rSw.driverEnv, "")
assert.strictEqual(rSw.effective, "software")
assert.strictEqual(rSw.fallback, false)

// 6. Fallbacks when VA-API is unavailable or fails at runtime
const noDriProbe = M.parseProbeLines("vainfo=yes\n")
const fbNoDri = M.resolveHwdec("vaapi", noDriProbe, false)
assert.strictEqual(fbNoDri.hwdec, "no")
assert.strictEqual(fbNoDri.effective, "software")
assert.strictEqual(fbNoDri.fallback, true)
assert.match(fbNoDri.message, /\/dev\/dri\/renderD\*/)

const noVainfoProbe = M.parseProbeLines("vainfo=no\nnode=/dev/dri/renderD128\n")
const fbNoVainfo = M.resolveHwdec("vaapi", noVainfoProbe, false)
assert.strictEqual(fbNoVainfo.hwdec, "no")
assert.strictEqual(fbNoVainfo.fallback, true)
assert.match(fbNoVainfo.message, /vainfo not installed/)

const onlyNvProbe = M.parseProbeLines([
    "vainfo=yes",
    "node=/dev/dri/renderD129",
    "probe=/dev/dri/renderD129\t0\tyes\tVA-API NVDEC driver [direct backend]\t1.24"
].join("\n"))
const fbOnlyNv = M.resolveHwdec("vaapi", onlyNvProbe, false)
assert.strictEqual(fbOnlyNv.hwdec, "no")
assert.strictEqual(fbOnlyNv.fallback, true)
assert.match(fbOnlyNv.message, /no Intel VA-API/)

const fbRuntime = M.resolveHwdec("vaapi", hybridProbe, true)
assert.strictEqual(fbRuntime.hwdec, "no")
assert.strictEqual(fbRuntime.effective, "software")
assert.strictEqual(fbRuntime.fallback, true)
assert.match(fbRuntime.message, /fell back to Software/)

// 7. buildMpvOptions strips old hwdec/vaapi-device and applies resolved options
assert.strictEqual(
    M.buildMpvOptions("no-audio loop=inf hwdec=auto-safe vaapi-device=/dev/dri/renderD129", rVaapi),
    "no-audio loop=inf hwdec=vaapi,vaapi-copy vaapi-device=/dev/dri/renderD128"
)
assert.strictEqual(
    M.buildMpvOptions("no-audio loop=inf hwdec=vaapi vaapi-device=/dev/dri/renderD128", rSw),
    "no-audio loop=inf hwdec=no"
)

// 8. Wiring checks across QML files
const settingsSrc = fs.readFileSync(path.join(top, "services", "SettingsService.qml"), "utf8")
assert.match(settingsSrc, /"wallpaper\.hwdec"\s*:\s*"auto"/)

const presetSrc = fs.readFileSync(path.join(top, "services", "DesktopPresetService.qml"), "utf8")
assert.match(presetSrc, /"wallpaper\.hwdec"/)

const desktopPageSrc = fs.readFileSync(path.join(top, "modules", "zenkai", "settings", "SettingsPageDesktop.qml"), "utf8")
assert.match(desktopPageSrc, /"Auto"/)
assert.match(desktopPageSrc, /"Intel VA-API"/)
assert.match(desktopPageSrc, /"Software \(CPU\)"/)
assert.match(desktopPageSrc, /WallpaperService\.setHwdecMode/)

const mpvSrc = fs.readFileSync(path.join(top, "modules", "zenkai", "background", "MpvpaperWallpaper.qml"), "utf8")
assert.match(mpvSrc, /applyHwdecLive/)
assert.match(mpvSrc, /hwdec-current/)
assert.match(mpvSrc, /reportHwdecFailure/)
assert.match(mpvSrc, /load-scripts=no/)
assert.match(mpvSrc, /hwdec-software-fallback=yes/)
assert.match(mpvSrc, /LIBVA_DRIVER_NAME=/)
assert.match(mpvSrc, /hwdecVerifyTries/)

const wpServiceSrc = fs.readFileSync(path.join(top, "services", "WallpaperService.qml"), "utf8")
assert.match(wpServiceSrc, /onCurrentPathChanged[\s\S]{0,260}hwdecRuntimeFailed\s*=\s*false/)

console.log("hwdec_unit: all checks passed")
