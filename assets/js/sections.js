// =========================================
// SECTIONS
// Opens and closes the sections by their address, so every section, poem and
// project has a link of its own: /cv, /poems, /supernova-kenopsia, /ashesha
// (see Address in index.html).
// The home page reacts to body.is-article-visible (see the layout script in
// index.html) and the sky to body[data-section] (see sections.css and, for phones, moon.css).
// =========================================
(function () {

    const body = document.body;
    const main = document.getElementById('main');
    const bar = document.querySelector('.topbar');
    const home = [document.getElementById('header'), document.getElementById('footer')];
    const sections = Array.prototype.slice.call(main.children);
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    const siteTitle = document.querySelector('meta[property="og:site_name"]').content;
    const FADE = 350;

    let current = null;          // the open section
    let run = 0;                 // a new address makes the steps of an earlier one stop

    function wait(ms) {
        return new Promise(function (done) { setTimeout(done, reduce.matches ? 0 : Math.max(0, ms)); });
    }
    function frame() {
        return new Promise(function (done) { requestAnimationFrame(function () { requestAnimationFrame(done); }); });
    }

    // The pictures on its first screen are unpacked before a section is shown, so none of them arrives late. Nobody waits long for it
    function pictures(section, ms) {
        const seen = Array.prototype.filter.call(section.querySelectorAll('img'), function (i) { const r = i.getBoundingClientRect(); return r.width && r.bottom > 0 && r.top < window.innerHeight; });
        return Promise.race([Promise.all(seen.map(function (i) { return i.decode ? i.decode().catch(function () {}) : null; }).concat(window.Moon.on() ? window.Moon.ready(section.id) : null)), wait(ms)]);
    }

    // Which section an address belongs to, and which poem or project inside it
    function find() {
        const el = document.getElementById(window.Address.id());
        const section = el && el.closest('.section');
        return section ? { section: section, item: el === section ? null : el } : null;
    }

    // ---------- Opening, changing and closing ----------

    // The cross goes one step back: from a poem, a project or the opened vault to the page it belongs to, from a page to the home page
    const cross = bar.querySelector('.topbar-home');
    const PAGES = { poem: 'Back to all poems', 'research-work-and-projects': 'Back to all research', 'cosmic-vault': 'Back to the vault' };
    cross.addEventListener('click', function (ev) {
        const to = window.Address.of(cross);
        if (!to || to !== window.Address.id() || ev.ctrlKey || ev.metaKey || ev.shiftKey) return;
        ev.preventDefault();                                // the address already says so, only the screen has to follow
        go();
    });

    function name(section, item, inside) {
        const label = item && (item.dataset.name || item.querySelector('h3').textContent.trim());
        document.title = (label || section.dataset.title) + ', ' + siteTitle;
        bar.querySelectorAll('li a').forEach(function (a) {
            if (window.Address.of(a) === section.id) a.setAttribute('aria-current', 'page');
            else a.removeAttribute('aria-current');
        });
        const page = (item || inside) && PAGES[section.id];
        cross.setAttribute('href', window.Address.url(page ? section.id : ''));
        cross.setAttribute('aria-label', page || 'Back to the home page');
    }

    window.nameSection = name;

    function focusOn(section, item) {
        const el = (item && item.querySelector('h3')) || section.querySelector('h2');
        if (el) el.focus({ preventScroll: true });
    }

    async function go() {
        const me = ++run, to = find();
        const stale = function () { return me !== run; };

        // back to the home page
        if (!to) {
            if (!current) {
                // closed again before it was open: back from wherever the way there had come to
                const half = body.getAttribute('data-section');
                if (!half) return;
                if (window.Moon.on()) window.Moon.back(half);
                body.classList.remove('is-article-visible');
                body.removeAttribute('data-section');
                return;
            }
            const was = current.id;
            current.classList.remove('is-open');
            body.classList.remove('in-section', 'is-changing');
            body.classList.add('is-leaving');                   // Saturn and the astronaut set off for home while the words still fade
            if (window.Moon.on()) window.Moon.back(was);        // phones: down from the sky to the Moon again, under the words that fade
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
            body.classList.remove('is-article-visible', 'is-leaving');
            body.removeAttribute('data-section');
            // the keyboard comes back to the name that opened the section, not to the top of the page
            const from = Array.from(document.querySelectorAll((window.Moon.on() ? '.home' : '#header') + ' nav a')).find(function (a) { return window.Address.of(a) === was; });
            if (from) from.focus({ preventScroll: true });
            return;
        }

        const section = to.section;
        body.classList.remove('is-leaving');

        // another project or poem in the same section: Explore moves from one to the other
        if (current === section && section.classList.contains('is-open')) {
            await wait(window.Explore.turn(section, to.item));
            if (stale()) return;
            window.Explore.before();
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
        const phone = window.Moon.on();
        if (current) { current.classList.remove('is-open'); body.classList.add('is-changing'); }
        // On phones the way to a section is a walk over the Moon and a look up, see moon.js. It goes on by itself,
        // so the section is made ready meanwhile, still unseen, and is there the moment the walk arrives
        const walk = !current && phone, begun = performance.now(), way = walk ? window.Moon.away(section.id) : phone ? 190 : FADE;
        if (section.id === 'cosmic-vault') window.BlackHole.prepare(section.querySelector('.black-hole'));
        if (walk) await frame(); else await wait(way);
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
        const rest = walk ? Math.max(0, way - (performance.now() - begun)) : 0;
        await Promise.all([pictures(section, rest + 260), wait(rest)]);
        if (stale()) return;
        body.classList.remove('is-changing');
        body.classList.add('in-section');
        section.classList.add('is-open');
        window.Explore.settled();
        focusOn(section, open);
        if (section.id === 'contact') window.startHello();
        if (section.id === 'cosmic-vault') window.BlackHole.show(section.querySelector('.black-hole'));
    }

    window.addEventListener('scroll', function () { bar.classList.toggle('is-over', window.scrollY > 12); }, { passive: true });

    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
    window.addEventListener('addresschange', go);

    // Escape does what the cross does
    document.addEventListener('keydown', function (ev) {
        if (ev.key !== 'Escape' || !current) return;
        cross.click();
    });

    // ---------- Contact: everything on one page ----------

    (function () {
        const form = document.querySelector('.hello'), asks = Array.prototype.slice.call(form.querySelectorAll('.ask')), fields = asks.map(function (a) { return a.querySelector('input, textarea'); });
        const written = form.querySelector('.asks'), sent = form.querySelector('.sent'), send = form.querySelector('.button'), again = form.querySelector('.plain'), status = form.querySelector('.hello-status');
        const sky = document.querySelector('.ring-lights'), wide = window.matchMedia('(min-aspect-ratio: 6/5)'), message = fields[fields.length - 1];
        let lights = [];

        // ---- Some buttons bring the message along, for the visitor to read and change: <a href="/contact" data-note="cv"> ----
        const NOTES = {
            cv: { subject: 'Full CV request', text: 'Hi Pawana, I found your website and would like to read your full CV. Could you send it to me?' },
            research: { subject: 'About your research', text: 'Hi Pawana, I read about your research on your website and would like to talk to you about it.' }
        };
        const subject = form.querySelector('[name="_subject"]');
        let asked = null, note = null;
        document.addEventListener('click', function (ev) { const a = ev.target.closest('a[href]'); if (a && window.Address.of(a) === 'contact') asked = a.dataset.note || null; });
        function bring() {
            const n = NOTES[asked] || null;
            asked = null;
            // what someone wrote themselves is never touched
            if (message.value.trim() && !(note && message.value === note.text)) return;
            note = n;
            message.value = n ? n.text : '';
            subject.value = n ? n.subject : 'Message from the website';
            grow();
            light(fields.length - 1);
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
            const s = document.createElement('span'), from = asks[i].querySelector('.spark').getBoundingClientRect(), o = sky.getBoundingClientRect();
            sky.appendChild(s);
            lights[i] = s;
            if (reduce.matches || !s.animate) { ride(s, i); return; }
            const a = [from.left + from.width / 2 - o.left, from.top + from.height / 2 - o.top], b = ring(rest(i)), edge = ring(rest(i) + (wide.matches ? Math.min(window.innerWidth * 0.14, window.innerWidth * 0.42 - rest(i)) : window.innerHeight * 0.05));
            s.animate([
                { transform: put(a, 0.9), easing: 'cubic-bezier(0.5, 0, 0.6, 1)' },
                { transform: put([edge[0], Math.min(edge[1], window.innerHeight - 12)], 1.5), offset: 0.68, easing: 'cubic-bezier(0.2, 0.6, 0.3, 1)' },
                { transform: put(b, 1) }
            ], { duration: 1700 }).onfinish = function () { if (s.isConnected) ride(s, i); };
            s.style.transform = put(b, 1);
        }
        // a field that is filled in has its light on the ring, an empty one does not
        const good = function (i) { return !!fields[i].value.trim() && fields[i].checkValidity(); };
        function light(i) {
            const on = good(i);
            asks[i].classList.toggle('is-good', on);
            if (on && !lights[i]) rise(i);
            if (!on && lights[i]) { lights[i].remove(); lights[i] = null; }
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
            if (window.CSS && CSS.supports('field-sizing', 'content')) return;
            message.style.height = 'auto';
            if (message.scrollHeight) message.style.height = message.scrollHeight + 'px';
        }

        // ---- What is missing is said under the field it belongs to ----
        function wrong(i, say) {
            asks[i].querySelector('.wrong').textContent = say ? fields[i].dataset.missing : '';
            if (say) fields[i].setAttribute('aria-invalid', 'true'); else fields[i].removeAttribute('aria-invalid');
        }
        fields.forEach(function (f, i) {
            f.addEventListener('input', function () { status.textContent = ''; if (f.hasAttribute('aria-invalid') && good(i)) wrong(i, false); if (f === message) grow(); });
            f.addEventListener('change', function () { light(i); });
        });

        function show(done) {
            written.hidden = send.hidden = done;
            sent.hidden = again.hidden = !done;
            form.classList.toggle('is-sent', done);
        }

        form.addEventListener('submit', function (ev) {
            ev.preventDefault();
            if (send.disabled) return;
            fields.forEach(function (f, i) { wrong(i, !good(i)); light(i); });
            const missing = fields.filter(function (f, i) { return !good(i); })[0];
            if (missing) { missing.focus(); return; }
            send.disabled = true;
            send.textContent = 'Sending';
            status.textContent = '';
            fetch(form.action, { method: 'POST', body: new FormData(form), headers: { Accept: 'application/json' } }).then(function (r) {
                if (!r.ok) throw new Error(r.status);
                sent.querySelector('.who').textContent = ', ' + fields[0].value.trim().split(/\s+/)[0];
                setTimeout(leave, 1200);
                show(true);
                sent.querySelector('.goodbye').focus({ preventScroll: true });
                if (!wide.matches) window.scrollTo({ top: 0, behavior: reduce.matches ? 'auto' : 'smooth' });
                form.reset();
                asks.forEach(function (a) { a.classList.remove('is-good'); });
                note = null;
                subject.value = 'Message from the website';
            }).catch(function () {
                status.innerHTML = 'The message did not go through. Please try again, or <a href="mailto:teampawana@gmail.com?subject=Hello%20Pawana">send it by email</a>.';
            }).then(function () {
                send.disabled = false;
                send.textContent = 'Send message';
                // a button that was switched off while sending loses the keyboard: give it back
                if (document.activeElement === document.body || !document.activeElement) send.focus({ preventScroll: true });
            });
        });
        again.addEventListener('click', function () { show(false); grow(); fields[0].focus(); });
        // Ctrl or Cmd and Enter sends from the message
        message.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) form.requestSubmit(); });

        // with a mouse and a keyboard, the first empty field is ready to be filled in
        window.startHello = function () {
            bring();
            if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
            const first = fields.filter(function (f) { return !f.value.trim(); })[0];
            (form.classList.contains('is-sent') ? again : first || send).focus({ preventScroll: true });
        };
    })();

    // ---------- Start ----------

    window.Address.show(window.Address.id());                // a link from before (/#supernova-kenopsia) gets its new address
    if (find()) go();

    // The opening (see sections.css): once per tab, and only on the home page. After that the page is simply there.
    // It waits until everything is in its place, but never long.
    document.addEventListener('DOMContentLoaded', function () {
        Promise.race([window.sceneReady, new Promise(function (done) { setTimeout(done, 2800); })]).then(function () {
            // opened in a background tab: wait until someone looks
            return document.hidden ? new Promise(function (done) { document.addEventListener('visibilitychange', done, { once: true }); }) : null;
        }).then(function () {
            let seen = false;
            try { seen = sessionStorage.getItem('opened') === '1'; sessionStorage.setItem('opened', '1'); } catch (e) {}
            const quick = reduce.matches || seen || !!current || !!find();
            body.classList.add(quick ? 'is-back' : 'is-opening');
            body.classList.remove('is-preload');
            document.dispatchEvent(new CustomEvent('opening', { detail: { quick: quick } }));
            if (!quick) setTimeout(function () { body.classList.remove('is-opening'); body.classList.add('is-back'); }, 6200);
        });
    });

})();
