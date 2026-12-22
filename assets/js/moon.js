// =========================================
// THE PINK MOON (phones and other upright screens)
// The home page is a place: you stand on the Moon, the six section names are built on it as solid
// letters, and dragging sideways moves the Sun. Everything is drawn here, there is no picture.
//   First    a small still of the same land is there at once (moon.css), then the six names as plain
//            letters, and the real thing fades in over both as soon as the graphics chip is ready.
//   Drawing  happens only when something in the land changes, and a strip at a time, so it never holds
//            up the page. Moves between the pages only shift and enlarge the finished picture.
//   Moon.away(id)  leaves for a section, and answers how long until it may appear
//   Moon.back(id)  comes back from it
// Without WebGL 2 the still and the plain letters simply stay.
// =========================================
window.Moon = (function () {

    const upright = window.matchMedia('(max-aspect-ratio: 6/5)'), reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    const home = document.querySelector('.home'), land = home.querySelector('.land'), cv = land.querySelector('canvas'), links = Array.prototype.slice.call(home.querySelectorAll('nav a'));
    const name = Array.prototype.slice.call(home.querySelectorAll('.home-name span')), bar = document.querySelector('.topbar'), globe = land.querySelector('.earth');

    // Every word has the same letter height, and the clear ground between two words grows a little towards you,
    // as it does on real ground. SIDE is where a word's middle stands across the screen, YAW how much it is turned
    const SIDE = [0.36, 0.62, 0.45, 0.60, 0.40, 0.52], YAW = [0.16, -0.14, 0.05, -0.07, 0.05, -0.03], WORDS = links.map(function (a) { return a.textContent.trim().toUpperCase(); });
    const CAP = 0.040, WIDEST = 0.76, FIRST = 0.376, LAST = 0.952, GROW = 0.24, DEEP = 0.34, REST = -0.95;
    const HORIZON = 0.330, EYE = 2.4, KX = 0.345, Z0 = 1.5, Z1 = 90, WIDE = 1.2, MW = 1024, MH = 2048, LN = Math.log(Z1 / Z0);
    const FLY = 1050, REACH = 600, RETURN = 900;
    const TURN = 0.55;                                  // how close the footprints come round the end of a name        // the whole way there, when the section may appear, the way back

    // craters: size of a cell, how many cells have one, a seed, how strong. Then boulders, the same way
    const PITS = [9.5, 0.62, 27, 0.85, 4.4, 0.50, 1, 1, 1.9, 0.30, 4, 0.95, 0.85, 0.17, 7, 0.9, 0.40, 0.12, 11, 0.85, 0.19, 0.09, 15, 0.8];
    const ROCKS = [2.6, 0.16, 31, 0.070, 0.75, 0.13, 37, 0.080, 0.26, 0.10, 41, 0.090];

    let gl = null, atlas, raw, map, walk, shape, slope, look, U = {}, ready = false, flat = false, sized = false;
    let W, H, T, pitch, earth, world = [], sun = REST;

    // the direction a point of the screen looks in, where something in the land stands on the screen, and where a point of the screen meets the ground
    function ray(sx, sy) { const u = (sx * 2 - 1) * KX, v = (1 - sy * 2) * T, c = Math.cos(pitch), s = Math.sin(pitch); return [u, v * c - s, c + v * s]; }
    function seen(x, y, z) { const c = Math.cos(pitch), s = Math.sin(pitch), h = y - EYE; return (1 - (c * h + s * z) / (c * z - s * h) / T) / 2; }
    function foot(sx, sy) { const d = ray(sx, sy), t = -EYE / d[1]; return [d[0] * t, d[2] * t]; }

    // ---------- What the graphics chip does ----------
    // The loops count to a number that is handed in (nW, nC ...): Windows prepares them many times faster that way

const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
const float Z0 = ${Z0.toFixed(3)}, LN = ${LN.toFixed(6)}, WIDE = ${WIDE.toFixed(3)}; const vec2 MAP = vec2(${MW}.0, ${MH}.0);
uniform int nW, nC, nP, nR, nF, nA, nS, nT, nB, nL, nK;
vec2 toMap(vec2 x){ return vec2(0.5 + x.x / (WIDE * x.y), log(x.y / Z0) / LN); }
float h1(vec2 q){ q = fract(q * vec2(123.34, 456.21)); q += dot(q, q + 45.32); return fract(q.x * q.y); }
float n2(vec2 x){ vec2 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(i), h1(i + vec2(1,0)), f.x), mix(h1(i + vec2(0,1)), h1(i + vec2(1,1)), f.x), f.y); }
`;
const VERT = `#version 300 es
in vec2 a; out vec2 p; void main(){ p = a; gl_Position = vec4(a, 0.0, 1.0); }`;

// 1. The shape of the land and how light its dust is, in a map that is finest where you stand.
//    The height is kept in two parts, a coarse and a fine one, because one half float is not exact enough for the slopes
const SHAPE = HEAD + `in vec2 p; out vec4 o; uniform vec4 wp[6]; uniform vec2 wr[6]; uniform vec4 pits[6], rocks[3]; uniform sampler2D steps;
void main(){ vec2 m = p * 0.5 + 0.5; float z = Z0 * exp(m.y * LN); vec2 x = vec2((m.x - 0.5) * WIDE * z, z);
  float keep = 1.0; for (int i = 0; i < nW; i++) { vec2 d = x - wp[i].xy; float c = cos(wp[i].z), s = sin(wp[i].z); d = vec2(c * d.x - s * d.y, s * d.x + c * d.y); vec2 q = abs(d) - vec2(wr[i].x * 0.5, wr[i].y * 0.35); keep = min(keep, smoothstep(0.15, 1.7, length(max(q, 0.0) * vec2(0.8, 1.0)) / wr[i].y)); }
  float h = (n2(x * 0.34 + 2.0) * 0.72 + n2(x * 0.8 + 5.0) * 0.28 - 0.5) * mix(0.13, 0.60, smoothstep(4.5, 13.0, z)) * keep, tone = 0.90 + 0.20 * n2(x * 0.21 + 30.0);
  for (int k = 0; k < nP; k++) { vec4 P = pits[k]; float s = P.x, calm = keep * keep, near = 1.0 - smoothstep(14.0 * s + 6.0, 40.0 * s + 14.0, z); if (near <= 0.0) continue;
    vec2 w = x + (vec2(n2(x / s * 2.6 + P.z), n2(x / s * 2.6 + P.z + 17.0)) - 0.5) * s * 0.10, g = floor(w / s);
    for (int n = 0; n < nC; n++) { vec2 c = g + vec2(n % 3 - 1, n / 3 - 1); if (h1(c + P.z) > P.y) continue;
      vec2 q = w - (c + 0.25 + 0.5 * vec2(h1(c + P.z + 5.2), h1(c + P.z + 9.1))) * s; float r = s * (0.10 + 0.33 * pow(h1(c + P.z + 2.7), 1.8)), d = length(q) / r; if (d > 3.4) continue;
      float young = pow(h1(c + P.z + 13.0), 2.4), wall = pow(smoothstep(0.18, 1.0, d), 1.5);
      float fresh = d < 1.0 ? mix(-0.40, 0.13, wall) : 0.13 * exp((1.0 - d) * 3.4), worn = 0.075 * exp(-(d - 1.0) * (d - 1.0) * 9.0) - 0.24 * pow(max(0.0, 1.0 - d * d), 1.35);
      h += r * mix(worn, fresh, young) * P.w * calm * near;
      float rays = n2(q / (length(q) + 1e-4) * 3.6 + P.z + c); tone += young * near * calm * (d < 1.0 ? 0.10 * wall : 0.24 * exp((1.0 - d) * 1.5) * smoothstep(3.4, 2.0, d) * mix(1.0, smoothstep(0.35, 0.75, rays) * 1.6, smoothstep(1.0, 1.6, d))); } }
  for (int k = 0; k < nR; k++) { vec4 P = rocks[k]; float s = P.x, near = 1.0 - smoothstep(20.0 * s, 44.0 * s, z); if (near * keep <= 0.02) continue; vec2 g = floor(x / s);
    for (int n = 0; n < nC; n++) { vec2 c = g + vec2(n % 3 - 1, n / 3 - 1); if (h1(c + P.z) > P.y) continue; float a = 6.28 * h1(c + P.z + 3.3); vec2 q = x - (c + 0.2 + 0.6 * vec2(h1(c + P.z + 5.2), h1(c + P.z + 9.1))) * s; q = vec2(cos(a) * q.x - sin(a) * q.y, sin(a) * q.x + cos(a) * q.y) * vec2(1.0, 1.35);
      float r = s * P.w * (0.35 + 0.65 * h1(c + P.z + 2.7)), d = length(q) / r + 0.34 * (n2(q / r * 1.6 + c) - 0.5); if (d < 1.0) { h += r * 0.95 * pow(1.0 - d * d, 0.42) * near * smoothstep(0.3, 0.9, keep); tone += 0.10; } } }
  float f = 0.0, a = 0.5; vec2 q = x * 3.0; for (int i = 0; i < nF; i++) { f += a * n2(q); q = mat2(0.8, 0.6, -0.6, 0.8) * q * 2.07 + 3.3; a *= 0.5; } h += 0.014 * f * (1.0 - 0.8 * smoothstep(9.0, 30.0, z));
  float far = smoothstep(wp[0].y * 0.98, wp[0].y + 22.0, z), side = x.x / z, ridge = 1.0 - abs(2.0 * n2(x * vec2(0.075, 0.045) + 9.0) - 1.0);
  h += keep * far * (0.40 + 2.2 * pow(n2(x * 0.075 + 4.0) * 0.75 + n2(x * 0.19) * 0.25, 2.0)) + smoothstep(30.0, 66.0, z) * (ridge * ridge * 3.4 + 0.9 * n2(x * 0.22)) * mix(0.45, 1.0, smoothstep(-0.25, 0.30, side)) - 0.00010 * z * z;
  float t = texture(steps, m).r; h -= 0.034 * t; tone *= 1.0 - 0.13 * t;
  float hi = floor(h * 64.0 + 0.5) / 64.0; o = vec4(hi, h - hi, tone, 1.0); }`;

// 2. Its slopes, and how much open sky each place sees (hollows are darker)
const SLOPE = HEAD + `in vec2 p; out vec4 o; uniform sampler2D raw;
float at(vec2 x){ vec2 t = textureLod(raw, toMap(x), 0.0).rg; return t.r + t.g; }
void main(){ vec2 m = p * 0.5 + 0.5; float z = Z0 * exp(m.y * LN); vec2 x = vec2((m.x - 0.5) * WIDE * z, z), e = 0.8 * z * vec2(WIDE / MAP.x, LN / MAP.y); float h = at(x), s = 0.0;
  for (int i = 0; i < nA; i++) { float a = 0.4 + 0.785398 * float(i); vec2 d = vec2(cos(a), sin(a)); s += clamp((at(x + d * 0.10) - h) / 0.10, 0.0, 1.0) + clamp((at(x + d * 0.45) - h) / 0.45, 0.0, 1.0); }
  o = vec4(h, (at(x + vec2(e.x, 0.0)) - at(x - vec2(e.x, 0.0))) / (2.0 * e.x), (at(x + vec2(0.0, e.y)) - at(x - vec2(0.0, e.y))) / (2.0 * e.y), textureLod(raw, m, 0.0).b * (1.0 - 0.75 * s / float(2 * nA))); }`;

// 3. What you see: sky, Earth, land and letters
const LOOK = HEAD + `in vec2 p; out vec4 o; uniform sampler2D map, atlas; uniform vec4 wp[6]; uniform vec2 wr[6]; uniform vec3 eye, earth; uniform vec2 lens, nudge; uniform float pitch, sun, unit, grain, span, hush;
float hgt(vec2 x){ return textureLod(map, toMap(x), 0.0).r; }
float inkAt(int i, vec2 q, float lod){ if (q.x < -0.02 || q.x > 1.02 || q.y < -0.1 || q.y > 1.1) return 0.0; return textureLod(atlas, vec2(clamp(q.x, 0.0, 1.0) * wp[i].w, (float(i) + 0.20 + 0.60 * (1.0 - q.y)) / 6.0), lod).r; }
const float DEEP = ${DEEP.toFixed(3)};
float shade(vec3 x, vec3 L){ float s = 0.0; for (int i = 0; i < nW; i++) { float c = cos(wp[i].z), n = sin(wp[i].z), tall = wr[i].y; vec2 d = x.xz - wp[i].xy; if (abs(d.y) > 3.0 * tall + 0.3 * wr[i].x || abs(d.x) > wr[i].x + 5.0 * tall) continue; vec3 a = vec3(c * d.x - n * d.y, x.y, n * d.x + c * d.y), l = vec3(c * L.x - n * L.z, L.y, n * L.x + c * L.z);
    vec3 u0 = (vec3(-0.54 * wr[i].x, -0.02 * tall, -0.02 * tall) - a) / l, u1 = (vec3(0.54 * wr[i].x, 1.05 * tall, 1.02 * DEEP * tall) - a) / l, mn = min(u0, u1), mx = max(u0, u1); float ta = max(max(mn.x, mn.y), max(mn.z, 0.0)), tb = min(min(mx.x, mx.y), mx.z); if (ta >= tb) continue;
    for (int k = 0; k < nK; k++) { float t = mix(ta, tb, (float(k) + grain) / float(nK)); vec2 q = vec2((a.x + l.x * t) / wr[i].x + 0.5, (a.y + l.y * t) / tall + 0.02);
      float bl = clamp(log2(1.0 + 20.0 * t / tall), 1.5, 4.4), y6 = (float(i) + 0.20 + 0.60 * (1.0 - q.y)) / 6.0, v = textureLod(atlas, vec2(clamp(q.x, 0.0, 1.0) * wp[i].w, clamp(y6, (float(i) + 0.02) / 6.0, (float(i) + 0.98) / 6.0)), bl).r; s = max(s, 0.82 * smoothstep(0.10, 0.62, v) * (1.0 - smoothstep(0.5, 3.2, t / tall))); } } return s; }
vec3 skin(float v){ vec3 a = vec3(0.215, 0.088, 0.115), b = vec3(0.435, 0.212, 0.245), c = vec3(0.640, 0.368, 0.385), d = vec3(0.810, 0.555, 0.545), e = vec3(0.935, 0.745, 0.705); return v < 0.25 ? mix(a, b, v * 4.0) : v < 0.5 ? mix(b, c, v * 4.0 - 1.0) : v < 0.75 ? mix(c, d, v * 4.0 - 2.0) : mix(d, e, min(1.0, v * 4.0 - 3.0)); }
float star(vec2 g, float many, float big){ vec2 c = floor(g), f = fract(g) - 0.5, m = (vec2(h1(c + 3.1), h1(c + 7.7)) - 0.5) * 0.7; return step(many, h1(c)) * (0.15 + 0.85 * pow(h1(c + 1.3), 3.0)) * smoothstep(big, 0.0, length(f - m)); }
void main(){ vec2 p = p + nudge; p.y = 1.0 - (1.0 - p.y) * span;      // span: how much further down the picture goes than the screen it was composed for
  float cp = cos(pitch), sp = sin(pitch); vec2 uv = p * lens; vec3 rd = normalize(vec3(uv.x, uv.y * cp - sp, cp + uv.y * sp)), L = normalize(vec3(sin(sun), 0.235, 0.16 * cos(sun)));
  vec3 col = mix(vec3(0.200, 0.085, 0.112), vec3(0.106, 0.039, 0.059), smoothstep(0.0, 0.40, rd.y)); float tg = 1e5;
  vec2 at = vec2(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5); float quiet = mix(1.0, smoothstep(0.0, 0.03, max(at.y - 0.284, at.x - 0.90)), hush);
  if (rd.y > -0.02) { vec3 sd = vec3(rd.x, rd.y * 0.86 - rd.z * 0.51, rd.y * 0.51 + rd.z * 0.86); vec2 g = sd.xy / sd.z; col += vec3(1.0, 0.86, 0.83) * quiet * (star(g * 62.0, 0.80, 0.066) + 1.2 * star(g * 23.0 + 9.0, 0.88, 0.040)); }
  vec2 ep = (p - earth.xy) * vec2(1.0, lens.y / lens.x) / earth.z; float er = length(ep); if (er < 1.04) { vec3 en = vec3(ep, -sqrt(max(0.0, 1.0 - er * er))); vec2 es = en.xy / (1.0 - 0.45 * en.z) * 1.7; es += 0.22 * vec2(n2(es * 2.3 + 3.0), n2(es * 2.3 + 8.0)); float ground = smoothstep(0.50, 0.57, n2(es * 1.5 + 11.0) * 0.65 + n2(es * 4.0 + 2.0) * 0.35), cl = n2(es * vec2(2.2, 3.0) + 2.0) * 0.5 + n2(es * vec2(5.0, 6.4) + 5.0) * 0.3 + n2(es * 12.0) * 0.2, cloud = smoothstep(0.46, 0.80, cl), day = smoothstep(-0.10, 0.50, dot(en, normalize(vec3(L.x, L.y, -0.30))));
    vec3 ec = mix(mix(vec3(0.520, 0.290, 0.315), vec3(0.735, 0.490, 0.470), ground), vec3(0.965, 0.870, 0.845), cloud); ec += 0.16 * pow(er, 6.0) * vec3(0.95, 0.76, 0.72); col = mix(col, mix(col * 0.86, ec, day), smoothstep(1.02, 0.97, er)); }
  float t = 1.2, pt = t, hit = 0.0, near = 9.0; if (rd.y < 0.16) for (int i = 0; i < nT; i++) { vec3 q = eye + rd * t; if (q.z < Z0) { t += 0.05; pt = t; continue; } float d = q.y - hgt(q.xz); near = d / t; if (d < 0.0008 * t) { hit = 1.0; break; } pt = t; t += max(0.004 * t, d * 0.60); if (q.z > ${(Z1 - 4).toFixed(1)}) { near = 9.0; break; } }
  if (near < 0.012) hit = 1.0;      // skimming the land until the steps ran out: that is land, not sky
  if (hit > 0.5) { for (int i = 0; i < nB; i++) { float m = 0.5 * (pt + t); vec3 q = eye + rd * m; if (q.y - hgt(q.xz) < 0.0) t = m; else pt = m; } tg = t;
    vec3 x = eye + rd * t; vec4 g = textureLod(map, toMap(x.xz), 0.0); float e1 = 1.0 / (1.0 + 0.25 * t), e2 = 1.0 - smoothstep(3.0, 9.0, t);
    vec2 r = vec2(n2(x.xz * 34.0 + vec2(0.35, 0.0)), n2(x.xz * 34.0 + vec2(0.0, 0.35))) - n2(x.xz * 34.0); r = r * 0.20 * e1 + (vec2(n2(x.xz * 96.0 + vec2(0.4, 0.0)), n2(x.xz * 96.0 + vec2(0.0, 0.4))) - n2(x.xz * 96.0)) * 0.22 * e2;
    vec3 n = normalize(vec3(-g.g - r.x, 1.0, -g.b - r.y)); float s = 1.0, w = 0.02 + 0.006 * t; for (int i = 0; i < nS; i++) { vec3 k = x + vec3(0.0, 0.003 * t, 0.0) + L * w; if (k.z < Z0 || abs(k.x) > 0.59 * k.z) break; float d = k.y - hgt(k.xz); s = min(s, 0.5 + 7.0 * d / w); if (s <= 0.0) break; w += max(0.018 * t * 0.5, d * 0.8); if (w > 9.0) break; }
    s = clamp(s, 0.0, 1.0) * (1.0 - shade(x, L)); float m0 = max(0.0, dot(n, L)), mv = max(0.08, dot(n, -rd)), lit = mix(pow(m0, 0.80) * 1.30, 1.25 * m0 / (m0 + mv), 0.35) * s;
    lit = lit * g.a * mix(0.78, 1.04, smoothstep(0.0, 0.95, abs(sun))) + 0.10 * g.a * (0.5 + 0.5 * n.y) + 0.05 * max(0.0, dot(n, normalize(vec3(-L.x, 0.5, -0.6))));
    lit += 0.035 * (n2(x.xz * 150.0) - 0.5) * e2 + 0.05 * smoothstep(12.0, 60.0, t); col = skin(clamp(lit, 0.0, 1.0)); }
  col += (h1(gl_FragCoord.xy * 0.37 + 3.0) - 0.5) * 0.010;
  // the letters are solid blocks: a pale bevelled face, and a top and sides that go back into the scene
  for (int i = 0; i < nW; i++) { float c = cos(wp[i].z), sn = sin(wp[i].z), tall = wr[i].y; vec2 d = eye.xz - wp[i].xy; vec3 a = vec3(c * d.x - sn * d.y, eye.y, sn * d.x + c * d.y), l = vec3(c * rd.x - sn * rd.z, rd.y, sn * rd.x + c * rd.z), sunL = vec3(c * L.x - sn * L.z, L.y, sn * L.x + c * L.z);
    vec3 u0 = (vec3(-0.5 * wr[i].x, -0.02 * tall, 0.0) - a) / l, u1 = (vec3(0.5 * wr[i].x, 0.98 * tall, DEEP * tall) - a) / l, mn = min(u0, u1), mx = max(u0, u1); float ta = max(max(mn.x, mn.y), max(mn.z, 0.0)), tb = min(min(mx.x, mx.y), min(mx.z, tg)); if (ta >= tb) continue;
    float tpp = 180.0 / tall * ta * unit, lod = max(0.0, log2(tpp)), face = 0.0; vec3 fc = vec3(0.0); vec2 k2 = vec2(1.0 / wr[i].x, 1.0 / tall), o2 = vec2(0.5, 0.02), e = vec2(0.022 * tall / wr[i].x, 0.022);
    if (a.z < 0.0 && mn.z >= ta - 1e-4) { vec2 q = (a.xy + l.xy * ta) * k2 + o2; float m = inkAt(i, q, lod), sw = clamp(0.5 * tpp, 0.12, 0.5); face = clamp((m - 0.5) / (2.0 * sw) + 0.5, 0.0, 1.0);
      if (face > 0.0) { float bl = max(4.1, lod + 1.2), in1 = inkAt(i, q, bl); vec2 gr = vec2(inkAt(i, q + e * 1.3 * vec2(1, 0), bl) - inkAt(i, q - e * 1.3 * vec2(1, 0), bl), inkAt(i, q + e * 1.3 * vec2(0, 1), bl) - inkAt(i, q - e * 1.3 * vec2(0, 1), bl)); float slope = length(gr); gr = -gr / max(1e-3, slope);
        float bevel = (1.0 - smoothstep(0.60, 0.97, in1)) * smoothstep(0.02, 0.10, slope), turn = dot(gr, normalize(vec2(sunL.x, 0.75))); fc = mix(vec3(0.965, 0.868, 0.842), vec3(0.992, 0.925, 0.902), smoothstep(0.0, 1.0, q.y)); fc = mix(fc, turn > 0.0 ? vec3(1.0, 0.982, 0.968) : vec3(0.800, 0.575, 0.575), bevel * min(1.0, abs(turn) * 1.1)); } }
    if (face < 0.99) { float pt2 = ta, h = -1.0; for (int k = 0; k < nL; k++) { float t2 = mix(ta, tb, (float(k) + grain) / float(nL)); if (inkAt(i, (a.xy + l.xy * t2) * k2 + o2, lod) > 0.5) { h = t2; break; } pt2 = t2; }
      if (h > 0.0) { for (int k = 0; k < nB; k++) { float m = 0.5 * (pt2 + h); if (inkAt(i, (a.xy + l.xy * m) * k2 + o2, lod) > 0.5) h = m; else pt2 = m; } vec2 q = (a.xy + l.xy * h) * k2 + o2; float nl = max(3.6, lod); vec2 gr = vec2(inkAt(i, q + vec2(e.x, 0.0), nl) - inkAt(i, q - vec2(e.x, 0.0), nl), inkAt(i, q + vec2(0.0, e.y), nl) - inkAt(i, q - vec2(0.0, e.y), nl)); gr = -gr / max(1e-3, length(gr));
        float lit = max(0.0, dot(gr, sunL.xy)), back = (a.z + l.z * h) / (DEEP * tall), val = 0.16 + 0.50 * max(gr.y, 0.0) + 0.62 * smoothstep(0.05, 0.9, lit); val *= mix(0.72, 1.0, smoothstep(0.0, 0.35, q.y)) * mix(1.0, 0.88, back); col = mix(vec3(0.300, 0.125, 0.160), vec3(0.720, 0.430, 0.440), clamp(val, 0.0, 1.0)); } }
    col = mix(col, fc, face); }
  o = vec4(col, 1.0); }`;

    // ---------- Where the six words stand ----------

    let word4, word2, wides = [], shares = [], type = {};
    const FACE = 'Archivo, "Helvetica Neue", Arial, sans-serif';
    const RH = 300, AW = 2048;                                  // one word is one strip of the picture the letters are cut from
    function measure() {
        const x = document.createElement('canvas').getContext('2d'); x.font = '800 100px ' + FACE;
        const m = x.measureText('H'); type = { cap: m.actualBoundingBoxAscent / 100, up: (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 100, asc: m.fontBoundingBoxAscent / 100, desc: m.fontBoundingBoxDescent / 100 }; type.fs = RH * 0.545 / type.cap;
        shares = WORDS.map(function (w) { const q = x.measureText(w); return ((q.actualBoundingBoxLeft + q.actualBoundingBoxRight) * type.fs / 100 + 16) / AW; });
        wides = shares.map(function (v) { return v * AW / (RH * 0.60 * 0.909); });
    }
    function plan() {
        W = home.clientWidth; H = home.clientHeight; if (!W) return false;
        T = KX * H / W; pitch = Math.atan((1 - 2 * HORIZON) * T); measure();
        const cap = Math.min(CAP * H, WIDEST * W / Math.max.apply(null, wides));
        const stand = function (i, y) { const px = cap * wides[i], sx = Math.max(px / 2 + W * (i === 2 ? 0.105 : 0.062), Math.min(W * 0.938 - px / 2, SIDE[i] * W)) / W, f = foot(sx, y), depth = f[1] * Math.cos(pitch) + EYE * Math.sin(pitch), tall = cap / H * 2 * T * depth * 1.03, h = tall * 0.934; return { sx: sx, y: y, px: px, x: f[0], z: f[1], w: tall * wides[i], tall: tall, top: Math.min(seen(f[0], h, f[1]), seen(f[0], h, f[1] + Math.cos(YAW[i]) * DEEP * tall)) }; };
        const row = function (gap) { let from = FIRST; return WORDS.map(function (_, i) { const g = i ? gap * (1 + GROW * (i - 1)) : 0; let y = from + g + cap / H, q = stand(i, y); for (let k = 0; k < 8; k++) { y += from + g - q.top; q = stand(i, y); } from = y; return q; }); };
        let lo = 0, hi = 0.14; for (let k = 0; k < 22; k++) { const m = (lo + hi) / 2; if (row(m)[5].y > LAST) hi = m; else lo = m; }
        world = row(lo); world.cap = cap; word4 = []; word2 = [];
        const room = Math.max(44, cap + 14), size = cap / type.cap;
        world.forEach(function (q, i) {
            word4.push(q.x, q.z, YAW[i], shares[i]); word2.push(q.w, q.tall);
            const l = links[i].style, c = Math.cos(YAW[i]) * q.w / 2, s = Math.sin(YAW[i]) * q.w / 2;      // how much its foot line leans on the screen
            l.left = (q.sx * W - q.px / 2 - 8) + 'px'; l.width = (q.px + 16) + 'px'; l.height = room + 'px'; l.top = (q.y * H - cap / 2 - room / 2) + 'px';
            l.fontSize = size.toFixed(2) + 'px'; l.lineHeight = (room + cap - type.up * size).toFixed(2) + 'px';
            l.transform = 'skewY(' + (Math.atan((seen(q.x + c, 0, q.z - s) - seen(q.x - c, 0, q.z + s)) * H / q.px)).toFixed(4) + 'rad)';
        });
        hang();
        home.classList.add('is-set');
        return true;
    }

    // The Earth hangs in the sky just after the first word of the name, a little larger than its capitals and level with them.
    // Until the land is drawn a small still of it stands there (.earth); the drawing puts the real one in the same place
    function hang() {
        const box = name[0].parentNode, f = parseFloat(getComputedStyle(box).fontSize), room = W - 1.4 * parseFloat(getComputedStyle(document.documentElement).fontSize);
        const end = box.offsetLeft + name[0].offsetLeft + name[0].offsetWidth, cap = type.cap * f, d = Math.max(cap * 0.8, Math.min(cap * 1.25, room - end - 0.18 * f));
        const base = box.offsetTop + name[0].offsetTop + (name[0].offsetHeight - (type.asc + type.desc) * f) / 2 + type.asc * f;
        earth = { x: Math.max(end + 0.18 * f, Math.min(end + 0.3 * f, room - d)) + d / 2, y: base - cap / 2, r: d / 2 };
        const s = globe.style, o = earth.r * 1.04;
        s.left = (earth.x - o).toFixed(2) + 'px'; s.top = (earth.y - o).toFixed(2) + 'px'; s.width = s.height = (2 * o).toFixed(2) + 'px';
    }

    // ---------- Building the land and the letters ----------

    const COUNT = { nW: 6, nC: 9, nP: 6, nR: 3, nF: 5, nA: 8, nS: 30, nT: 130, nB: 5, nL: 24, nK: 14 };
    function prog(f) { const g = gl.createProgram(); [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, f]].forEach(function (s) { const o = gl.createShader(s[0]); gl.shaderSource(o, s[1]); gl.compileShader(o); gl.attachShader(g, o); g.last = o; }); gl.bindAttribLocation(g, 0, 'a'); gl.linkProgram(g); return g; }
    function use(g) { gl.useProgram(g); if (!g.set) { g.set = true; Object.keys(COUNT).forEach(function (k) { gl.uniform1i(gl.getUniformLocation(g, k), COUNT[k]); }); } return function (k) { return gl.getUniformLocation(g, k); }; }
    function tex(unit, filter) { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; }
    function field(unit) { const t = tex(unit, gl.LINEAR); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, MW, MH, 0, gl.RGBA, gl.HALF_FLOAT, null); t.f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, t.f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return t; }
    function start() {
        gl = cv.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: true });
        if (!gl || !(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'))) return false;
        atlas = raw = map = walk = null;
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
        gl.enableVertexAttribArray(0);
        gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
        shape = prog(SHAPE); slope = prog(SLOPE); look = prog(LOOK);
        return true;
    }
    // the programs are prepared beside the page, which stays free meanwhile; asking too early would make it wait
    function prepared() {
        const side = gl.getExtension('KHR_parallel_shader_compile'), all = [shape, slope, look];
        return new Promise(function (done, fail) {
            (function ask() {
                if (side && !all.every(function (g) { return gl.getProgramParameter(g, side.COMPLETION_STATUS_KHR); })) { setTimeout(ask, 40); return; }
                const bad = all.filter(function (g) { return !gl.getProgramParameter(g, gl.LINK_STATUS); });
                if (bad.length) { console.warn('Moon: ' + gl.getShaderInfoLog(bad[0].last)); fail(); return; }
                U = {}; ['map', 'atlas', 'wp', 'wr', 'eye', 'earth', 'lens', 'pitch', 'sun', 'unit', 'nudge', 'grain', 'span', 'hush'].forEach(function (k) { U[k] = gl.getUniformLocation(look, k); });
                done();
            })();
        });
    }
    function letters() {                                       // each word drawn once, flat, on its own strip
        const c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true }); c.width = AW; c.height = RH * 6; x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#fff'; x.textBaseline = 'alphabetic'; x.font = '800 ' + type.fs + 'px ' + FACE;
        WORDS.forEach(function (w, i) { x.fillText(w, x.measureText(w).actualBoundingBoxLeft + 8, RH * i + RH * 0.20 + RH * 0.60 * 0.955); });
        if (!atlas) atlas = tex(0, gl.LINEAR_MIPMAP_LINEAR); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, atlas); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D);
    }
    // One walk, from where you stand to the place under the Earth. It goes along the ground between the names, the whole length of
    // each one, and round its end to the next: Contact first, then Vault, Poems, Research, CV and Intro
    function prints() {
        const c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true }); c.width = MW; c.height = MH; x.fillStyle = '#000'; x.fillRect(0, 0, MW, MH);
        const S = [-1, 1, -1, 1, -1, 1], off = [0.10, 0.075, 0.085, 0.105, 0.115, 0.095], more = Math.max(1, world.cap / W / 0.068) * TURN, ex = Math.min(0.86, earth.x / W);
        const end = function (j, s) { const q = world[j]; return Math.min(0.93, Math.max(0.05, q.sx + s * (q.px / 2 / W + off[j] * more))); };
        const above = function (j) { return j ? world[j - 1].y : HORIZON; }, along = function (j) { return (above(j) + world[j].top) / 2; };
        const pts = [[0.80, 1.36], [0.875, 1.12], [end(5, 1), world[5].y - world.cap / H * 0.5]];
        for (let j = 5; j >= 0; j--) {
            const s = S[j], x0 = end(j, s), e = (world[j].top - above(j)) * 0.22, h = 0.05;
            pts.push([x0, along(j) + e], [x0 - s * h, along(j)]);
            if (j) { const x1 = end(j - 1, -s); pts.push([x1 + s * h, along(j)], [x1, along(j) - e]); }
        }
        pts.push([ex - 0.06, HORIZON + 0.018], [ex - 0.015, HORIZON + 0.012], [ex, HORIZON + 0.010]);
        const way = pts.map(function (q) { return foot(q[0], q[1]); }), line = [];
        for (let i = 0; i < way.length - 1; i++) { const a = way[Math.max(0, i - 1)], b = way[i], d = way[i + 1], e = way[Math.min(way.length - 1, i + 2)]; for (let k = 0; k < 90; k++) { const t = k / 90, f = function (j) { return 0.5 * (2 * b[j] + (d[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * d[j] - e[j]) * t * t + (3 * b[j] - a[j] - 3 * d[j] + e[j]) * t * t * t); }; line.push([f(0), f(1)]); } }
        let gone = 0, next = 0, side = 1;
        for (let i = 1; i < line.length; i++) {
            const a = line[i - 1], b = line[i], dx = b[0] - a[0], dz = b[1] - a[1]; gone += Math.hypot(dx, dz); if (gone < next) continue; next = gone + 0.27; side = -side;
            const ang = Math.atan2(dx, dz) + side * 0.10, px = b[0] + side * 0.066 * Math.cos(ang), pz = b[1] - side * 0.066 * Math.sin(ang); if (pz < Z0 * 1.02 || Math.abs(px) > 0.58 * pz) continue;
            const sx = MW / (WIDE * pz), sz = MH / (pz * LN), ca = Math.cos(ang), sa = Math.sin(ang); x.setTransform(sx * ca, -sz * sa, sx * sa, sz * ca, (0.5 + px / (WIDE * pz)) * MW, Math.log(pz / Z0) / LN * MH);
            // a boot: the sole, and the bars across it
            x.beginPath(); x.moveTo(-0.030, -0.085); x.bezierCurveTo(-0.034, -0.030, -0.048, 0.010, -0.044, 0.055); x.bezierCurveTo(-0.040, 0.108, 0.040, 0.108, 0.044, 0.055); x.bezierCurveTo(0.048, 0.010, 0.034, -0.030, 0.030, -0.085); x.bezierCurveTo(0.028, -0.112, -0.028, -0.112, -0.030, -0.085); x.closePath();
            x.fillStyle = '#9a9a9a'; x.fill(); x.save(); x.clip(); x.fillStyle = '#fff'; for (let k = -4; k < 5; k++) x.fillRect(-0.06, k * 0.024 - 0.006, 0.12, 0.0125); x.restore();
        }
        x.setTransform(1, 0, 0, 1, 0, 0); if (!walk) walk = tex(2, gl.LINEAR); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, walk); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, c);
    }
    function build() {
        if (!plan()) return false;
        letters(); prints();
        return ground();
    }
    // the same for the first time, in small steps, so that a tap in between is answered at once
    async function gently() {
        const rest = function () { return new Promise(function (go) { setTimeout(go, Math.max(0, until - performance.now()) + 16); }); };
        if (!plan()) throw 0;
        for (const step of [letters, prints]) { await rest(); step(); }
        await rest();
        if (!ground()) throw 0;
    }
    function ground() {
        if (!raw) { raw = field(3); map = field(1); if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) return false; }
        gl.disable(gl.BLEND); gl.disable(gl.SCISSOR_TEST); gl.viewport(0, 0, MW, MH);
        gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, null); gl.bindFramebuffer(gl.FRAMEBUFFER, raw.f);
        let u = use(shape); gl.uniform1i(u('steps'), 2); gl.uniform4fv(u('wp'), word4); gl.uniform2fv(u('wr'), word2); gl.uniform4fv(u('pits'), PITS); gl.uniform4fv(u('rocks'), ROCKS); gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, raw); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, null); gl.bindFramebuffer(gl.FRAMEBUFFER, map.f);
        u = use(slope); gl.uniform1i(u('raw'), 3); gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindTexture(gl.TEXTURE_2D, map); lvh = cv.clientHeight;
        return ready = true;
    }

    // ---------- Drawing ----------

    const PASSES = 6;            // a still picture is the average of six, each moved by a part of a pixel: that keeps every edge smooth
    let lvh = 0, fine = 0, job = 0, speed = 1.1, last = 0, slow = 0, until = 0;
    function aim(v) {
        if (cv.width !== v.w || cv.height !== v.h) { cv.width = v.w; cv.height = v.h; }
        gl.viewport(0, 0, v.w, v.h); use(look);
        gl.uniform1i(U.atlas, 0); gl.uniform1i(U.map, 1); gl.uniform4fv(U.wp, word4); gl.uniform2fv(U.wr, word2);
        gl.uniform3f(U.eye, 0, EYE, 0); gl.uniform2f(U.lens, KX, T); gl.uniform1f(U.pitch, pitch); gl.uniform1f(U.sun, sun);
        gl.uniform1f(U.span, v.span); gl.uniform1f(U.hush, 1); gl.uniform1f(U.unit, 2 * T * v.span / v.h); gl.uniform3f(U.earth, v.earth[0], v.earth[1], v.earth[2]);
        gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA);
    }
    function pass(v, k, n, y, h) {
        gl.enable(gl.BLEND); gl.blendColor(0, 0, 0, 1 / (k + 1)); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, y, v.w, h);
        gl.uniform1f(U.grain, n > 1 ? (k + 0.5) / n : 0.5);
        gl.uniform2f(U.nudge, n > 1 ? (((k * 0.618034 + 0.1) % 1) - 0.5) * 2 / v.w : 0, n > 1 ? ((k + 0.5) / n - 0.5) * 2 / v.h : 0);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    function view(D) {
        const span = Math.max(1, lvh / H);
        return { w: Math.round(W * D), h: Math.round(H * span * D), span: span, earth: [2 * earth.x / W - 1, 1 - 2 * earth.y / H, 2 * earth.r / W] };
    }
    // while a finger moves the Sun: one quick picture at a time, a little coarser, and coarser still on a phone that cannot keep up
    function quick() {
        const now = performance.now(), gone = now - last; last = now; job++;
        if (gone < 120) { slow = slow * 0.7 + gone * 0.3; if (slow > 25 && speed > 0.55) { speed *= 0.86; slow = 17; } }
        const v = view(Math.min(speed, window.devicePixelRatio || 1)); aim(v); pass(v, 0, 1, 0, v.h);
    }
    // The finished picture. shown is called once it is complete for the first time; until then it grows strip by strip out
    // of sight. The chip never gets a new strip before it has done the last one, and rests while something moves
    function sharp(shown) {
        const me = ++job, v = view(Math.min(2, window.devicePixelRatio || 1)); let k = 0, y = v.h, rows = Math.ceil(v.h / 14), fence = null, waited = 0;
        clearTimeout(fine); aim(v);
        if (!shown) { pass(v, 0, PASSES, 0, v.h); k = 1; }
        (function next() {
            if (me !== job || gl.isContextLost()) return;
            if (performance.now() < until) { setTimeout(next, 120); return; }
            if (fence) {
                if (gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED) { waited++; requestAnimationFrame(next); return; }
                gl.deleteSync(fence); rows = Math.max(Math.ceil(v.h / 26), Math.min(v.h, Math.round(rows * (waited > 2 ? 0.7 : waited ? 1 : 1.4)))); waited = 0;
            }
            if (y <= 0) {
                k++; y = v.h;
                if (k === 1 && shown) { fence = null; shown(); setTimeout(next, 900); return; }
                if (k === PASSES) return;
            }
            const h = Math.min(rows, y); y -= h; pass(v, k, PASSES, y, h);
            fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); requestAnimationFrame(next);
        })();
    }

    // ---------- The Sun ----------

    let from = null, asked = 0;
    home.addEventListener('pointerdown', function (e) { from = { x: e.clientX, v: sun, on: false, id: e.pointerId }; });
    home.addEventListener('pointermove', function (e) {
        if (!from || !ready || !home.classList.contains('is-drawn') || home.classList.contains('is-away')) return;
        const d = e.clientX - from.x;
        if (!from.on && Math.abs(d) > 7) { from.on = true; from.x = e.clientX; try { home.setPointerCapture(from.id); } catch (_) {} return; }
        if (!from.on) return;
        sun = Math.max(-1.25, Math.min(1.25, from.v + d / W * 2.2));
        clearTimeout(fine); fine = setTimeout(sharp, 160);
        if (!asked) asked = requestAnimationFrame(function () { asked = 0; if (ready) quick(); });
    });
    function up() { if (from && from.on) { home.dataset.drag = '1'; setTimeout(function () { delete home.dataset.drag; }, 60); } from = null; }
    home.addEventListener('pointerup', up);
    home.addEventListener('pointercancel', up);
    home.addEventListener('dragstart', function (e) { e.preventDefault(); });
    // the end of a drag is not a tap on the word under the finger
    home.addEventListener('click', function (e) { if (home.dataset.drag) { e.preventDefault(); e.stopPropagation(); } });

    // ---------- There and back ----------

    const place = function (id) { return Math.max(0, links.findIndex(function (a) { return a.hash === '#' + id; })); };

    // A few steps up to the word, and a look up into the sky; the two overlap. Only the finished picture is moved,
    // which the graphics chip does by itself, however busy the page is with the section that opens
    function path(i) {
        const q = world[i] || { sx: 0.5, y: 0.6 }, w = home.clientWidth, h = home.clientHeight, x = q.sx * w, y = (q.y - 0.02) * h, S = 1.5, D = 1.07 * h - (y + (HORIZON * h - y) * S), X = (w / 2 - x) * 0.3, keys = [];
        const soft = function (t) { t = Math.min(1, Math.max(0, t)); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(2 - 2 * t, 3) / 2; };
        for (let j = 0; j <= 48; j++) { const t = j / 48, a = soft(t / 0.86), b = soft((t - 0.06) / 0.94), s = 1 + (S - 1) * a; keys.push({ transform: 'translate(' + (x * (1 - s) + X * a).toFixed(2) + 'px,' + (y * (1 - s) + D * b).toFixed(2) + 'px) scale(' + s.toFixed(4) + ')' }); }
        return keys;
    }
    let trips = [], goal = -1;
    function travel(i, there) {
        if (!land.animate || reduce.matches) return;
        const under = trips.length && trips[0].playState === 'running';      // turned round half way: back along the same path
        if (!under && (goal !== i || !trips.length)) {
            trips.forEach(function (a) { a.cancel(); });
            const keys = path(i); goal = i;
            trips = [land, links[0].closest('nav')].map(function (el) { const a = el.animate(keys, { duration: FLY, fill: 'both' }); a.pause(); a.currentTime = there ? 0 : FLY; return a; });
        }
        trips.forEach(function (a) { a.playbackRate = there ? 1 : -FLY / RETURN; a.play(); });
        until = performance.now() + FLY + 100;
    }

    // The name is one name: its two words travel between the home page and the bar of the section. They get
    // smaller together; the second one first moves clear of the first, then up beside it, so they never touch
    function words(there, ms) {
        const label = bar.querySelector('.topbar-name').firstChild, was = bar.hidden, r = document.createRange();
        if (!name[0].animate || reduce.matches) return;
        const running = name[0].getAnimations()[0], from = running && running.effect.getComputedTiming().progress;
        const start = from !== null && from !== undefined && running.playState === 'running' ? running.way(from) : there ? 0 : 1, end = there ? 1 : 0;
        const size = function (el) { return parseFloat(getComputedStyle(el).fontSize); };
        const smooth = function (a, b, x) { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
        name.forEach(function (s) { s.getAnimations().forEach(function (a) { a.cancel(); }); });
        bar.hidden = false;
        const k = size(label.parentNode) / size(name[0]), big = [], small = [], box = [];
        name.forEach(function (s, i) {
            const text = s.textContent.trim(), n = label.textContent.indexOf(text);
            box[i] = s.getBoundingClientRect();
            r.selectNodeContents(s);
            big[i] = r.getBoundingClientRect();
            r.setStart(label, n);
            r.setEnd(label, n + text.length);
            small[i] = r.getBoundingClientRect();
        });
        bar.hidden = was;
        const spot = function (i, w) {                  // where word i stands at way w, and how large
            const z = 1 + (k - 1) * w, x0 = big[0].left + (small[0].left - big[0].left) * w, y0 = big[0].top + (small[0].top - big[0].top) * w;
            const x = x0 + (i ? ((big[1].left - big[0].left) * (1 - smooth(0.08, 0.68, w)) + (small[1].left - small[0].left) / k * smooth(0.08, 0.68, w)) * z : 0);
            const y = y0 + (i ? (big[1].top - big[0].top) * (1 - smooth(0.5, 1, w)) * z : 0);
            return 'translate(' + (x - box[i].left - (big[i].left - box[i].left) * z).toFixed(2) + 'px,' + (y - box[i].top - (big[i].top - box[i].top) * z).toFixed(2) + 'px) scale(' + z.toFixed(4) + ')';
        };
        const along = function (p) { p = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(2 - 2 * p, 3) / 2; return start + (end - start) * p; }, steps = [];
        for (let j = 0; j <= 30; j++) steps.push(along(j / 30));
        name.forEach(function (s, i) {
            const a = s.animate(steps.map(function (w) { return { transform: spot(i, w) }; }), { duration: ms, fill: there ? 'forwards' : 'none' });
            a.way = along;
        });
    }

    function away(id) {
        home.classList.add('is-away');
        if (home.classList.contains('is-skipped') || reduce.matches) return 0;
        words(true, REACH);
        travel(place(id), true);
        return REACH;
    }
    function back(id) {
        words(false, RETURN * 0.86);
        home.classList.remove('is-away', 'is-skipped');
        travel(place(id), false);
    }

    // ---------- Start ----------

    let begun = false;
    function flatten() { flat = true; ready = false; home.classList.add('is-flat'); home.classList.remove('is-drawn'); }
    function begin() {
        if (begun || !upright.matches) return;
        begun = true;
        const inside = location.hash.length > 1 && document.getElementById(decodeURIComponent(location.hash.slice(1)));
        if (inside) home.classList.add('is-skipped', 'is-away');
        let ok = false;
        try { ok = start(); } catch (e) { ok = false; }
        const fonts = document.fonts && document.fonts.load ? document.fonts.load('800 100px Archivo') : Promise.resolve();
        // the names stand there at once, in the phone's own typeface if theirs is still on its way, and are placed again when it comes
        plan();
        const placed = Promise.race([fonts, new Promise(function (done) { setTimeout(done, 3000); })]).catch(function () {}).then(plan);
        Promise.all([placed, ok ? prepared() : Promise.reject()]).then(gently).then(function () {
            sharp(function () { home.classList.add('is-drawn'); });
            fonts.then(function () { const was = shares.join(); measure(); if (shares.join() !== was && build()) sharp(); }, function () {});      // it came later after all
        }).catch(flatten);
        setTimeout(function () { if (!(navigator.connection && navigator.connection.saveData)) ['images/research/seyfert-galaxies.webp', 'images/astronaut-bg.jpg'].forEach(function (u) { new Image().src = u; }); }, 2500);
    }
    begin();
    upright.addEventListener('change', begin);

    // a phone's own bars come and go, which is no reason to build the land again
    let w0 = window.innerWidth, h0 = window.innerHeight;
    window.addEventListener('resize', function () {
        if (!begun || !upright.matches || (window.innerWidth === w0 && Math.abs(window.innerHeight - h0) < 160)) return;
        w0 = window.innerWidth;
        h0 = window.innerHeight;
        trips.forEach(function (a) { a.cancel(); }); trips = []; goal = -1;
        if (!ready) { plan(); return; }
        if (build()) sharp();
    });
    // phones sometimes take the graphics away from a page in the background, and give it back later
    cv.addEventListener('webglcontextlost', function (e) { e.preventDefault(); job++; clearTimeout(fine); ready = false; home.classList.remove('is-drawn'); });
    cv.addEventListener('webglcontextrestored', function () {
        if (!start()) { flatten(); return; }
        prepared().then(gently).then(function () { sharp(function () { home.classList.add('is-drawn'); }); }).catch(flatten);
    });

    return {
        on: function () { return upright.matches; },
        away: away,
        back: back
    };
})();
