// node tests/media-test/media_unit.js   (run from the zenkaipop folder)
// The maths behind the media card's scrubber and player tabs (MediaMath.js).
const fs = require("fs")
const locate = require("../lib/locate.js")
const src = fs.readFileSync(locate("modules/zenkai/mediaControls/MediaMath.js"), "utf8").replace(".pragma library", "")
const M = new Function(src + "; return { wave, barLit, ratioAt, prevPlayer, nextPlayer, current, fmt, left, ratio, bannerWord, fullCombo, normalizeArtUrl, spotifyTrackUrl, localFilePath, toFileUrl, parseMprisMetadataReply, youtubeThumb, coverFetchArgs }")()
const ownerSrc = fs.readFileSync(locate("modules/zenkai/mediaControls/MediaOwner.js"), "utf8").replace(".pragma library", "")
const Owner = new Function(ownerSrc + "; return { isWallpaperPlayer, isMusicApp, hasPlayerArt, isShadowedBrowserStub, shouldClaimOnEvent, selectFeaturedPlayer, onePerApp }")()

let fails = 0
const eq = (a, b, m) => { const x = JSON.stringify(a), y = JSON.stringify(b); if (x !== y) { fails++; console.log("FAIL " + m + "\n   got  " + x + "\n   want " + y) } }
const ok = (c, m) => { if (!c) { fails++; console.log("FAIL " + m) } }

// wave: n bars, 0.2..1, the tallest reaches the top, same song = same bars
for (const seed of ["a", "Song|Artist", "日本語|歌手", "x".repeat(300)]) {
    for (const n of [1, 2, 36, 80]) {
        const w = M.wave(seed, n)
        eq(w.length, n, "wave length " + n)
        ok(w.every(v => v >= 0.2 && v <= 1), "wave in range for " + seed.slice(0, 8))
        if (n > 1) ok(Math.max(...w) > 0.999, "tallest bar reaches 1")
    }
    eq(M.wave(seed, 36), M.wave(seed, 36), "wave repeatable")
}
ok(JSON.stringify(M.wave("one|x", 36)) !== JSON.stringify(M.wave("two|x", 36)), "another song, other bars")
eq(M.wave("", 5), [0.3, 0.3, 0.3, 0.3, 0.3], "nothing playing = flat low line")
eq(M.wave(null, 3), [0.3, 0.3, 0.3], "null seed = flat")
eq(M.wave("a", 0).length, 1, "n of 0 still gives a bar")

// barLit / ratioAt
eq([0, 1, 2, 3].map(i => M.barLit(i, 4, 0.5)), [true, true, false, false], "bars lit up to the middle")
eq(M.barLit(0, 0, 1), false, "no bars, nothing lit")
eq(M.ratioAt(50, 0, 100), 0.5, "ratioAt middle"); eq(M.ratioAt(-5, 0, 100), 0, "clamped low"); eq(M.ratioAt(500, 0, 100), 1, "clamped high")
eq(M.ratioAt(5, 0, 0), 0, "no width")

// players: prev / next wrap round
const ps = ["a", "b", "c"]
eq(M.prevPlayer(ps, "a"), "c", "prev wraps"); eq(M.prevPlayer(ps, "c"), "b", "prev"); eq(M.nextPlayer(ps, "c"), "a", "next wraps")
eq(M.prevPlayer([], "a"), null, "prev of none"); eq(M.prevPlayer(ps, "zzz"), "c", "unknown player goes to the last")
eq(M.current(ps, "b"), "b", "picked kept"); eq(M.current(ps, "gone"), "a", "a vanished pick falls back to the first")

// the stamp
eq(M.bannerWord(true, true), "NOW PLAYING", "playing"); eq(M.bannerWord(false, true), "PAUSED", "paused"); eq(M.bannerWord(false, false), "STANDBY", "nothing")
ok(M.fullCombo(0.97) && !M.fullCombo(0.96), "full combo from 97%")
eq(M.fmt(65), "1:05", "fmt"); eq(M.left(65, 200), "-2:15", "time left")

// Spotify thumbnail normalization & caching
eq(M.normalizeArtUrl("https://open.spotify.com/image/ab67616d0000b273123456"), "https://i.scdn.co/image/ab67616d0000b273123456", "open.spotify.com image rewrites to i.scdn.co")
eq(M.normalizeArtUrl("spotify:image:ab67616d0000b273123456"), "https://i.scdn.co/image/ab67616d0000b273123456", "spotify:image URI rewrites to i.scdn.co")
eq(M.normalizeArtUrl("http://i.scdn.co/image/abc"), "https://i.scdn.co/image/abc", "i.scdn.co upgrades to https")
eq(M.normalizeArtUrl("/tmp/cover.png"), "file:///tmp/cover.png", "plain local path converts to file://")
eq(M.spotifyTrackUrl("spotify:track:4uLU6hMCjMI75M1A2tKUQC"), "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC", "spotify:track normalized for oEmbed")
eq(M.spotifyTrackUrl("/com/spotify/track/4uLU6hMCjMI75M1A2tKUQC"), "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC", "dbus mpris:trackid normalized for oEmbed")
eq(M.localFilePath("file:///tmp/my%20cover.png?v=1"), "/tmp/my cover.png", "decodes file:// path")
eq(M.toFileUrl("/tmp/cache/ab c.png"), "file:///tmp/cache/ab%20c.png", "encodes path to file://")
const gdbusSample = "(<{'mpris:trackid': <objectpath '/com/spotify/track/4uLU6hMCjMI75M1A2tKUQC'>, 'mpris:artUrl': <'https://open.spotify.com/image/ab67616d0000b273999'>, 'xesam:url': <'https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC'>}>,)"
eq(M.parseMprisMetadataReply(gdbusSample), {
    artUrl: "https://i.scdn.co/image/ab67616d0000b273999",
    trackUrl: "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC",
    trackId: "/com/spotify/track/4uLU6hMCjMI75M1A2tKUQC"
}, "parses gdbus Metadata reply cleanly")
eq(M.youtubeThumb("https://www.youtube.com/watch?v=dQw4w9WgXcQ"), "https://i.ytimg.com/vi/dQw4w9WgXcQ/mqdefault.jpg", "youtube thumb preserved")
const cfDirect = M.coverFetchArgs("/tmp/c/abc", "https://i.scdn.co/image/abc", "")
const cfLocal = M.coverFetchArgs("/tmp/c/abc", "file:///tmp/cover.png", "")
const cfOembed = M.coverFetchArgs("/tmp/c/abc", "", "https://open.spotify.com/track/123")
ok(cfDirect.length === 6 && cfDirect[0] === "sh" && cfDirect[5] === "https://i.scdn.co/image/abc", "coverFetchArgs returns curl command")
ok(cfLocal.length === 6 && cfLocal[0] === "sh" && cfLocal[5] === "/tmp/cover.png", "coverFetchArgs snapshots local file:// covers by mtime+size")
ok(cfOembed.length === 6 && cfOembed[0] === "sh" && cfOembed[5] === "https://open.spotify.com/track/123", "coverFetchArgs supports Spotify oEmbed fallback")

// Wallpaper MPRIS player isolation (columbina live wallpaper vs genuine mpv media)
const wpList = ["/home/latios/Pictures/Wallpapers/columbina.mp4"]
const wpFolder = "/home/latios/Pictures/Wallpapers"
ok(Owner.isWallpaperPlayer({ dbusName: "org.mpris.MediaPlayer2.mpv.instance99", identity: "mpv", trackTitle: "columbina.mp4", metadata: { "xesam:url": "file:///home/latios/Pictures/Wallpapers/columbina.mp4" } }, wpList, wpFolder), "filters wallpaper mpv by xesam:url")
ok(Owner.isWallpaperPlayer({ dbusName: "org.mpris.MediaPlayer2.mpv", identity: "mpv", trackTitle: "columbina", metadata: {} }, wpList, wpFolder), "filters active wallpaper mpv by stem title even without url")
ok(!Owner.isWallpaperPlayer({ dbusName: "org.mpris.MediaPlayer2.mpv.instance42", identity: "mpv", trackTitle: "anime-op.mkv", metadata: { "xesam:url": "file:///home/latios/Videos/anime-op.mkv" } }, wpList, wpFolder), "keeps user mpv media outside wallpaper paths")
ok(!Owner.isWallpaperPlayer({ dbusName: "org.mpris.MediaPlayer2.spotify", identity: "Spotify", trackTitle: "columbina", metadata: { "xesam:url": "https://open.spotify.com/track/xyz" } }, wpList, wpFolder), "never blocks Spotify even on same word")

// Dedicated music players (Spotify / Swiftify) beat Chromium tabs when picking/switching
const P_PLAY = 1
const P_PAUSE = 2
const chromiumPlaying = { dbusName: "org.mpris.MediaPlayer2.chromium.instance1", identity: "Chromium", trackTitle: "Some tab", playbackState: P_PLAY, metadata: {} }
const chromiumPaused = { dbusName: "org.mpris.MediaPlayer2.chromium.instance1", identity: "Chromium", trackTitle: "Some tab", playbackState: P_PAUSE, metadata: {} }
const spotifyPlaying = { dbusName: "org.mpris.MediaPlayer2.spotify", identity: "Spotify", trackTitle: "Track 2", playbackState: P_PLAY, metadata: {} }
const spotifyPaused = { dbusName: "org.mpris.MediaPlayer2.spotify", identity: "Spotify", trackTitle: "Track 2", playbackState: P_PAUSE, metadata: {} }
const swiftifyPlaying = { dbusName: "org.mpris.MediaPlayer2.swiftify", identity: "Swiftify", trackTitle: "Track 2", playbackState: P_PLAY, metadata: {} }
const chromiumSpotifyWeb = { dbusName: "org.mpris.MediaPlayer2.chromium.instance2", identity: "Chromium", trackTitle: "Track 3", playbackState: P_PLAY, metadata: { "xesam:url": "https://open.spotify.com/track/abc" } }

ok(Owner.isMusicApp(spotifyPlaying) && Owner.isMusicApp(swiftifyPlaying) && Owner.isMusicApp(chromiumSpotifyWeb) && !Owner.isMusicApp(chromiumPlaying), "identifies music apps & Spotify Web vs generic Chromium")
eq(Owner.selectFeaturedPlayer([chromiumPlaying, spotifyPlaying], null, P_PLAY, wpList, wpFolder), spotifyPlaying, "prefers Spotify over Chromium when both playing on start")
eq(Owner.selectFeaturedPlayer([chromiumPaused, swiftifyPlaying], chromiumPaused, P_PLAY, wpList, wpFolder), swiftifyPlaying, "does not let paused Chromium hold widget while Swiftify is playing")
eq(Owner.selectFeaturedPlayer([chromiumPlaying, spotifyPaused], spotifyPaused, P_PLAY, wpList, wpFolder), spotifyPaused, "keeps paused Spotify when background Chromium plays")
ok(Owner.shouldClaimOnEvent(spotifyPlaying, chromiumPlaying, P_PLAY, false, wpList, wpFolder, [chromiumPlaying, spotifyPlaying]), "track change on Spotify claims active slot over Chromium without pause/play")
ok(!Owner.shouldClaimOnEvent(chromiumPlaying, spotifyPlaying, P_PLAY, false, wpList, wpFolder, [chromiumPlaying, spotifyPlaying]), "background Chromium track event does not steal from playing Spotify")
ok(Owner.shouldClaimOnEvent(chromiumPlaying, spotifyPlaying, P_PLAY, true, wpList, wpFolder, [chromiumPlaying, spotifyPlaying]), "explicit user Play in Chromium claims active slot")

// Real-world case: Chromium exposes BOTH chromium.instance<pid> (no art/url) AND plasma-browser-integration (with art + open.spotify.com)
const chromiumStub = {
    dbusName: "org.mpris.MediaPlayer2.chromium.instance3655",
    desktopEntry: "chromium-browser",
    identity: "Chromium",
    trackTitle: "sweetheart • XYLØ",
    trackArtUrl: "",
    playbackState: P_PLAY,
    metadata: { "mpris:trackid": "/org/chromium/MediaPlayer2/TrackList/Track123" }
}
const plasmaBridge = {
    dbusName: "org.mpris.MediaPlayer2.plasma-browser-integration",
    desktopEntry: "chromium-browser",
    identity: "Chromium",
    trackTitle: "sweetheart",
    trackArtist: "XYLØ",
    trackArtUrl: "file:///tmp/plasma-browser-integration_artwork_crUzhi.png",
    playbackState: P_PLAY,
    metadata: {
        "kde:pid": 3655,
        "xesam:url": "https://open.spotify.com/collection/tracks",
        "mpris:artUrl": "file:///tmp/plasma-browser-integration_artwork_crUzhi.png"
    }
}
ok(Owner.isShadowedBrowserStub(chromiumStub, [chromiumStub, plasmaBridge]), "shadows chromium.instance<pid> when plasma-browser-integration shares kde:pid")
ok(!Owner.isShadowedBrowserStub(plasmaBridge, [chromiumStub, plasmaBridge]), "never shadows plasma-browser-integration itself")
eq(Owner.selectFeaturedPlayer([chromiumStub, plasmaBridge], chromiumStub, P_PLAY, wpList, wpFolder), plasmaBridge, "selects plasma-browser-integration over bare chromium stub even if chromiumStub was lastStarted")
ok(!Owner.shouldClaimOnEvent(chromiumStub, plasmaBridge, P_PLAY, true, wpList, wpFolder, [chromiumStub, plasmaBridge]), "chromium stub play toggle cannot steal from plasma-browser-integration")
eq(Owner.onePerApp([chromiumStub, plasmaBridge], [], null, P_PLAY), [plasmaBridge], "onePerApp keeps plasma-browser-integration with cover art over bare chromium stub")

if (fails) { console.log(fails + " failed"); process.exit(1) }
console.log("media_unit: all passed")
