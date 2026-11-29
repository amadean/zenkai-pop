#version 440

layout(location = 0) in vec2 qt_TexCoord0;
layout(location = 0) out vec4 fragColor;

layout(std140, binding = 0) uniform buf {
    mat4 qt_Matrix;
    float qt_Opacity;
    vec2 resolution;
    float ncols;
    float padX;
    float lineW;
    float shadowOff;
    float px;
    vec4 inkCol;
    vec4 shadowCol;
    vec4 fill0;
    vec4 fill1;
    vec4 fill2;
    vec4 pin0;
    vec4 pin1;
    vec4 pin2;
    vec4 pin3;
    vec4 pin4;
    vec4 pin5;
    vec4 pin6;
    vec4 pin7;
    vec4 pin8;
    vec4 pinS0;
    vec4 pinS1;
    vec4 pinS2;
    vec4 h0_0; vec4 h0_1; vec4 h0_2; vec4 h0_3; vec4 h0_4; vec4 h0_5; vec4 h0_6;
    vec4 h0_7; vec4 h0_8; vec4 h0_9; vec4 h0_10; vec4 h0_11; vec4 h0_12; vec4 h0_13;
    vec4 h0_14; vec4 h0_15; vec4 h0_16; vec4 h0_17; vec4 h0_18; vec4 h0_19; vec4 h0_20;
    vec4 h1_0; vec4 h1_1; vec4 h1_2; vec4 h1_3; vec4 h1_4; vec4 h1_5; vec4 h1_6;
    vec4 h1_7; vec4 h1_8; vec4 h1_9; vec4 h1_10; vec4 h1_11; vec4 h1_12; vec4 h1_13;
    vec4 h1_14; vec4 h1_15; vec4 h1_16; vec4 h1_17; vec4 h1_18; vec4 h1_19; vec4 h1_20;
    vec4 h2_0; vec4 h2_1; vec4 h2_2; vec4 h2_3; vec4 h2_4; vec4 h2_5; vec4 h2_6;
    vec4 h2_7; vec4 h2_8; vec4 h2_9; vec4 h2_10; vec4 h2_11; vec4 h2_12; vec4 h2_13;
    vec4 h2_14; vec4 h2_15; vec4 h2_16; vec4 h2_17; vec4 h2_18; vec4 h2_19; vec4 h2_20;
} ubuf;

vec4 chunk0(int j) {
    if (j <= 10) {
        if (j <= 5) {
            if (j <= 2) {
                if (j <= 0) return ubuf.h0_0;
                if (j == 1) return ubuf.h0_1;
                return ubuf.h0_2;
            }
            if (j == 3) return ubuf.h0_3;
            if (j == 4) return ubuf.h0_4;
            return ubuf.h0_5;
        }
        if (j <= 8) {
            if (j == 6) return ubuf.h0_6;
            if (j == 7) return ubuf.h0_7;
            return ubuf.h0_8;
        }
        if (j == 9) return ubuf.h0_9;
        return ubuf.h0_10;
    }
    if (j <= 15) {
        if (j <= 12) {
            if (j == 11) return ubuf.h0_11;
            return ubuf.h0_12;
        }
        if (j == 13) return ubuf.h0_13;
        if (j == 14) return ubuf.h0_14;
        return ubuf.h0_15;
    }
    if (j <= 18) {
        if (j == 16) return ubuf.h0_16;
        if (j == 17) return ubuf.h0_17;
        return ubuf.h0_18;
    }
    if (j == 19) return ubuf.h0_19;
    return ubuf.h0_20;
}

vec4 chunk1(int j) {
    if (j <= 10) {
        if (j <= 5) {
            if (j <= 2) {
                if (j <= 0) return ubuf.h1_0;
                if (j == 1) return ubuf.h1_1;
                return ubuf.h1_2;
            }
            if (j == 3) return ubuf.h1_3;
            if (j == 4) return ubuf.h1_4;
            return ubuf.h1_5;
        }
        if (j <= 8) {
            if (j == 6) return ubuf.h1_6;
            if (j == 7) return ubuf.h1_7;
            return ubuf.h1_8;
        }
        if (j == 9) return ubuf.h1_9;
        return ubuf.h1_10;
    }
    if (j <= 15) {
        if (j <= 12) {
            if (j == 11) return ubuf.h1_11;
            return ubuf.h1_12;
        }
        if (j == 13) return ubuf.h1_13;
        if (j == 14) return ubuf.h1_14;
        return ubuf.h1_15;
    }
    if (j <= 18) {
        if (j == 16) return ubuf.h1_16;
        if (j == 17) return ubuf.h1_17;
        return ubuf.h1_18;
    }
    if (j == 19) return ubuf.h1_19;
    return ubuf.h1_20;
}

vec4 chunk2(int j) {
    if (j <= 10) {
        if (j <= 5) {
            if (j <= 2) {
                if (j <= 0) return ubuf.h2_0;
                if (j == 1) return ubuf.h2_1;
                return ubuf.h2_2;
            }
            if (j == 3) return ubuf.h2_3;
            if (j == 4) return ubuf.h2_4;
            return ubuf.h2_5;
        }
        if (j <= 8) {
            if (j == 6) return ubuf.h2_6;
            if (j == 7) return ubuf.h2_7;
            return ubuf.h2_8;
        }
        if (j == 9) return ubuf.h2_9;
        return ubuf.h2_10;
    }
    if (j <= 15) {
        if (j <= 12) {
            if (j == 11) return ubuf.h2_11;
            return ubuf.h2_12;
        }
        if (j == 13) return ubuf.h2_13;
        if (j == 14) return ubuf.h2_14;
        return ubuf.h2_15;
    }
    if (j <= 18) {
        if (j == 16) return ubuf.h2_16;
        if (j == 17) return ubuf.h2_17;
        return ubuf.h2_18;
    }
    if (j == 19) return ubuf.h2_19;
    return ubuf.h2_20;
}

float ysample(int k, int idx) {
    int j = idx / 4;
    int r = idx - (j * 4);
    vec4 c = (k == 0) ? chunk0(j) : ((k == 1) ? chunk1(j) : chunk2(j));
    if (r == 0) return c.x;
    if (r == 1) return c.y;
    if (r == 2) return c.z;
    return c.w;
}

vec2 crest(int k, float x) {
    float span = ubuf.resolution.x + 2.0 * ubuf.padX;
    float cf = ((x + ubuf.padX) / max(1.0, span)) * ubuf.ncols;
    float fi = clamp(floor(cf), 0.0, ubuf.ncols - 1.0);
    float t = cf - fi;
    int i = int(fi);
    int i0 = int(max(0.0, float(i - 1)));
    int i2 = i + 1;
    int i3 = int(min(floor(ubuf.ncols), float(i + 2)));
    float y0 = ysample(k, i0);
    float y1 = ysample(k, i);
    float y2 = ysample(k, i2);
    float y3 = ysample(k, i3);
    float c1 = y1 + (y2 - y0) / 6.0;
    float c2 = y2 - (y3 - y1) / 6.0;
    float u = 1.0 - t;
    float y = (u * u * u) * y1 + (3.0 * u * u * t) * c1 + (3.0 * u * t * t) * c2 + (t * t * t) * y2;
    float dy = 3.0 * ((u * u) * (c1 - y1) + (2.0 * u * t) * (c2 - c1) + (t * t) * (y2 - c2));
    return vec2(y, dy / (span / max(1.0, ubuf.ncols)));
}

float edge(float d) {
    return clamp((d / max(0.25, ubuf.px)) + 0.5, 0.0, 1.0);
}

vec4 pm(vec4 c, float cov) {
    return vec4(c.rgb * c.a, c.a) * cov;
}

vec4 over(vec4 src, vec4 dst) {
    return src + dst * (1.0 - src.a);
}

void drawSheet(int k, vec4 fillc, vec2 p, inout vec4 acc) {
    vec2 cr = crest(k, p.x);
    float norm = sqrt(1.0 + cr.y * cr.y);
    float sd = (p.y - cr.x) / norm;

    float shd = ((p.y - cr.x) - ubuf.shadowOff) / norm;
    acc = over(pm(ubuf.shadowCol, edge(shd)), acc);

    acc = over(pm(fillc, edge(sd)), acc);

    float outline = (0.5 * ubuf.lineW) - abs(sd);
    acc = over(pm(ubuf.inkCol, edge(outline)), acc);

    float fd = ((p.y - cr.x) - (1.9 * ubuf.lineW)) / norm;
    vec4 foam = vec4(1.0, 1.0, 1.0, (k == 2) ? 0.85 : 0.55);
    acc = over(pm(foam, edge((0.4 * ubuf.lineW) - abs(fd))), acc);
}

void drawPin(vec4 A, float s, vec2 p, inout vec4 acc) {
    float a = A.w;
    if (a <= 0.02) return;
    vec2 c = A.xy;
    float sh = max(0.0, (A.z - c.y) - 4.0);
    float y0 = c.y + 6.0;
    float cx = edge(1.0 - abs(p.x - c.x));
    float cyv = edge(p.y - y0) * edge((y0 + sh) - p.y);
    acc = over(pm(ubuf.inkCol, (cx * cyv) * a), acc);

    float size = 9.0 + 8.0 * s;
    vec2 d = p - c;
    vec2 q = vec2(d.x + d.y, d.y - d.x) * 0.70710678;
    float dsq = (0.5 * size) - max(abs(q.x), abs(q.y));
    acc = over(pm(ubuf.inkCol, edge(dsq) * a), acc);
    acc = over(pm(vec4(1.0), edge(dsq - 2.0) * a), acc);
}

void main() {
    vec2 p = qt_TexCoord0 * ubuf.resolution;
    vec4 acc = vec4(0.0);

    drawSheet(0, ubuf.fill0, p, acc);
    drawSheet(1, ubuf.fill1, p, acc);
    drawSheet(2, ubuf.fill2, p, acc);

    drawPin(ubuf.pin0, ubuf.pinS0.x, p, acc);
    drawPin(ubuf.pin1, ubuf.pinS0.y, p, acc);
    drawPin(ubuf.pin2, ubuf.pinS0.z, p, acc);
    drawPin(ubuf.pin3, ubuf.pinS0.w, p, acc);
    drawPin(ubuf.pin4, ubuf.pinS1.x, p, acc);
    drawPin(ubuf.pin5, ubuf.pinS1.y, p, acc);
    drawPin(ubuf.pin6, ubuf.pinS1.z, p, acc);
    drawPin(ubuf.pin7, ubuf.pinS1.w, p, acc);
    drawPin(ubuf.pin8, ubuf.pinS2.x, p, acc);

    fragColor = acc * ubuf.qt_Opacity;
}
