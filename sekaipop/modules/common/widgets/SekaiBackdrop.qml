import QtQuick
import Quickshell
import qs.services
import qs.modules.common

// What the Settings Panel's cards sit on. Not plain white: a pale wash of the
// theme's mint with a halftone fading in from the corners, a few wide
// diagonal bands (cyan, pink, yellow, the same way Project SEKAI's menus
// stripe their backgrounds) and some stars and notes. Everything here is
// decoration; nothing takes the mouse.
//
// `color` is the flat colour of the wash; the page uses it for the soft
// fades at the top and bottom of the scrolling area.
Item {
    id: root

    // This monitor's theme: Theme.of() gives the shell's own unless the monitor has one.
    readonly property var mt: Theme.of(QsWindow.window)

    property color base: mt.pSurface
    property bool animate: true
    readonly property bool deep: mt.dark && !mt.classic
    readonly property color color: Qt.tint(base, Qt.rgba(mt.accentMint.r, mt.accentMint.g, mt.accentMint.b, deep ? 0.12 : 0.17))
    readonly property bool runMotion: root.visible && root.animate && SettingsService.ambientEffectsActive

    function mix(c, a) {
        const q = Qt.color(c)
        return Qt.rgba(q.r, q.g, q.b, a)
    }

    Rectangle {
        anchors.fill: parent
        color: root.color
    }

    // Subtle GPU-only gradient sheen drifting across the backdrop when visible.
    Rectangle {
        visible: root.runMotion
        width: parent.width * 1.4
        height: parent.height
        opacity: root.deep ? 0.12 : 0.18
        gradient: Gradient {
            orientation: Gradient.Horizontal
            GradientStop { position: 0.0; color: "transparent" }
            GradientStop { position: 0.45; color: root.mix(mt.accentCyan, 0.35) }
            GradientStop { position: 0.55; color: root.mix(mt.accentMint, 0.35) }
            GradientStop { position: 1.0; color: "transparent" }
        }
        transform: Translate {
            id: sheenTx
            x: -root.width * 0.4
            SequentialAnimation on x {
                running: root.runMotion
                loops: Animation.Infinite
                NumberAnimation { from: -root.width * 0.35; to: root.width * 0.05; duration: 7500; easing.type: Easing.InOutSine }
                NumberAnimation { from: root.width * 0.05; to: -root.width * 0.35; duration: 7500; easing.type: Easing.InOutSine }
            }
        }
    }

    // diagonal bands
    Slant {
        x: -150
        y: -30
        width: 560
        height: 820
        skew: 0.34
        color: root.mix(mt.accentCyan, root.deep ? 0.12 : 0.16)
        transform: Translate {
            SequentialAnimation on x {
                running: root.runMotion
                loops: Animation.Infinite
                NumberAnimation { from: 0; to: 18; duration: 6400; easing.type: Easing.InOutSine }
                NumberAnimation { from: 18; to: 0; duration: 6400; easing.type: Easing.InOutSine }
            }
        }
    }

    Slant {
        x: 190
        y: -30
        width: 420
        height: 820
        skew: 0.34
        color: root.mix(ScrapbookTheme.accentPink, root.deep ? 0.10 : 0.16)
        transform: Translate {
            SequentialAnimation on x {
                running: root.runMotion
                loops: Animation.Infinite
                NumberAnimation { from: 0; to: -14; duration: 7200; easing.type: Easing.InOutSine }
                NumberAnimation { from: -14; to: 0; duration: 7200; easing.type: Easing.InOutSine }
            }
        }
    }

    Slant {
        x: 330
        y: -30
        width: 340
        height: 820
        skew: 0.34
        color: root.mix(mt.attributeColors[2], root.deep ? 0.08 : 0.22)
        transform: Translate {
            SequentialAnimation on x {
                running: root.runMotion
                loops: Animation.Infinite
                NumberAnimation { from: 0; to: 12; duration: 8200; easing.type: Easing.InOutSine }
                NumberAnimation { from: 12; to: 0; duration: 8200; easing.type: Easing.InOutSine }
            }
        }
    }

    // halftones
    DotField {
        x: root.width - width
        y: 0
        width: 640
        height: 260
        corner: "tr"
        spacing: 20
        maxRadius: 4.2
        dotColor: root.mix(mt.colBorder, root.deep ? 0.22 : 0.10)
    }

    DotField {
        x: 0
        y: root.height - height
        width: 420
        height: 300
        corner: "bl"
        spacing: 20
        maxRadius: 4.2
        dotColor: root.mix(mt.colBorder, root.deep ? 0.22 : 0.10)
    }

    // Subtle floating diamond sparkles (GPU opacity/transform only, paused when hidden or reduced)
    Repeater {
        model: root.runMotion ? [
            { px: 0.78, py: 0.18, s: 12, d: 3400, c: mt.accentCyan },
            { px: 0.88, py: 0.34, s: 9,  d: 4100, c: ScrapbookTheme.accentPink },
            { px: 0.16, py: 0.24, s: 10, d: 3800, c: mt.accentMint },
            { px: 0.68, py: 0.84, s: 11, d: 4500, c: mt.attributeColors[2] }
        ] : []

        delegate: Rectangle {
            id: spark
            required property var modelData
            x: root.width * modelData.px
            y: root.height * modelData.py
            width: modelData.s
            height: modelData.s
            radius: 3
            rotation: 45
            color: root.mix(modelData.c, root.deep ? 0.45 : 0.55)
            transform: Translate {
                SequentialAnimation on y {
                    running: root.runMotion
                    loops: Animation.Infinite
                    NumberAnimation { from: 0; to: -10; duration: spark.modelData.d; easing.type: Easing.InOutSine }
                    NumberAnimation { from: -10; to: 0; duration: spark.modelData.d; easing.type: Easing.InOutSine }
                }
            }
            SequentialAnimation on opacity {
                running: root.runMotion
                loops: Animation.Infinite
                NumberAnimation { from: 0.25; to: 0.85; duration: spark.modelData.d * 0.8; easing.type: Easing.InOutSine }
                NumberAnimation { from: 0.85; to: 0.25; duration: spark.modelData.d * 0.8; easing.type: Easing.InOutSine }
            }
        }
    }

    // stars and notes
    MaterialIcon {
        x: 112
        y: 664
        size: 46
        name: "star"
        fill: 1
        rotation: -14
        color: root.mix(mt.attributeColors[2], 0.9)
        transform: Translate {
            SequentialAnimation on y {
                running: root.runMotion
                loops: Animation.Infinite
                NumberAnimation { from: 0; to: -6; duration: 3600; easing.type: Easing.InOutSine }
                NumberAnimation { from: -6; to: 0; duration: 3600; easing.type: Easing.InOutSine }
            }
        }
    }

    MaterialIcon {
        x: 238
        y: 690
        size: 30
        name: "music_note"
        fill: 1
        rotation: 12
        color: root.mix(ScrapbookTheme.accentPink, 0.8)
        transform: Translate {
            SequentialAnimation on y {
                running: root.runMotion
                loops: Animation.Infinite
                NumberAnimation { from: 0; to: -5; duration: 4200; easing.type: Easing.InOutSine }
                NumberAnimation { from: -5; to: 0; duration: 4200; easing.type: Easing.InOutSine }
            }
        }
    }

    MaterialIcon {
        x: 62
        y: 586
        size: 26
        name: "diamond"
        fill: 1
        rotation: 8
        color: root.mix(mt.accentCyan, 0.85)
        transform: Translate {
            SequentialAnimation on y {
                running: root.runMotion
                loops: Animation.Infinite
                NumberAnimation { from: 0; to: -4; duration: 3200; easing.type: Easing.InOutSine }
                NumberAnimation { from: -4; to: 0; duration: 3200; easing.type: Easing.InOutSine }
            }
        }
    }
}
