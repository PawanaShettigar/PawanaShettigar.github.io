// =========================================
// THE ASTRONAUT LOOKS AT YOU
// On the home page (and in Intro) the helmet turns towards the cursor and the body
// leans after it. The film is redrawn with the round helmet rotated in its own outline.
// HELMET says where the helmet is in the film: one place for every sixth of a second.
// Without a mouse, with reduced motion or while paused, the film simply plays.
// =========================================
(function () {

    const box = document.getElementById('bg-video'), video = document.getElementById('bg-film');
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    const wide = window.matchMedia('(min-aspect-ratio: 6/5)');
    if (!box || !video || !window.matchMedia('(hover: hover)').matches) return;

    const HELMET = [[972.1,103.0],[972.7,102.7],[973.5,102.3],[974.5,101.9],[975.8,101.4],[976.8,100.9],[977.8,100.4],[978.8,99.9],[979.5,99.4],[980.4,99.1],[980.9,98.8],[981.3,98.6],[981.2,98.5],[981.1,98.7],[980.4,98.9],[979.8,99.3],[978.8,99.8],[977.6,100.5],[976.2,101.0],[974.9,101.7],[973.4,102.3],[971.9,103.0],[970.3,103.6],[968.6,104.4],[966.9,105.2],[965.7,105.7],[964.7,106.3],[964.0,106.7],[963.5,106.8],[963.6,106.8],[964.2,106.5],[965.0,106.2],[965.7,105.7],[966.7,105.4],[967.5,104.9],[968.5,104.6],[969.3,104.2],[970.1,103.8],[970.7,103.5],[971.2,103.4],[971.2,103.2],[971.2,103.2],[971.2,103.2],[971.2,103.2],[971.6,103.2]];
    const FRAG = `
        precision highp float;
        uniform sampler2D film;
        uniform vec2 size, helmet;
        uniform float nod, yaw;
        const float R = 58.0;
        void main() {
            vec2 p = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y) / size * vec2(1280.0, 720.0);
            // the whole head moves a little, and the neck holds it
            vec2 d = (p - helmet) / R;
            // the arm that crosses in front of the visor's lower edge is not part of the head: it stays where it is
            float arm = 1.0 - smoothstep(0.4, 0.62, d.y);
            float f = (1.0 - smoothstep(0.95, 1.8, length(d))) * (1.0 - smoothstep(0.2, 0.9, dot(d, vec2(0.72, 0.69)))) * arm;
            p += vec2(-yaw * 14.0, nod * 10.0) * f;
            d = (p - helmet) / R;
            float r = length(d);
            if (r < 1.12) {
                float collar = (1.0 - smoothstep(0.22, 0.62, dot(d, vec2(0.72, 0.69)))) * arm;
                // up and down: the helmet turns in its own outline
                float a = nod * collar * (1.0 - smoothstep(0.97, 1.12, r)), c = cos(a), s = sin(a);
                vec2 u = vec2(c * d.x + s * d.y, c * d.y - s * d.x);
                // sideways: the visor slides around the ball
                float b = yaw * collar * (1.0 - smoothstep(0.55, 0.97, r));
                u.x = u.x * cos(b) - sqrt(max(0.0, 1.0 - r * r)) * sin(b);
                p = helmet + u * R;
            }
            gl_FragColor = vec4(texture2D(film, p / vec2(1280.0, 720.0)).rgb, 1.0);
        }`;

    let gl = null, canvas = null, at = {}, running = false, shown = -1, last = null, quiet = 0;
    const hand = { x: 0, y: 0, on: false }, look = { nod: 0, yaw: 0, x: 0, y: 0, turn: 0 };
    const clamp = function (x, a, b) { return Math.min(b, Math.max(a, x)); };

    function setUp() {
        canvas = document.createElement('canvas');
        canvas.setAttribute('aria-hidden', 'true');
        gl = canvas.getContext('webgl', { antialias: false, depth: false, alpha: false, powerPreference: 'low-power' });
        if (!gl) return false;
        const pr = gl.createProgram();
        [[gl.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}'], [gl.FRAGMENT_SHADER, FRAG]].forEach(function (x) {
            const sh = gl.createShader(x[0]);
            gl.shaderSource(sh, x[1]);
            gl.compileShader(sh);
            if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) console.warn('Astronaut:', gl.getShaderInfoLog(sh));
            gl.attachShader(pr, sh);
        });
        gl.bindAttribLocation(pr, 0, 'a');
        gl.linkProgram(pr);
        if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { gl = null; return false; }
        gl.useProgram(pr);
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
        gl.enableVertexAttribArray(0);
        gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
        gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
        [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]].forEach(function (p) { gl.texParameteri(gl.TEXTURE_2D, p[0], p[1]); });
        ['size', 'helmet', 'nod', 'yaw'].forEach(function (n) { at[n] = gl.getUniformLocation(pr, n); });
        canvas.addEventListener('webglcontextlost', function () { canvas.remove(); gl = null; });
        box.appendChild(canvas);
        return true;
    }

    // where the helmet is at this moment of the film
    function helmet() {
        const t = video.currentTime * 6, n = HELMET.length, i = Math.floor(t) % n, f = t - Math.floor(t), a = HELMET[i], b = HELMET[(i + 1) % n];
        return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
    }
    const visible = function () {
        const b = document.body;
        return wide.matches && !reduce.matches && !b.classList.contains('motion-paused') && (!b.classList.contains('is-article-visible') || b.dataset.section === 'intro');
    };

    function rest(hide) {
        running = false;
        last = null;
        if (hide) { canvas.style.display = 'none'; box.style.removeProperty('--lean'); }
    }
    function frame(now) {
        // behind an open section or while paused it keeps its last look; on a narrow window the film takes over
        if (!gl || !visible()) { rest(!wide.matches); return; }
        const dt = last === null ? 0.016 : Math.min(0.05, (now - last) / 1000);
        last = now;
        if (video.readyState < 2) { requestAnimationFrame(frame); return; }

        const r = box.getBoundingClientRect(), h = helmet(), x = r.left + h[0] / 1280 * r.width, y = r.top + h[1] / 720 * r.height;
        let nod = 0, yaw = 0, lx = 0, ly = 0;
        if (hand.on) {
            const dx = x - hand.x, dy = y - hand.y;                          // how far the cursor is to the left, and above
            // it looks left and a little down by nature; from there up or down to the cursor. It only looks up a
            // little: further back, the arm in front of the visor would turn with the helmet and look broken.
            // A cursor behind him (to the right) is mostly let go: he cannot turn round that far.
            const behind = clamp(-dx / 300, 0, 1);
            nod = clamp(Math.atan2(dy, Math.abs(dx) + 90) * 0.75 + 0.2, -0.34, 0.27) * (1 - 0.55 * behind);
            yaw = clamp((170 - dx) / 900, -0.12, 0.16) * (1 - 0.75 * behind);
            lx = clamp(0.5 - dx / r.width, 0, 1);
            ly = clamp(-dy / r.height, -0.5, 0.8);
        }
        const k = 1 - Math.exp(-dt * 5), slow = 1 - Math.exp(-dt * 1.6);
        look.nod += (nod - look.nod) * k;
        look.yaw += (yaw - look.yaw) * k;
        look.x += (lx - look.x) * slow;
        look.y += (ly - look.y) * slow;

        // a few pixels, and never to the left: the menu keeps its distance from the suit, and the film reaches the edge of the screen
        box.style.setProperty('--lean', 'translate(' + (look.x * 9 + Math.abs(look.y) * 5).toFixed(2) + 'px,' + (look.y * 15).toFixed(2) + 'px) rotate(' + (-look.y * 1.1).toFixed(3) + 'deg)');

        const W = Math.min(1280, Math.round(r.width * Math.min(2, window.devicePixelRatio || 1))), H = Math.round(W * 9 / 16);
        if (canvas.width !== W) { canvas.width = W; canvas.height = H; gl.viewport(0, 0, W, H); shown = -1; }
        if (video.currentTime !== shown) {
            shown = video.currentTime;
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, video);
        }
        gl.uniform2f(at.size, W, H);
        gl.uniform2f(at.helmet, h[0], h[1]);
        gl.uniform1f(at.nod, look.nod);
        gl.uniform1f(at.yaw, look.yaw);
        // only the astronaut's half is ever seen
        gl.enable(gl.SCISSOR_TEST);
        gl.scissor(Math.floor(W * 0.48), 0, Math.ceil(W * 0.52), H);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        canvas.style.display = '';

        // some time after the cursor has left, the film itself takes over again
        quiet = hand.on ? 0 : quiet + dt;
        if (quiet > 5) rest(true); else requestAnimationFrame(frame);
    }

    function wake() {
        if (running || !visible() || (!gl && !setUp())) return;
        running = true;
        requestAnimationFrame(frame);
    }
    const again = function () { if (canvas && canvas.style.display !== 'none') wake(); };
    new MutationObserver(again).observe(document.body, { attributes: true, attributeFilter: ['class', 'data-section'] });
    video.addEventListener('play', again);
    window.addEventListener('pointermove', function (ev) {
        if (ev.pointerType === 'touch') return;
        hand.x = ev.clientX;
        hand.y = ev.clientY;
        hand.on = true;
        wake();
    }, { passive: true });
    document.documentElement.addEventListener('mouseleave', function () { hand.on = false; });
})();
