// =========================================
// EXPLORE
// Poems are six windows that make room for the one you choose, Research is one long read whose
// photograph changes with the words, and every poem and project you visit is a light for the Vault.
// sections.js opens and closes the sections and calls Explore.enter and leave.
// =========================================
window.Explore = (function () {

    const body = document.body;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    const small = window.matchMedia('(max-width: 60rem), (max-aspect-ratio: 1/1)');
    const $ = function (s, r) { return (r || document).querySelector(s); };
    const $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
    const still = function () { return reduce.matches || body.classList.contains('motion-paused'); };
    const clamp = function (x, a, b) { return Math.min(b, Math.max(a, x)); };
    const smooth = function (x) { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };

    // Where the hand is. Until it has moved, nothing is pointed at.
    const hand = { x: window.innerWidth / 2, y: window.innerHeight / 2, on: false, finger: false };
    const feel = function (ev) { hand.x = ev.clientX; hand.y = ev.clientY; hand.on = true; hand.finger = ev.pointerType === 'touch'; };
    window.addEventListener('pointermove', feel, { passive: true });
    window.addEventListener('pointerdown', feel, { passive: true });
    document.documentElement.addEventListener('mouseleave', function () { hand.on = false; });

    // One loop, for whatever is on the screen
    let step = null, last = null, running = false;
    function run(f) {
        step = f;
        last = null;
        if (!running && f) { running = true; requestAnimationFrame(frame); }
    }
    function frame(now) {
        if (!step) { running = false; return; }
        requestAnimationFrame(frame);
        const dt = last === null ? 0.016 : Math.min(0.05, (now - last) / 1000);
        last = now;
        step(dt, now / 1000);
    }

    // ---------- The lights ----------

    const ALL = $$('.story, .poem').map(function (el) { return el.id; });
    const counter = $('.lights');
    const label = function (id) { const el = document.getElementById(id); return el.dataset.name || $('h3', el).textContent.trim(); };
    let found = [];
    try { found = (JSON.parse(localStorage.getItem('lights')) || []).map(function (id) { return window.OldLinks[id] || id; }).filter(function (id) { return ALL.indexOf(id) >= 0; }); } catch (e) {}
    let waiting = null;

    let landed = found.length, pending = null;      // how many have arrived at the counter, and one that waits to leave
    function count() {
        counter.hidden = !found.length;
        counter.innerHTML = '<i></i>' + landed + ' of ' + ALL.length;
        counter.setAttribute('aria-label', landed + ' of ' + ALL.length + ' lights found. Go to the vault');
    }
    count();

    // A new light flies to the counter, carried by a butterfly from a bottom corner of the screen (butterfly.js). One flies for
    // each poem and each project in a visit, also when its light was found before
    // (an older page kept by a browser does not have that file: then the light flies as a plain one)
    // Beside short lines there is room for it on the right as well. The page looks for itself, so a new poem or project needs
    // nothing: the answer says, for a height on the screen, how far from the right edge the middle of the free space is
    function beside(words) {
        if (small.matches || !words || !butterfly.size) return null;
        const W = document.documentElement.clientWidth, H = window.innerHeight, size = butterfly.size(), wings = size * 2.1, lines = [], text = document.createTreeWalker(words, NodeFilter.SHOW_TEXT);
        while (text.nextNode()) {
            if (!text.currentNode.data.trim()) continue;
            const r = document.createRange();
            r.selectNodeContents(text.currentNode);
            // what is about to leave at the top does not matter
            [].forEach.call(r.getClientRects(), function (q) { if (q.width && q.bottom > H * 0.2 && q.top < H * 1.15) lines.push([q.top, q.bottom, W - q.right]); });
        }
        const tight = lines.filter(function (l) { return l[2] < wings; });
        if (!lines.length || tight.length > lines.length * 0.15 || tight.some(function (l) { return l[2] < wings * 0.55; })) return null;
        return function (y) {
            const free = Math.min.apply(null, lines.filter(function (l) { return l[1] > y - size && l[0] < y + size; }).map(function (l) { return l[2]; }).concat(W * 0.3));
            return Math.max(size * 0.72, free * 0.48);
        };
    }
    let barStays = 0;
    const flown = [], butterfly = window.Butterfly || { prepare: function () {}, leave: function () {}, soon: function () { return false; }, fly: function () { return false; }, dance: function () { return false; } };
    function light(id, from) {
        const known = found.indexOf(id) >= 0, flies = flown.indexOf(id) < 0 && !still();
        if (known && !flies) return;
        if (flies) flown.push(id);
        // it is theirs from now on, however far its butterfly comes
        if (!known) {
            found.push(id);
            try { localStorage.setItem('lights', JSON.stringify(found)); } catch (e) {}
            if (found.length === 1) count();
        }
        const number = found.length;
        // the bar comes back and stays until the light is in, however much somebody scrolls meanwhile
        barStays = Infinity;
        body.classList.remove('is-reading');
        const land = function () {
            barStays = performance.now() + 2200;
            if (known) return;
            landed = Math.min(found.length, Math.max(landed, number));
            count();
            counter.classList.remove('is-new');
            void counter.offsetWidth;
            counter.classList.add('is-new');
        };
        if (!flies) { plain(from, land); return; }
        (function go(tries) {
            // the one before is still on its way, or the first one is not made yet: a moment
            if (butterfly.soon() && tries < 25) { butterfly.leave(); clearTimeout(pending); pending = setTimeout(go, 200, tries + 1); return; }
            // beside words it rises from the left, over the picture, and goes around the supernova, which has nothing in front of it;
            // from the right where the lines of a poem or a project leave it enough room. On a phone the poems send it from both sides in turn
            const star = id === 'supernova-kenopsia', words = document.getElementById(id), room = beside(from === stage ? words.parentNode : words);      // the next project may be in sight too
            const side = small.matches ? (from === stage ? 'left' : star ? 'right' : undefined) : room ? 'right' : star ? 'around' : 'left';
            if (butterfly.fly($('i', counter), land, side, room)) return;
            if (known) land(); else plain(from, land);
        })(0);
    }
    // somebody goes somewhere else: what is on its way has arrived
    function arrive() { clearTimeout(pending); barStays = 0; butterfly.leave(); landed = found.length; count(); }
    // without a butterfly: a small light, from the middle of the picture
    function plain(from, land) {
        const to = $('i', counter).getBoundingClientRect(), a = from.getBoundingClientRect(), s = document.createElement('span');
        if (reduce.matches || !s.animate || !to.width) { land(); return; }
        s.className = 'flying-light';
        body.appendChild(s);
        const at = function (x, y, k) { return 'translate(' + x + 'px,' + y + 'px) scale(' + k + ')'; };
        const x = a.left + a.width * 0.5, y = a.top + a.height * 0.45, X = to.left + to.width / 2, Y = to.top + to.height / 2;
        s.animate([
            { transform: at(x, y, 0), opacity: 0 },
            { transform: at(x, y, 1.6), opacity: 1, offset: 0.25, easing: 'cubic-bezier(0.5, 0, 0.3, 1)' },
            { transform: at(x * 0.35 + X * 0.65, Math.min(y, Y) + 30, 1.1), opacity: 1, offset: 0.72, easing: 'cubic-bezier(0.3, 0, 0.2, 1)' },
            { transform: at(X, Y, 0.5), opacity: 1 }
        ], { duration: 1900, fill: 'both' }).onfinish = function () { s.remove(); land(); };
    }
    // ---------- Poems ----------

    const poems = $('.poems'), wall = $('.windows'), windows = $$('.window');
    const POEMS = windows.map(function (w) { return w.getAttribute('href').slice(1); });
    const film = function (i) { return $('video', windows[i]); };
    let playing = -1, pointed = -1, reading = null;

    // What the camera looks at while a stanza is being read: across, down, how close
    const SHOTS = {
        // the cage, the bluest flames, the frozen prize, the biometric lock
        'thought-i-finally-seized-the-edge': [[0.5, 0.5, 1], [0.5, 0.82, 1.3], [0.58, 0.42, 1.35], [0.47, 0.56, 1.45]],
        // the core, the galaxy, the ellipse, moving away, the telescope
        'the-whispers-of-the-galaxies': [[0.4, 0.36, 1.45], [0.46, 0.5, 1], [0.36, 0.4, 1.25], [0.55, 0.5, 1.1], [0.5, 0.66, 1.4]],
        // the wall, your window, meteors, the ninety fives, so afar, wax tears, the light, the last flicker
        'couldve-been-the-jupiter-to-my-earth': [[0.5, 0.5, 1], [0.46, 0.66, 1.3], [0.47, 0.4, 1.3], [0.58, 0.38, 1.35], [0.5, 0.5, 1.05], [0.46, 0.74, 1.45], [0.55, 0.45, 1.2], [0.46, 0.72, 1.45]],
        // your gravity, the question, the dust storms, how I grew, the crater, the other question, the bolter
        'critical-to-escape': [[0.5, 0.7, 1.2], [0.5, 0.5, 1], [0.36, 0.45, 1.25], [0.52, 0.5, 1.1], [0.52, 0.64, 1.35], [0.5, 0.5, 1.05], [0.54, 0.34, 1.25]],
        // two stars; the one in flames; crunching; forsaken; drift away; flare; too many of 'em; eject; gone; the moon and back; drifted; the runaway star
        'the-star-that-got-a-way': [[0.42, 0.5, 1], [0.3, 0.6, 1.3], [0.3, 0.6, 1.4], [0.5, 0.48, 1.3], [0.5, 0.5, 1.05], [0.4, 0.55, 1.2], [0.3, 0.6, 1.2], [0.5, 0.46, 1.35], [0.68, 0.38, 1.3], [0.5, 0.5, 1.05], [0.68, 0.36, 1.35], [0.7, 0.34, 1.5]],
        // everyone, past the lens, not for your eyes, one after another, the last one to explode, another cloud, the telescope that waits, the lighthouse
        'supernova-kenopsia': [[0.59, 0.5, 1], [0.5, 0.4, 1.05], [0.52, 0.34, 1.3], [0.5, 0.34, 1.15], [0.52, 0.34, 1.45], [0.44, 0.42, 1.2], [0.64, 0.58, 1.1], [0.59, 0.5, 1]]
    };

    // the poems' pictures wait until the home page has opened, so they never slow it down
    function posters() {
        $$('video[data-poster]').forEach(function (v) { v.poster = v.dataset.poster; v.removeAttribute('data-poster'); });
    }
    window.addEventListener('load', function () { setTimeout(posters, 2500); });

    function load(i) {
        const v = film(i);
        if (v.dataset.src) { v.src = v.dataset.src; v.removeAttribute('data-src'); v.preload = 'auto'; }
        return v;
    }
    // A film without "loop" (the supernova) tells its story once and then rests on its last picture, which is also its first.
    // It is told again only when its poem is opened, or when someone comes back to the poems
    function rewind(v) { if (!v.loop && v.currentTime > v.duration * 0.6) v.currentTime = 0; }
    // one film runs at a time
    function play(i, again) {
        if (still()) i = -1;
        if (i === playing && !again) return;
        if (playing >= 0 && playing !== i) film(playing).pause();
        playing = i;
        if (i < 0) return;
        const v = load(i);
        if (again) rewind(v); else if (v.ended) return;
        const p = v.play();
        if (p && p.catch) p.catch(function () { if (playing === i) playing = -1; });
    }

    // The six stand equal, every name readable, and the newest film plays. One of them opens only for a hand that has really
    // moved: an arrow that merely lies there when the page opens chooses nothing, and one that sweeps across opens nothing on its way.
    const ROOM = 1, SPRING = 8;
    const wide = windows.map(function () { return 1; }), speed = windows.map(function () { return 0; });
    const calm = { asleep: true, until: 0, x: 0, y: 0 };
    let chosen = -1, over = -1, since = 0, alive = 0;
    function rest(ms) { calm.asleep = true; calm.until = performance.now() + ms; chosen = over = -1; }
    document.addEventListener('keydown', function (ev) { if (ev.key === 'Tab') rest(0); });

    function wallStep(dt, now) {
        // on a phone the list simply scrolls, and the film nearest the middle of the screen plays
        if (small.matches) {
            let near = 0, d = Infinity;
            windows.forEach(function (w, i) { const b = w.getBoundingClientRect(), m = Math.abs((b.top + b.bottom) / 2 - window.innerHeight * 0.52); if (m < d) { d = m; near = i; } });
            if (near !== pointed) { pointed = near; windows.forEach(function (w, i) { w.classList.toggle('is-near', i === near); w.style.setProperty('--g', i === near ? 1 : 0); }); }
            play(near);
            return;
        }
        const ms = performance.now();
        if (calm.asleep) {
            if (ms < calm.until || !calm.x) { calm.x = hand.x; calm.y = hand.y; }
            else if (Math.hypot(hand.x - calm.x, hand.y - calm.y) > 28) calm.asleep = false;
        }
        const top = wall.getBoundingClientRect().top;
        const at = calm.asleep || !hand.on || hand.finger || hand.y < top ? -1 : windows.findIndex(function (w) { const b = w.getBoundingClientRect(); return hand.x >= b.left && hand.x < b.right; });
        if (at !== over) { over = at; since = ms; }
        if (ms - since > (over < 0 ? 180 : 70)) chosen = over;
        const focus = calm.asleep ? windows.findIndex(function (w) { return w === document.activeElement && w.matches(':focus-visible'); }) : -1;
        const best = focus >= 0 ? focus : chosen;
        let most = 0;
        windows.forEach(function (w, i) {
            // a spring without a bounce: it sets off gently, and can change its mind on the way
            const to = i === best ? 1 + ROOM : 1, d = wide[i] - to, k = (speed[i] + SPRING * d) * dt, e = Math.exp(-SPRING * dt);
            if (reduce.matches || (Math.abs(d) < 0.0008 && Math.abs(speed[i]) < 0.004)) { wide[i] = to; speed[i] = 0; }
            else { wide[i] = to + (d + k) * e; speed[i] = (speed[i] - SPRING * k) * e; }
            most = Math.max(most, clamp((wide[i] - 1) / ROOM, 0, 1));
        });
        windows.forEach(function (w, i) {
            const grow = wide[i].toFixed(4);
            if (w.style.flexGrow !== String(+grow)) w.style.flexGrow = grow;
            w.style.setProperty('--g', clamp((wide[i] - 1) / ROOM, 0, 1).toFixed(3));
        });
        wall.style.setProperty('--away', most.toFixed(3));
        if (best >= 0) alive = best;
        play(alive);
    }

    // How much of the film its frame shows
    function room(v) { return wall.offsetWidth / v.offsetWidth; }

    // From the list into a poem and back. The page changes at once, and the picture then glides from where it was to where it
    // is now. Only its place, its size, its light and the covers at its edges move, so nothing is laid out or drawn on the way
    const GLIDE = { duration: 880, easing: 'cubic-bezier(0.42, 0, 0.12, 1)', fill: 'both' };
    let seen = null, flight = null, listed = null;
    function flies() { return !reduce.matches && !!wall.animate && poems.classList.contains('is-open'); }
    // the picture of a window as it stands on the screen: the middle and the size of its frame, and of the film in it
    function look(w) {
        const b = w.getBoundingClientRect(), f = $('.film', w), r = f.getBoundingClientRect(), v = $('video', w);
        return { el: w, x: b.left + b.width / 2, y: b.top + b.height / 2, w: b.width, h: b.height, fx: r.left + r.width / 2, fy: r.top + r.height / 2, fh: r.height, vh: v.offsetHeight, light: getComputedStyle(f).opacity * getComputedStyle(wall).opacity, shot: getComputedStyle(v).transform, dusk: getComputedStyle(w, '::after').backgroundImage };
    }
    // one of the list was chosen: the others and all names go out, and it plays
    function choose(i) {
        poems.classList.add('is-choosing');
        windows[i].classList.add('is-chosen');
        run(null);
        play(i);
    }
    // just before the page changes
    function before() {
        const on = poems.classList.contains('is-poem'), w = !flies() || poems.classList.contains('is-turning') ? null : on ? reading && windows[reading.i] : $('.window.is-chosen');
        seen = w ? look(w) : null;
        if (seen && !on) listed = { el: w, y: window.scrollY };
    }
    function settleDown() {
        if (!flight) return;
        const f = flight;
        flight = null;
        f.all.forEach(function (a) { a.onfinish = null; a.cancel(); });
        f.veils.forEach(function (v) { v.remove(); });
        f.el.classList.remove('is-flying');
        poems.classList.remove('is-gliding', 'is-returning');
    }
    function glide(a, opening) {
        const w = a.el, f = $('.film', w), video = $('video', w), all = [], veils = [];
        w.classList.add('is-flying');
        poems.classList.add('is-gliding');
        if (!opening) poems.classList.add('is-returning');
        const b = look(w), s = Math.max(a.w / b.w, a.h / b.h), slot = opening ? a : b, q = opening ? s : 1, W = b.w / 2, H = b.h / 2, px = function (n) { return n.toFixed(2) + 'px'; };
        const move = function (el, from, to, how) { all.push(el.animate([from, to], how || GLIDE)); };
        move(w, { transform: 'translate(' + px(a.x - b.x) + ',' + px(a.y - b.y) + ') scale(' + s + ')' }, { transform: 'translate(0px,0px) scale(1)' });
        const film = function (x, y, k) { return 'translate(-50%,-50%) translate(' + px(x) + ',' + px(y) + ') scale(' + k + ')'; };
        move(f, { transform: film((a.fx - a.x) / s - (b.fx - b.x), (a.fy - a.y) / s - (b.fy - b.y), a.fh / s / b.fh), opacity: a.light }, { transform: film(0, 0, 1), opacity: opening || small.matches ? 1 : 0.92 });
        // coming back, the camera returns to the whole picture as well
        if (!opening && a.shot !== 'none') {
            const m = new DOMMatrix(a.shot), k = b.vh / a.vh;
            move(video, { transform: 'translate(' + px(m.e * k) + ',' + px(m.f * k) + ') scale(' + m.a + ')' }, { transform: 'translate(0px,0px) scale(1)' });
        }
        // the covers keep the edges soft all the way: in the list they lie where the picture ends there, then they go with the edges
        // of the frame, and they fade only where the frame has all but reached the edges of the screen.
        // end: where the picture is clear, from the edge of its frame inwards. soft: how far it takes to get dark from there
        const veil = function (side, end, soft) {
            if (end <= 0.5) return;
            const v = document.createElement('i'), flat = side === 'left' || side === 'right', long = Math.max(flat ? b.w : b.h, end) * 1.5, off = Math.max(0, end - soft), away = 'translate' + (flat ? 'X' : 'Y') + '(' + px(side === 'left' || side === 'top' ? -off : off) + ')', here = 'translate' + (flat ? 'X' : 'Y') + '(0px)';
            v.className = 'veil is-' + side;
            v.style.cssText = (flat ? 'top:0;bottom:0;width:' : 'left:0;right:0;height:') + px(long) + ';' + side + ':' + px(end - long) + ';--soft:' + px(soft);
            w.appendChild(v);
            veils.push(v);
            move(v, { transform: opening ? here : away }, { transform: opening ? away : here });
            move(v, { opacity: opening ? 1 : 0 }, { opacity: opening ? 0 : 1 }, opening ? { delay: 640, duration: 360, easing: 'ease-in-out', fill: 'both' } : { duration: 150, easing: 'linear', fill: 'both' });
        };
        const w2 = slot.w / 2 / q, h2 = slot.h / 2 / q, rem = parseFloat(getComputedStyle(document.documentElement).fontSize) / q;
        if (small.matches) {
            veil('top', H - h2 * 0.4, h2 * 0.6);
            veil('bottom', H - h2 * 0.28, h2 * 0.7);
        } else {
            const edge = Math.min(2.6 * rem, w2 * 0.84);
            veil('left', W - w2 + edge, edge);
            veil('right', W - w2 + edge, edge);
            veil('top', H - h2 + 7 * rem, 7 * rem);
        }
        if (!opening && a.dusk !== 'none') {
            const v = document.createElement('i');
            v.className = 'veil';
            v.style.cssText = 'left:' + px(W - a.w / 2 / s) + ';top:' + px(H - a.h / 2 / s) + ';width:' + px(a.w / s + 1) + ';height:' + px(a.h / s) + ';background:' + a.dusk;
            w.appendChild(v);
            veils.push(v);
            move(v, { opacity: 1 }, { opacity: 0 });
        }
        flight = { el: w, all: all, veils: veils };
        // the covers go last
        all.reduce(function (x, y) { return y.effect.getComputedTiming().endTime > x.effect.getComputedTiming().endTime ? y : x; }).onfinish = settleDown;
    }

    // The light belongs to the place on the screen, not to a clock: whatever stands in the middle is bright, and it dims
    // only as far as it has been scrolled away. The film leans towards the stanza in the very middle.
    function read() {
        if (!reading) return;
        const h = window.innerHeight, y = window.scrollY, range = Math.max(0, document.documentElement.scrollHeight - h), list = reading.stanzas, last = list.length - 1;
        const from = h * (small.matches ? 0.2 : 0.24), to = h * (small.matches ? 0.72 : 0.64), soft = h * 0.2, middle = (from + to) / 2;
        let best = 0, near = Infinity;
        list.forEach(function (s, i) {
            const r = s.getBoundingClientRect();
            let lit = 1 - Math.max(0, r.top - to, from - r.bottom) / soft;
            // the first and the last one are bright at the two ends of the page, wherever they stand
            if (i === 0) lit = Math.max(lit, 1 - y / (h * 0.25));
            if (i === last) lit = Math.max(lit, 1 - (range - y) / (h * 0.2));
            s.style.setProperty('--lit', smooth(lit).toFixed(3));
            // a stanza keeps the film until the next one is clearly nearer
            const d = Math.max(0, r.top - middle, middle - r.bottom) - (i === reading.at ? h * 0.05 : 0);
            if (d < near) { near = d; best = i; }
        });
        // the last line has been read: its butterfly rises at once
        if (!reading.read && y > 40 && (list[last].getBoundingClientRect().bottom < h * (small.matches ? 0.66 : 0.76) || range - y < 30)) {
            reading.read = true;
            clearTimeout(waiting);
            light(reading.id, windows[reading.i]);
        }
        if (y < 20) best = 0;
        if (y > 40 && range - y < 30) best = last;
        if (best === reading.at) return;
        reading.at = best;
        // the film is wider than its half of the screen, so it can also pan
        const shot = SHOTS[reading.id][best] || [0.5, 0.5, 1], z = shot[2], v = film(reading.i), pad = (1 - Math.min(1, room(v))) * 50;
        const move = function (f, far) { return clamp((0.5 - f) * 100 * z, -far, far).toFixed(1) + '%'; };
        v.style.transform = 'translate(' + move(shot[0], (z - 1) * 50 + pad) + ',' + move(shot[1], (z - 1) * 50) + ') scale(' + z + ')';
    }
    window.addEventListener('scroll', read, { passive: true });
    window.addEventListener('resize', read);

    // On a phone the picture starts above the words and then steps back behind them, so the whole screen is for reading
    const homeFilm = document.getElementById('bg-video');
    function stepBack() {
        const intro = body.dataset.section === 'intro' && body.classList.contains('is-article-visible'), k = small.matches ? clamp(window.scrollY / (window.innerHeight * 0.3), 0, 1) : 0;
        wall.style.opacity = small.matches && poems.classList.contains('is-poem') ? (1 - 0.86 * k).toFixed(3) : '';
        homeFilm.style.opacity = small.matches && intro ? (1 - 0.88 * k).toFixed(3) : '';
        body.classList.toggle('is-down', small.matches && window.scrollY > 60);
    }
    window.addEventListener('scroll', stepBack, { passive: true });

    // While someone reads, the bar leaves them alone with the poem; scrolling up or reaching for the top brings it back
    let lastY = 0;
    window.addEventListener('scroll', function () {
        const y = window.scrollY;
        if (Math.abs(y - lastY) < 8) return;
        body.classList.toggle('is-reading', !!reading && y > lastY && y > 80 && performance.now() > barStays);
        lastY = y;
    }, { passive: true });
    window.addEventListener('mousemove', function (ev) { if (ev.clientY < 70) body.classList.remove('is-reading'); }, { passive: true });

    // From one poem to the next: the new film dissolves over the old one while the words leave
    let under = 0, leaving = null;
    function dissolve(id) {
        const i = POEMS.indexOf(id), old = windows.findIndex(function (w) { return w.classList.contains('is-open'); }), v = load(i), first = SHOTS[id][0];
        clearTimeout(waiting);
        clearTimeout(under);
        arrive();
        reading = null;
        body.classList.remove('is-reading');
        poems.classList.add('is-layered', 'is-turning');
        const words = $('.poem.is-current');
        if (words && words.animate && !reduce.matches && !leaving) leaving = words.animate([{}, { opacity: 0, transform: 'translateY(-1.1rem)' }], { duration: 500, easing: 'cubic-bezier(0.4, 0, 0.7, 0.6)', fill: 'forwards' });
        windows.forEach(function (w, k) {
            w.classList.toggle('is-under', k === old);
            w.classList.toggle('is-open', k === i);
            w.style.setProperty('--g', k === i || k === old ? 1 : 0);
        });
        // it starts a little closer than it will stay
        v.style.transition = 'none';
        v.style.transform = 'scale(' + first[2] * 1.12 + ')';
        void v.offsetWidth;
        v.style.transition = '';
        if (!still()) { rewind(v); const p = v.play(); if (p && p.catch) p.catch(function () {}); playing = i; }
        under = setTimeout(function () {
            windows.forEach(function (w, k) { if (k === i) return; w.classList.remove('is-under'); film(k).pause(); film(k).style.transform = ''; w.style.setProperty('--g', 0); });
        }, 1700);
    }

    function openPoem(id) {
        const i = POEMS.indexOf(id), was = reading, turned = i >= 0 && poems.classList.contains('is-turning'), from = seen;
        seen = null;
        settleDown();
        poems.classList.remove('is-choosing');
        windows.forEach(function (w) { w.classList.remove('is-chosen'); });
        clearTimeout(waiting);
        arrive();
        poems.classList.remove('is-turning');
        if (leaving) { leaving.cancel(); leaving = null; }
        if (turned) {
            $$('.poem').forEach(function (p) { p.classList.toggle('is-current', p.id === id); });
            windows.forEach(function (w, k) { w.style.flexGrow = wide[k] = k === i ? 1 : 0; speed[k] = 0; });
            begin(id, i);
            return document.getElementById(id);
        }
        clearTimeout(under);
        poems.classList.remove('is-layered');
        reading = null;
        pointed = -1;
        body.classList.remove('is-reading');
        poems.classList.toggle('is-poem', i >= 0);
        $$('.poem').forEach(function (p) { p.classList.toggle('is-current', p.id === id); });
        windows.forEach(function (w, k) {
            w.classList.remove('is-near', 'is-under');
            w.classList.toggle('is-open', k === i);
            w.tabIndex = i >= 0 ? -1 : 0;
            film(k).style.transform = '';
            if (i < 0) { w.removeAttribute('aria-hidden'); return; }
            w.setAttribute('aria-hidden', 'true');
            // coming back, the strip opens again from here
            w.style.flexGrow = wide[k] = k === i ? 1 : 0;
            speed[k] = 0;
            w.style.setProperty('--g', k === i ? 1 : 0);
        });
        if (i < 0) {
            alive = was ? was.i : 0;
            wide.fill(1);
            speed.fill(0);
            wall.style.setProperty('--away', 0);
            wall.style.opacity = '';
            windows.forEach(function (w, k) { w.style.flexGrow = 1; w.style.setProperty('--g', small.matches && from && from.el === w ? 1 : 0); if (!was) rewind(film(k)); });
            rest(900);
            run(wallStep);
            if (!still()) butterfly.prepare();
            if (from) {
                // a list that scrolls is found again where it was left
                if (small.matches) {
                    const b = from.el.getBoundingClientRect();
                    window.scrollTo(0, listed && listed.el === from.el ? listed.y : b.top + window.scrollY + b.height / 2 - window.innerHeight / 2);
                }
                glide(from, false);
            }
            // have all of them ready, so pointing at one starts it at once
            if (!small.matches) setTimeout(function () { if (poems.classList.contains('is-shown')) windows.forEach(function (w, k) { load(k); }); }, 1500);
            return null;
        }
        run(null);
        play(i, true);
        if (from) glide(from, true);
        begin(id, i);
        return document.getElementById(id);
    }
    function begin(id, i) {
        reading = { id: id, i: i, stanzas: $$('#' + id + ' .stanza'), at: null };
        setTimeout(read, 60);
        setTimeout(function () { if (reading && !still()) butterfly.prepare(); }, 1000);
        // a poem that is on the screen as a whole asks for no scrolling, only for a moment
        waiting = setTimeout(function () {
            if (window.scrollY < 40 && reading.stanzas[reading.stanzas.length - 1].getBoundingClientRect().bottom < window.innerHeight) light(id, windows[i]);
        }, 9000);
        // the film after this one is ready before it is asked for
        setTimeout(function () { if (reading && reading.id === id) { const k = (i + 1) % POEMS.length; load(k).load(); } }, 2500);
    }

    // ---------- Research ----------

    const research = $('.research'), stage = $('.stage'), stories = $$('.story');
    const parts = [$('.research-head')].concat(stories, $('.research-end'));
    const photos = {};
    let part = null, told = 0, peek = null;

    // The photograph of a part. The first page and the last one look at the galaxy of the first paper from further away.
    function photo(p) {
        const s = stories.indexOf(p) >= 0 ? p : stories[0], id = s.id;
        if (!photos[id]) {
            const img = photos[id] = new Image();
            img.alt = '';
            img.style.cssText = 'object-position: ' + s.dataset.at;
            img.src = 'images/research/' + id + '.webp';
            stage.appendChild(img);
            void img.offsetWidth;
        }
        return photos[id];
    }
    // on a phone every part carries its own photograph, above its words
    function pictures() {
        if (!small.matches || $('.story-photo')) return;
        parts.slice(0, -1).forEach(function (p) {
            const s = stories.indexOf(p) >= 0 ? p : stories[0], img = new Image();
            img.className = 'story-photo';
            img.alt = p === s ? s.dataset.alt : '';
            img.loading = p === parts[0] ? 'eager' : 'lazy';
            img.style.cssText = 'object-position: ' + s.dataset.at;
            img.src = 'images/research/' + s.id + '.webp';
            p.insertBefore(img, p.firstChild);
        });
    }
    const credit = $('.stage-credit');
    function show(img, story) {
        Object.keys(photos).forEach(function (k) { photos[k].classList.toggle('is-on', photos[k] === img); });
        stage.classList.toggle('is-near', story === stories[0] && !peek);
        credit.innerHTML = $('.credit', story || stories[0]).innerHTML;
    }
    // on the first page, pointing at a work shows its photograph
    $$('.works a').forEach(function (a) {
        const s = document.getElementById(a.getAttribute('href').slice(1));
        const on = function () { if (small.matches || research.classList.contains('is-turning')) return; peek = s; show(photo(s), s); };
        const off = function () { if (peek !== s) return; peek = null; if (part) show(photo(part), stories.indexOf(part) >= 0 ? part : null); follow(); };
        a.addEventListener('mouseenter', on);
        a.addEventListener('focus', on);
        a.addEventListener('mouseleave', off);
        a.addEventListener('blur', off);
    });
    // a project is read when its last words are on the screen and someone has stayed for a moment
    let stayed = 0;
    function finish() {
        const s = stories.indexOf(part) >= 0 ? part : null;
        if (!s || !research.classList.contains('is-open') || performance.now() - stayed < 2400 || $('.facts', s).getBoundingClientRect().bottom > window.innerHeight) return;
        light(s.id, small.matches ? $('.story-photo', s) || s : stage);
    }
    // which part is being read
    function follow() {
        if (peek) return;
        if (!research.classList.contains('is-shown') || research.classList.contains('is-turning')) return;
        finish();
        const line = window.innerHeight * 0.55;
        let now = parts[0];
        parts.forEach(function (p) { if (p.getBoundingClientRect().top <= line) now = p; });
        if (now === part) return;
        part = now;
        const i = parts.indexOf(part), story = stories.indexOf(part) >= 0 ? part : null;
        if (!small.matches) show(photo(part), story);
        clearTimeout(waiting);
        clearTimeout(told);
        // once someone stays, the address says where they are
        told = setTimeout(function () {
            if (!research.classList.contains('is-open')) return;
            window.Address.show((story || research).id);
            window.nameSection(research, story, i > 0);
            if (parts[i + 1] && !small.matches) photo(parts[i + 1]);
        }, 350);
        stayed = performance.now();
        if (story) waiting = setTimeout(finish, 2450);
    }
    window.addEventListener('scroll', follow, { passive: true });
    window.addEventListener('resize', follow);
    small.addEventListener('change', function () { stepBack(); if (research.classList.contains('is-shown')) { pictures(); part = null; follow(); } });

    let settle = function () {};
    function openStory(item) {
        peek = null;
        if (!still()) butterfly.prepare();
        research.classList.remove('is-turning');
        pictures();
        const place = function () { return item ? Math.round(item.getBoundingClientRect().top + window.scrollY) : 0; }, top = place();
        window.scrollTo(0, top);
        // the words above may still change size once the page is open and its letters have arrived
        settle = function () { if (research.classList.contains('is-shown') && Math.abs(window.scrollY - top) < 3) window.scrollTo(0, place()); };
        if (document.fonts) document.fonts.ready.then(settle);
        part = null;
        follow();
        run(stageStep);
        return item;
    }
    // the photograph leans a little towards the hand, and drifts as the words pass
    const lean = { x: 0, y: 0, s: 0 };
    function stageStep(dt) {
        if (still() || small.matches) { stage.style.transform = ''; return; }
        const k = 1 - Math.exp(-dt * 2.2), r = part ? part.getBoundingClientRect() : { top: 0, height: 1 };
        lean.x += ((hand.on ? hand.x / window.innerWidth - 0.5 : 0) - lean.x) * k;
        lean.y += ((hand.on ? hand.y / window.innerHeight - 0.5 : 0) - lean.y) * k;
        lean.s += (clamp(r.top / window.innerHeight, -0.6, 0.6) - lean.s) * k;
        stage.style.transform = 'translate3d(' + (-lean.x * 22).toFixed(1) + 'px,' + (-lean.y * 16 + lean.s * 26).toFixed(1) + 'px,0) scale(1.08)';
    }
    // Every link to a section, a poem or a project opens it right here. The addresses themselves (/cv, /supernova-kenopsia)
    // are for search engines, new tabs and visitors without scripts
    document.addEventListener('click', function (ev) {
        const a = ev.target.closest('a[href^="#"], a[href^="/"]');
        if (!a || ev.defaultPrevented || ev.button || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.altKey) return;
        const id = window.Address.of(a), to = id && document.getElementById(id);
        if (id === null || (id && !to)) return;
        ev.preventDefault();
        // already there: back to its top. In the research the words step aside instead of rushing past
        if (id === window.Address.id() && !(research.classList.contains('is-open') && research.contains(to))) window.scrollTo(0, 0);
        else window.Address.go(id);
    });
    $$('.cite').forEach(function (b) {
        const words = b.textContent;
        b.addEventListener('click', function () {
            const done = function (t) { b.textContent = t; setTimeout(function () { b.textContent = words; }, 2600); };
            navigator.clipboard.writeText(b.dataset.cite).then(function () { done('Copied'); }, function () { done('Could not copy it'); });
        });
    });

    // The arrow keys turn to the next poem
    document.addEventListener('keydown', function (ev) {
        if (ev.altKey || ev.ctrlKey || ev.metaKey || !reading || /^(INPUT|TEXTAREA)$/.test(ev.target.tagName)) return;
        const way = ev.key === 'ArrowRight' ? 1 : ev.key === 'ArrowLeft' ? -1 : 0;
        if (way) { ev.preventDefault(); window.Address.go(POEMS[(reading.i + way + POEMS.length) % POEMS.length]); }
    });

    // ---------- The vault ----------

    const vault = $('.vault'), orbit = $('.orbit'), box = $('.constellation'), go = $('.vault-go a');
    const dots = ALL.map(function (id) {
        const li = document.createElement('li'), a = document.createElement('a');
        a.href = window.Address.url(id);
        a.innerHTML = '<span></span>';
        $('span', a).textContent = label(id);
        li.appendChild(a);
        orbit.appendChild(li);
        return { li: li, a: a, id: id };
    });

    function fillVault() {
        const left = ALL.filter(function (id) { return found.indexOf(id) < 0; });
        dots.forEach(function (d) {
            const has = found.indexOf(d.id) >= 0;
            d.a.classList.toggle('is-found', has);
            d.a.setAttribute('aria-label', label(d.id) + (has ? ', found' : ', not found yet'));
        });
        $('.vault-lead').textContent = left.length ? 'Nothing gets out until you have seen everything.' : 'You found every light.';
        $('.vault-how').hidden = !left.length;
        $('.vault-count').textContent = !found.length ? 'None found yet.' : left.length ? 'You have found ' + found.length + ', so ' + left.length + (left.length === 1 ? ' is' : ' are') + ' still out there.' : 'The vault can open now.';
        go.textContent = !left.length ? 'Open the vault' : found.length ? 'Find the next one' : 'Find the first one';
        go.href = window.Address.url(left.length ? left[Math.floor(Math.random() * left.length)] : 'cosmic-vault');
    }
    // the lights circle the hole in the plane of its disc; the ones passing behind it go dark
    function orbitStep(dt, now) {
        const w = window.innerWidth, h = window.innerHeight, p = window.BlackHole.place(w, h), zoom = p.zoom, words = $('.vault-text').getBoundingClientRect();
        const cx = w / 2 + p.x * w, cy = h / 2 - p.y * h, t = still() ? 0 : now * 0.035, c = Math.cos(0.2), s = Math.sin(0.2);
        dots.forEach(function (d, i) {
            const a = i / dots.length * Math.PI * 2 + t, R = (0.5 + 0.075 * (i % 3)) * h * zoom, x = R * Math.cos(a), y = R * 0.2 * Math.sin(a), behind = Math.sin(a) < 0 && Math.abs(x) < 0.23 * h * zoom;
            const X = cx + x * c - y * s, Y = cy + x * s + y * c, over = X < words.right + 24 && Y > words.top - 24 && Y < words.bottom + 24;
            d.li.style.transform = 'translate(' + X.toFixed(1) + 'px,' + Y.toFixed(1) + 'px) scale(' + (0.85 + 0.25 * Math.sin(a)).toFixed(3) + ')';
            d.li.style.opacity = over ? 0 : behind ? 0.12 : 0.55 + 0.225 * (Math.sin(a) + 1);
            d.li.style.visibility = over ? 'hidden' : '';
        });
    }
    let opened = 0, drawn = 0;
    function closeVault() { opened++; butterfly.leave(); vault.classList.remove('is-unlocked', 'is-dancing', 'is-waiting'); box.hidden = true; }
    go.addEventListener('click', function (ev) {
        if (found.length < ALL.length) return;
        ev.preventDefault();
        const mine = ++opened, now = function () { return mine === opened && !box.hidden; };
        vault.classList.add('is-unlocked');
        box.hidden = false;
        window.nameSection(vault, null, true);
        $('h3', box).focus({ preventScroll: true });
        const grow = function (p) {
            let last = null;
            vault.classList.remove('is-dancing', 'is-waiting');
            requestAnimationFrame(function step(t) {
                if (!now()) return;
                if (last !== null) p = Math.min(1, p + (t - last) / 5200);
                last = t;
                draw(p);
                if (p < 1) requestAnimationFrame(step);
            });
        };
        if (still()) { draw(1); return; }
        // the lights come out as butterflies, fly around, and each one becomes its star
        vault.classList.add('is-dancing', 'is-waiting');
        draw(0);
        (function begin(tries) {
            if (!now()) return;
            if (butterfly.soon() && tries < 20) { butterfly.leave(); setTimeout(begin, 200, tries + 1); return; }
            const w = window.innerWidth, h = window.innerHeight, hole = window.BlackHole.place(w, h), at = sky(), c = $('canvas', box).getBoundingClientRect();
            const starts = found.map(function (id) { const r = dots[ALL.indexOf(id)].a.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
            const ends = stars().map(function (q) { return [c.left + at.x + q[0] * at.w, c.top + at.y + q[1] * at.h]; });
            const out = butterfly.dance(starts, ends, [w / 2 + hole.x * w / 2, h / 2 - hole.y * h / 2], function (landed) {
                if (!now() || landed <= 0) return;
                vault.classList.remove('is-dancing');
                if (landed > found.length * 0.45) vault.classList.remove('is-waiting');
                draw(clamp(landed / (found.length + 0.6), 0, 1));
            }, function () { if (now() && drawn < 1) grow(drawn); });
            if (!out) grow(0);
        })(0);
    });
    // in a hurry: a click, or the enter key, and they are gone
    box.addEventListener('click', function () { if (vault.classList.contains('is-waiting')) butterfly.leave(); });
    box.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' && !ev.repeat && vault.classList.contains('is-waiting')) butterfly.leave(); });

    // Every visited place is a star. Where it lands (both ways from 0 to 1) depends on what was found, and in which order.
    function stars() {
        let seed = found.reduce(function (s, id, i) { return (s * 31 + ALL.indexOf(id) * 7 + i + 3) % 2147483646; }, 17) + 1;
        const rnd = function () { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }, pts = [];
        // every star has a height of its own, so no name lies over another
        const rows = found.map(function (id, i) { return (i + 0.5) / found.length; });
        found.forEach(function () {
            let best = null, score = -Infinity;
            // of two dozen places, the one with room around it that is not too far from the last star
            for (let k = 0; k < 24; k++) {
                const p = [rnd(), rows[Math.floor(rnd() * rows.length)]], prev = pts[pts.length - 1];
                const room = pts.reduce(function (m, q) { return Math.min(m, Math.hypot((p[0] - q[0]) * 0.8, (p[1] - q[1]) * 1.3)); }, 0.24);
                const good = room - (prev ? 0.22 * Math.hypot(p[0] - prev[0], p[1] - prev[1]) : 0);
                if (good > score) { score = good; best = p; }
            }
            rows.splice(rows.indexOf(best[1]), 1);
            pts.push(best);
        });
        return pts;
    }
    // into the box at x, y, w by h; p is how far the drawing has come, k the size of things
    function paint(g, x, y, w, h, p, k) {
        const pts = stars().map(function (q) { return [x + q[0] * w, y + q[1] * h]; }), at = p * (pts.length + 0.6);
        pts.forEach(function (q, i) {
            const on = smooth(at - i), poem = POEMS.indexOf(found[i]) >= 0, r = (poem ? 4.4 : 3.2) * k * on, a = pts[i - 1];
            if (!on) return;
            if (a) {
                g.strokeStyle = 'rgba(233,188,178,' + 0.5 * on + ')';
                g.lineWidth = 1.2 * k;
                g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(a[0] + (q[0] - a[0]) * on, a[1] + (q[1] - a[1]) * on); g.stroke();
            }
            const halo = g.createRadialGradient(q[0], q[1], 0, q[0], q[1], r * 4);
            halo.addColorStop(0, 'rgba(255,214,200,0.5)');
            halo.addColorStop(1, 'rgba(255,214,200,0)');
            g.fillStyle = halo;
            g.beginPath(); g.arc(q[0], q[1], r * 4, 0, Math.PI * 2); g.fill();
            g.fillStyle = poem ? '#ffe3d8' : '#fff6f1';
            g.beginPath(); g.arc(q[0], q[1], r, 0, Math.PI * 2); g.fill();
            if (k < 1) return;                 // on a phone the stars speak for themselves
            g.globalAlpha = on;
            g.fillStyle = '#d9b3aa';
            g.font = 15 * k + 'px Jost, sans-serif';
            const left = q[0] + 20 * k + g.measureText(label(found[i])).width > x + w;
            g.textAlign = left ? 'right' : 'left';
            g.fillText(label(found[i]), q[0] + (left ? -13 : 13) * k, q[1] + 5 * k);
            g.globalAlpha = 1;
        });
    }
    // where the stars have room on the screen: beside the words, or above them
    function sky() {
        const c = $('canvas', box), w = c.clientWidth, h = c.clientHeight, words = $('.constellation-text').getBoundingClientRect(), beside = w > 700 && w > h * 0.9, x = beside ? words.right + 50 : 0.1 * w;
        return beside ? { x: x, y: 0.17 * h, w: w * 0.94 - x, h: 0.68 * h, k: 1 } : { x: x, y: 0.14 * h, w: 0.8 * w, h: words.top - 0.14 * h - 30, k: 0.8 };
    }
    function draw(p) {
        const c = $('canvas', box), d = Math.min(2, window.devicePixelRatio || 1), g = c.getContext('2d'), at = sky();
        drawn = p;
        c.width = c.clientWidth * d;
        c.height = c.clientHeight * d;
        g.scale(d, d);
        paint(g, at.x, at.y, at.w, at.h, p, at.k);
    }
    window.addEventListener('resize', function () { if (!box.hidden) draw(drawn); });
    $('.constellation-save').addEventListener('click', function () {
        const c = document.createElement('canvas'), w = c.width = 1600, h = c.height = 1000, g = c.getContext('2d');
        g.fillStyle = '#090808';
        g.fillRect(0, 0, w, h);
        for (let i = 0; i < 420; i++) {
            g.fillStyle = 'rgba(255,246,241,' + (Math.random() * 0.35).toFixed(3) + ')';
            g.beginPath(); g.arc(Math.random() * w, Math.random() * h, Math.random() * 1.5, 0, 7); g.fill();
        }
        paint(g, 130, 240, w - 260, h - 400, 1, 1.5);
        g.textAlign = 'left';
        g.fillStyle = '#fff6f1';
        g.font = '600 46px Fraunces, serif';
        g.fillText('The constellation I drew', 70, 100);
        g.fillStyle = '#c39a92';
        g.font = '24px Jost, sans-serif';
        g.fillText('in the sky of Pawana Shettigar, ' + new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }), 70, 140);
        g.fillText('pawanashettigar.github.io', 70, h - 60);
        c.toBlob(function (b) {
            const a = document.createElement('a');
            a.href = URL.createObjectURL(b);
            a.download = 'my-constellation.png';
            a.click();
            setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
        });
    });
    $('.constellation-again').addEventListener('click', function () {
        found = [];
        landed = 0;
        try { localStorage.removeItem('lights'); } catch (e) {}
        count();
        closeVault();
        window.nameSection(vault, null);
        fillVault();
        $('h2', vault).focus({ preventScroll: true });
    });

    // ---------- There is more below ----------

    const hint = $('.scroll-hint'), more = $('button', hint);
    let soon = 0;
    function tell() {
        const open = $('.section.is-open'), far = document.documentElement.scrollHeight - window.innerHeight;
        const words = !open || far < 120 || window.scrollY > 24 ? '' : open === research ? 'Scroll to read them one by one' : open === poems ? (reading ? 'Scroll to read the poem' : '') : open.id === 'CV' ? 'Scroll to read on' : '';
        clearTimeout(soon);
        if (!words) { hint.classList.remove('is-on'); return; }
        soon = setTimeout(function () { hint.hidden = false; more.textContent = words; void hint.offsetWidth; hint.classList.add('is-on'); }, window.Moon.on() ? 0 : 700);        // on phones it comes with the page, not after it
    }
    more.addEventListener('click', function () {
        const go = open => window.scrollBy({ top: open, behavior: still() ? 'auto' : 'smooth' });
        go(research.classList.contains('is-open') ? stories[0].getBoundingClientRect().top : window.innerHeight * 0.55);
    });
    window.addEventListener('scroll', tell, { passive: true });
    window.addEventListener('resize', tell);

    // ---------- What sections.js calls ----------

    // another poem or project in the open section is about to be shown: how long the words need to leave
    function turn(section, item) {
        if (section === poems) {
            settleDown();
            const on = poems.classList.contains('is-poem');
            if (item && on && !(reading && reading.id === item.id)) { dissolve(item.id); return 520; }
            if (item && !on && flies()) { choose(POEMS.indexOf(item.id)); return 200; }
            if (!item && reading && flies()) {
                leaving = $('.poem.is-current').animate([{}, { opacity: 0 }], { duration: 180, easing: 'ease-out', fill: 'forwards' });
                return 180;
            }
        }
        if (section === research) { clearTimeout(told); clearTimeout(waiting); research.classList.add('is-turning'); return 360; }
        return 0;
    }
    // a section has just been shown, or another poem or project in it was chosen: returns what is open now
    function enter(section, item) {
        posters();
        if (section === poems) return openPoem(item && item.id);
        if (section === research) return openStory(item);
        if (section === vault) { closeVault(); fillVault(); run(orbitStep); if (found.length === ALL.length && !still()) butterfly.prepare(); }
        return null;
    }
    function leave() {
        arrive();
        run(null);
        clearTimeout(waiting);
        play(-1);
        clearTimeout(told);
        clearTimeout(under);
        clearTimeout(soon);
        hint.classList.remove('is-on');
        settle = function () {};
        reading = part = null;
        settleDown();
        seen = listed = null;
        poems.classList.remove('is-poem', 'is-layered', 'is-turning', 'is-choosing');
        windows.forEach(function (w) { w.classList.remove('is-chosen'); });
        research.classList.remove('is-turning');
        if (leaving) { leaving.cancel(); leaving = null; }
        windows.forEach(function (w, k) { w.classList.remove('is-under'); film(k).pause(); });
        body.classList.remove('is-reading', 'is-down');
        wall.style.opacity = homeFilm.style.opacity = '';
    }
    // the pause button stops the films too
    new MutationObserver(function () {
        if (!poems.classList.contains('is-shown')) return;
        if (still()) play(-1); else if (reading && playing !== reading.i) play(reading.i, true);
    }).observe(body, { attributes: true, attributeFilter: ['class'] });

    return { enter: enter, turn: turn, before: before, leave: leave, settled: function () { settle(); read(); tell(); stepBack(); } };
})();
