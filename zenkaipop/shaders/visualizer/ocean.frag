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

// Smooth folded spectrum so bass lifts center swells while mids/highs ripple the flanks.
float smoothSpectrum(float u)
{
    float mir = abs(u * 2.0 - 1.0) * 0.78;
    float s0 = bandSample(mir);
    float s1 = bandSample(max(0.0, mir - 0.07));
    float s2 = bandSample(min(1.0, mir + 0.07));
    return pow(clamp(0.5 * s0 + 0.25 * (s1 + s2), 0.0, 1.0), 0.85);
}

// Trochoid-inspired wave height (in pixels from bottom) for layer k (0=deep back, 3=front crest).
float waveHeight(float u, float W, float H, float t, float scroll, float bs, int k)
{
    float fk = float(k);
    float baseFrac = 0.42 - fk * 0.095;
    float freq = 2.6 + fk * 1.15;
    float speed = 0.55 + fk * 0.26;
    float phase = fk * 1.73;

    float w1 = sin(u * freq * 6.2831853 - (t * speed + scroll * (0.28 + 0.08 * fk)) + phase);
    float w2 = sin(u * (freq * 1.75) * 6.2831853 + t * speed * 0.72 - phase * 1.4);
    float w3 = sin(u * (freq * 2.9) * 6.2831853 - t * speed * 1.35 + fk * 0.9);

    // Pinched crest shape: sharper peaks, broad smooth troughs.
    float pinch = pow(clamp(w1 * 0.5 + 0.5, 0.0, 1.0), 1.55) * 2.0 - 1.0;
    float swell = 0.62 * pinch + 0.26 * w2 + 0.12 * w3;

    float audio = smoothSpectrum(u);
    float amp = (0.045 + 0.20 * audio + 0.07 * bs) * H * (1.05 - 0.12 * fk);
    return clamp((baseFrac + 0.18 * audio + 0.04 * bs) * H + swell * amp, 4.0, H - 6.0);
}

float hash2(vec2 q)
{
    return fract(sin(dot(q, vec2(127.1, 311.7))) * 43758.5453123);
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
    p.y -= (1.0 - fadeIn) * 0.18 * H;
    float u = clamp(p.x / W, 0.0, 1.0);
    // Distance upward from the bottom edge of the band.
    float yUp = H - p.y;

    vec3 deep = ubuf.color2.rgb * 0.72;
    vec3 midCol = mix(ubuf.color2.rgb, ubuf.color1.rgb, 0.55);
    vec3 surfCol = ubuf.color1.rgb;
    vec3 foamCol = mix(ubuf.color3.rgb, vec3(1.0), 0.72);
    float crestW = max(1.8, H / 90.0);

    vec4 acc = vec4(0.0);
    int startLayer = lite ? 1 : 0;

    for (int k = 0; k < 4; k++) {
        if (k < startLayer) continue;

        float du = 1.5 / W;
        float h0 = waveHeight(u, W, H, t, ubuf.travel, bs, k);
        float hL = waveHeight(max(0.0, u - du), W, H, t, ubuf.travel, bs, k);
        float hR = waveHeight(min(1.0, u + du), W, H, t, ubuf.travel, bs, k);
        float slope = (hR - hL) / max(1.0, 2.0 * du * W);
        float norm = sqrt(1.0 + slope * slope);

        // Signed distance below surface (>0 inside water, <0 in air above wave).
        float sd = (h0 - yUp) / norm;
        float bodyMask = edge(sd);

        // Layer color transitions from deep sea in back to bright turquoise in front.
        vec3 baseLayer = (k == 0) ? deep
                       : (k == 1) ? midCol
                       : (k == 2) ? mix(midCol, surfCol, 0.75)
                       : surfCol;

        // Vertical depth gradient + subsurface caustic glow right under each crest.
        float depthFrac = clamp(yUp / max(1.0, h0), 0.0, 1.0);
        float subSurface = exp(-max(0.0, sd) / max(6.0, H * 0.14));
        vec3 waterRgb = mix(baseLayer * 0.65, baseLayer, 0.35 + 0.65 * depthFrac);
        waterRgb = mix(waterRgb, mix(ubuf.color3.rgb, vec3(1.0), 0.35), subSurface * (0.24 + 0.25 * bs));

        if (!lite) {
            float shimmer = 0.5 + 0.5 * sin(u * 26.0 + yUp * 0.09 - t * (1.8 + 0.4 * float(k)));
            waterRgb += ubuf.color1.rgb * (shimmer * 0.06 * subSurface);
        }

        float layerAlpha = (0.58 + 0.10 * float(k)) * bodyMask;
        acc = over(pm(waterRgb, layerAlpha), acc);

        // Crisp glowing foam line riding along the top surface of every swell.
        float crestDist = abs(sd);
        float foam = edge(crestW * (1.0 + 0.25 * bs) - crestDist) * (0.55 + 0.15 * float(k));
        acc = over(pm(foamCol, foam), acc);
    }

    // Sea spray droplets rising subtly off active crests (disabled in Lite mode).
    if (!lite) {
        float cell = max(14.0, H * 0.09);
        vec2 gid = floor(vec2(p.x + t * 22.0, yUp - t * 14.0) / cell);
        float rnd = hash2(gid);
        if (rnd > 0.84) {
            vec2 center = (gid + 0.5 + 0.3 * (vec2(hash2(gid + 3.1), hash2(gid + 7.7)) - 0.5)) * cell;
            vec2 curP = vec2(p.x + t * 22.0, yUp - t * 14.0);
            float d = length(curP - center);
            float hTop = waveHeight(u, W, H, t, ubuf.travel, bs, 3);
            float nearCrest = exp(-abs(yUp - (hTop + cell * 0.45)) / max(10.0, H * 0.12));
            float tw = 0.4 + 0.6 * sin(t * 4.5 + rnd * 20.0);
            float dropA = edge(cell * 0.14 - d) * nearCrest * tw * (0.35 + 0.55 * bs);
            acc = over(pm(foamCol, dropA), acc);
        }
    }

    fragColor = acc * (clamp(ubuf.fade * 1.8, 0.0, 1.0) * ubuf.qt_Opacity);
}
