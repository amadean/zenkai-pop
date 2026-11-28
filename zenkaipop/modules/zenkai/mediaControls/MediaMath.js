.pragma library

// Pure helpers for MediaPopup.qml — no QML, so they can be checked on their
// own (the same arrangement as BatteryMath.js / WeatherMath.js / CalendarMath.js).

function clamp01(t) {
    return t < 0 ? 0 : (t > 1 ? 1 : t);
}

// The "out-back" easing curve (a little overshoot), t in 0..1.
function outBack(t, s) {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    var c = (s === undefined ? 1.8 : s);
    var u = t - 1;
    return 1 + (c + 1) * u * u * u + c * u * u;
}

// Seconds -> "3:05" / "1:02:09". Anything that is not a positive number is 0:00.
function fmt(sec) {
    sec = Math.max(0, Math.floor(Number(sec) || 0));
    var h = Math.floor(sec / 3600);
    var m = Math.floor((sec % 3600) / 60);
    var s = sec % 60;
    return (h > 0 ? h + ":" + (m < 10 ? "0" : "") + m : String(m)) + ":" + (s < 10 ? "0" : "") + s;
}

// How far through the track: 0..1 (0 when the length is not known).
function ratio(position, length) {
    if (!(length > 0))
        return 0;
    return clamp01((Number(position) || 0) / length);
}

// "-1:31" style time left; "" when the length is not known.
function left(position, length) {
    if (!(length > 0))
        return "";
    return "-" + fmt(Math.max(0, length - (Number(position) || 0)));
}

// Normalize player cover art URLs (fixes Spotify open.spotify.com/image/ HTML links,
// spotify:image: URIs, protocol upgrades, and plain local filesystem paths).
function normalizeArtUrl(raw) {
    var s = String(raw === undefined || raw === null ? "" : raw).trim();
    if (s === "")
        return "";
    if (/^https?:\/\/open\.spotify\.com\/image\/([A-Za-z0-9]+)/i.test(s))
        return "https://i.scdn.co/image/" + s.replace(/^https?:\/\/open\.spotify\.com\/image\//i, "");
    if (/^spotify:image:([A-Za-z0-9]+)$/i.test(s))
        return "https://i.scdn.co/image/" + s.slice("spotify:image:".length);
    if (/^http:\/\/i\.scdn\.co\//i.test(s))
        return "https://" + s.slice(7);
    if (s.charAt(0) === "/")
        return "file://" + s;
    return s;
}

// Normalize a Spotify track link / trackid (spotify:track:<id>, /com/spotify/track/<id>,
// or https://open.spotify.com/track/<id>) so oEmbed can resolve cover art if missing.
function spotifyTrackUrl(url) {
    if (typeof url !== "string")
        return "";
    var s = url.trim();
    var m = s.match(/^spotify:track:([A-Za-z0-9]+)$/i);
    if (m)
        return "https://open.spotify.com/track/" + m[1];
    m = s.match(/^\/com\/spotify\/track\/([A-Za-z0-9]+)$/i);
    if (m)
        return "https://open.spotify.com/track/" + m[1];
    m = s.match(/^https?:\/\/open\.spotify\.com\/track\/([A-Za-z0-9]+)/i);
    if (m)
        return "https://open.spotify.com/track/" + m[1];
    return "";
}

// Extract local filesystem path from a file:// URL or absolute path, else "".
function localFilePath(url) {
    var s = String(url === undefined || url === null ? "" : url).trim();
    if (s === "")
        return "";
    if (s.indexOf("file://") === 0) {
        s = s.slice(7).split(/[?#]/)[0];
        try { s = decodeURIComponent(s); } catch (e) {}
        return s.charAt(0) === "/" ? s : "";
    }
    return s.charAt(0) === "/" ? s : "";
}

// Encode a local filesystem path cleanly as a file:// URL.
function toFileUrl(filePath) {
    var s = String(filePath === undefined || filePath === null ? "" : filePath);
    if (s === "")
        return "";
    if (s.indexOf("file://") === 0)
        return s;
    return "file://" + s.split("/").map(encodeURIComponent).join("/");
}

// Parse gdbus Properties.Get(..., 'Metadata') output for mpris:artUrl, xesam:url, mpris:trackid.
function parseMprisMetadataReply(text) {
    var out = { artUrl: "", trackUrl: "", trackId: "" };
    var s = String(text || "");
    if (!s)
        return out;
    function grab(key) {
        var idx = s.indexOf("'" + key + "'");
        if (idx < 0)
            idx = s.indexOf('"' + key + '"');
        if (idx < 0)
            return "";
        var sub = s.slice(idx);
        var m = sub.match(/:\s*(?:<(?:objectpath\s+)?)?(?:'([^']*)'|"([^"]*)")/);
        return m ? (m[1] !== undefined ? m[1] : (m[2] || "")) : "";
    }
    out.artUrl = normalizeArtUrl(grab("mpris:artUrl"));
    out.trackUrl = grab("xesam:url");
    out.trackId = grab("mpris:trackid");
    return out;
}

// A YouTube watch / short / youtu.be link -> its 16:9 thumbnail, else "".
function youtubeThumb(url) {
    if (typeof url !== "string")
        return "";
    var m = url.match(/(?:[?&]v=|youtu\.be\/|\/shorts\/)([A-Za-z0-9_-]{11})/);
    return m ? "https://i.ytimg.com/vi/" + m[1] + "/mqdefault.jpg" : "";
}

// Build an atomic shell command array (PID-scoped temp file) for caching
// cover art URLs (local file:// mtime+size snapshot, HTTP(S) curl, or Spotify oEmbed).
// Prints the final resolved local cache file path to stdout on success.
function coverFetchArgs(filePath, artUrl, spotifyTrack) {
    if (!filePath || (!artUrl && !spotifyTrack))
        return [];
    var local = localFilePath(artUrl);
    if (local !== "") {
        return [
            "sh", "-c",
            "base=\"$1\"; src=\"$2\"; [ -s \"$src\" ] || exit 1; sig=$(stat -c '%Y-%s' \"$src\" 2>/dev/null || echo 0); out=\"${base}-${sig}\"; mkdir -p \"$(dirname \"$base\")\"; [ -s \"$out\" ] || { tmp=\"${out}.tmp.$$\"; cp -f \"$src\" \"$tmp\" && mv -f \"$tmp\" \"$out\" || rm -f \"$tmp\" \"$out\"; }; [ -s \"$out\" ] && printf '%s\\n' \"$out\"",
            "cover-fetch", filePath, local
        ];
    }
    if (artUrl) {
        return [
            "sh", "-c",
            "mkdir -p \"$(dirname \"$1\")\"; tmp=\"$1.tmp.$$\"; { [ -s \"$1\" ] || { curl -fsSL -A 'Mozilla/5.0' --max-time 15 \"$2\" -o \"$tmp\" && mv -f \"$tmp\" \"$1\"; }; } && [ -s \"$1\" ] && printf '%s\\n' \"$1\" || { rm -f \"$tmp\" \"$1\"; exit 1; }",
            "cover-fetch", filePath, artUrl
        ];
    }
    return [
        "sh", "-c",
        "mkdir -p \"$(dirname \"$1\")\"; tmp=\"$1.tmp.$$\"; { [ -s \"$1\" ] || { thumb=$(curl -fsSL -A 'Mozilla/5.0' --max-time 10 \"https://open.spotify.com/oembed?url=$2\" | sed -n 's/.*\"thumbnail_url\"[[:space:]]*:[[:space:]]*\"\\([^\"]*\\)\".*/\\1/p' | sed 's|\\\\/|/|g' | head -n 1); [ -n \"$thumb\" ] && curl -fsSL -A 'Mozilla/5.0' --max-time 15 \"$thumb\" -o \"$tmp\" && mv -f \"$tmp\" \"$1\"; }; } && [ -s \"$1\" ] && printf '%s\\n' \"$1\" || { rm -f \"$tmp\" \"$1\"; exit 1; }",
        "cover-fetch", filePath, spotifyTrack
    ];
}

// A player's name for a badge: no "Mozilla " prefix, dashes and underscores as
// spaces, each word capitalised ("Mozilla zen-twilight" -> "Zen Twilight").
function appLabel(raw) {
    var t = String(raw === undefined || raw === null ? "" : raw)
        .replace(/^mozilla\s+/i, "")
        .replace(/[-_]+/g, " ")
        .trim();
    if (t === "")
        return "Player";
    return t.replace(/\b([a-z])/g, function (c) { return c.toUpperCase(); });
}

// The player to show: the one picked if it is still around, else the first
// (the list already has the bar pill's player first).
function current(players, picked) {
    if (!players || players.length === 0)
        return null;
    if (picked !== null && picked !== undefined && players.indexOf(picked) >= 0)
        return picked;
    return players[0];
}

// The player before `cur`, wrapping round. null when there is none.
function prevPlayer(players, cur) {
    if (!players || players.length === 0)
        return null;
    var i = players.indexOf(cur);
    return players[(i <= 0 ? players.length : i) - 1];
}

// The player after `cur`, wrapping round. null when there is none.
function nextPlayer(players, cur) {
    if (!players || players.length === 0)
        return null;
    var i = players.indexOf(cur);
    return players[(i + 1) % players.length];
}

// The words on the banner.
function bannerWord(playing, hasTrack) {
    if (!hasTrack)
        return "STANDBY";
    return playing ? "NOW PLAYING" : "PAUSED";
}

// Past this much of the song, the stamp says FULL COMBO.
function fullCombo(r) {
    return r >= 0.97;
}

// ===== the chart =====

function hash(str) {
    var h = 2166136261 >>> 0;
    str = String(str === undefined || str === null ? "" : str);
    for (var i = 0; i < str.length; i++) {
        h ^= str.charCodeAt(i);
        h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
}

// A small seeded random number generator (mulberry32): () -> 0 .. <1.
function rng(seed) {
    var a = seed >>> 0;
    return function () {
        a = (a + 0x6D2B79F5) >>> 0;
        var t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

// The notes of a song: [{ t, lane, hold, len, word }], t and len as fractions
// of the song (0..1), in order of t. A note every ~6 s (12 at least, 36 at
// most); about one in five is a hold, which never runs into the next note.
// `word` picks its judgement: 0 PERFECT, 1 GREAT, 2 GOOD. [] when the song has
// no length (a live stream has nothing to chart).
function chart(seed, length, lanes) {
    if (!(length > 0))
        return [];
    lanes = lanes > 0 ? Math.floor(lanes) : 3;
    var n = Math.max(12, Math.min(36, Math.round(length / 6)));
    var r = rng(hash(String(seed) + "|" + Math.round(length)));
    var out = [];
    var lastLane = -1;
    for (var i = 0; i < n; i++) {
        var cell = (i + 0.5 + (r() - 0.5) * 0.6) / n;
        var t = 0.03 + 0.94 * cell;
        var lane = Math.floor(r() * lanes);
        if (lane === lastLane && r() < 0.6)
            lane = (lane + 1) % lanes;
        lastLane = lane;
        var hold = r() < 0.2;
        var len = 0.015 + r() * 0.03;
        var w = r();
        out.push({ t: t, lane: lane, hold: hold, len: hold ? len : 0, word: w < 0.7 ? 0 : (w < 0.9 ? 1 : 2) });
    }
    for (var j = 0; j < out.length; j++) {
        if (!out[j].hold)
            continue;
        var next = j + 1 < out.length ? out[j + 1].t : 1;
        out[j].len = Math.max(0.008, Math.min(out[j].len, (next - out[j].t) * 0.7));
    }
    return out;
}

// How many notes the playhead (0..1) has reached: the combo.
function combo(notes, head) {
    var c = 0;
    for (var i = 0; i < notes.length; i++) {
        if (notes[i].t <= head)
            c++;
        else
            break;
    }
    return c;
}

var JUDGE = ["PERFECT", "GREAT", "GOOD"];

function judgeWord(i) {
    return JUDGE[Math.max(0, Math.min(2, i | 0))];
}

// A stable pick from `n` things for a name (which attribute colour an app gets).
function pickIndex(name, n) {
    return n > 0 ? hash(name) % n : 0;
}

// ===== the scrubber's bars =====

// The bars of the scrubber under the cover: n heights, 0.2 .. 1, the same for
// the same song (`seed` is its title and artist) and different for another one.
// It is a drawing, not the song's real loudness: a slow swell (quiet at both
// ends, full in the middle) with a smoothed random beat riding on it. An empty
// seed (nothing playing) is a flat, low line.
function wave(seed, n) {
    n = Math.max(1, Math.floor(Number(n)) || 1);
    var s = String(seed === undefined || seed === null ? "" : seed);
    var out = [];
    var k;
    if (s === "") {
        for (k = 0; k < n; k++)
            out.push(0.3);
        return out;
    }
    var r = rng(hash(s));
    var prev = 0.5;
    var raw = [];
    var top = 0.0001;
    for (k = 0; k < n; k++) {
        var t = n > 1 ? k / (n - 1) : 0.5;
        var v = prev * 0.4 + r() * 0.6;
        prev = v;
        var h = v * (0.55 + 0.45 * Math.sin(Math.PI * t));
        raw.push(h);
        top = Math.max(top, h);
    }
    // The tallest bar always reaches the top, so every song fills the strip.
    for (k = 0; k < n; k++)
        out.push(Math.max(0.2, Math.min(1, 0.2 + 0.8 * raw[k] / top)));
    return out;
}

// Is bar `i` of `n` already played at `ratio` (0..1)? Judged by the bar's middle.
function barLit(i, n, ratio) {
    if (!(n > 0))
        return false;
    return (i + 0.5) / n <= ratio;
}

// A pointer at `x` over a strip that starts at `x0` and is `w` wide -> 0..1.
function ratioAt(x, x0, w) {
    if (!(w > 0))
        return 0;
    return clamp01((x - x0) / w);
}
