// A page for one poem or one project (made by make-pages.py): the bar, the film with its pause button,
// the citation, and Escape, which goes one step back like the cross.
(function () {

    const bar = document.querySelector('.topbar'), film = document.querySelector('.film video'), pause = document.querySelector('.pause');

    // Refreshed on the main page, a poem comes back as this page. The back button then leads to the main page again,
    // and so does a link from before that ends in a section (/supernova-kenopsia#CV)
    const here = location.pathname;
    window.addEventListener('popstate', function () { if (location.pathname !== here) location.reload(); });
    if (location.hash.length > 1) location.replace('/' + location.hash);

    const over = function () { bar.classList.toggle('is-over', window.scrollY > 12); };
    window.addEventListener('scroll', over, { passive: true });
    over();

    document.addEventListener('keydown', function (ev) {
        if (ev.key === 'Escape') window.location.href = bar.querySelector('.topbar-home').href;
    });

    // The soft change from one of these pages to the next (page.css) does not exist on the way to the main page,
    // so it is called off there before the browser has to give up on it
    window.addEventListener('pageswap', function (ev) {
        const to = ev.activation && ev.activation.entry && ev.activation.entry.url;
        if (!ev.viewTransition || !to || !/^\/(intro|cv|research|poems|vault|contact)?$/.test(new URL(to).pathname)) return;
        [ev.viewTransition.ready, ev.viewTransition.finished].forEach(function (p) { p.catch(function () {}); });
        ev.viewTransition.skipTransition();
    });

    document.querySelectorAll('.cite').forEach(function (b) {
        const words = b.textContent;
        b.addEventListener('click', function () {
            const done = function (t) { b.textContent = t; setTimeout(function () { b.textContent = words; }, 2600); };
            navigator.clipboard.writeText(b.dataset.cite).then(function () { done('Copied'); }, function () { done('Could not copy it'); });
        });
    });

    if (!film) return;

    // The film plays unless the visitor prefers less motion or saves data. Their own choice on the button always wins,
    // and it is the same choice as on the main page
    const KEY = 'bgVideoPaused';
    let saved = null;
    try { saved = localStorage.getItem(KEY); } catch (e) {}
    const quiet = window.matchMedia('(prefers-reduced-motion: reduce)').matches || (navigator.connection && navigator.connection.saveData);

    function show() {
        const label = film.paused ? 'Play the film' : 'Pause the film';
        pause.setAttribute('aria-pressed', film.paused ? 'true' : 'false');
        pause.setAttribute('aria-label', label);
        pause.title = label;
    }
    function play() {
        if (!film.src) film.src = (film.dataset.brown && window.matchMedia('(min-aspect-ratio: 6/5)').matches && film.dataset.brown) || film.dataset.src;
        const go = film.play();
        if (go && go.catch) go.catch(show);
    }

    film.addEventListener('playing', function () { film.classList.add('is-on'); });
    film.addEventListener('play', show);
    film.addEventListener('pause', show);
    pause.addEventListener('click', function () {
        const stop = !film.paused;
        if (stop) film.pause(); else play();
        try { localStorage.setItem(KEY, stop ? '1' : '0'); } catch (e) {}
    });
    show();
    pause.hidden = false;
    if (saved !== null ? saved !== '1' : !quiet) play();
})();
