// =========================================
// THE VAULT'S BLACK HOLE
// Not a picture or a film: for every point on the screen, light is followed
// along the curved path it really takes around the hole.
// BlackHole.prepare(canvas) makes it ready, BlackHole.show(canvas) starts it; BlackHole.rest() stops it.
// =========================================
window.BlackHole = (function () {

    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    const upright = window.matchMedia('(max-aspect-ratio: 6/5)');
    const CHARCOAL = { sky: [0.0264, 0.0232, 0.0232], warm: [0.5, 0.25, 0.22], hot: [1, 0.93, 0.87] }, MOON = { sky: [0.0264, 0.0232, 0.0232], warm: [0.52, 0.215, 0.26], hot: [1, 0.905, 0.885] };
    const still = function () { return reduce.matches || document.body.classList.contains('motion-paused'); };
    let running = [];            // functions that stop a moving figure

    // Leaving a section: everything that moves stops
    function rest() {
        asked++;
        running.forEach(function (f) { f(); });
        running = [];
    }

    // Where the hole stands, from the middle of the screen: on wide screens to the right of the words, on tall ones above them
    function place(w, h) {
        const room = Math.min(1, Math.max(0, (w / h - 1.2) / 0.75));
        return w > h * 1.15 ? { x: 0.235 - 0.065 * room, y: 0.04, zoom: 0.66 + 0.34 * room } : { x: 0, y: 0.23, zoom: Math.max(0.42, 0.98 * w / h) };
    }

    const HOLE = `
        precision highp float;
        uniform vec2 res, centre;
        uniform float t, zoom;
        uniform vec3 sky, warm, hot;
        float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float noise(vec2 p) {
            vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
            return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
        }
        float clouds(vec2 p, float r, float time) {
            float a = time * 1.5 / (r * sqrt(r)), c = cos(a), s = sin(a);
            p = mat2(c, -s, s, c) * p;
            return 0.55 * noise(p * 1.5) + 0.3 * noise(p * 3.7) + 1.5 * pow(noise(p * 13.0), 5.0);
        }
        // the disc at one point: hotter inside, and brighter where the gas is coming towards us
        vec4 disc(vec3 p, vec3 dir) {
            float r = length(p.xz);
            float there = smoothstep(2.7, 3.4, r) * smoothstep(9.5, 4.5, r);
            if (there <= 0.0) return vec4(0.0);
            float T = 46.0, k = fract(t / T), w = abs(2.0 * k - 1.0);
            float d = mix(clouds(p.xz, r, k * T), clouds(p.xz + 7.0, r, fract(k + 0.5) * T), w);
            float speed = sqrt(0.5 / r), shift = sqrt(1.0 - speed * speed) / (1.0 + speed * dot(normalize(vec3(-p.z, 0.0, p.x)), dir));
            float glow = there * (0.25 + d) * pow(3.6 / r, 1.5) * pow(shift, 2.3);
            vec3 c = mix(warm, hot, clamp(glow * 0.9, 0.0, 1.0));
            return vec4(c * glow / (1.0 + 0.6 * glow) * 1.3, clamp(there * (0.35 + d), 0.0, 1.0));
        }
        void main() {
            vec2 uv = (gl_FragCoord.xy - 0.5 * res) / res.y - centre;
            float q = -0.2; uv = mat2(cos(q), -sin(q), sin(q), cos(q)) * uv / zoom;
            float lift = 0.17;
            vec3 pos = 15.0 * vec3(0.0, sin(lift), -cos(lift)), f = -normalize(pos), right = vec3(1, 0, 0), up = cross(f, right);
            vec3 v = normalize(f * 1.2 + uv.x * right + uv.y * up);
            float h2 = dot(cross(pos, v), cross(pos, v));
            vec3 col = vec3(0.0); float left = 1.0; bool in_ = false;
            for (int i = 0; i < 130; i++) {
                float r = length(pos), dt = clamp(0.11 * r, 0.05, 1.1);
                v += -1.5 * h2 * pos / pow(r, 5.0) * dt;
                vec3 next = pos + v * dt;
                if (pos.y * next.y < 0.0) {
                    vec4 d = disc(mix(pos, next, pos.y / (pos.y - next.y)), normalize(v));
                    col += left * d.rgb; left *= 1.0 - d.a;
                }
                pos = next; r = length(pos);
                if (r < 1.0) { in_ = true; break; }
                if (r > 17.0 || left < 0.02) break;
            }
            if (!in_) {
                // the stars behind, bent around the hole too
                vec3 d = normalize(v); vec2 s = vec2(atan(d.x, d.z), asin(d.y)) * 46.0, id = floor(s);
                float on = step(0.978, hash(id)), size = length(fract(s) - 0.5 - 0.3 * (vec2(hash(id + 3.1), hash(id + 7.7)) - 0.5));
                col += left * (sky + on * smoothstep(0.09, 0.02, size) * vec3(0.75, 0.68, 0.66) * (0.3 + hash(id + 1.3)));
            }
            gl_FragColor = vec4(pow(col, vec3(0.92)), 1.0);
        }`;

    // The hole is made ready beside the page, which stays free meanwhile: sections.js asks for it when someone sets off for the vault
    function prepare(canvas) {
        if (canvas.made) return canvas.made;
        const gl = canvas.getContext('webgl', { antialias: false, depth: false, powerPreference: 'low-power' });
        if (!gl) return canvas.made = Promise.reject();
        const pr = gl.createProgram(), side = gl.getExtension('KHR_parallel_shader_compile');
        const parts = [[gl.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}'], [gl.FRAGMENT_SHADER, HOLE]].map(function (x) {
            const sh = gl.createShader(x[0]);
            gl.shaderSource(sh, x[1]);
            gl.compileShader(sh);
            gl.attachShader(pr, sh);
            return sh;
        });
        gl.linkProgram(pr);
        canvas.made = new Promise(function (done, fail) {
            (function ask() {
                if (side && !gl.getProgramParameter(pr, side.COMPLETION_STATUS_KHR)) { setTimeout(ask, 30); return; }
                if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { console.warn('Black hole:', gl.getShaderInfoLog(parts[1])); fail(); return; }
                gl.useProgram(pr);
                gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
                gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
                const at = gl.getAttribLocation(pr, 'a');
                gl.enableVertexAttribArray(at);
                gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
                canvas.hole = { gl: gl, t: 12 };
                ['res', 'centre', 't', 'zoom', 'sky', 'warm', 'hot'].forEach(function (k) { canvas.hole[k + 'At'] = gl.getUniformLocation(pr, k); });
                done();
            })();
        });
        canvas.made.catch(function () {});
        return canvas.made;
    }

    let asked = 0;
    function show(canvas) {
        const me = ++asked;
        prepare(canvas).then(function () { if (me === asked) run(canvas); }, function () {});
    }
    function run(canvas) {
        const H = canvas.hole, gl = H.gl;
        let stop = false, last = null, drawn = 0, shape = '';
        const draw = function () {
            const w = canvas.clientWidth, h = canvas.clientHeight;
            const scale = Math.min(1, Math.sqrt((window.matchMedia('(pointer: coarse)').matches ? 150000 : 520000) / (w * h)));          // never more pixels than a small laptop, or a phone, can trace smoothly
            shape = w + 'x' + h;
            canvas.width = Math.round(w * scale);
            canvas.height = Math.round(h * scale);
            gl.viewport(0, 0, canvas.width, canvas.height);
            gl.uniform2f(H.resAt, canvas.width, canvas.height);
            const p = place(w, h);
            gl.uniform2f(H.centreAt, p.x * w / h, p.y);
            gl.uniform1f(H.zoomAt, p.zoom);
            gl.uniform1f(H.tAt, H.t);
            const c = upright.matches ? MOON : CHARCOAL;
            gl.uniform3fv(H.skyAt, c.sky);
            gl.uniform3fv(H.warmAt, c.warm);
            gl.uniform3fv(H.hotAt, c.hot);
            gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        };
        const step = function (now) {
            if (stop) return;
            requestAnimationFrame(step);
            // the vault is open: it stands still behind the butterflies, and then it is gone
            if (now - drawn < 32 || canvas.parentNode.classList.contains('is-unlocked')) return;
            drawn = now;
            if (still()) { last = null; if (shape !== canvas.clientWidth + 'x' + canvas.clientHeight) draw(); return; }
            if (last !== null) H.t += Math.min(0.1, (now - last) / 1000);
            last = now;
            draw();
        };
        draw();
        requestAnimationFrame(step);
        running.push(function () { stop = true; });
    }

    return { prepare: prepare, show: show, rest: rest, place: place };
})();
