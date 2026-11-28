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
    // spotify:image: URIs, YouTube xesam:url fallback, and Spotify oEmbed fallback);
    // remote HTTP(S) covers are cached via curl into ~/.cache/zenkaipop/cover-art/
    // so Qt Image loads Spotify thumbnails reliably without CDN/TLS flakiness.
    readonly property string rawTrackUrl: {
        if (player === null)
            return ""
        const md = player.metadata
        const u = md ? md["xesam:url"] : undefined
        return typeof u === "string" ? u : ""
    }

    readonly property string directArtUrl: {
        if (player === null)
            return ""
        const md = player.metadata
        const raw = (player.trackArtUrl && player.trackArtUrl !== "")
            ? player.trackArtUrl
            : (md && typeof md["mpris:artUrl"] === "string" ? md["mpris:artUrl"] : "")
        const norm = MM.normalizeArtUrl(raw)
        if (norm !== "")
            return norm
        return MM.youtubeThumb(root.rawTrackUrl)
    }

    readonly property string spotifyTrackFallback: root.directArtUrl === "" ? MM.spotifyTrackUrl(root.rawTrackUrl) : ""
    readonly property string artCacheKey: root.directArtUrl !== "" ? root.directArtUrl : root.spotifyTrackFallback
    readonly property string artCacheDir: (Quickshell.env("XDG_CACHE_HOME") || (Quickshell.env("HOME") + "/.cache")) + "/zenkaipop/cover-art"
    readonly property string artCacheFile: root.artCacheKey !== "" ? (root.artCacheDir + "/" + Qt.md5(root.artCacheKey)) : ""
    property string cachedArtUrl: ""
    property int artGen: 0
    property int pendingArtGen: 0
    property string pendingArtFile: ""

    readonly property string artUrl: {
        if (player === null)
            return ""
        if (root.cachedArtUrl !== "")
            return root.cachedArtUrl
        return root.directArtUrl
    }

    onArtUrlChanged: console.log("[media] " + title + " | art: " + (artUrl !== "" ? artUrl : "(none)"))
    onArtCacheKeyChanged: root.refreshCoverCache()

    function refreshCoverCache() {
        root.artGen++
        root.cachedArtUrl = ""
        coverFetchDelay.stop()
        if (coverDownloader.running)
            coverDownloader.running = false
        if (player === null || root.artCacheKey === "")
            return
        if (root.directArtUrl.startsWith("file://"))
            return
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
            coverDownloader.command = args
            coverDownloader.running = true
        }
    }

    Process {
        id: coverDownloader
        onExited: code => {
            if (code === 0 && root.pendingArtGen === root.artGen && root.pendingArtFile === root.artCacheFile)
                root.cachedArtUrl = Qt.resolvedUrl(root.pendingArtFile)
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
