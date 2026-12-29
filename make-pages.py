"""Makes a page for every poem and every project, so that search engines can find each one by its name,
and the file behind the address of every section (/cv, /poems).

The words come from index.html. After ANY change to index.html, run

    python make-pages.py

and all pages, the site map and any missing share picture are made again. Needs Pillow only for a new share picture.
A new poem also needs a line in POEMS below, a new project a line in PROJECTS.
"""
import datetime
import html
import json
import os
import re
import subprocess

SITE = 'https://pawanashettigar.github.io'
HERE = os.path.dirname(os.path.abspath(__file__))
VERSION = 4     # of page.css and page.js: one more whenever they change

# film, the spot in the middle of what is seen of it, what the picture shows, the line search engines may show
POEMS = {
    'supernova-kenopsia': ('kenopsia', 0.575, 'An exploding star in rose and ivory, and a large radio telescope on a hill that points straight at it',
                           '“I am a supernova behind a dust cloud, / Not something your eyes can behold.”'),
    'the-star-that-got-a-way': ('stars', 0.35, 'Two stars, one fiery and one white, with a stream of gas pulled between them',
                                '“I have a way, I will drift away / Away like that one star from the binary star system”'),
    'critical-to-escape': ('mars', 0.5, 'An astronaut leaping over a crater on Mars as a dust storm rolls in',
                           '“Must I really escape your orbit, while the rest remain stranded?”'),
    'couldve-been-the-jupiter-to-my-earth': ('window', 0.5, 'An astronaut sitting by an arched window with a candle, looking out at Jupiter',
                                             '“Did you protect me from the hail storm of meteors? / Did you do it for me?”'),
    'the-whispers-of-the-galaxies': ('galaxy', 0.4, 'A spiral galaxy over a dark hill, with a telescope pointed at it',
                                     '“You hear my silent roar, / As the cosmic sinkhole within me gnaws at my core.”'),
    'thought-i-finally-seized-the-edge': ('cage', 0.5, 'An astronaut holding a key inside a hanging birdcage, with blue flames at its base, among the stars',
                                          '“They own the keys, they own the cage, they sit on their thrones with their rusty lockets”'),
}
# where a page of its own shows another part of the photograph than the main page: here the astronaut beside the boulder
LOOK = {'lames': '7% 50%'}
# the sections and their addresses, the same as in Address in index.html, and how the words begin that a shared link shows
SECTIONS = {
    'intro': ('intro', 'I’m Pawana, a physics student.'),
    'CV': ('cv', 'Second-year physics student'),
    'research-work-and-projects': ('research', 'I am interested in active galaxies'),
    'poem': ('poems', 'This is where I pour my feelings'),
    'cosmic-vault': ('vault', 'Fourteen lights are scattered'),
    'contact': ('contact', None),
}
PROJECTS = ['seyfert-galaxies', 'lagrange-points', 'ashesha', 'lunar-craters', 'satellite-policy', 'colour-mind-space', 'prova', 'lames']


def read(name):
    with open(os.path.join(HERE, name), encoding='utf-8', newline='') as f:
        return f.read()


def write(name, text):
    with open(os.path.join(HERE, name), 'w', encoding='utf-8', newline='') as f:
        f.write(text)


def plain(piece):
    return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', '', piece))).strip()


def attr(text):
    return html.escape(text, quote=True)


def one(pattern, text):
    found = re.findall(pattern, text, re.S)
    assert len(found) == 1, (pattern, len(found))
    return found[0]


def share_picture(slug, at):
    """1200 by 630, the size that shared links show, cut out around the spot the site looks at."""
    name = f'images/research/{slug}-share.jpg'
    if os.path.exists(os.path.join(HERE, name)):
        return name
    from PIL import Image
    im = Image.open(os.path.join(HERE, f'images/research/{slug}.webp')).convert('RGB')
    k = max(1200 / im.width, 630 / im.height)
    im = im.resize((max(1200, round(im.width * k)), max(630, round(im.height * k))), Image.LANCZOS)
    x, y = round((im.width - 1200) * at[0]), round((im.height - 630) * at[1])
    im.crop((x, y, x + 1200, y + 630)).save(os.path.join(HERE, name), quality=84, optimize=True, progressive=True)
    return name


def page(slug, kind, title, name, about, share, alt, data, preload, picture, words, body=''):
    group = {'poem': ('/poems', 'Poems', 'Back to all poems'), 'project': ('/research', 'Research', 'Back to all research')}[kind]
    menu = ''.join(f'\n\t\t\t\t<li><a href="{h}"{" aria-current=" + chr(34) + "true" + chr(34) if t == group[1] else ""}>{t}</a></li>' for h, t in (
        ('/intro', 'Intro'), ('/cv', 'CV'), ('/research', 'Research'), ('/poems', 'Poems'), ('/vault', 'Vault'), ('/contact', 'Contact')))
    ld = json.dumps(data, ensure_ascii=False, indent='\t').replace('\n', '\n\t\t')
    pause = '''
		<button type="button" class="pause" aria-pressed="false" aria-label="Pause the film" hidden>
			<svg class="to-pause" viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M2 1h3v10H2zM7 1h3v10H7z"/></svg>
			<svg class="to-play" viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M2.5 1l8 5-8 5z"/></svg>
		</button>''' if kind == 'poem' else ''
    return f'''<!DOCTYPE html>
<!-- Made by make-pages.py from the words in index.html: change them there, then run it again -->
<html lang="en">
	<head>
		<meta charset="utf-8" />
		<title>{attr(title)}</title>
		<meta name="viewport" content="width=device-width, initial-scale=1" />
		<meta name="description" content="{attr(about)}" />
		<link rel="canonical" href="{SITE}/{slug}" />
		<link rel="icon" href="/favicon.ico" sizes="48x48" />
		<link rel="icon" type="image/png" href="/images/icon-192.png" sizes="192x192" />
		<link rel="apple-touch-icon" href="/images/icon-180.png" />
		<meta name="theme-color" content="#1e0b11" media="(max-aspect-ratio: 6/5)" />
		<meta name="theme-color" content="#201919" />
		<meta property="og:type" content="article" />
		<meta property="og:site_name" content="Pawana Shettigar" />
		<meta property="og:title" content="{attr(name)}" />
		<meta property="og:description" content="{attr(about)}" />
		<meta property="og:url" content="{SITE}/{slug}" />
		<meta property="og:image" content="{SITE}/{share}" />
		<meta property="og:image:type" content="image/jpeg" />
		<meta property="og:image:width" content="1200" />
		<meta property="og:image:height" content="630" />
		<meta property="og:image:alt" content="{attr(alt)}" />
		<meta name="twitter:card" content="summary_large_image" />
		<script type="application/ld+json">
		{ld}
		</script>
		<link rel="preload" as="image" href="{preload}" fetchpriority="high" />
		<link rel="preconnect" href="https://fonts.googleapis.com">
		<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
		<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,400..900;1,9..144,400..700&family=Jost:ital,wght@0,400;0,500;1,400&display=swap">
		<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,100..900&display=swap" media="(max-aspect-ratio: 6/5)">
		<link rel="stylesheet" href="/assets/css/page.css?v={VERSION}" />
	</head>
	<body{body}>
		<nav class="topbar" aria-label="Sections">
			<a class="topbar-name" href="/">Pawana Shettigar</a>
			<ul>{menu}
			</ul>
			<a class="topbar-home" href="{group[0]}" aria-label="{group[2]}"><svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19"/></svg></a>
		</nav>
		{picture}
		<main class="words">
{words}
		</main>{pause}
		<script src="/assets/js/page.js?v={VERSION}"></script>
	</body>
</html>
'''


def person():
    return {'@type': 'Person', 'name': 'Pawana Shettigar', 'url': SITE + '/', 'sameAs': 'https://orcid.org/0009-0002-8161-0048'}


def section_files(main):
    """The whole site again under the address of each section, so that it can be refreshed, shared and opened in a new tab.
    Its canonical address stays the home page: to a search engine these are the same page."""
    def swap(pattern, new, text):
        out, n = re.subn(pattern, lambda m: m[1] + new + m[2], text)
        assert n == 1, (pattern, n)
        return out
    assert 'href="#' not in main, 'a link in index.html still has the old kind of address'
    for id, (slug, start) in SECTIONS.items():
        assert f"'{id}': '{slug}'" in main, id     # Address knows it too
        tag, inside = re.search(rf'<article id="{id}"([^>]*)>(.*?)</article>', main, re.S).groups()
        name = html.unescape(one(r'data-title="([^"]*)"', tag)) + ', Pawana Shettigar'
        out = main.replace('<head>', f'<head>\n\t\t<!-- Made by make-pages.py from index.html: change it there, then run it again -->', 1)
        out = swap(r'(<title>)[^<]*(</title>)', attr(name), out)
        out = swap(r'(<meta property="og:title" content=")[^"]*(" />)', attr(name), out)
        out = swap(r'(<meta property="og:url" content=")[^"]*(" />)', f'{SITE}/{slug}', out)
        if start:
            about = next(t for t in map(plain, re.findall(r'<p[^>]*>(.*?)</p>', inside, re.S)) if t.startswith(start))
            out = swap(r'(<meta name="description" content=")[^"]*(" />)', attr(about), out)
            out = swap(r'(<meta property="og:description" content=")[^"]*(" />)', attr(about), out)
        # without scripts the section still opens
        out = swap(r'(<noscript><link rel="stylesheet" href="assets/css/noscript.css[^>]*>)(</noscript>)',
                   f'<style>html body #main #{id}.section {{ display: block; opacity: 1; margin: 0 }} html body #header, html body #footer {{ display: none }} html body #wrapper {{ display: block; padding: 0 }}</style>', out)
        write(slug + '.html', out)


def make():
    main = read('index.html')
    section_files(main)
    names = {s: plain(one(rf'<h3 id="{s}-title"[^>]*>(.*?)</h3>', main)) for s in list(POEMS) + PROJECTS}
    inside = {s: one(rf'<section class="(?:poem|story)" id="{s}"[^>]*>(.*?)\n\t</section>', main) for s in names}

    for i, (slug, (film, x, alt, line)) in enumerate(POEMS.items()):
        after = list(POEMS)[(i + 1) % len(POEMS)]
        assert f'class="next" href="/{after}"' in inside[slug], slug        # the same order as on the main page
        verses = re.search(r'</h3>\n(.*)\n\t\t<p class="onward">', inside[slug], re.S)[1]
        film_file, still, loop = re.search(rf'data-src="(images/poems/{film}\.mp4[^"]*)" data-poster="([^"]+)" muted( loop)? playsinline', main).groups('')     # the supernova explodes once: no loop
        words = (f'\t\t<article class="poem">\n\t\t<p class="back"><a href="/poems">All poems by Pawana Shettigar</a></p>\n\t\t<h1>{names[slug]}</h1>\n{verses}\n'
                 f'\t\t<p class="onward"><a class="next poem-next" href="/{after}"><span>Next poem</span>{names[after]}</a></p>\n\t\t</article>')
        assert all(part in plain(re.sub(r'</span>', ' ', verses)) for part in line.strip('“”').split(' / ')), slug     # word for word
        about = f'{line} A poem by Pawana Shettigar, from The Gravity of Cosmic Emotions.'
        share = f'images/poems/{film}-share.jpg'
        data = {'@context': 'https://schema.org', '@type': 'CreativeWork', 'name': names[slug], 'genre': 'Poetry', 'inLanguage': 'en', 'author': person(),
                'isPartOf': {'@type': 'CreativeWork', 'name': 'The Gravity of Cosmic Emotions'}, 'url': f'{SITE}/{slug}', 'image': f'{SITE}/{share}'}
        brown = re.search(rf'data-src="images/poems/{film}\.mp4[^>]*data-brown="([^"]+)" data-brown-poster="([^"]+)"', main)     # its night is the brown of the large screens
        img = f'<img src="/{still}" alt="{attr(alt)}" width="1280" height="720" />'
        if brown: img = f'<picture><source media="(min-aspect-ratio: 6/5)" srcset="/{brown[2]}" />{img}</picture>'
        picture = (f'<div class="picture film" style="--x: {x}">{img}'
                   f'<video data-src="/{film_file}"{f' data-brown="/{brown[1]}"' if brown else ''} muted{loop} playsinline preload="none" tabindex="-1" aria-hidden="true"></video></div>')
        write(slug + '.html', page(slug, 'poem', f'{names[slug]}, a poem by Pawana Shettigar', names[slug], about, share, alt, data, '/' + still, picture, words,
                                   ' class="is-kenopsia"' if film == 'kenopsia' else ''))

    for i, slug in enumerate(PROJECTS):
        after = PROJECTS[(i + 1) % len(PROJECTS)]
        text, tag = inside[slug], one(rf'<section class="story" id="{slug}"([^>]*)>', main)
        alt, at = html.unescape(one(r'data-alt="([^"]*)"', tag)), LOOK.get(slug) or one(r'data-at="([^"]*)"', tag)
        status, credit = plain(one(r'<p class="story-status">(.*?)</p>', text)), one(r'<p class="credit">(.*?)</p>', text)
        rest = re.search(r'</h3>\n(.*?)(?=\n\t\t<p class="onward">|\n\t\t<p class="credit">)', text, re.S)[1]
        rest = re.sub(r'<button class="plain cite"', '<button class="cite"', rest.replace('\t\t<p>', '\t\t<p class="story-text">'))
        short = html.unescape(re.search(rf'<section class="story" id="{after}" data-name="([^"]*)"', main)[1])
        words = (f'\t\t<article class="story">\n\t\t<p class="back"><a href="/research">All research by Pawana Shettigar</a></p>\n'
                 f'\t\t<p class="story-status">{attr(status)}</p>\n\t\t<h1>{html.escape(names[slug], quote=False)}</h1>\n{rest}\n'
                 f'\t\t<p class="onward"><a class="next" href="/{after}"><span>Next</span>{html.escape(short, quote=False)}</a></p>\n\t\t<p class="credit">{credit}</p>\n\t\t</article>')
        about = plain(re.search(r'<p class="story-text">(.*?)</p>', rest, re.S)[1])
        share = share_picture(slug, [int(n) / 100 for n in re.findall(r'(\d+)%', at)[:2]])
        data = {'@context': 'https://schema.org', '@type': 'WebPage', 'name': names[slug], 'description': about, 'inLanguage': 'en', 'author': person(),
                'url': f'{SITE}/{slug}', 'image': f'{SITE}/{share}'}
        doi = re.search(r'href="(https://doi\.org/[^"]+)"', text)
        if doi:     # a published paper says so
            journal = plain(one(r'<dt>Journal</dt><dd>(.*?)</dd>', text)).split(',')[0]
            data.update({'@type': 'ScholarlyArticle', 'headline': names[slug], 'sameAs': doi[1], 'identifier': doi[1], 'isPartOf': {'@type': 'Periodical', 'name': journal}})
        picture = f'<div class="picture photo"><img src="/images/research/{slug}.webp" alt="{attr(alt)}" style="object-position: {at}" /></div>'
        write(slug + '.html', page(slug, 'project', f'{names[slug]} | Pawana Shettigar', names[slug], about, share, alt, data, f'/images/research/{slug}.webp', picture, words))

    # the site map: a page keeps its date until its words change
    old, today = dict(re.findall(r'<loc>([^<]+)</loc>\s*<lastmod>([^<]+)</lastmod>', read('sitemap.xml'))), datetime.date.today().isoformat()
    changed = set(subprocess.run(['git', 'status', '--porcelain', '--untracked-files=all'], cwd=HERE, capture_output=True, text=True).stdout.split())
    rows = ''
    for file, url in [('index.html', SITE + '/')] + [(s + '.html', f'{SITE}/{s}') for s in list(POEMS) + PROJECTS]:
        rows += f'\t<url>\n\t\t<loc>{url}</loc>\n\t\t<lastmod>{today if file in changed or url not in old else old[url]}</lastmod>\n\t</url>\n'
    write('sitemap.xml', '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + rows + '</urlset>\n')
    print(len(POEMS), 'poems,', len(PROJECTS), 'projects and', len(SECTIONS), 'sections have their pages')


if __name__ == '__main__':
    make()
