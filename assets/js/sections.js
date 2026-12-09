// =========================================
// SECTIONS
// Opens and closes the sections by their address, so every section, poem and
// project has a link of its own: #CV, #poem, #poem-2, #ashesha.
// The home page reacts to body.is-article-visible (see the layout script in
// index.html) and the sky to body[data-section] (see sections.css).
// =========================================
(function () {

    const body = document.body;
    const main = document.getElementById('main');
    const bar = document.querySelector('.topbar');
    const home = [document.getElementById('header'), document.getElementById('footer')];
    const sections = Array.prototype.slice.call(main.children);
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    const siteTitle = document.title;
    const FADE = 350;

    let current = null;          // the open section
    let run = 0;                 // a new address makes the steps of an earlier one stop

    function wait(ms) {
        return new Promise(function (done) { setTimeout(done, reduce.matches ? 0 : ms); });
    }
    function frame() {
        return new Promise(function (done) { requestAnimationFrame(function () { requestAnimationFrame(done); }); });
    }

    // Which section an address belongs to, and which poem or project inside it
    function find(hash) {
        const el = hash.length > 1 ? document.getElementById(decodeURIComponent(hash.slice(1))) : null;
        const section = el && el.closest('.section');
        return section ? { section: section, item: el === section ? null : el } : null;
    }

    // ---------- Opening, changing and closing ----------

    function name(section, item) {
        const label = item && (item.dataset.name || item.querySelector('h3').textContent.trim());
        document.title = (label || section.dataset.title) + ', ' + siteTitle;
        bar.querySelectorAll('li a').forEach(function (a) {
            if (a.getAttribute('href') === '#' + section.id) a.setAttribute('aria-current', 'page');
            else a.removeAttribute('aria-current');
        });
    }

    window.nameSection = name;

    function focusOn(section, item) {
        const el = (item && item.querySelector('h3')) || section.querySelector('h2');
        if (el) el.focus({ preventScroll: true });
    }

    async function go() {
        const me = ++run, to = find(location.hash);
        const stale = function () { return me !== run; };

        // back to the galaxy
        if (!to) {
            if (!current) return;
            const was = current.id;
            current.classList.remove('is-open');
            body.classList.remove('in-section');
            await wait(FADE);
            if (stale()) return;
            window.BlackHole.rest();
            window.Explore.leave();
            current.classList.remove('is-shown');
            current = null;
            main.hidden = true;
            bar.hidden = true;
            home.forEach(function (el) { el.style.display = ''; });
            document.title = siteTitle;
            window.scrollTo(0, 0);
            await frame();
            if (stale()) return;
            body.classList.remove('is-article-visible');
            body.removeAttribute('data-section');
            // the keyboard comes back to the name that opened the section, not to the top of the page
            const from = document.querySelector('#header nav a[href="#' + was + '"]');
            if (from) from.focus({ preventScroll: true });
            return;
        }

        const section = to.section;

        // another project or poem in the same section: Explore moves from one to the other
        if (current === section && section.classList.contains('is-open')) {
            await wait(window.Explore.turn(section, to.item));
            if (stale()) return;
            window.scrollTo(0, 0);
            const open = window.Explore.enter(section, to.item);
            name(section, to.item);
            focusOn(section, open);
            window.Explore.settled();
            if (section.id === 'contact') window.startHello();
            return;
        }

        // the sky moves first, then the words arrive (and an opening that is still going on stops)
        if (body.classList.contains('is-opening')) { body.classList.remove('is-opening'); body.classList.add('is-back'); }
        body.classList.add('is-article-visible');
        body.setAttribute('data-section', section.id);
        if (current) current.classList.remove('is-open');
        await wait(FADE);
        if (stale()) return;
        window.BlackHole.rest();
        window.Explore.leave();
        home.forEach(function (el) { el.style.display = 'none'; });
        sections.forEach(function (s) { s.classList.toggle('is-shown', s === section); if (s !== section) s.classList.remove('is-open'); });
        main.hidden = false;
        bar.hidden = false;
        current = section;
        window.scrollTo(0, 0);
        const open = window.Explore.enter(section, to.item);
        name(section, to.item);
        await frame();
        if (stale()) return;
        body.classList.add('in-section');
        section.classList.add('is-open');
        window.Explore.settled();
        focusOn(section, open);
        if (section.id === 'contact') window.startHello();
        if (section.id === 'cosmic-vault') window.BlackHole.show(section.querySelector('.black-hole'));
    }

    window.addEventListener('scroll', function () { bar.classList.toggle('is-over', window.scrollY > 12); }, { passive: true });

    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
    window.addEventListener('hashchange', go);

    // Escape goes one step back: from a poem to the list, from a section to the galaxy
    document.addEventListener('keydown', function (ev) {
        if (ev.key !== 'Escape' || !current) return;
        const inside = find(location.hash);
        location.hash = inside && inside.item ? '#' + current.id : '#';
    });

    // ---------- Contact: one question at a time ----------

    (function () {
        const form = document.querySelector('.hello'), asks = Array.prototype.slice.call(form.querySelectorAll('.ask:not(.sent)')), sent = form.querySelector('.sent');
        const next = form.querySelector('.button'), back = form.querySelector('.plain'), status = form.querySelector('.hello-status'), who = form.querySelectorAll('.who');
        const sky = document.querySelector('.ring-lights'), wide = window.matchMedia('(min-aspect-ratio: 6/5)'), LAST = asks.length - 1;
        const field = function (i) { return asks[i].querySelector('input, textarea'); };
        let at = 0, lights = [];

        function show(i, focus) {
            at = i;
            asks.forEach(function (a, k) { a.classList.toggle('is-current', k === i); });
            const n = field(0).value.trim().split(/\s+/)[0];
            who.forEach(function (w) { w.textContent = n ? ', ' + n : ''; });
            sent.classList.remove('is-current');
            hint.hidden = !note || i > 0;
            next.hidden = false;
            next.textContent = i === LAST ? 'Send it' : 'Next';
            back.textContent = 'Back';
            back.hidden = i === 0;
            status.textContent = '';
            if (focus) {
                field(i).focus({ preventScroll: true });
                if (i === LAST) { grow(); field(i).setSelectionRange(field(i).value.length, field(i).value.length); }
            }
        }

        // ---- Some buttons bring the message along: <a href="#contact" data-note="cv"> ----
        const NOTES = {
            cv: { subject: 'Full CV request', text: 'Hi Pawana, I found your website and would like to read your full CV. Could you send it to me?', hint: 'Your request for my full CV is already written. I only need to know where to send it.', ask: 'Your request is ready.<br>Change anything you like.' },
            research: { subject: 'About your research', text: 'Hi Pawana, I read about your research on your website, and I would like to talk to you about ', hint: 'I have started the message for you. You can finish it in your own words.', ask: 'I started it for you.<br>How does it go on?' }
        };
        const hint = form.querySelector('.hello-note'), subject = form.querySelector('[name="_subject"]');
        const question = asks[LAST].querySelector('label'), usual = question.innerHTML;
        let asked = null, note = null;
        document.addEventListener('click', function (ev) { const a = ev.target.closest('a[href="#contact"]'); if (a) asked = a.dataset.note || null; });
        function bring() {
            const f = field(LAST), n = NOTES[asked] || null;
            asked = null;
            // what someone wrote themselves is never touched
            if (f.value.trim() && !(note && f.value === note.text)) return;
            note = n;
            f.value = n ? n.text : '';
            subject.value = n ? n.subject : 'Message from the website';
            hint.hidden = !n;
            hint.textContent = n ? n.hint : '';
            question.innerHTML = n ? n.ask : usual;
            if (n) { fall(0); show(0, false); }
        }

        // ---- Saturn's ring keeps the answers as lights, until they leave along it ----
        // The ring in front of the planet is a straight line in the picture (y = 428 + 0.6 x), which covers
        // wide screens and stands at the top of narrow ones (see .bg-planet in sections.css)
        function ring(x) {
            const w = window.innerWidth, h = window.innerHeight, box = 0.37 * h;
            if (!wide.matches) return [x, (428 + 0.6 * x / (box * 1.5 / 720)) * box * 1.5 / 720 - box * 0.5];
            const k = Math.max(w / 1280, h / 720);
            return [x, (428 + 0.6 * ((x - w / 2) / k + 640) - 360) * k + h / 2];
        }
        const rest = function (i) { return wide.matches ? [0.27, 0.185, 0.1][i] * window.innerWidth : [0.23, 0.15, 0.07][i] * window.innerHeight; };
        const put = function (p, size) { return 'translate(' + p[0].toFixed(1) + 'px,' + p[1].toFixed(1) + 'px) scale(' + size + ')'; };

        // it rides a little up and down the ring while it waits
        function ride(s, i) {
            const x = rest(i), d = window.innerWidth * 0.012;
            if (reduce.matches || !s.animate) { s.style.transform = put(ring(x), 1); return; }
            s.ride = s.animate([{ transform: put(ring(x), 1) }, { transform: put(ring(x - d), 0.8) }], { duration: 5200 + i * 900, direction: 'alternate', iterations: Infinity, easing: 'ease-in-out' });
        }
        function rise(i) {
            const s = document.createElement('span'), from = asks[i].querySelector('.spark').getBoundingClientRect();
            sky.appendChild(s);
            lights[i] = s;
            if (reduce.matches || !s.animate) { ride(s, i); return; }
            const a = [from.left + from.width / 2, from.top + from.height / 2], b = ring(rest(i)), edge = ring(rest(i) + (wide.matches ? Math.min(window.innerWidth * 0.14, window.innerWidth * 0.42 - rest(i)) : window.innerHeight * 0.05));
            s.animate([
                { transform: put(a, 0.9), easing: 'cubic-bezier(0.5, 0, 0.6, 1)' },
                { transform: put([edge[0], Math.min(edge[1], window.innerHeight - 12)], 1.5), offset: 0.68, easing: 'cubic-bezier(0.2, 0.6, 0.3, 1)' },
                { transform: put(b, 1) }
            ], { duration: 1700 }).onfinish = function () { if (s.isConnected) ride(s, i); };
            s.style.transform = put(b, 1);
        }
        function fall(from) {
            lights.splice(from).forEach(function (s) { if (s) s.remove(); });
        }
        // the message leaves: all of them go round the planet, one after the other
        function leave() {
            const all = lights;
            lights = [];
            all.forEach(function (s, i) {
                if (!s) return;
                if (reduce.matches || !s.animate) { s.remove(); return; }
                const now = getComputedStyle(s).transform, x = -window.innerWidth * 0.06;
                s.getAnimations().forEach(function (a) { a.cancel(); });
                s.animate([{ transform: now }, { transform: put(ring(x), 0.8) }], { duration: 2600 + i * -350, delay: 1500 - i * 380, fill: 'both', easing: 'cubic-bezier(0.55, 0, 0.7, 0.6)' }).onfinish = function () { s.remove(); };
            });
        }
        window.addEventListener('resize', function () {
            lights.forEach(function (s, i) { if (!s) return; s.getAnimations().forEach(function (a) { a.cancel(); }); ride(s, i); });
        });

        // ---- The box for the message grows with it (browsers without field-sizing) ----
        function grow() {
            const f = field(LAST);
            if (window.CSS && CSS.supports('field-sizing', 'content')) return;
            f.style.height = 'auto';
            f.style.height = f.scrollHeight + 'px';
        }

        function thank() {
            asks[at].classList.remove('is-current');
            sent.classList.add('is-current');
            next.hidden = true;
            back.hidden = false;
            back.textContent = 'Write again';
            at = 0;
            sent.querySelector('.goodbye').focus({ preventScroll: true });
        }

        back.addEventListener('click', function () {
            if (sent.classList.contains('is-current')) { form.reset(); grow(); show(0, true); return; }
            fall(at - 1);
            show(at - 1, true);
        });
        asks.forEach(function (a, i) { field(i).addEventListener('input', function () { status.textContent = ''; field(i).removeAttribute('aria-invalid'); if (i === LAST) grow(); }); });
        // a click anywhere on the line starts writing
        form.addEventListener('click', function (ev) { if (ev.target.closest('.answer')) field(at).focus({ preventScroll: true }); });

        form.addEventListener('submit', function (ev) {
            ev.preventDefault();
            if (next.disabled) return;
            const f = field(at);
            if (!f.value.trim() || !f.checkValidity()) {
                status.textContent = f.dataset.missing;
                f.setAttribute('aria-invalid', 'true');
                f.focus({ preventScroll: true });
                return;
            }
            if (!lights[at]) rise(at);
            if (at < LAST) { show(at + 1, true); return; }
            next.disabled = true;
            next.textContent = 'Sending';
            status.textContent = '';
            fetch(form.action, { method: 'POST', body: new FormData(form), headers: { Accept: 'application/json' } }).then(function (r) {
                if (!r.ok) throw new Error(r.status);
                setTimeout(leave, 1200);
                thank();
                form.reset();
                note = null;
                hint.hidden = true;
                question.innerHTML = usual;
                subject.value = 'Message from the website';
            }).catch(function () {
                next.textContent = 'Send it';
                status.innerHTML = 'It did not go through. Please try again, or <a href="mailto:teampawana@gmail.com?subject=Hello%20Pawana">email me instead</a>.';
            }).then(function () {
                next.disabled = false;
                // a button that was switched off while sending loses the keyboard: give it back
                if (document.activeElement === document.body || !document.activeElement) next.focus({ preventScroll: true });
            });
        });
        // Ctrl or Cmd and Enter sends from the last box
        field(LAST).addEventListener('keydown', function (ev) { if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) form.requestSubmit(); });

        // with a mouse and a keyboard, the first question is ready to be answered
        window.startHello = function () { bring(); if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) (sent.classList.contains('is-current') ? back : field(at)).focus({ preventScroll: true }); };
    })();

    // ---------- Start ----------

    if (find(location.hash)) go();

    // The opening (see sections.css): once per tab, and only on the home page. After that the page is simply there.
    // It waits until everything is in its place, but never long.
    document.addEventListener('DOMContentLoaded', function () {
        Promise.race([window.sceneReady, new Promise(function (done) { setTimeout(done, 2800); })]).then(function () {
            // opened in a background tab: wait until someone looks
            return document.hidden ? new Promise(function (done) { document.addEventListener('visibilitychange', done, { once: true }); }) : null;
        }).then(function () {
            let seen = false;
            try { seen = sessionStorage.getItem('opened') === '1'; sessionStorage.setItem('opened', '1'); } catch (e) {}
            const quick = reduce.matches || seen || !!current || !!find(location.hash);
            body.classList.add(quick ? 'is-back' : 'is-opening');
            body.classList.remove('is-preload');
            document.dispatchEvent(new CustomEvent('opening', { detail: { quick: quick } }));
            if (!quick) setTimeout(function () { body.classList.remove('is-opening'); body.classList.add('is-back'); }, 6200);
        });
    });

})();
