// =========================================
// BUTTERFLY
// Every light somebody finds, in a poem or in a project, is carried up to the counter by a butterfly. Dust rises from a bottom
// corner of the screen, left or right, and becomes its wings in half a second. One flight, about five seconds, and its canvas is gone again.
// When all of them are found and the vault is opened, they come out together, fly around and settle as the stars of the constellation.
// The wing (images/poems/wing.webp) holds three things: red how light it is, green its shape, blue the grain it forms in.
// =========================================
window.Butterfly = (function () {

    const GATHER = 0.5, LAND = 4.4, END = 6.1;      // seconds: the wings are whole, it reaches the counter, the last dust is gone
    const clamp = function (x, a, b) { return Math.min(b, Math.max(a, x)); };
    const ease = function (a, b, x) { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
    const mix = function (a, b, k) { return a + (b - a) * k; };
    const unit = function (v) { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
    const cross = function (a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; };
    let wing = null, flying = false, away = null, studio = null, ready = false, failed = false;

    // Everything it needs is made as soon as a section with lights is opened, in small steps with pauses between them, so that
    // neither the page nor the flight has to wait for it. Without it the light flies as a plain one
    function prepare() {
        if (wing) return;
        wing = new Image();
        wing.onload = function () {
            const steps = [open, function () { studio.wings = studio.wings(); }, function () { studio.body = studio.body(); }, function () { studio.dust = studio.dust(); }, rehearse];
            setTimeout(function next() {
                try { steps.shift()(); } catch (e) { failed = true; if (window.console) console.warn(e); return; }
                if (steps.length) setTimeout(next, 160); else ready = true;
            }, 400);
        };
        wing.onerror = function () { failed = true; };
        wing.src = '/images/poems/wing.webp';
    }

    const COLOUR = 'vec3 ramp(float t){vec3 c=mix(vec3(.27,.12,.13),vec3(.55,.30,.30),smoothstep(0.,.3,t));c=mix(c,vec3(.83,.60,.56),smoothstep(.28,.56,t));c=mix(c,vec3(.98,.84,.77),smoothstep(.52,.78,t));return mix(c,vec3(1.,.975,.95),smoothstep(.76,1.,t));}';
    // a point of a wing (outwards, along the body) on the screen. The tip follows a moment later than the root, so the wing bends
    const POSE = 'uniform vec2 uRes;uniform vec3 uC,uB,uS,uU;uniform vec2 uTh;' +
        'vec3 at(vec2 q,float side){float h=mix(uTh.x,uTh.y,clamp(q.x*1.1,0.,1.));vec3 p=uB*q.y+(uS*side*cos(h)+uU*sin(h))*q.x;p*=4.2/(4.2-p.z);return vec3(uC.xy+vec2(p.x,-p.y)*uC.z,p.z);}' +
        'vec4 clip(vec2 p){return vec4(p.x/uRes.x*2.-1.,1.-p.y/uRes.y*2.,0.,1.);}';
    const WING_V = 'attribute vec2 aQ;uniform float uSide,uGrow;varying vec2 vT;varying float vL;' + POSE +
        'void main(){vec3 p=at(aQ*uGrow,uSide);float h=mix(uTh.x,uTh.y,aQ.x);vec3 n=normalize(cross(uB,uS*uSide*cos(h)+uU*sin(h)));vL=abs(n.z);vT=vec2((aQ.x+.02)/1.04,(.94-aQ.y)/1.72);gl_Position=clip(p.xy);}';
    const WING_F = 'precision mediump float;uniform sampler2D uT;uniform float uForm,uA,uBlur;varying vec2 vT;varying float vL;' + COLOUR +
        'void main(){if(uBlur>0.){vec4 b=texture2D(uT,vT,uBlur);vec2 k=smoothstep(vec2(.01),vec2(.2,.2),vec2(1.-vT.x,.5-abs(vT.y-.5)));float a=b.g*uA*k.x*k.y*step(.0193,vT.x);gl_FragColor=vec4(vec3(1.,.76,.68)*a,0.);return;}' +
        'vec4 x=texture2D(uT,vT);float f=uForm*1.3-.15,m=smoothstep(x.b-.2,x.b+.14,f),r=m*(1.-smoothstep(x.b+.1,x.b+.5,f));' +
        'float a=x.g*m*uA;float q=exp(-dot(vT-vec2(0.,.5),vT-vec2(0.,.5))*7.);vec3 c=ramp(clamp(x.r*1.02+.04+r*.35+q*.05,0.,1.))*(.70+.32*vL)+vec3(1.,.82,.72)*pow(1.-vL,3.)*.14;gl_FragColor=vec4(c*a*(.84+.08*q),a*.70);}';
    // the body, the feelers and the light around it are worked out, not drawn
    const BODY_V = 'attribute vec2 aQ;uniform vec3 uW;varying vec2 vQ;' + POSE + 'void main(){vQ=aQ;vec3 p=uB*aQ.y+uW*aQ.x;gl_Position=clip(uC.xy+vec2(p.x,-p.y)*uC.z);}';
    const BODY_F = 'precision mediump float;uniform float uA,uGlow;varying vec2 vQ;' + COLOUR +
        'float e(vec2 p,vec2 c,vec2 r){return length((p-c)/r);}' +
        'void main(){vec2 p=vQ;if(uGlow>0.){float d=length(p*vec2(1.,.92))/1.9,g=pow(max(0.,1.-d),2.6)*uGlow;gl_FragColor=vec4(vec3(1.,.78,.70)*g,0.);return;}' +
        'float d=min(min(e(p,vec2(0.,-.19),vec2(.036,.25)),e(p,vec2(0.,.09),vec2(.056,.125))),e(p,vec2(0.,.235),vec2(.034,.036)));float b=1.-smoothstep(.72,1.05,d);' +
        'float s=clamp((p.y-.25)/.36,0.,1.),x=.012+.21*pow(s,1.5),w=.0055+.009*smoothstep(.9,1.,s);float f=(1.-smoothstep(w,w+.009,abs(abs(p.x)-x)))*step(.25,p.y)*(1.-smoothstep(.605,.622,p.y));' +
        'float seg=.5+.5*sin(p.y*95.);vec3 c=ramp(.30+.34*(1.-d)+.10*seg);c=mix(vec3(.86,.60,.58),c,b);float a=max(b,f*.8)*uA;gl_FragColor=vec4(c*a,a*.95);}';
    // The dust: it rises, is part of a wing for a while, is shed on the way, drifts and goes out
    const DUST_V = 'attribute vec4 aFrom,aWay,aShed;attribute vec3 aLook;uniform float uTime,uDpr,uLand;uniform vec2 uTo;varying float vA,vTone,vSoft;' + POSE +
        'void main(){float seed=aWay.w,side=aWay.x,shed=aWay.y,start=aWay.z,age=uTime-shed,e=clamp((uTime-start)/.45,0.,1.);e=e*e*(3.-2.*e);vec2 p;float a,z=aLook.x;' +
        'vec2 w=at(aFrom.zw,side).xy;' +
        'if(age<0.){float s=sin(e*3.1416);p=mix(aFrom.xy,w,e)+vec2(cos(seed*43.+uTime*2.1),sin(seed*57.+uTime*1.7))*s*uC.z*(.22+.3*fract(seed*7.));a=smoothstep(0.,.16,e)*mix(.95,.16+.3*pow(.5+.5*sin(seed*90.+uTime*7.),4.),smoothstep(.72,1.,e))*(1.-smoothstep(uLand-.25,uLand,uTime));}' +
        'else{float k=(1.-exp(-1.5*age))/1.5;p=aShed.xy+aShed.zw*k+vec2(sin(seed*31.+age*1.9)+.6*sin(seed*77.+age*3.3),cos(seed*41.+age*1.6))*uC.z*.085*age+vec2(0.,uC.z*.05*age*age);float l=clamp(age/aLook.z,0.,1.);a=pow(1.-l,1.4)*smoothstep(0.,.05,age);if(aLook.y>0.)z*=1.+1.5*l;else a*=.7+.5*sin(seed*60.+uTime*9.);}' +
        'vA=a*(aLook.y>0.?.062:1.);vSoft=aLook.y;vTone=fract(seed*13.7);gl_Position=clip(p);gl_PointSize=max(1.,z*uDpr);}';
    const DUST_F = 'precision mediump float;varying float vA,vTone,vSoft;' + COLOUR + 'void main(){float d=length(gl_PointCoord-.5)*2.;float g=vSoft>0.?pow(max(0.,1.-d),2.):exp(-d*d*4.5)*(1.-smoothstep(.8,1.,d));gl_FragColor=vec4(ramp(vSoft>0.?.52:.5+.5*vTone)*g*vA,0.);}';

    // the answer is a function: asking for the program too early would make everyone wait until it is translated
    function program(gl, v, f) {
        const p = gl.createProgram();
        [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]].forEach(function (s) { const o = gl.createShader(s[0]); gl.shaderSource(o, s[1]); gl.compileShader(o); gl.attachShader(p, o); });
        gl.linkProgram(p);
        return function () {
            if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('butterfly: ' + gl.getProgramInfoLog(p));
            const u = {}, a = {};
            for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) - 1; i >= 0; i--) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); }
            for (let i = gl.getProgramParameter(p, gl.ACTIVE_ATTRIBUTES) - 1; i >= 0; i--) { const n = gl.getActiveAttrib(p, i).name; a[n] = gl.getAttribLocation(p, n); }
            return { p: p, u: u, a: a };
        };
    }

    // Where a light is carried: from a corner to the counter
    function route(left, to, W, H, small, around, room) {
        const y = H * 0.99, up = function (k) { return mix(y, to[1], k); }, x = function (k) { return W * (left ? k : 1 - k); };
        // a large screen: over the picture and above the words from the left, along the margin from the right. A phone: near the side
        const p = small ? [[x(0.05), up(0.05)], [x(0.17), up(0.17)], [x(0.27), up(0.36)], [x(0.15), up(0.56)], [x(0.25), up(0.76)], [left ? W * 0.46 : W * 0.80, up(0.92)], to]
            // beside short lines: up through the middle of what they leave free
            : room ? [0.05, 0.17, 0.34, 0.52, 0.70, 0.88].map(function (k, i) { return [W - (i ? room(up(k)) : W * 0.035), up(k)]; }).concat([to])
            // low over the ground of the picture and up between it and the words: what stands in the picture stays free
            : around ? [[x(0.03), up(0.05)], [x(0.12), up(0.13)], [x(0.25), up(0.17)], [x(0.36), up(0.31)], [x(0.385), up(0.55)], [x(0.42), up(0.80)], [x(0.60), up(0.95)], to]
            : left ? [[x(0.03), up(0.05)], [x(0.085), up(0.17)], [x(0.25), up(0.34)], [x(0.15), up(0.56)], [x(0.23), up(0.80)], [x(0.55), up(0.95)], to]
            : [[x(0.03), up(0.05)], [x(0.065), up(0.17)], [x(0.035), up(0.36)], [x(0.075), up(0.56)], [x(0.035), up(0.76)], [x(0.07), up(0.93)], to];
        const n = p.length - 1;
        return function (k) {
            k = clamp(k, 0, 1) * n;
            const i = Math.min(n - 1, Math.floor(k)), f = k - i, a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(n, i + 2)];
            return [0, 1].map(function (j) { return 0.5 * (2 * b[j] + (c[j] - a[j]) * f + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * f * f + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * f * f * f); });
        };
    }

    // How a butterfly holds itself at a moment. b knows its way and its size, when it is born and lands, how fast it beats its
    // wings, and when it rests them for a second
    function pose(b, t) {
        const born = b.born, land = b.land, size = b.size, wave = function (s) { return 2 * Math.PI * b.beat * s + b.phase; };
        const along = b.path || function (s) { const k = clamp((s - born - 0.15) / (land - born - 0.15), 0, 1); return b.way(k * k * (3 - 2 * k) * 0.55 + k * 0.45); };
        const p = along(t), q = along(t + 0.05), o = along(t - 0.05), vx = (q[0] - o[0]) / 0.1 / size, vy = -(q[1] - o[1]) / 0.1 / size;
        const glide = ease(b.rest, b.rest + 0.4, t) * (1 - ease(b.rest + 0.8, b.rest + 1.2, t)), power = ease(born + 0.3, born + 0.75, t) * (1 - 0.8 * glide);
        const angle = function (s) { return mix(1.32, 0.30 + 0.06 * glide, ease(born + 0.2, born + 0.75, s)) + power * 0.78 * Math.sin(wave(s)); };
        const head = unit([vx * 0.20, vy * b.dive + 0.9, 0]), B = unit([head[0], head[1], 0.36]);
        const roll = 0.50 * Math.tanh(vx * 0.5) + 0.06 * Math.sin(t * 1.9 + b.phase), V = [0, 0.25, 1], d = V[0] * B[0] + V[1] * B[1] + V[2] * B[2];
        const U0 = unit([V[0] - d * B[0], V[1] - d * B[1], V[2] - d * B[2]]), S0 = cross(B, U0), c = Math.cos(roll), s = Math.sin(roll);
        const S = [0, 1, 2].map(function (i) { return S0[i] * c + U0[i] * s; }), U = [0, 1, 2].map(function (i) { return U0[i] * c - S0[i] * s; });
        const near = mix(0.72, 1.12, ease(born + 0.6, born + 2.1, t)) * mix(1, 0.20, ease(land - 1.7, land, t));
        return { x: p[0], y: p[1] - size * 0.11 * power * Math.sin(wave(t) - 1.2), z: size * near, B: B, S: S, U: U, W: unit(cross(B, [0, 0, 1])), angle: angle,
            form: ease(born, born + GATHER + 0.1, t), show: 1 - ease(land - 0.22, land, t) };
    }
    function place(o, t, q, side) {
        const h = mix(o.angle(t), o.angle(t - 0.07), clamp(q[0] * 1.1, 0, 1)), c = Math.cos(h), s = Math.sin(h);
        const p = [0, 1, 2].map(function (i) { return o.B[i] * q[1] + (o.S[i] * side * c + o.U[i] * s) * q[0]; }), k = 4.2 / (4.2 - p[2]);
        return [o.x + p[0] * k * o.z, o.y - p[1] * k * o.z];
    }

    // The canvas with all that stays the same from flight to flight
    function open() {
        const canvas = document.createElement('canvas'), gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: true, depth: false });
        if (!gl) throw new Error('butterfly: no WebGL here');
        canvas.className = 'butterfly';
        canvas.setAttribute('aria-hidden', 'true');
        canvas.width = canvas.height = 64;
        canvas.addEventListener('webglcontextlost', function () { ready = false; failed = true; });
        gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, wing);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        const buffer = function (list) { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(list), gl.STATIC_DRAW); return { b: b, n: list.length }; };
        // a wing as strips, so that it can bend
        const strip = [], C = 14, quad = function (x, y, X, Y) { return buffer([x, y, X, y, x, Y, X, y, X, Y, x, Y]); };
        for (let i = 0; i < C; i++) { const a = -0.02 + 1.04 * i / C, b = -0.02 + 1.04 * (i + 1) / C; strip.push(a, -0.78, b, -0.78, a, 0.94, b, -0.78, b, 0.94, a, 0.94); }
        // where the wings are, to scatter dust on them
        const c2 = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
        c2.canvas.width = c2.canvas.height = 96;
        c2.drawImage(wing, 0, 0, 96, 96);
        studio = { canvas: canvas, gl: gl, buffer: buffer, sheet: buffer(strip), trunk: quad(-0.3, -0.5, 0.3, 0.68), aura: quad(-2, -2.1, 2, 2.1), pixels: c2.getImageData(0, 0, 96, 96).data,
            wings: program(gl, WING_V, WING_F), body: program(gl, BODY_V, BODY_F), dust: program(gl, DUST_V, DUST_F) };
    }
    // one picture on a canvas nobody sees: the first time is always the slowest
    function rehearse() {
        const el = document.querySelector('.topbar');
        if (el) flight(el, true, 64).draw(1.6);
    }

    function screen() {
        const W = window.innerWidth, H = document.documentElement.clientHeight || window.innerHeight, small = W / H <= 1 || W <= 960;
        return { W: W, H: H, small: small, size: small ? clamp(Math.min(W * 0.125, H * 0.1), 34, 74) : clamp(H * 0.092, 58, 104) };
    }
    // One of them, from a corner to an element
    function flight(target, left, tiny, around, room) {
        const m = screen(), W = m.W, H = m.H, size = m.size, box = target.getBoundingClientRect(), corner = Math.min(W * 0.24, size * 3.2);
        return scene([{ way: route(left, [box.left + box.width / 2, box.top + box.height / 2], W, H, m.small, around, room), size: size, born: 0, land: LAND, beat: 2.6, phase: 0, rest: 2.1, dive: 0.14, moments: 4,
            grains: m.small ? 2000 : 4200, haze: m.small ? 90 : 170, from: function (k) { return [left ? k * corner : W - k * corner, H + size * (0.05 + 0.5 * Math.random())]; } }], tiny);
    }
    // All of them: each one starts where its light is, circles the middle in a room of its own and settles on its star, one after
    // the other
    const FIRST = 4.8, STEP = 0.24;
    function swarm(starts, ends, middle) {
        const m = screen(), W = m.W, H = m.H, R = Math.random, n = starts.length, X = clamp(middle[0], W * 0.44, W * 0.56), Y = clamp(middle[1], H * 0.51, H * 0.54);
        const turned = starts.map(function (a, i) { return [Math.atan2((a[1] - Y) / H, (a[0] - X) / W), i]; }).sort(function (a, b) { return a[0] - b[0]; }), room = [];
        turned.forEach(function (a, k) { room[a[1]] = [turned[0][0] + 2 * Math.PI * k / n, k]; });
        return scene(starts.map(function (a, i) {
            const born = 0.35 * R(), land = FIRST + i * STEP, k = room[i][1], far = k % 2 ? 2 : k % 4 ? 1 : 0, size = m.size * [1.05, 0.8, 0.56][far], out = [0.97, 0.90, 0.56][far], phase = 6.28 * R(), z = ends[i];
            const path = function (s) {
                const w = room[i][0] + 0.78 * (s - 1), q = out + 0.09 * Math.sin(s * 1.1 + phase), go = ease(born + 0.35, born + 1.9, s), home = ease(land - 2.1, land, s);
                return [mix(mix(a[0], X + Math.cos(w) * W * 0.42 * q, go), z[0], home), mix(mix(a[1], Y + (Math.sin(w) + 0.10 * Math.sin(s * 1.7 + phase)) * H * 0.31 * q, go), z[1], home)];
            };
            return { path: path, size: size, born: born, land: land, beat: mix(2.1, 3.0, R()), phase: phase, rest: born + mix(1.7, 2.8, R()), dive: 0.08, moments: m.small ? 2 : 3,
                grains: m.small ? 150 : 300, haze: m.small ? 7 : 12, from: function () { const q = 6.28 * R(), d = size * 0.9 * Math.sqrt(R()); return [a[0] + Math.cos(q) * d, a[1] + Math.sin(q) * d]; } };
        }).sort(function (a, b) { return a.size - b.size; }));
    }

    // Butterflies that can be drawn at any moment
    function scene(flock, tiny) {
        const m = screen(), W = m.W, H = m.H, small = m.small, dpr = tiny ? tiny / W : Math.min(window.devicePixelRatio || 1, small ? 2 : 1.6);
        const canvas = studio.canvas, gl = studio.gl, wings = studio.wings, body = studio.body, dust = studio.dust, sheet = studio.sheet, trunk = studio.trunk, aura = studio.aura, pixels = studio.pixels;
        canvas.width = Math.round(W * dpr);
        canvas.height = Math.round(H * dpr);
        canvas.style.opacity = '';
        const spot = function (edge) {
            for (let n = 0; n < 60; n++) { const x = Math.random(), y = Math.random(), i = 4 * (Math.floor(y * 96) * 96 + Math.floor(x * 96)); if (pixels[i + 1] > 150 && (!edge || x > 0.45 + 0.35 * Math.random())) return [x * 1.04 - 0.02, 0.94 - y * 1.72]; }
            return [0.5, 0.3];
        };
        const grains = [], R = Math.random;
        flock.forEach(function (f) {
            // how it holds itself, looked up a hundred times a second: thousands of grains ask for it
            const held = [], hold = function (t) { const i = Math.round(t * 100); return held[i] || (held[i] = pose(f, i / 100)); }, size = f.size, born = f.born, land = f.land;
            f.at = grains.length / 15;
            for (let i = 0; i < f.grains + f.haze; i++) {
                const haze = i >= f.grains, k = R(), from = f.from(k), q = spot(!haze && R() < 0.75), side = R() < 0.5 ? -1 : 1, seed = R();
                const start = born + 0.1 * k + R() * 0.05, shed = haze ? mix(born + 0.7, land - 0.15, R()) : R() < 0.22 ? land + 1 : mix(born + GATHER - 0.1, land - 0.05, Math.pow(R(), 0.9));
                const o = hold(shed), o2 = hold(shed - 0.03), a = haze ? [o.x, o.y] : place(o, shed, q, side), b = haze ? [o2.x, o2.y] : place(o2, shed - 0.03, q, side), m = haze ? 0.16 : 0.13;
                grains.push(from[0], from[1], q[0], q[1], side, shed, haze ? 99 : start, seed, a[0], a[1], (a[0] - b[0]) / 0.03 * m + (R() - 0.5) * size * 0.22, (a[1] - b[1]) / 0.03 * m + (R() - 0.5) * size * 0.22,
                    haze ? size * mix(0.6, 1.5, R()) : mix(1.5, 3.6, Math.pow(R(), 3)) * (small ? 0.95 : 1.1), haze ? 1 : 0, haze ? mix(1.2, 2.2, R()) : mix(0.8, 2.6, Math.pow(R(), 1.4)));
            }
        });
        const cloud = studio.buffer(grains);

        const set = function (P, o, t) {
            gl.useProgram(P.p);
            gl.uniform2f(P.u.uRes, W, H);
            gl.uniform3f(P.u.uC, o.x, o.y, o.z);
            gl.uniform3fv(P.u.uB, o.B);
            if (P.u.uS) gl.uniform3fv(P.u.uS, o.S);
            if (P.u.uU) gl.uniform3fv(P.u.uU, o.U);
            if (P.u.uTh) gl.uniform2f(P.u.uTh, o.angle(t), o.angle(t - 0.07));
        };
        const use = function (P, name, b, n, stride, off) { gl.bindBuffer(gl.ARRAY_BUFFER, b.b); gl.enableVertexAttribArray(P.a[name]); gl.vertexAttribPointer(P.a[name], n, gl.FLOAT, false, stride || 0, off || 0); };

        gl.viewport(0, 0, canvas.width, canvas.height);
        function draw(t) {
            gl.clearColor(0, 0, 0, 0);
            gl.clear(gl.COLOR_BUFFER_BIT);
            flock.forEach(function (f) { if (t < f.land + END - LAND + 0.7) one(f, t); });
        }
        function one(f, t) {
            const o = pose(f, t);
            if (o.show > 0) {
                set(body, o, t);
                gl.uniform3fv(body.u.uW, o.W);
                gl.uniform1f(body.u.uA, 0);
                gl.uniform1f(body.u.uGlow, 0.12 * o.form * o.show);
                use(body, 'aQ', aura, 2);
                gl.drawArrays(gl.TRIANGLES, 0, 6);
            }
            set(dust, o, t);
            gl.uniform1f(dust.u.uTime, t);
            gl.uniform1f(dust.u.uDpr, dpr);
            gl.uniform1f(dust.u.uLand, f.land);
            [['aFrom', 4, 0], ['aWay', 4, 4], ['aShed', 4, 8], ['aLook', 3, 12]].forEach(function (a) { use(dust, a[0], cloud, a[1], 60, a[2] * 4); });
            gl.drawArrays(gl.POINTS, f.at, f.grains + f.haze);
            if (o.show <= 0 || o.form <= 0) return;
            const far = o.S[2] > 0 ? -1 : 1, side = function (which) {
                set(wings, o, t);
                gl.uniform1f(wings.u.uSide, which);
                gl.uniform1f(wings.u.uForm, o.form);
                use(wings, 'aQ', sheet, 2);
                gl.uniform1f(wings.u.uGrow, 1.07);
                gl.uniform1f(wings.u.uBlur, 4.5);
                gl.uniform1f(wings.u.uA, 0.17 * o.form * o.show);
                gl.drawArrays(gl.TRIANGLES, 0, sheet.n / 2);
                gl.uniform1f(wings.u.uGrow, 1);
                gl.uniform1f(wings.u.uBlur, 0);
                // a wing beats faster than a picture lasts: some moments of it, on top of each other
                for (let i = 1; i <= f.moments; i++) {
                    const s = t - 0.02 * i / f.moments;
                    gl.uniform2f(wings.u.uTh, o.angle(s), o.angle(s - 0.07));
                    gl.uniform1f(wings.u.uA, 0.95 * o.show / i);
                    gl.drawArrays(gl.TRIANGLES, 0, sheet.n / 2);
                }
            };
            side(far);
            set(body, o, t);
            gl.uniform3fv(body.u.uW, o.W);
            gl.uniform1f(body.u.uGlow, 0);
            gl.uniform1f(body.u.uA, ease(0.5, 0.95, o.form) * o.show);
            use(body, 'aQ', trunk, 2);
            gl.drawArrays(gl.TRIANGLES, 0, 6);
            side(-far);
        }
        return { canvas: canvas, draw: draw, end: function () { canvas.remove(); gl.deleteBuffer(cloud.b); } };
    }

    // Shows it for so many seconds. each() is told the time before every picture, done() is called once it is over, also when
    // it was cut short. The answer is false if nothing can fly here
    function play(make, seconds, each, done) {
        if (flying || !ready) return false;
        let f = null;
        try { f = make(); } catch (e) { if (window.console) console.warn(e); }
        if (!f) return false;
        flying = true;
        document.body.appendChild(f.canvas);
        let t = 0, last = null, over = false;
        const W = window.innerWidth, H = window.innerHeight;
        const stop = function () { window.removeEventListener('resize', resized); if (over) return; over = true; flying = false; f.end(); done(); };
        // a phone's address bar comes and goes while somebody scrolls: that is not another window
        const resized = function () { if (window.innerWidth !== W || Math.abs(window.innerHeight - H) > H * 0.2) stop(); };
        window.addEventListener('resize', resized);
        // someone goes on to another page: it fades at once
        away = function () { f.canvas.style.opacity = 0; setTimeout(stop, 450); };
        requestAnimationFrame(function step(now) {
            if (over) return;
            if (last !== null) t += Math.min(0.1, (now - last) / 1000);
            last = now;
            each(t);
            if (t >= seconds) { stop(); return; }
            f.draw(t);
            requestAnimationFrame(step);
        });
        return true;
    }

    // One light to an element, from the corner that is asked for ('around': from the left, past the picture) or else from the left
    // and the right in turn. landed() is called when it arrives. room(y) says how far from the right edge it may fly at a height
    let left = Math.random() < 0.5;
    function fly(target, landed, side, room) {
        let there = false;
        const land = function () { if (!there) { there = true; landed(); } }, from = side ? side !== 'right' : left;
        if (!play(function () { return flight(target, from, 0, side === 'around', room); }, END, function (t) { if (t >= LAND) land(); }, land)) return false;
        if (!side) left = !left;
        return true;
    }
    // All of them, from their places to their stars. each() is told how many have landed
    function dance(starts, ends, middle, each, done) {
        return play(function () { return swarm(starts, ends, middle); }, FIRST + (starts.length - 1) * STEP + END - LAND, function (t) { each((t - FIRST) / STEP); }, done);
    }

    function leave() { const go = away; away = null; if (flying && go) go(); }

    return { prepare: prepare, size: function () { return screen().size; }, fly: fly, dance: dance, leave: leave, flight: flight, swarm: swarm, ready: function () { return ready; },
        // still on its way with another light, or not made yet: it can fly in a moment
        soon: function () { return flying || (!!wing && !ready && !failed); } };
})();
