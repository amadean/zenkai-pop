import QtQuick
import Quickshell
import Quickshell.Io
import "../mediaControls/MediaMath.js" as MM

// The cover art of the current track, for the end4-style visualizers and MediaPopup:
// the art is downloaded once into ${XDG_CACHE_HOME:-~/.cache}/zenkaipop/cover-art/<md5>
// (a file:// art is used as it is), and ColorQuantizer takes the most saturated colours from
// it, lifted so they read on any wallpaper.
//
//   coverUrl   a local file url, "" until the cover is there (or when `enabled` is off)
//   palette    [c1, c2, c3], or null when there is no cover / too few colours
Item {
    id: root
    visible: false

    property string artUrl: ""
    property string trackUrl: ""
    property bool enabled: false

    readonly property string normalizedUrl: MM.normalizeArtUrl(root.artUrl)
    readonly property string spotifyFallback: root.normalizedUrl === "" ? MM.spotifyTrackUrl(root.trackUrl) : ""
    readonly property string cacheKey: root.normalizedUrl !== "" ? root.normalizedUrl : root.spotifyFallback

    readonly property string cacheDir: (Quickshell.env("XDG_CACHE_HOME") || (Quickshell.env("HOME") + "/.cache")) + "/zenkaipop/cover-art"
    readonly property string filePath: root.cacheKey !== "" ? (root.cacheDir + "/" + Qt.md5(root.cacheKey)) : ""
    property bool downloaded: false
    property string resolvedCoverFile: ""
    property string fetchStdout: ""
    property int fetchGen: 0
    property int pendingGen: 0
    property string pendingPath: ""

    readonly property string coverUrl: {
        if (!root.enabled || root.cacheKey.length === 0) return "";
        if (root.resolvedCoverFile !== "") return MM.toFileUrl(root.resolvedCoverFile);
        if (root.normalizedUrl.startsWith("file://")) return root.normalizedUrl;
        return root.downloaded && root.filePath !== "" ? MM.toFileUrl(root.filePath) : "";
    }

    readonly property var palette: {
        const list = Array.from(quantizer.colors).sort((a, b) => b.hslSaturation - a.hslSaturation);
        if (list.length < 3) return null;
        const lifted = list.map(c => Qt.hsla(Math.max(c.hslHue, 0), Math.max(c.hslSaturation, 0.45),
            Math.min(Math.max(c.hslLightness, 0.62), 0.85), 1));
        return lifted.slice(0, 3);
    }

    onFilePathChanged: root.fetch()
    onTrackUrlChanged: root.fetch()
    onEnabledChanged: root.fetch()

    function fetch() {
        root.fetchGen++;
        root.downloaded = false;
        root.resolvedCoverFile = "";
        fetchDelay.stop();
        if (downloader.running)
            downloader.running = false;
        if (!root.enabled || root.cacheKey.length === 0) return;
        fetchDelay.restart();
    }

    Timer {
        id: fetchDelay
        interval: 20
        onTriggered: {
            if (!root.enabled || root.filePath === "")
                return;
            const args = MM.coverFetchArgs(root.filePath, root.normalizedUrl, root.spotifyFallback);
            if (args.length === 0)
                return;
            root.pendingGen = root.fetchGen;
            root.pendingPath = root.filePath;
            root.fetchStdout = "";
            downloader.command = args;
            downloader.running = true;
        }
    }

    Process {
        id: downloader
        stdout: StdioCollector {
            onStreamFinished: root.fetchStdout = text.trim()
        }
        // exit 0 = the file is there and not empty
        onExited: code => {
            if (code === 0 && root.pendingGen === root.fetchGen && root.pendingPath === root.filePath) {
                if (root.fetchStdout !== "")
                    root.resolvedCoverFile = root.fetchStdout;
                root.downloaded = true;
            }
        }
    }

    ColorQuantizer {
        id: quantizer
        source: root.coverUrl
        depth: 2
        rescaleSize: 64
    }
}
