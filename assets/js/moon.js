// =========================================
// THE PINK MOON (phones and other upright screens)
// The home page is a place: you stand on the Moon, the six section names are built on it as solid
// letters, and dragging sideways moves the Sun. Everything is drawn here, there is no picture.
// A tap is one movement: up to the word, then a look into the sky, and the section opens in that same
// sky (see moon.css). Closing it is the same movement backwards.
//   Moon.away(id)  leaves for a section, and answers how long until it may appear
//   Moon.back(id)  comes back from it
// Without WebGL 2 the names stay plain text on a simple ground (.is-flat in moon.css).
// =========================================
window.Moon = (function () {

    const upright = window.matchMedia('(max-aspect-ratio: 6/5)'), reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    const home = document.querySelector('.home'), cv = home.querySelector('canvas'), links = Array.prototype.slice.call(home.querySelectorAll('nav a'));
    const name = Array.prototype.slice.call(home.querySelectorAll('.home-name span')), bar = document.querySelector('.topbar');

    // Every word has the same letter height and the same clear gap above it. SIDE is where its middle stands
    // across the screen, YAW how much it is turned, REST where the Sun stands when nobody moves it
    const SIDE = [0.38, 0.61, 0.46, 0.60, 0.40, 0.57], YAW = [0.22, -0.18, 0.05, -0.07, 0.05, -0.03], WORDS = links.map(function (a) { return a.textContent.toUpperCase(); });
    const CAP = 0.042, WIDEST = 0.80, FIRST = 0.384, LAST = 0.950, DEEP = 0.40, REST = -0.92;
    const HORIZON = 0.330, EYE = 2.4, KX = 0.345, Z0 = 1.5, Z1 = 70, MW = 1024, MH = 2048, LN = Math.log(Z1 / Z0);
    const FLY = 900, REACH = 570, RETURN = 820;        // the whole way there, when the section may appear, the way back

    let gl = null, atlas, map, walk, bake, look, U = {}, B = {}, ready = false, flat = false;
    let W, H, T, pitch, level, earth, world = [], sun = REST, cam = [0, EYE, 0], at = { i: 0, k: 0 };

    // the direction a point of the screen looks in, where something in the land stands on the screen, and where a point of the screen meets the ground
    function ray(sx, sy) { const u = (sx * 2 - 1) * KX, v = (1 - sy * 2) * T, c = Math.cos(pitch), s = Math.sin(pitch); return [u, v * c - s, c + v * s]; }
    function seen(x, y, z) { const c = Math.cos(pitch), s = Math.sin(pitch), h = y - EYE; return (1 - (c * h + s * z) / (c * z - s * h) / T) / 2; }
    function foot(sx, sy) { const d = ray(sx, sy), t = -EYE / d[1]; return [d[0] * t, d[2] * t]; }

    // ---------- What the graphics chip does ----------

const HEAD = `#version 300 es
precision highp float; precision highp sampler2D;
const float Z0 = 1.5, LN = ${LN.toFixed(6)};
vec2 toMap(vec2 x){ return vec2(0.5 + 0.5 * x.x / x.y, log(x.y / Z0) / LN); }
float h1(vec2 q){ q = fract(q * vec2(123.34, 456.21)); q += dot(q, q + 45.32); return fract(q.x * q.y); }
float n2(vec2 x){ vec2 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(i), h1(i + vec2(1,0)), f.x), mix(h1(i + vec2(0,1)), h1(i + vec2(1,1)), f.x), f.y); }
`;
const VERT = `#version 300 es
in vec2 a; out vec2 p; void main(){ p = a; gl_Position = vec4(a, 0.0, 1.0); }`;
// the land is worked out once, in a map that is finest where you stand
const BAKE = HEAD + `in vec2 p; out vec4 o; uniform vec4 wp[6]; uniform vec2 wr[6]; uniform sampler2D steps;
float fb(vec2 q){ float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * n2(q); q = mat2(0.8, 0.6, -0.6, 0.8) * q * 2.07 + 3.3; a *= 0.5; } return s; }
float pit(vec2 x, float s, float rare, float seed){ vec2 g = floor(x / s); float v = 0.0; for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 c = g + vec2(i, j); float k = h1(c + seed); if (k > rare) continue;
  vec2 m = (c + 0.25 + 0.5 * vec2(h1(c + seed + 5.2), h1(c + seed + 9.1))) * s; float r = s * (0.14 + 0.36 * pow(h1(c + seed + 2.7), 1.6)), d = length(x - m) / r; d += 0.10 * (n2(x / r * 2.0 + seed) - 0.5); float q = (d - 1.0) / (d < 1.0 ? 0.30 : 0.42); v += r * (0.085 * exp(-q * q) - 0.33 * pow(max(0.0, 1.0 - d * d), 1.5)); } return v; }
float land(vec2 x){ float keep = 1.0; for (int i = 0; i < 6; i++) { vec2 d = x - wp[i].xy; float c = cos(wp[i].z), s = sin(wp[i].z); d = vec2(c * d.x - s * d.y, s * d.x + c * d.y); vec2 q = abs(d) - vec2(wr[i].x * 0.5, wr[i].y * 0.35); float e = length(max(q, 0.0)) / wr[i].y; keep = min(keep, smoothstep(0.1, 2.6, e)); }
  float far = smoothstep(wp[0].y * 0.98, wp[0].y + 22.0, x.y), rise = (0.30 + 0.32 * smoothstep(4.0, 12.0, x.y)) * (n2(x * 0.34 + 2.0) * 0.75 + n2(x * 0.8 + 5.0) * 0.25 - 0.5) + (0.30 + 0.42 * smoothstep(3.5, 9.0, x.y)) * pit(x, 4.4, 0.50, 1.0) + 0.7 * pit(x, 1.7, 0.20, 4.0);
  float v = rise * keep * 0.9 + (0.7 * pit(x, 0.62, 0.11, 7.0) + 0.6 * pit(x, 0.24, 0.07, 11.0)) * mix(0.35, 1.0, keep) * (1.0 - smoothstep(9.0, 26.0, x.y)) + 0.012 * fb(x * 3.0) * (1.0 - 0.8 * smoothstep(9.0, 30.0, x.y)) + keep * far * (0.45 + 3.0 * pow(n2(x * 0.075 + 4.0) * 0.75 + n2(x * 0.19) * 0.25, 2.0)) - keep * 0.00010 * x.y * x.y;
  return v; }
void main(){ vec2 m = p * 0.5 + 0.5; float z = Z0 * exp(m.y * LN); vec2 x = vec2((m.x * 2.0 - 1.0) * z, z); float e = 0.0016 * z; float t = texture(steps, m).r, tx = texture(steps, toMap(x + vec2(e, 0.0))).r, tz = texture(steps, toMap(x + vec2(0.0, e))).r;
  float h = land(x), hx = land(x + vec2(e, 0.0)), hz = land(x + vec2(0.0, e)); o = vec4(h - t * 0.030, (hx - h - (tx - t) * 0.030) / e, (hz - h - (tz - t) * 0.030) / e, 1.0); }`;
const LOOK = HEAD + `in vec2 p; out vec4 o; uniform sampler2D map, atlas; uniform vec4 wp[6]; uniform vec2 wr[6]; uniform vec3 eye, earth; uniform vec2 lens; uniform float pitch, sun, unit, grain, span, hush;
float hgt(vec2 x){ return textureLod(map, toMap(x), 0.0).r; }
float ink(int i, vec2 q){ if (q.x < 0.0 || q.x > 1.0 || q.y < 0.0 || q.y > 1.0) return 0.0; return texture(atlas, vec2(q.x * wp[i].w, (float(i) + 0.20 + 0.60 * (1.0 - q.y)) / 6.0)).r; }
float inkAt(int i, vec2 q, float lod){ if (q.x < -0.02 || q.x > 1.02 || q.y < -0.1 || q.y > 1.1) return 0.0; return textureLod(atlas, vec2(clamp(q.x, 0.0, 1.0) * wp[i].w, (float(i) + 0.20 + 0.60 * (1.0 - q.y)) / 6.0), lod).r; }
const float DEEP = ${DEEP.toFixed(3)};
float shade(vec3 x, vec3 L){ float s = 0.0; for (int i = 0; i < 6; i++) { float c = cos(wp[i].z), n = sin(wp[i].z); vec2 d = x.xz - wp[i].xy; vec3 a = vec3(c * d.x - n * d.y, x.y, n * d.x + c * d.y), l = vec3(c * L.x - n * L.z, L.y, n * L.x + c * L.z); if (abs(l.z) < 0.004) l.z = 0.004;
    for (int k = 0; k < 9; k++) { float w = ((float(k) + grain) / 9.0) * DEEP * wr[i].y, t = (w - a.z) / l.z; if (t <= 0.002) continue; vec2 q = vec2((a.x + l.x * t) / wr[i].x + 0.5, (a.y + l.y * t + 0.02 * wr[i].y) / wr[i].y); float bl = clamp(log2(1.0 + 26.0 * t / wr[i].y), 1.0, 4.6), y6 = (float(i) + 0.20 + 0.60 * (1.0 - q.y)) / 6.0; if (q.x < -0.08 || q.x > 1.08 || q.y < -0.2 || q.y > 1.2) continue; float v = textureLod(atlas, vec2(q.x * wp[i].w, clamp(y6, (float(i) + 0.02) / 6.0, (float(i) + 0.98) / 6.0)), bl).r; s = max(s, 0.80 * smoothstep(0.12, 0.88, v) * (1.0 - smoothstep(1.0, 5.2, t / wr[i].y))); } } return s; }
vec3 skin(float lit){ vec3 a = vec3(0.345, 0.160, 0.200), b = vec3(0.520, 0.282, 0.318), c = vec3(0.700, 0.432, 0.458), d = vec3(0.850, 0.615, 0.612); return lit < 0.33 ? mix(a, b, lit / 0.33) : lit < 0.66 ? mix(b, c, (lit - 0.33) / 0.33) : mix(c, d, min(1.0, (lit - 0.66) / 0.34)); }
uniform vec2 nudge;
void main(){ vec2 p = p + nudge; p.y = 1.0 - (1.0 - p.y) * span;      // span: how much further down the picture goes than the screen it was composed for
  float cp = cos(pitch), sp = sin(pitch); vec2 uv = p * lens; vec3 rd = normalize(vec3(uv.x, uv.y * cp - sp, cp + uv.y * sp)), L = normalize(vec3(sin(sun), 0.215, 0.50 * cos(sun)));
  vec3 col = mix(vec3(0.200, 0.085, 0.115), vec3(0.105, 0.040, 0.060), smoothstep(0.0, 0.42, rd.y)); float tg = 1e5;
  vec2 at = vec2(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5); float quiet = smoothstep(0.0, 0.02, max(at.y - 0.284, max(0.02 - at.y, at.x - 0.955)));
  quiet = mix(1.0, quiet, hush);
  if (rd.y > -0.02) { vec3 sd = vec3(rd.x, rd.y * 0.86 - rd.z * 0.51, rd.y * 0.51 + rd.z * 0.86); vec2 g = sd.xy / sd.z * 62.0, c = floor(g), f = fract(g) - 0.5; float b = step(0.80, h1(c)) * (0.2 + 0.8 * pow(h1(c + 1.3), 2.0)); vec2 m = (vec2(h1(c + 3.1), h1(c + 7.7)) - 0.5) * 0.7; col += vec3(1.0, 0.84, 0.83) * b * quiet * smoothstep(0.065, 0.0, length(f - m)); }
  vec2 ep = (p - earth.xy) * vec2(1.0, lens.y / lens.x) / earth.z; float er = length(ep); if (er < 1.05) { vec3 en = vec3(ep, -sqrt(max(0.0, 1.0 - er * er))); float el = smoothstep(-0.03, 0.30, dot(en, L)), cl = n2(ep * vec2(2.3, 4.2) + 4.0) * 0.6 + n2(ep * vec2(5.0, 9.0) + 1.0) * 0.4; vec3 ec = mix(vec3(0.170, 0.070, 0.097), mix(vec3(0.84, 0.60, 0.61), vec3(0.96, 0.86, 0.84), smoothstep(0.25, 0.75, cl)), el); col = mix(col, ec, smoothstep(1.0 + 0.03, 1.0 - 0.03, er)); }
  col += (h1(gl_FragCoord.xy * 0.37 + 3.0) - 0.5) * 0.009;
  float t = 1.2, pt = t, hit = 0.0, near = 9.0; if (rd.y < 0.16) for (int i = 0; i < 120; i++) { vec3 q = eye + rd * t; if (q.z < Z0) { t += 0.05; pt = t; continue; } float d = q.y - hgt(q.xz); near = d / t; if (d < 0.0008 * t) { hit = 1.0; break; } pt = t; t += max(0.004 * t, d * 0.62); if (q.z > 66.0) { near = 9.0; break; } }
  if (near < 0.012) hit = 1.0;      // skimming the land until the steps ran out: that is land, not sky
  if (hit > 0.5) { for (int i = 0; i < 5; i++) { float m = 0.5 * (pt + t); vec3 q = eye + rd * m; if (q.y - hgt(q.xz) < 0.0) t = m; else pt = m; } tg = t;
    vec3 x = eye + rd * t; vec4 g = texture(map, toMap(x.xz)); float e = 1.0 / (1.0 + 0.25 * t), fine = 34.0; vec2 r = vec2(n2(x.xz * fine + 0.35) - n2(x.xz * fine - vec2(0.35, 0.0) + 0.35), n2(x.xz * fine + 0.35) - n2(x.xz * fine - vec2(0.0, 0.35) + 0.35));
    vec3 n = normalize(vec3(-g.g - r.x * 0.16 * e, 1.0, -g.b - r.y * 0.16 * e)); float s = 1.0, w = 0.02 + 0.006 * t; for (int i = 0; i < 30; i++) { vec3 k = x + vec3(0.0, 0.003 * t, 0.0) + L * w; if (k.z < Z0 || abs(k.x) > k.z) break; float d = k.y - hgt(k.xz); s = min(s, 0.5 + 5.0 * d / w); if (s <= 0.0) break; w += max(0.018 * t * 0.5, d * 0.8); if (w > 9.0) break; }
    s = clamp(s, 0.0, 1.0) * (1.0 - shade(x, L)); float lit = pow(max(0.0, dot(n, L)), 0.72) * s * 1.42; lit *= (0.92 + 0.16 * n2(x.xz * 1.7)) * mix(0.66, 0.96, smoothstep(0.0, 0.95, abs(sun))); col = skin(clamp(lit + 0.10 * clamp(0.5 + 1.6 * dot(n, normalize(vec3(0.55, 0.25, -0.8))) - 0.4, 0.0, 1.0), 0.0, 1.0)); col += (h1(gl_FragCoord.xy) - 0.5) * 0.010; }
  // the letters are solid blocks: a pale bevelled face, and a top and sides that go back into the scene
  for (int i = 0; i < 6; i++) { float c = cos(wp[i].z), sn = sin(wp[i].z), tall = wr[i].y; vec2 d = eye.xz - wp[i].xy; vec3 a = vec3(c * d.x - sn * d.y, eye.y, sn * d.x + c * d.y), l = vec3(c * rd.x - sn * rd.z, rd.y, sn * rd.x + c * rd.z), sunL = vec3(c * L.x - sn * L.z, L.y, sn * L.x + c * L.z);
    vec3 u0 = (vec3(-0.5 * wr[i].x, -0.02 * tall, 0.0) - a) / l, u1 = (vec3(0.5 * wr[i].x, 0.98 * tall, DEEP * tall) - a) / l, mn = min(u0, u1), mx = max(u0, u1); float ta = max(max(mn.x, mn.y), max(mn.z, 0.0)), tb = min(min(mx.x, mx.y), min(mx.z, tg)); if (ta >= tb) continue;
    float tpp = 180.0 / tall * ta * unit, lod = max(0.0, log2(tpp)), face = 0.0; vec3 fc = vec3(0.0); vec2 k2 = vec2(1.0 / wr[i].x, 1.0 / tall), o2 = vec2(0.5, 0.02), e = vec2(0.022 * tall / wr[i].x, 0.022);
    if (a.z < 0.0 && mn.z >= ta - 1e-4) { vec2 q = (a.xy + l.xy * ta) * k2 + o2; float m = inkAt(i, q, lod), sw = clamp(0.5 * tpp, 0.12, 0.5); face = clamp((m - 0.5) / (2.0 * sw) + 0.5, 0.0, 1.0);
      float bl = max(4.1, lod + 1.2), in1 = inkAt(i, q, bl); vec2 gr = vec2(inkAt(i, q + e * 1.3 * vec2(1, 0), bl) - inkAt(i, q - e * 1.3 * vec2(1, 0), bl), inkAt(i, q + e * 1.3 * vec2(0, 1), bl) - inkAt(i, q - e * 1.3 * vec2(0, 1), bl)); float slope = length(gr); gr = -gr / max(1e-3, slope);
      float bevel = (1.0 - smoothstep(0.60, 0.97, in1)) * smoothstep(0.02, 0.10, slope), turn = dot(gr, normalize(vec2(sunL.x, 0.75))); fc = mix(vec3(0.975, 0.885, 0.865), vec3(0.995, 0.930, 0.912), smoothstep(0.0, 1.0, q.y)); fc = mix(fc, turn > 0.0 ? vec3(1.0, 0.985, 0.975) : vec3(0.800, 0.575, 0.585), bevel * min(1.0, abs(turn) * 1.1)); }
    if (face < 0.99) { float pt2 = ta, h = -1.0; for (int k = 0; k < 24; k++) { float t2 = mix(ta, tb, (float(k) + grain) / 24.0); if (inkAt(i, (a.xy + l.xy * t2) * k2 + o2, lod) > 0.5) { h = t2; break; } pt2 = t2; }
      if (h > 0.0) { for (int k = 0; k < 5; k++) { float m = 0.5 * (pt2 + h); if (inkAt(i, (a.xy + l.xy * m) * k2 + o2, lod) > 0.5) h = m; else pt2 = m; } vec2 q = (a.xy + l.xy * h) * k2 + o2; float nl = max(3.6, lod); vec2 gr = vec2(inkAt(i, q + vec2(e.x, 0.0), nl) - inkAt(i, q - vec2(e.x, 0.0), nl), inkAt(i, q + vec2(0.0, e.y), nl) - inkAt(i, q - vec2(0.0, e.y), nl)); gr = -gr / max(1e-3, length(gr));
        float lit = max(0.0, dot(gr, sunL.xy)), back = (a.z + l.z * h) / (DEEP * tall), val = 0.08 + 0.46 * max(gr.y, 0.0) + 0.62 * smoothstep(0.05, 0.9, lit); val *= mix(0.72, 1.0, smoothstep(0.0, 0.35, q.y)) * mix(1.0, 0.86, back); col = mix(vec3(0.270, 0.105, 0.145), vec3(0.640, 0.335, 0.375), clamp(val, 0.0, 1.0)); } }
    col = mix(col, fc, face); }
  o = vec4(col, 1.0); }`;


    // ---------- Building the land and the letters ----------

    function prog(f) { const g = gl.createProgram(); [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, f]].forEach(function (s) { const o = gl.createShader(s[0]); gl.shaderSource(o, s[1]); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(o)); gl.attachShader(g, o); }); gl.bindAttribLocation(g, 0, 'a'); gl.linkProgram(g); return g; }
    function tex(unit, filter) { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; }
    function start() {
        gl = cv.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: true });
        if (!gl || !(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'))) return false;
        atlas = map = walk = null;
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
        gl.enableVertexAttribArray(0);
        gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
        bake = prog(BAKE);
        look = prog(LOOK);
        ['map', 'atlas', 'wp', 'wr', 'eye', 'earth', 'lens', 'pitch', 'sun', 'unit', 'nudge', 'grain', 'span', 'hush'].forEach(function (k) { U[k] = gl.getUniformLocation(look, k); });
        ['wp', 'wr', 'steps'].forEach(function (k) { B[k] = gl.getUniformLocation(bake, k); });
        return gl.getProgramParameter(bake, gl.LINK_STATUS) && gl.getProgramParameter(look, gl.LINK_STATUS);
    }
    let word4, word2, shares = [];
    function letters() {                                       // each word drawn once, flat, on its own strip
        const c = document.createElement('canvas'), x = c.getContext('2d'), RH = 300; c.width = 2048; c.height = RH * 6; x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#fff'; x.textBaseline = 'alphabetic'; x.font = '800 100px Archivo';
        const cap = x.measureText('H').actualBoundingBoxAscent / 100, fs = RH * 0.545 / cap; x.font = '800 ' + fs + 'px Archivo'; shares = WORDS.map(function (w, i) { const m = x.measureText(w), l = m.actualBoundingBoxLeft + 8; x.fillText(w, l, RH * i + RH * 0.20 + RH * 0.60 * 0.955); return (l + m.actualBoundingBoxRight + 8) / c.width; });
        if (!atlas) atlas = tex(0, gl.LINEAR_MIPMAP_LINEAR); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, atlas); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D); return { RH: RH, w: c.width };
    }
    function prints() {                                        // a walk from where you stand to the furthest word
        const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = MW; c.height = MH; x.fillStyle = '#000'; x.fillRect(0, 0, MW, MH); x.filter = 'blur(1.2px)';
        const pts = [], side = function (q) { const l = q.sx - q.px / 2 / W, r = 1 - q.sx - q.px / 2 / W; return l > r ? l / 2 : 1 - r / 2; };
        world.slice().reverse().forEach(function (q, k) { const x = side(q); if (!k) pts.push([x, 1.22]); pts.push([x, q.y + 0.010], [x, q.y - world.cap / H * 0.9]); }); pts.pop(); pts[pts.length - 1][1] += 0.012;
        const way = pts.map(function (q) { return foot(q[0], q[1]); }), line = [];
        for (let i = 0; i < way.length - 1; i++) { const a = way[Math.max(0, i - 1)], b = way[i], d = way[i + 1], e = way[Math.min(way.length - 1, i + 2)]; for (let k = 0; k < 60; k++) { const t = k / 60, f = function (j) { return 0.5 * (2 * b[j] + (d[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * d[j] - e[j]) * t * t + (3 * b[j] - a[j] - 3 * d[j] + e[j]) * t * t * t); }; line.push([f(0), f(1)]); } }
        let gone = 0, next = 0, foot2 = 1; for (let i = 1; i < line.length; i++) { const a = line[i - 1], b = line[i], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz); gone += l; if (gone < next) continue; next = gone + 0.21; foot2 = -foot2; const ang = Math.atan2(dx, dz), px = b[0] + foot2 * 0.058 * Math.cos(ang), pz = b[1] - foot2 * 0.058 * Math.sin(ang); if (pz < Z0 * 1.02) continue;
            const sx = 0.5 * MW / pz, sz = MH / (pz * LN), ca = Math.cos(ang), sa = Math.sin(ang); x.setTransform(sx * ca, -sz * sa, sx * sa, sz * ca, (0.5 + 0.5 * px / pz) * MW, Math.log(pz / Z0) / LN * MH); x.fillStyle = '#fff'; x.beginPath(); x.ellipse(0, 0.030, 0.033, 0.054, 0, 0, 7); x.fill(); x.beginPath(); x.ellipse(0, -0.052, 0.027, 0.030, 0, 0, 7); x.fill();  }
        x.setTransform(1, 0, 0, 1, 0, 0); if (!walk) walk = tex(2, gl.LINEAR); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, walk); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, c);
    }
    function build() {
        W = home.clientWidth; H = home.clientHeight; if (!W) return; T = KX * H / W; level = pitch = Math.atan((1 - 2 * HORIZON) * T); earth = ray(0.80, 0.314); const a = letters(); word4 = []; word2 = [];
        const wides = shares.map(function (v) { return v * a.w / (a.RH * 0.60 * 0.909); }), cap = Math.min(CAP * H, WIDEST * W / Math.max.apply(null, wides));
        const stand = function (i, y) { const px = cap * wides[i], sx = Math.max(px / 2 + W * 0.062, Math.min(W * 0.938 - px / 2, SIDE[i] * W)) / W, f = foot(sx, y), depth = f[1] * Math.cos(pitch) + EYE * Math.sin(pitch), tall = cap / H * 2 * T * depth * 1.03, h = tall * 0.934; return { sx: sx, y: y, px: px, x: f[0], z: f[1], w: tall * wides[i], tall: tall, top: Math.min(seen(f[0], h, f[1]), seen(f[0], h, f[1] + Math.cos(YAW[i]) * DEEP * tall)) }; };
        const row = function (gap) { let from = FIRST - gap; return WORDS.map(function (_, i) { let y = from + gap + cap / H, q = stand(i, y); for (let k = 0; k < 8; k++) { y += from + gap - q.top; q = stand(i, y); } from = y; return q; }); };
        let lo = 0, hi = 0.14; for (let k = 0; k < 22; k++) { const m = (lo + hi) / 2; if (row(m)[5].y > LAST) hi = m; else lo = m; }
        world = row(lo); world.gap = lo * H; world.cap = cap;
        world.forEach(function (q, i) { const pw = q.px, sx = q.sx; word4.push(q.x, q.z, YAW[i], shares[i]); word2.push(q.w, q.tall);
            const l = links[i].style; l.left = (sx * W - pw / 2 - 8) + 'px'; l.width = (pw + 16) + 'px'; const room = Math.max(44, cap + 14); l.height = room + 'px'; l.top = (q.y * H - cap / 2 - room / 2) + 'px'; });
        prints(); if (!map) { map = tex(1, gl.LINEAR); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, MW, MH, 0, gl.RGBA, gl.HALF_FLOAT, null); map.f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, map.f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, map, 0); if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) console.error('no float map'); }
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, null); gl.bindFramebuffer(gl.FRAMEBUFFER, map.f); gl.viewport(0, 0, MW, MH); gl.useProgram(bake); gl.uniform1i(B.steps, 2); gl.uniform4fv(B.wp, word4); gl.uniform2fv(B.wr, word2); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, map); ready = true;
    }

    // ---------- Drawing ----------

    const NOWHERE = [0, -99, 0, 0.1, 0, -99, 0, 0.1, 0, -99, 0, 0.1, 0, -99, 0, 0.1, 0, -99, 0, 0.1, 0, -99, 0, 0.1], NOTHING = [1e-3, 1e-3, 1e-3, 1e-3, 1e-3, 1e-3, 1e-3, 1e-3, 1e-3, 1e-3, 1e-3, 1e-3];
    function paint(v) {
        if (cv.width !== v.w || cv.height !== v.h) { cv.width = v.w; cv.height = v.h; }
        gl.viewport(0, 0, v.w, v.h);
        gl.useProgram(look);
        gl.uniform1i(U.atlas, 0);
        gl.uniform1i(U.map, 1);
        gl.uniform4fv(U.wp, v.empty ? NOWHERE : word4);
        gl.uniform2fv(U.wr, v.empty ? NOTHING : word2);
        gl.uniform3f(U.eye, v.eye[0], v.eye[1], v.eye[2]);
        gl.uniform2f(U.lens, KX, v.T);
        gl.uniform1f(U.pitch, v.pitch);
        gl.uniform1f(U.sun, sun);
        gl.uniform1f(U.span, v.span);
        gl.uniform1f(U.hush, v.empty ? 0 : 1);
        gl.uniform1f(U.unit, 2 * v.T * v.span / v.h);
        gl.uniform3f(U.earth, v.earth[0], v.earth[1], v.earth[2]);
        // a still picture is the average of six, each moved by a part of a pixel: that keeps every edge smooth
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA);
        for (let k = 0; k < v.n; k++) {
            gl.blendColor(0, 0, 0, 1 / (k + 1));
            gl.uniform1f(U.grain, v.n > 1 ? (k + 0.5) / v.n : 0.5);
            gl.uniform2f(U.nudge, v.n > 1 ? (((k * 0.618034 + 0.1) % 1) - 0.5) * 2 / v.w : 0, v.n > 1 ? ((k + 0.5) / v.n - 0.5) * 2 / v.h : 0);
            gl.drawArrays(gl.TRIANGLES, 0, 3);
        }
        gl.disable(gl.BLEND);
    }

    let fine = 0, speed = 1.25, last = 0, slow = 0;
    function draw(sharp) {
        if (!ready) return;
        // while something moves the picture may be a little coarser, and coarser still on a phone that cannot keep up
        const now = performance.now(), dpr = window.devicePixelRatio || 1;
        if (!sharp) { const gone = now - last; last = now; if (gone < 120) { slow = slow * 0.7 + gone * 0.3; if (slow > 25 && speed > 0.55) { speed *= 0.86; slow = 17; } } }
        const D = sharp ? Math.min(2, dpr) : Math.min(speed, dpr), span = Math.max(1, cv.clientHeight / H);
        // the Earth is far away: it keeps its direction, whichever way you look
        const c = Math.cos(pitch), s = Math.sin(pitch), deep = earth[2] * c - earth[1] * s;
        const ball = deep > 0.05 ? [earth[0] / deep / KX, (earth[1] * c + earth[2] * s) / deep / T, 2 * Math.min(W * 0.046, H * 0.026) / W] : [9, 9, 0.01];
        paint({ w: Math.round(W * D), h: Math.round(H * span * D), T: T, span: span, eye: cam, pitch: pitch, earth: ball, n: sharp ? 6 : 1 });
    }
    function soon() { clearTimeout(fine); fine = setTimeout(function () { draw(true); }, 140); }

    // The land without the names, for the end of every section: the page comes down to the ground again
    const strip = document.querySelector('.ground canvas');
    function ground() {
        if (!ready || !document.body.classList.contains('in-section')) return;
        const h = Math.round(H * 0.30), D = Math.min(2, window.devicePixelRatio || 1), t = KX * h / W;
        paint({ w: Math.round(W * D), h: Math.round(h * D), T: t, span: 1, eye: [0.6, 1.35, 2.2], pitch: Math.atan((1 - 2 * 0.42) * t), earth: [0.56, 1 - 2 * 0.30, 0.085], n: 5, empty: true });
        strip.width = cv.width;
        strip.height = cv.height;
        strip.getContext('2d').drawImage(cv, 0, 0);
    }

    // ---------- The Sun ----------

    let run = 0;                 // a new movement makes an earlier one stop
    function move(ms, step, done) {
        const t0 = performance.now(), me = ++run;
        clearTimeout(fine);
        (function f(t) {
            if (me !== run) return;
            const p = ms ? Math.min(1, Math.max(0, (t - t0) / ms)) : 1;
            step(p);
            draw(false);
            if (p < 1) requestAnimationFrame(f); else if (done) done();
        })(t0);
    }
    function sunTo(v, ms) { const a = sun; move(ms, function (p) { sun = a + (v - a) * (1 - Math.pow(1 - p, 3)); }, soon); }

    let from = null;
    home.addEventListener('pointerdown', function (e) { from = { x: e.clientX, v: sun, on: false, id: e.pointerId }; });
    home.addEventListener('pointermove', function (e) {
        if (!from || !ready || at.k > 0) return;
        const d = e.clientX - from.x;
        if (!from.on && Math.abs(d) > 7) { from.on = true; run++; try { home.setPointerCapture(from.id); } catch (_) {} }
        if (!from.on) return;
        sun = Math.max(-1.25, Math.min(1.25, from.v + d / W * 2.2));
        draw(false);
        soon();
    });
    function up() { if (from && from.on) { home.dataset.drag = '1'; setTimeout(function () { delete home.dataset.drag; }, 60); } from = null; }
    home.addEventListener('pointerup', up);
    home.addEventListener('pointercancel', up);
    home.addEventListener('dragstart', function (e) { e.preventDefault(); });
    // the end of a drag is not a tap on the word under the finger
    home.addEventListener('click', function (e) { if (home.dataset.drag) { e.preventDefault(); e.stopPropagation(); } });

    // ---------- There and back ----------

    const ease = function (p) { p = Math.min(1, Math.max(0, p)); return p * p * p * (p * (6 * p - 15) + 10); };
    // k = 0 is the home page, k = 1 the sky above word i: first the steps, then the look up, and the two overlap
    function pose(i, k) {
        const q = world[i], steps = ease(k / 0.74), sky = ease((k - 0.24) / 0.76), up = Math.atan(T) + 0.44;
        at = { i: i, k: k };
        cam = [q.x * steps, EYE + (q.tall * 0.55 - EYE) * steps, (q.z - q.tall * 2.1) * steps];
        pitch = level * (1 - steps) - up * sky;
    }
    const place = function (id) { return Math.max(0, links.findIndex(function (a) { return a.hash === '#' + id; })); };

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

    let later = 0;
    function away(id) {
        home.classList.add('is-away');
        clearTimeout(later);
        later = setTimeout(ground, 1500);
        if (home.classList.contains('is-skipped') || reduce.matches) { run++; clearTimeout(fine); if (ready) pose(place(id), 1); return 0; }
        words(true, REACH);
        if (!ready) return 350;
        const i = place(id), k0 = at.i === i ? at.k : 0;
        move(FLY * (1 - k0), function (p) { pose(i, k0 + (1 - k0) * p); if (rising) sun += (REST - sun) * 0.12; });
        return REACH * (1 - k0);
    }
    function back(id) {
        clearTimeout(later);
        words(false, RETURN * 0.86);
        home.classList.remove('is-away', 'is-skipped');
        if (!ready) return;
        const i = place(id), k0 = at.k;
        if (reduce.matches) { run++; pose(i, 0); draw(true); return; }
        pose(i, k0);
        draw(false);
        move(RETURN * Math.max(0.4, k0), function (p) { pose(i, k0 * (1 - p)); }, function () { draw(true); });
    }

    // ---------- Start ----------

    function flatten() { flat = true; ready = false; home.classList.add('is-flat'); home.classList.remove('is-drawn'); links.forEach(function (a) { a.removeAttribute('style'); }); }
    let begun = false, rising = false;
    function begin() {
        if (begun || !upright.matches) return;
        begun = true;
        const inside = location.hash.length > 1 && document.getElementById(decodeURIComponent(location.hash.slice(1)));
        if (inside) home.classList.add('is-skipped', 'is-away');
        let seen = reduce.matches;
        try { seen = seen || sessionStorage.getItem('opened') === '1'; } catch (e) {}
        const fonts = document.fonts && document.fonts.load ? document.fonts.load('800 expanded 100px Archivo') : Promise.resolve();
        // a slow network may keep the typeface for a while: the Moon does not wait for it longer than this
        Promise.race([fonts, new Promise(function (done) { setTimeout(done, 3000); })]).catch(function () {}).then(function () {
            let ok = false;
            try { ok = start(); if (ok) build(); } catch (e) { ok = false; }
            if (!ok || !ready) { flatten(); return; }
            home.classList.add('is-drawn');
            if (home.classList.contains('is-away')) { pose(at.i, 1); ground(); return; }
            // the first time, the Sun comes up over the land
            if (seen) { sun = REST; draw(true); } else { sun = -1.25; rising = true; sunTo(REST, 2400); }
            setTimeout(function () { if (!(navigator.connection && navigator.connection.saveData)) ['images/research/seyfert-galaxies.webp', 'images/astronaut-bg.jpg'].forEach(function (u) { new Image().src = u; }); }, 2500);
            fonts.then(function () { if (!home.classList.contains('is-away')) { build(); draw(true); } }, function () {});
        });
    }
    begin();
    upright.addEventListener('change', begin);

    // a phone's own bars come and go, which is no reason to build the land again
    let w0 = window.innerWidth, h0 = window.innerHeight;
    window.addEventListener('resize', function () {
        if (!ready || !upright.matches || (window.innerWidth === w0 && Math.abs(window.innerHeight - h0) < 160)) return;
        w0 = window.innerWidth;
        h0 = window.innerHeight;
        run++;
        build();
        if (at.k > 0) { pose(at.i, 1); ground(); } else { cam = [0, EYE, 0]; draw(true); }
    });
    // phones sometimes take the graphics away from a page in the background, and give it back later
    cv.addEventListener('webglcontextlost', function (e) { e.preventDefault(); run++; clearTimeout(fine); ready = false; });
    cv.addEventListener('webglcontextrestored', function () {
        if (!start()) { flatten(); return; }
        build();
        if (at.k > 0) pose(at.i, 1); else { cam = [0, EYE, 0]; draw(true); }
    });

    return {
        on: function () { return upright.matches; },
        away: away,
        back: back,
        // for trying things out
        sun: function (v) { run++; clearTimeout(fine); sun = v; draw(true); },
        pose: function (i, k) { run++; clearTimeout(fine); pose(i, k); draw(true); },
        world: function () { return world; }
    };
})();
