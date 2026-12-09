// =========================================
// THE SCENE HAS DEPTH
// On wide screens with a mouse, the scene leans gently toward where the cursor is,
// and each layer by its own distance: the astronaut, nearest, already leans and turns
// toward it (astronaut.js); Saturn drifts a few pixels, its middle a little more than
// its rim; the far stars drift least. The pictures move inside their own frames, so no
// edge ever shows. The words and the galaxy menu stay exactly where they are.
// Nothing moves with reduced motion, while paused, while the page opens or while a
// section is open, and touch screens keep the scene still.
// window.sceneDepth (-1 to 1 on each axis) is read by Saturn's drawing in the page.
// =========================================
(function () {

    const look = window.sceneDepth = { x: 0, y: 0 };
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;

    const body = document.body, bg = document.getElementById('bg');
    const wide = window.matchMedia('(min-aspect-ratio: 6/5)');
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    const aim = { x: 0, y: 0 };
    let last = null, running = false;

    const clamp = function (x) { return Math.max(-1, Math.min(1, x)); };
    const on = function () {
        return wide.matches && !reduce.matches && !['is-preload', 'is-opening', 'motion-paused', 'is-article-visible'].some(function (c) { return body.classList.contains(c); });
    };

    function frame(now) {
        const dt = last === null ? 0.016 : Math.min(0.05, (now - last) / 1000);
        last = now;
        const live = on(), gx = live ? aim.x : 0, gy = live ? aim.y : 0, k = 1 - Math.exp(-dt * 2.4);
        look.x += (gx - look.x) * k;
        look.y += (gy - look.y) * k;
        const done = Math.abs(gx - look.x) < 0.002 && Math.abs(gy - look.y) < 0.002;
        if (done) { look.x = gx; look.y = gy; }
        // the far stars, behind everything (at rest the stylesheet places them again)
        if (bg) bg.style.backgroundPosition = look.x || look.y ? (look.x * 2.5).toFixed(2) + 'px ' + (look.y * 1.5).toFixed(2) + 'px, 0 0' : '';
        if (done) { running = false; last = null; } else requestAnimationFrame(frame);
    }

    function wake() {
        if (running) return;
        running = true;
        requestAnimationFrame(frame);
    }

    window.addEventListener('pointermove', function (ev) {
        if (ev.pointerType === 'touch') return;
        aim.x = clamp(ev.clientX / window.innerWidth * 2 - 1);
        aim.y = clamp(ev.clientY / window.innerHeight * 2 - 1);
        wake();
    }, { passive: true });
    document.documentElement.addEventListener('mouseleave', function () { aim.x = aim.y = 0; wake(); });
    // a section opening, the pause button or the end of the opening: ease to rest, or back
    new MutationObserver(wake).observe(body, { attributes: true, attributeFilter: ['class'] });
    reduce.addEventListener('change', wake);
    wide.addEventListener('change', wake);

})();
