import Quickshell
import Quickshell.Io
import Quickshell.Services.Mpris
import QtQuick
import "../modules/zenkai/mediaControls/MediaOwner.js" as Owner
import "../modules/zenkai/mediaControls/MediaMath.js" as MM

// The system side of the media pill (with Bar.qml, one of the only two
// files that talk to the system). Anything that publishes itself over
// MPRIS shows up here: Spotify, mpv, VLC, and browsers — Firefox and
// Chromium-based ones expose YouTube / Twitch / SoundCloud tabs as a
// player through the web Media Session API, so "watching a video on
// YT" works with no extra setup.
//
// Which player is shown when there are several:
//   1. whichever one most recently *started* playing, whether it's
//      still playing or you've since paused it — pausing Spotify
//      doesn't hand the widget over to a YouTube tab that merely
//      happens to still be going in the background; only actually
//      hitting play on that tab does. (This is also why pausing dims
//      the widget instead of blanking it: the same player stays
//      picked, just now paused.)
//   2. nothing has ever "started" yet this session (fresh shell
//      launch, something was already playing before it could see the
//      transition) -> any player that's currently playing
//   3. otherwise a paused player
//   4. otherwise nothing -> "Nothing Playing"
Scope {
    id: root

    property var lastStarted: null

    readonly property var player: pickPlayer()

    readonly property bool present: player !== null
    readonly property bool playing: player !== null
        && player.playbackState === MprisPlaybackState.Playing

    readonly property string title: {
        if (player === null)
            return ""
        // A few players report no title at all; name the app instead
        // of showing an empty pill.
        return player.trackTitle !== "" ? player.trackTitle : (player.identity ?? "")
    }
    readonly property string artist: player?.trackArtist ?? ""

    // Cover art from the player (normalized for Spotify open.spotify.com/image/ &
    // spotify:image: URIs, YouTube xesam:url fallback, D-Bus Metadata probing after
    // track switches so players that lag mpris:artUrl update without Pause/Play, and
    // Spotify oEmbed + local file:// mtime caching into ~/.cache/zenkaipop/cover-art/).
    property int metaRevision: 0
    property string probedArtUrl: ""
    property string probedTrackUrl: ""
    property string probedTrackId: ""
    property string staleArtUrl: ""
    property string staleAlbum: ""
    property string lastTrackSig: ""
    property int probeStep: 0

    readonly property string trackSig: {
        if (player === null)
            return ""
        return [
            player.trackTitle ?? "",
            player.trackArtist ?? "",
            player.trackAlbum ?? ""
        ].join("\u241f")
    }

    readonly property string rawTrackUrl: {
        void root.metaRevision
        if (player === null)
            return ""
        const md = player.metadata
        const u = md ? md["xesam:url"] : undefined
        const s = typeof u === "string" ? u : ""
        return s !== "" ? s : root.probedTrackUrl
    }

    readonly property string rawTrackId: {
        void root.metaRevision
        if (player === null)
            return ""
        const md = player.metadata
        const id = md ? md["mpris:trackid"] : undefined
        const s = typeof id === "string" ? id : ""
        return s !== "" ? s : root.probedTrackId
    }

    readonly property string rawPlayerArtUrl: {
        void root.metaRevision
        if (player === null)
            return ""
        const md = player.metadata
        const raw = (player.trackArtUrl && player.trackArtUrl !== "")
            ? player.trackArtUrl
            : (md && typeof md["mpris:artUrl"] === "string" ? md["mpris:artUrl"] : "")
        return MM.normalizeArtUrl(raw)
    }

    readonly property string spotifyTrackFallback: {
        const fromUrl = MM.spotifyTrackUrl(root.rawTrackUrl)
        if (fromUrl !== "")
            return fromUrl
        return MM.spotifyTrackUrl(root.rawTrackId)
    }

    readonly property string directArtUrl: {
        if (player === null)
            return ""
        if (root.probedArtUrl !== "")
            return root.probedArtUrl
        const candidate = root.rawPlayerArtUrl
        if (candidate !== "") {
            // If the player kept the previous track's artUrl on a different album while
            // we have a Spotify track ID/URL, prefer fetching the new track's real cover.
            const curAlbum = String(player.trackAlbum ?? "")
            const albumChanged = curAlbum !== "" && root.staleAlbum !== "" && curAlbum !== root.staleAlbum
            if (!(albumChanged && candidate === root.staleArtUrl && root.spotifyTrackFallback !== ""))
                return candidate
        }
        return MM.youtubeThumb(root.rawTrackUrl)
    }

    readonly property string artCacheKey: root.directArtUrl !== "" ? root.directArtUrl : root.spotifyTrackFallback
    readonly property string artCacheDir: (Quickshell.env("XDG_CACHE_HOME") || (Quickshell.env("HOME") + "/.cache")) + "/zenkaipop/cover-art"
    readonly property string artCacheFile: root.artCacheKey !== "" ? (root.artCacheDir + "/" + Qt.md5(root.artCacheKey)) : ""
    property string cachedArtUrl: ""
    property int artGen: 0
    property int pendingArtGen: 0
    property string pendingArtFile: ""
    property string fetchStdout: ""

    readonly property string artUrl: {
        if (player === null)
            return ""
        if (root.cachedArtUrl !== "")
            return root.cachedArtUrl
        return root.directArtUrl
    }

    onArtUrlChanged: console.log("[media] " + title + " | art: " + (artUrl !== "" ? artUrl : "(none)"))
    onArtCacheKeyChanged: root.refreshCoverCache(false)
    onPlayerChanged: {
        root.lastTrackSig = root.trackSig
        root.staleArtUrl = ""
        root.staleAlbum = ""
        root.probedArtUrl = ""
        root.probedTrackUrl = ""
        root.probedTrackId = ""
        root.cachedArtUrl = ""
        root.probeStep = 0
        artProbeTimer.stop()
        if (dbusProbeProc.running)
            dbusProbeProc.running = false
        if (player !== null) {
            root.refreshCoverCache(true)
            root.scheduleArtProbe(true)
        }
    }
    onTrackSigChanged: {
        if (root.trackSig !== root.lastTrackSig) {
            root.onTrackEvent(root.lastTrackSig !== "")
        }
    }

    Connections {
        target: root.player
        ignoreUnknownSignals: true

        function onTrackChanged() {
            root.onTrackEvent(root.lastTrackSig !== "")
        }
        function onMetadataChanged() {
            root.metaRevision++
            root.refreshCoverCache(false)
            if (root.directArtUrl === "" || (root.staleArtUrl !== "" && root.directArtUrl === root.staleArtUrl))
                root.scheduleArtProbe(false)
        }
        function onTrackArtUrlChanged() {
            root.metaRevision++
            if (root.rawPlayerArtUrl !== "" && root.rawPlayerArtUrl !== root.staleArtUrl)
                root.probedArtUrl = root.rawPlayerArtUrl
            root.refreshCoverCache(false)
        }
        function onPlaybackStateChanged() {
            root.metaRevision++
            root.refreshCoverCache(false)
        }
    }

    function onTrackEvent(keepStaleRef) {
        const nextSig = root.trackSig
        const changed = nextSig !== root.lastTrackSig
        if (changed && keepStaleRef) {
            root.staleArtUrl = root.rawPlayerArtUrl
            root.staleAlbum = String(player?.trackAlbum ?? "")
        } else if (nextSig === "") {
            root.staleArtUrl = ""
            root.staleAlbum = ""
        }
        root.lastTrackSig = nextSig
        root.probedArtUrl = ""
        root.probedTrackUrl = ""
        root.probedTrackId = ""
        root.metaRevision++
        if (changed)
            root.cachedArtUrl = ""
        root.refreshCoverCache(true)
        root.scheduleArtProbe(true)
    }

    function scheduleArtProbe(reset) {
        if (player === null) {
            artProbeTimer.stop()
            return
        }
        if (reset) {
            root.probeStep = 0
            artProbeTimer.interval = 250
            artProbeTimer.restart()
        } else if (!artProbeTimer.running && !dbusProbeProc.running && root.probeStep < 3) {
            artProbeTimer.interval = root.probeStep === 0 ? 250 : (root.probeStep === 1 ? 500 : 850)
            artProbeTimer.restart()
        }
    }

    Timer {
        id: artProbeTimer
        onTriggered: {
            if (root.player === null)
                return
            // Also re-check local file:// covers that a player overwrote slightly after track change.
            if (MM.localFilePath(root.directArtUrl) !== "")
                root.refreshCoverCache(true)
            const dbus = String(root.player.dbusName ?? "")
            if (dbus !== "" && !dbusProbeProc.running) {
                dbusProbeProc.command = [
                    "gdbus", "call", "--session",
                    "--dest", dbus,
                    "--object-path", "/org/mpris/MediaPlayer2",
                    "--method", "org.freedesktop.DBus.Properties.Get",
                    "org.mpris.MediaPlayer2.Player", "Metadata"
                ]
                dbusProbeProc.running = true
            } else {
                root.advanceArtProbe()
            }
        }
    }

    function advanceArtProbe() {
        root.probeStep++
        const needMore = root.probeStep < 3
            && (root.directArtUrl === ""
                || (root.staleArtUrl !== "" && root.directArtUrl === root.staleArtUrl)
                || MM.localFilePath(root.directArtUrl) !== "")
        if (needMore && root.player !== null) {
            artProbeTimer.interval = root.probeStep === 1 ? 500 : 850
            artProbeTimer.restart()
        }
    }

    Process {
        id: dbusProbeProc
        property string outText: ""
        stdout: StdioCollector {
            onStreamFinished: dbusProbeProc.outText = text
        }
        onExited: code => {
            if (code === 0 && dbusProbeProc.outText !== "" && root.player !== null) {
                const parsed = MM.parseMprisMetadataReply(dbusProbeProc.outText)
                if (parsed.trackUrl !== "")
                    root.probedTrackUrl = parsed.trackUrl
                if (parsed.trackId !== "")
                    root.probedTrackId = parsed.trackId
                if (parsed.artUrl !== "" && parsed.artUrl !== root.probedArtUrl) {
                    const albumChanged = String(root.player.trackAlbum ?? "") !== ""
                        && root.staleAlbum !== ""
                        && String(root.player.trackAlbum ?? "") !== root.staleAlbum
                    if (!(albumChanged && parsed.artUrl === root.staleArtUrl && root.spotifyTrackFallback !== "")) {
                        root.probedArtUrl = parsed.artUrl
                        root.metaRevision++
                        root.refreshCoverCache(false)
                    }
                }
            }
            dbusProbeProc.outText = ""
            root.advanceArtProbe()
        }
    }

    function refreshCoverCache(forceReset) {
        if (forceReset)
            root.artGen++
        coverFetchDelay.stop()
        if (coverDownloader.running)
            coverDownloader.running = false
        if (player === null || root.artCacheKey === "") {
            root.cachedArtUrl = ""
            return
        }
        if (forceReset && !MM.localFilePath(root.directArtUrl))
            root.cachedArtUrl = ""
        coverFetchDelay.restart()
    }

    Timer {
        id: coverFetchDelay
        interval: 20
        onTriggered: {
            if (root.player === null || root.artCacheFile === "")
                return
            const args = MM.coverFetchArgs(root.artCacheFile, root.directArtUrl, root.spotifyTrackFallback)
            if (args.length === 0)
                return
            root.pendingArtGen = root.artGen
            root.pendingArtFile = root.artCacheFile
            root.fetchStdout = ""
            coverDownloader.command = args
            coverDownloader.running = true
        }
    }

    Process {
        id: coverDownloader
        stdout: StdioCollector {
            onStreamFinished: root.fetchStdout = text.trim()
        }
        onExited: code => {
            if (code === 0 && root.pendingArtGen === root.artGen && root.pendingArtFile === root.artCacheFile) {
                const target = root.fetchStdout !== "" ? root.fetchStdout : root.pendingArtFile
                const resolved = MM.toFileUrl(target)
                if (resolved !== "" && resolved !== root.cachedArtUrl)
                    root.cachedArtUrl = resolved
            }
        }
    }

    function pickPlayer() {
        const wps = WallpaperService.activeWallpaperPaths
        const dir = WallpaperService.directory
        const list = Mpris.players.values.filter(p => !Owner.isWallpaperPlayer(p, wps, dir))

        // Rule 1: the last player that actually started playing keeps
        // the widget for as long as it's still around, playing or
        // paused. Checked as its own pass, ahead of "any playing
        // player" below, so a background player that never lost focus
        // can't steal the widget back just because the current one got
        // paused.
        for (let i = 0; i < list.length; i++) {
            const p = list[i]
            if (p === lastStarted
                    && (p.playbackState === MprisPlaybackState.Playing || p.trackTitle !== ""))
                return p
        }

        // Rule 1 found nothing usable (lastStarted is null, or that
        // player's gone/titleless) -> fall back to whatever's actually
        // playing, else whatever's paused with a title.
        let playing = null
        let paused = null
        for (let i = 0; i < list.length; i++) {
            const p = list[i]
            if (p.playbackState === MprisPlaybackState.Playing) {
                if (playing === null)
                    playing = p
            } else if (p.trackTitle !== "" && paused === null) {
                paused = p
            }
        }
        return playing !== null ? playing : paused
    }

    // Remember whichever player last switched to Playing (ignoring wallpaper players).
    Instantiator {
        model: Mpris.players

        delegate: Connections {
            required property var modelData
            target: modelData

            function onPlaybackStateChanged() {
                if (modelData.playbackState === MprisPlaybackState.Playing
                        && !Owner.isWallpaperPlayer(modelData, WallpaperService.activeWallpaperPaths, WallpaperService.directory))
                    root.lastStarted = modelData
            }
        }
    }

    // The wheel over the pill changes the player's own volume (MPRIS
    // Volume, 0..1), five points a notch. Players without volume support
    // (some browsers) ignore it.
    function changeVolume(direction) {
        if (player === null || !player.volumeSupported || !player.canControl)
            return
        const v = Math.max(0, Math.min(1, (player.volume ?? 0) + direction * 0.05))
        player.volume = v
    }

    readonly property bool volumeAvailable: player !== null && player.volumeSupported

    function togglePlaying() {
        if (player !== null && player.canTogglePlaying)
            player.togglePlaying()
    }

    function next() {
        if (player !== null && player.canGoNext)
            player.next()
    }

    function previous() {
        if (player !== null && player.canGoPrevious)
            player.previous()
    }
}
