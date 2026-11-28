.pragma library

// Which Hyprland window a media player lives in. Used by MediaPopup.qml (the tab's
// label, the cover's "go to the window" click, and one entry per app).
//
// Firefox forks (Zen, LibreWolf, Floorp...) publish their MPRIS player under
// Firefox's own name, so a "Mozilla Firefox" player can really be Zen. When no
// window matches by name and the player is Firefox-family, fall back to
// whichever Firefox-family window is open and say so (`viaFallback`).

var firefoxFamily = /firefox|zen|librewolf|floorp|waterfox|mullvad|tor-browser/

function classOf(t) {
    return String(t.wayland?.appId || t.lastIpcObject?.class || t.lastIpcObject?.initialClass || "").toLowerCase()
}

// -> { matches: [toplevel...], viaFallback: bool }
function resolve(p, toplevels) {
    const names = []
    const add = v => {
        const t = String(v ?? "").toLowerCase().trim()
        if (t !== "" && names.indexOf(t) === -1)
            names.push(t)
    }
    add(p.desktopEntry)
    add(p.identity)
    add(String(p.dbusName ?? "").replace(/^org\.mpris\.MediaPlayer2\./, "").replace(/\.instance.*$/, ""))
    // "Mozilla Firefox" -> "firefox", "Mozilla zen-twilight" -> "zen-twilight"
    for (const part of String(p.identity ?? "").toLowerCase().split(/\s+/))
        if (part !== "mozilla" && part.length > 2)
            add(part)

    const all = (toplevels ?? []).filter(t => classOf(t) !== "")
    const byName = all.filter(t => {
        const cls = classOf(t)
        return names.some(n => cls === n || cls.indexOf(n) !== -1 || n.indexOf(cls) !== -1)
    })
    if (byName.length > 0)
        return { matches: byName, viaFallback: false }

    if (names.some(n => firefoxFamily.test(n))) {
        const forks = all.filter(t => firefoxFamily.test(classOf(t)))
        if (forks.length > 0)
            return { matches: forks, viaFallback: true }
    }
    return { matches: [], viaFallback: false }
}

// One app = one card. Players that live in the same app are merged into one,
// keeping the featured one, else a playing one, else the first: Zen and
// Chromium report several players (one per tab / window / instance), mpv one
// per running instance. Apps are told apart by their window's class; a player
// with no window (Spotify closed to the tray, say) is grouped by its own name.
function onePerApp(players, toplevels, featured, playingState) {
    const groups = {}
    const out = []
    const score = q => (q === featured ? 2 : 0) + (q.playbackState === playingState ? 1 : 0)
    for (const p of players) {
        const info = resolve(p, toplevels)
        const key = info.matches.length > 0
            ? "win:" + classOf(info.matches[0])
            : "id:" + String(p.desktopEntry || p.identity || p.dbusName || "").toLowerCase()
        const best = groups[key]
        if (best === undefined) {
            groups[key] = { player: p, index: out.length }
            out.push(p)
        } else if (score(p) > score(best.player)) {
            out[best.index] = p
            best.player = p
        }
    }
    return out
}

// Live video wallpapers played through mpv/mpvpaper must never appear in the
// media pill, music popup, or trigger visualizer listening when /etc/mpv/scripts/mpris.so
// is installed on the host.
function isWallpaperPlayer(p, wallpaperPaths, wallpaperFolder) {
    if (!p)
        return false
    const idStr = (String(p.desktopEntry || "") + " " + String(p.identity || "") + " " + String(p.dbusName || "")).toLowerCase()
    const isMpvLike = /\bmpv(paper)?\b/.test(idStr)
    const md = p.metadata
    const rawUrl = md && typeof md["xesam:url"] === "string" ? md["xesam:url"] : ""
    let localPath = rawUrl.replace(/^file:\/\//i, "").split(/[?#]/)[0]
    try { localPath = decodeURIComponent(localPath) } catch (e) {}

    const folder = String(wallpaperFolder || "").replace(/\/+$/, "")
    if (isMpvLike && folder !== "" && localPath !== "" && localPath.indexOf(folder + "/") === 0)
        return true

    const list = Array.isArray(wallpaperPaths) ? wallpaperPaths : []
    const title = String(p.trackTitle || "").trim().toLowerCase()
    for (let i = 0; i < list.length; i++) {
        const wp = String(list[i] || "").trim()
        if (wp === "")
            continue
        if (localPath !== "" && localPath === wp)
            return true
        if (isMpvLike && title !== "") {
            const base = wp.split("/").pop().toLowerCase()
            const stem = base.replace(/\.[^.]+$/, "")
            if (title === base || (stem.length >= 3 && title === stem))
                return true
        }
    }
    return false
}

function isMusicApp(p) {
    if (!p)
        return false
    const idStr = (String(p.desktopEntry || "") + " " + String(p.identity || "") + " " + String(p.dbusName || "")).toLowerCase()
    if (/spotify|swiftify|ncspot|spotifyd|librespot|spotify_player|spotube|psst|rhythmbox|clementine|strawberry|elisa|amberol|lollypop|deadbeef|audacious|qmmp|mpd|tidal|youtube-music|ytm|feishin|supersonic|harmonoid/.test(idStr))
        return true
    const md = p.metadata
    if (md) {
        const urls = (String(md["xesam:url"] || "") + " " + String(md["mpris:artUrl"] || "") + " " + String(md["mpris:trackid"] || "")).toLowerCase()
        if (/open\.spotify\.com|i\.scdn\.co|spotify:track:|\/com\/spotify\/track\//.test(urls))
            return true
    }
    return false
}

function shouldClaimOnEvent(modelData, lastStarted, playingState, fromPlayToggle, wallpaperPaths, wallpaperFolder) {
    if (!modelData || isWallpaperPlayer(modelData, wallpaperPaths, wallpaperFolder))
        return false
    if (modelData.playbackState !== playingState)
        return false
    if (!fromPlayToggle && !isMusicApp(modelData)
            && lastStarted && lastStarted !== modelData
            && lastStarted.playbackState === playingState
            && isMusicApp(lastStarted))
        return false
    return true
}

function selectFeaturedPlayer(players, lastStarted, playingState, wallpaperPaths, wallpaperFolder) {
    const list = (players || []).filter(p => !isWallpaperPlayer(p, wallpaperPaths, wallpaperFolder))
    let playingMusic = null
    let playingAny = null
    let pausedMusic = null
    let pausedAny = null

    for (let i = 0; i < list.length; i++) {
        const p = list[i]
        const isPlay = p.playbackState === playingState
        const isMus = isMusicApp(p)
        if (isPlay) {
            if (playingAny === null)
                playingAny = p
            if (isMus && playingMusic === null)
                playingMusic = p
        } else if ((p.trackTitle ?? "") !== "") {
            if (pausedAny === null)
                pausedAny = p
            if (isMus && pausedMusic === null)
                pausedMusic = p
        }
    }

    for (let i = 0; i < list.length; i++) {
        const p = list[i]
        if (p === lastStarted && (p.playbackState === playingState || (p.trackTitle ?? "") !== "")) {
            if (p.playbackState !== playingState && !isMusicApp(p) && playingMusic !== null)
                return playingMusic
            return p
        }
    }

    return playingMusic ?? playingAny ?? pausedMusic ?? pausedAny
}
