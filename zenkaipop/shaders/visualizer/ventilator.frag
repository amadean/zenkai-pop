#version 440

layout(std140, binding = 0) uniform buf
{
    mat4 qt_Matrix;
    float qt_Opacity;
    vec2 resolution;
    float time;
    float bass;
    float fade;
    float bandCount;
    float px;
    float lite;
    float travel;
    vec4 color1;
    vec4 color2;
    vec4 color3;
    vec4 ink;
    vec4 b0;
    vec4 b1;
    vec4 b2;
    vec4 b3;
    vec4 b4;
    vec4 b5;
    vec4 b6;
    vec4 b7;
    vec4 b8;
    vec4 b9;
    vec4 b10;
    vec4 b11;
    vec4 b12;
} ubuf;

layout(location = 0) in vec2 qt_TexCoord0;
layout(location = 0) out vec4 fragColor;

vec4 bchunk(int j)
{
    if (j <= 6) {
        if (j <= 3) {
            if (j <= 1) { return (j <= 0) ? ubuf.b0 : ubuf.b1; }
            return (j <= 2) ? ubuf.b2 : ubuf.b3;
        }
        if (j <= 5) { return (j <= 4) ? ubuf.b4 : ubuf.b5; }
        return ubuf.b6;
    }
    if (j <= 9) {
        if (j <= 8) { return (j <= 7) ? ubuf.b7 : ubuf.b8; }
        return ubuf.b9;
    }
    if (j <= 11) { return (j <= 10) ? ubuf.b10 : ubuf.b11; }
    return ubuf.b12;
}

float pick(vec4 c, int r)
{
    if (r == 0) return c.x;
    if (r == 1) return c.y;
    if (r == 2) return c.z;
    return c.w;
}

float levelAt(int idx)
{
    int i = int(clamp(float(idx), 0.0, 51.0));
    int j = i / 4;
    return pick(bchunk(j), i - (j * 4));
}

float bandSample(float u)
{
    float nb = max(2.0, min(50.0, ubuf.bandCount));
    float f = clamp(u, 0.0, 1.0) * (nb - 1.0);
    int i0 = int(floor(f));
    int i1 = int(min(nb - 1.0, float(i0) + 1.0));
    float t = f - float(i0);
    return mix(levelAt(i0), levelAt(i1), t);
}

float edge(float d)
{
    return clamp((d / max(0.5, ubuf.px)) + 0.5, 0.0, 1.0);
}

vec4 pm(vec3 c, float a)
{
    float ac = clamp(a, 0.0, 1.0);
    return vec4(c * ac, ac);
}

vec4 over(vec4 src, vec4 dst)
{
    return src + dst * (1.0 - src.w);
}

// Triangle-wave oscillator in -1..1 for crisp piecewise-linear zigzag strokes.
float triWave(float x)
{
    return 1.0 - 4.0 * abs(fract(x + 0.25) - 0.5);
}

// Ventilator / ECG trace displacement (-1..1) across normalized x (u in 0..1).
float ventTrace(float u, float t, float scroll, float bassPulse, float phaseShift)
{
    float mir = abs(u * 2.0 - 1.0);
    float spec = bandSample(mir * 0.85);
    float subSpec = bandSample(clamp(u * 0.7 + 0.15, 0.0, 1.0));

    // Repeating respiratory / QRS beat cells sliding steadily along the monitor.
    float cellPos = fract(u * 3.5 - scroll * 0.18 + phaseShift);
    float spikeUp = max(0.0, 1.0 - abs(cellPos - 0.46) / 0.042);
    float spikeDownQ = max(0.0, 1.0 - abs(cellPos - 0.39) / 0.028);
    float spikeDownS = max(0.0, 1.0 - abs(cellPos - 0.53) / 0.032);
    float breathWave = max(0.0, sin((cellPos - 0.62) * 3.14159265 / 0.32)) * step(0.62, cellPos) * step(cellPos, 0.94);

    float qrs = (spikeUp * (0.55 + 0.75 * bassPulse + 0.45 * spec))
              - (spikeDownQ * (0.28 + 0.45 * bassPulse))
              - (spikeDownS * (0.42 + 0.55 * bassPulse + 0.25 * subSpec))
              + (breathWave * (0.20 + 0.35 * subSpec));

    // Crisp zigzag oscillation modulated by local spectrum energy.
    float zig = triWave(u * 22.0 - t * 2.6 + phaseShift * 3.1) * (0.08 + 0.42 * spec);
    float microZig = triWave(u * 46.0 + t * 4.1) * (0.03 + 0.18 * bandSample(0.72));

    float env = 0.35 + 0.65 * sin(clamp(u, 0.0, 1.0) * 3.14159265);
    return clamp((qrs + zig + microZig) * env, -0.96, 0.96);
}

float gridLine(float v, float pitch, float w)
{
    float dd = abs(fract(v / pitch + 0.5) - 0.5) * pitch;
    return edge(0.5 * w - dd);
}

void main()
{
    vec2 res = ubuf.resolution;
    float W = max(1.0, res.x);
    float H = max(1.0, res.y);
    float t = ubuf.time;
    float bs = clamp(ubuf.bass, 0.0, 1.0);
    bool lite = ubuf.lite > 0.5;
    float fadeIn = clamp(ubuf.fade, 0.0, 1.0);

    vec2 p = qt_TexCoord0 * res;
    p.y -= (1.0 - fadeIn) * 0.16 * H;
    float u = clamp(p.x / W, 0.0, 1.0);
    float dy = p.y - 0.5 * H;
    float ampH = 0.42 * H;

    vec3 c1 = ubuf.color1.rgb;
    vec3 c2 = ubuf.color2.rgb;
    vec3 c3 = ubuf.color3.rgb;
    vec4 acc = vec4(0.0);

    // Clinical monitor grid lines (skipped in Lite mode).
    float gw = max(1.0, ubuf.px * 1.3);
    if (!lite) {
        float gPitch = max(16.0, H * 0.16);
        float gl = max(gridLine(p.x, gPitch, gw), gridLine(dy, gPitch, gw));
        float gm = 0.05 + 0.06 * bs;
        acc = over(pm(mix(c1, vec3(1.0), 0.35), gl * gm), acc);
    }
    // Center zero-pressure reference axis.
    acc = over(pm(mix(c3, vec3(1.0), 0.3), edge(0.6 * gw - abs(dy)) * 0.16), acc);

    // Moving phosphor scan-bar position across the screen.
    float scan = fract(t * 0.24);
    float age = fract(scan - u); // 0 right at scan head -> ~1 just ahead of scan head
    float beamFade = mix(0.28, 1.0, exp(-age * 2.1)) * smoothstep(0.0, 0.035, 1.0 - age);

    // Distance to primary zigzag trace using central finite differences for uniform stroke width.
    float du = 1.5 / W;
    float y0 = ampH * ventTrace(u, t, ubuf.travel, bs, 0.0);
    float yL = ampH * ventTrace(max(0.0, u - du), t, ubuf.travel, bs, 0.0);
    float yR = ampH * ventTrace(min(1.0, u + du), t, ubuf.travel, bs, 0.0);
    float slope = (yR - yL) / max(1.0, 2.0 * du * W);
    float dMain = abs(dy - y0) / sqrt(1.0 + slope * slope);

    // Secondary trailing zigzag breath echo.
    if (!lite) {
        float y2 = ampH * 0.72 * ventTrace(u, t * 0.92, ubuf.travel * 0.85, bs * 0.7, 0.18);
        float y2L = ampH * 0.72 * ventTrace(max(0.0, u - du), t * 0.92, ubuf.travel * 0.85, bs * 0.7, 0.18);
        float y2R = ampH * 0.72 * ventTrace(min(1.0, u + du), t * 0.92, ubuf.travel * 0.85, bs * 0.7, 0.18);
        float s2 = (y2R - y2L) / max(1.0, 2.0 * du * W);
        float d2 = abs(dy - y2) / sqrt(1.0 + s2 * s2);
        float w2 = max(1.4, H / 130.0);
        float echoAlpha = clamp(max(edge(w2 - d2), 0.45 * exp(-d2 / (w2 * 2.8))), 0.0, 1.0) * 0.55 * beamFade;
        acc = over(pm(c2, echoAlpha), acc);
    }

    // Main zigzag ventilator trace with glowing neon core.
    float lw = max(2.0, H / 95.0) * (1.0 + 0.18 * bs);
    float body = edge(lw - dMain);
    float core = edge(0.42 * lw - dMain);
    float halo = (0.55 + 0.45 * bs) * exp(-dMain / (lw * 3.0));
    float lineA = clamp(max(body, halo), 0.0, 1.0) * beamFade;
    vec3 lineCol = mix(c1, vec3(1.0), core * 0.85);
    acc = over(pm(lineCol, lineA), acc);

    // Bright scan head cursor dot riding the trace tip.
    float dxHead = (u - scan) * W;
    float yHead = ampH * ventTrace(scan, t, ubuf.travel, bs, 0.0);
    float rHead = length(vec2(dxHead, dy - yHead));
    float dotR = lw * 2.1;
    float headGlow = max(edge(dotR - rHead), 0.85 * exp(-rHead / (dotR * 2.4)));
    acc = over(pm(mix(c3, vec3(1.0), 0.75), clamp(headGlow, 0.0, 1.0)), acc);

    float vm = smoothstep(0.0, 0.08 * H, p.y) * (1.0 - smoothstep(0.92 * H, H, p.y));
    fragColor = acc * (vm * clamp(ubuf.fade * 1.8, 0.0, 1.0) * ubuf.qt_Opacity);
}
