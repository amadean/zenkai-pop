.pragma library

// Hardware decode selection and VA-API probe parsing for video wallpapers
// (services/WallpaperService.qml, modules/zenkai/background/MpvpaperWallpaper.qml).
//
// Modes:
//   "auto"      let mpv auto-select, preferring detected Intel VA-API when available
//   "vaapi"     force Intel VA-API (/dev/dri/renderD* + vainfo VAEntrypointVLD),
//               falling back to software (CPU) with a visible message if unavailable or failed
//   "software"  CPU decoding only (hwdec=no)

function normalizeMode(mode) {
    if (mode === "vaapi" || mode === "software" || mode === "auto")
        return mode
    return "auto"
}

function parseRenderNodes(text) {
    const seen = Object.create(null)
    const out = []
    const matches = String(text || "").match(/\/dev\/dri\/renderD\d+/g) || []
    for (let i = 0; i < matches.length; i++) {
        const p = matches[i]
        if (!seen[p]) {
            seen[p] = true
            out.push(p)
        }
    }
    out.sort((a, b) => {
        const na = Number(a.replace(/^.*renderD/, ""))
        const nb = Number(b.replace(/^.*renderD/, ""))
        return na - nb
    })
    return out
}

function parseVainfoOutput(device, exitCode, stdout) {
    const out = String(stdout || "")
    const dm = out.match(/Driver version:\s*([^\r\n]+)/i)
    const vm = out.match(/VA-API version:\s*([^\s\r\n]+)/i)
    const driver = dm ? dm[1].trim() : ""
    const vaapiVersion = vm ? vm[1].trim() : ""
    const vldSupported = /VAEntrypointVLD\b/.test(out)
    const isIntel = /\bintel\b|iHD|i965/i.test(driver)
    return {
        device: String(device || ""),
        ok: Number(exitCode) === 0,
        driver: driver,
        vaapiVersion: vaapiVersion,
        vldSupported: vldSupported,
        isIntel: isIntel
    }
}

function selectProbeResult(nodes, results, hasVainfo) {
    const nodeList = Array.isArray(nodes) ? nodes : []
    const resList = Array.isArray(results) ? results : []
    if (nodeList.length === 0) {
        return {
            probed: true,
            hasVainfo: !!hasVainfo,
            nodes: [],
            results: [],
            available: false,
            intelAvailable: false,
            device: "",
            driver: "",
            reason: "no /dev/dri/renderD* device found"
        }
    }
    if (!hasVainfo) {
        return {
            probed: true,
            hasVainfo: false,
            nodes: nodeList,
            results: [],
            available: false,
            intelAvailable: false,
            device: "",
            driver: "",
            reason: "vainfo not installed"
        }
    }

    let intelPick = null
    let anyPick = null
    for (let i = 0; i < resList.length; i++) {
        const r = resList[i]
        if (!r || !r.ok || !r.vldSupported)
            continue
        if (!anyPick)
            anyPick = r
        if (r.isIntel && !intelPick)
            intelPick = r
    }

    const chosen = intelPick || anyPick
    if (chosen) {
        return {
            probed: true,
            hasVainfo: true,
            nodes: nodeList,
            results: resList,
            available: true,
            intelAvailable: !!intelPick,
            device: chosen.device,
            driver: chosen.driver,
            reason: intelPick ? "" : ("no Intel VA-API driver (found: " + (chosen.driver || chosen.device) + ")")
        }
    }

    return {
        probed: true,
        hasVainfo: true,
        nodes: nodeList,
        results: resList,
        available: false,
        intelAvailable: false,
        device: "",
        driver: "",
        reason: "vainfo found no VAEntrypointVLD hardware decoder"
    }
}

function parseProbeLines(text) {
    const nodes = []
    const results = []
    let hasVainfo = false
    const lines = String(text || "").split(/\r?\n/)
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim()
        if (!line)
            continue
        if (line.indexOf("vainfo=") === 0) {
            hasVainfo = line.slice(7) === "yes"
        } else if (line.indexOf("node=") === 0) {
            const p = line.slice(5).trim()
            if (p)
                nodes.push(p)
        } else if (line.indexOf("probe=") === 0) {
            const parts = line.slice(6).split("\t")
            const device = parts[0] || ""
            const rc = Number(parts[1])
            const vld = parts[2] === "yes"
            const driver = parts[3] || ""
            const ver = parts[4] || ""
            results.push({
                device: device,
                ok: rc === 0,
                vldSupported: vld,
                driver: driver,
                vaapiVersion: ver,
                isIntel: /\bintel\b|iHD|i965/i.test(driver)
            })
        }
    }
    return selectProbeResult(parseRenderNodes(nodes.join("\n")), results, hasVainfo)
}

function intelDriverEnv(driver) {
    const d = String(driver || "")
    if (/\biHD\b/i.test(d))
        return "iHD"
    if (/\bi965\b/i.test(d))
        return "i965"
    return ""
}

function resolveHwdec(mode, probe, runtimeFailed) {
    const m = normalizeMode(mode)
    const p = probe || {}
    if (m === "software") {
        return {
            mode: "software",
            hwdec: "no",
            vaapiDevice: "",
            driverEnv: "",
            effective: "software",
            fallback: false,
            message: "Software (CPU) decoding active"
        }
    }

    if (m === "vaapi") {
        if (runtimeFailed) {
            return {
                mode: "vaapi",
                hwdec: "no",
                vaapiDevice: "",
                driverEnv: "",
                effective: "software",
                fallback: true,
                message: "Intel VA-API failed during playback — fell back to Software (CPU)"
            }
        }
        if (!p.probed) {
            return {
                mode: "vaapi",
                hwdec: "vaapi,vaapi-copy",
                vaapiDevice: "",
                driverEnv: "",
                effective: "vaapi",
                fallback: false,
                message: "Checking /dev/dri/renderD* and vainfo..."
            }
        }
        if (!p.intelAvailable) {
            const why = p.reason || "Intel VA-API unsupported"
            return {
                mode: "vaapi",
                hwdec: "no",
                vaapiDevice: "",
                driverEnv: "",
                effective: "software",
                fallback: true,
                message: "Intel VA-API unavailable (" + why + ") — fell back to Software (CPU)"
            }
        }
        return {
            mode: "vaapi",
            hwdec: "vaapi,vaapi-copy",
            vaapiDevice: p.device,
            driverEnv: intelDriverEnv(p.driver),
            effective: "vaapi",
            fallback: false,
            message: "Intel VA-API active on " + p.device + (p.driver ? " (" + p.driver + ")" : "")
        }
    }

    // Auto mode
    if (runtimeFailed) {
        return {
            mode: "auto",
            hwdec: "no",
            vaapiDevice: "",
            driverEnv: "",
            effective: "software",
            fallback: true,
            message: "Hardware decoding failed — fell back to Software (CPU)"
        }
    }
    if (p.probed && p.intelAvailable) {
        return {
            mode: "auto",
            hwdec: "vaapi-safe,vaapi-copy",
            vaapiDevice: p.device,
            driverEnv: intelDriverEnv(p.driver),
            effective: "vaapi",
            fallback: false,
            message: "Auto: Intel VA-API on " + p.device + (p.driver ? " (" + p.driver + ")" : "")
        }
    }
    if (p.probed && p.available) {
        return {
            mode: "auto",
            hwdec: "auto-safe",
            vaapiDevice: "",
            driverEnv: "",
            effective: "auto",
            fallback: false,
            message: "Auto: hardware decode via " + (p.driver || p.device)
        }
    }
    return {
        mode: "auto",
        hwdec: "auto-safe",
        vaapiDevice: "",
        driverEnv: "",
        effective: "auto",
        fallback: false,
        message: p.probed ? "Auto: no VA-API decoder detected, using mpv auto-safe" : "Auto: checking hardware decode..."
    }
}

function buildMpvOptions(baseOptions, resolved) {
    const tokens = String(baseOptions || "").trim().split(/\s+/).filter(Boolean)
    const filtered = []
    for (let i = 0; i < tokens.length; i++) {
        const t = tokens[i]
        if (t.indexOf("hwdec=") === 0 || t.indexOf("vaapi-device=") === 0)
            continue
        filtered.push(t)
    }
    const r = resolved || {}
    filtered.push("hwdec=" + (r.hwdec || "auto-safe"))
    if (r.vaapiDevice)
        filtered.push("vaapi-device=" + r.vaapiDevice)
    return filtered.join(" ")
}
