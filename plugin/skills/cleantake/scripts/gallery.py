"""Build the local packs gallery: every kept catalog item rendered with default settings, grouped by pack."""
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import webbrowser

from brand import ROOT, dependency

PREVIEW_SECONDS = 6.0
GROUNDS = {'light': '#e9ebef', 'dark': '#15171c'}
SNIPPET_START = 0.4


def cache_root():
    """Return the gallery cache folder for the installed engine version."""
    version = json.loads((dependency('hyperframes') / 'package.json').read_text())['version']
    base = Path(os.environ.get('XDG_CACHE_HOME') or Path.home() / '.cache')
    return base / 'cleantake' / 'gallery' / version


def engine_env(folder):
    """Return the engine environment: no telemetry and a temp dir that outlives the call."""
    temp = folder / 'tmp'
    temp.mkdir(parents=True, exist_ok=True)
    return dict(os.environ, DO_NOT_TRACK='1', TMPDIR=str(temp), TMP=str(temp), TEMP=str(temp))


def pack_sections():
    """Parse references/packs.md into the choosing table, scene intents, and each pack's roles and motion line."""
    text = (ROOT / 'references/packs.md').read_text()
    choose = []
    table = re.search(r'## Choosing a pack\n\n(.*?)\n\n', text, re.S).group(1).splitlines()[2:]
    for row in table:
        cells = [cell.strip().strip('`') for cell in row.strip('|').split('|')]
        choose.append(dict(zip(('pack', 'use', 'feel', 'default'), cells)))
    intents = []
    rows = re.search(r'\| The scene must show \| Reach for \|\n\|---\|---\|\n(.*?)\n\n', text, re.S).group(1)
    for row in rows.splitlines():
        show, reach = (cell.strip() for cell in row.strip('|').split('|'))
        intents.append({'show': show.replace('**', ''), 'items': re.findall(r'`([^`]+)`', reach)})
    sections = {}
    for match in re.finditer(r'### `([a-z-]+)`\n\n(.*?)(?=\n### |\n## )', text, re.S):
        roles, motion = [], ''
        for line in match.group(2).strip().split('\n- '):
            key, _, value = line.lstrip('- ').replace('\n  ', ' ').strip().partition(':')
            if key == 'Motion':
                motion = value.strip()
            else:
                roles.append({'role': key, 'items': re.findall(r'`([a-z0-9-]+)`', value)})
        sections[match.group(1)] = {'roles': roles, 'motion': motion}
    return choose, intents, sections


def install(name, project, env):
    """Install one catalog item into the scratch project and return its HTML path."""
    result = subprocess.run([dependency('hyperframes') / 'bin/hyperframes.mjs', 'add', name, '--dir', project, '--no-clipboard', '--json'],
                            env=env, capture_output=True, text=True)
    if result.returncode:
        raise ValueError(f'hyperframes add {name} failed: {result.stderr.strip() or result.stdout.strip()}')
    data = json.loads(result.stdout)
    return Path(next(p for p in data['written'] + data.get('preserved', []) if p.endswith(f'/{name}.html')))


def mounted_root(name, source, project, item, ground):
    """Return a root index that mounts a composition item full-frame for its preview."""
    seconds = min(float(item.get('duration') or 4), PREVIEW_SECONDS)
    size = item.get('dimensions') or {'width': 1920, 'height': 1080}
    width, height = size['width'], size['height']
    relative = source.relative_to(project)
    return f"""<!doctype html><html lang="en"><head><meta charset="utf-8"><title>{name}</title>
<script src="assets/vendor/gsap.min.js"></script>
<style>html,body{{margin:0}}#root{{position:relative;width:100%;height:100%;overflow:hidden;background:{ground}}}
.host{{position:absolute;left:0;top:0;width:{width}px;height:{height}px}}</style></head><body>
<div id="root" data-composition-id="preview" data-start="0" data-duration="{seconds}" data-width="{width}" data-height="{height}">
<div id="item" class="clip host" data-composition-id="{name}" data-composition-src="{relative}" data-start="0" data-duration="{seconds}" data-track-index="1" data-width="{width}" data-height="{height}"></div>
</div>
<script>window.__timelines=window.__timelines||{{}};window.__timelines.preview=gsap.timeline({{paused:true}});</script></body></html>"""


def snippet_root(name, source, ground, overrides):
    """Return a root index that pastes a snippet item inline and runs its documented timeline recipe."""
    text = source.read_text()
    match = re.search(r'<!--\s*Timeline integration[^\n]*\n(.*?)-->', text, re.S)
    lines = match.group(1).strip().splitlines() if match else []
    while lines and not re.match(r'\s*(var |let |const |tl\.|function |for |//)', lines[0]):
        lines.pop(0)
    recipe = overrides.get('recipe', {}).get(name, '\n'.join(lines))
    body = re.sub(r'^\s*<!--.*?-->', '', text[:match.start()] if match else text, count=1, flags=re.S)
    body += overrides.get('markup', {}).get(name, '')
    return f"""<!doctype html><html lang="en"><head><meta charset="utf-8"><title>{name}</title>
<script src="assets/vendor/gsap.min.js"></script>
<style>html,body{{margin:0}}#root{{position:relative;width:1920px;height:1080px;overflow:hidden;background:{ground};display:grid;place-items:center}}</style></head><body>
<div id="root" data-composition-id="preview" data-start="0" data-duration="4" data-width="1920" data-height="1080">
{body}
</div>
<script>window.__timelines=window.__timelines||{{}};const tl=gsap.timeline({{paused:true}});const startTime={SNIPPET_START};
{recipe}
tl.set({{}},{{}},4);window.__timelines.preview=tl;</script></body></html>"""


def render_preview(name, item, folder, overrides, env, kinds):
    """Record the item's kind in `kinds`, then render it into media/<name>.mp4 and posters/<name>.jpg."""
    project = folder / 'project'
    source = install(name, project, env)
    kind = 'block' if item.get('type') == 'block' else 'component'
    ground = GROUNDS['dark' if name in overrides.get('dark', []) else 'light']
    markup = re.sub(r'<!--.*?-->', '', source.read_text(), flags=re.S)
    if re.search(r'<[a-z][^>]*\sdata-composition-id=', markup):
        page = mounted_root(name, source, project, item, ground)
    else:
        kind = 'snippet'
        page = snippet_root(name, source, ground, overrides)
    kinds[name] = kind
    (project / 'index.html').write_text(page)
    raw = project / 'preview.mp4'
    log = folder / 'logs' / f'{name}.log'
    with log.open('w') as output:
        result = subprocess.run([dependency('hyperframes') / 'bin/hyperframes.mjs', 'render', project, '-o', raw, '--quality', 'draft', '--fps', '24', '--quiet'],
                                env=env, stdout=output, stderr=subprocess.STDOUT)
    if result.returncode or not raw.exists():
        raise ValueError(f'No preview at default settings. Log: logs/{name}.log')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', raw, '-an', '-vf', "scale='if(gt(iw,ih),640,-2)':'if(gt(iw,ih),-2,480)',fps=24",
                    '-c:v', 'libx264', '-preset', 'slow', '-crf', '30', '-pix_fmt', 'yuv420p', '-movflags', '+faststart',
                    folder / 'media' / f'{name}.mp4'], check=True)
    seconds = float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', raw],
                                   capture_output=True, text=True, check=True).stdout.strip())
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', f'{seconds * 0.6:.2f}', '-i', raw, '-frames:v', '1', '-update', '1',
                    '-vf', 'scale=640:-2:in_range=tv:out_range=pc,format=yuvj420p', '-q:v', '6', folder / 'posters' / f'{name}.jpg'], check=True)
    raw.unlink()


def gallery(a):
    """Render missing previews into the cache, write the gallery page, and open it."""
    record = json.loads((ROOT / 'references/catalog.json').read_text())
    overrides = record.get('gallery', {})
    folder = cache_root()
    for sub in ('project/assets/vendor', 'media', 'posters', 'logs'):
        (folder / sub).mkdir(parents=True, exist_ok=True)
    shutil.copy(dependency('gsap') / 'dist/gsap.min.js', folder / 'project/assets/vendor/gsap.min.js')
    env = engine_env(folder)
    listing = subprocess.run([dependency('hyperframes') / 'bin/hyperframes.mjs', 'catalog', '--json'], env=env, capture_output=True, text=True, check=True)
    data = json.loads(listing.stdout)
    entries = {item['name']: item for item in (data if isinstance(data, list) else data.get('results', []))}
    kinds_path = folder / 'kinds.json'
    kinds = json.loads(kinds_path.read_text()) if kinds_path.exists() else {}
    names = [name for value in record['categories'].values() for name in value['keep']]
    failed = {}
    todo = [n for n in names if a.refresh or not (folder / 'media' / f'{n}.mp4').exists()]
    for index, name in enumerate(todo, 1):
        try:
            render_preview(name, entries.get(name, {}), folder, overrides, env, kinds)
            print(f'[{index}/{len(todo)}] {name}')
        except (ValueError, StopIteration, subprocess.CalledProcessError) as error:
            failed[name] = str(error)
            print(f'[{index}/{len(todo)}] {name}: {error}')
        kinds_path.write_text(json.dumps(kinds, indent=1))
    choose, intents, sections = pack_sections()
    notes = overrides.get('notes', {})
    categories = []
    for key, value in record['categories'].items():
        items = []
        for name in value['keep']:
            entry = entries.get(name, {})
            first = re.split(r'(?<=[.!?])\s', entry.get('description', ''))[0][:220]
            items.append({'name': name, 'desc': first, 'kind': kinds.get(name, 'component'), 'note': notes.get(name, ''),
                          'ready': (folder / 'media' / f'{name}.mp4').exists(), 'error': failed.get(name, ''),
                          'packs': [p for p, s in sections.items() if any(name in r['items'] for r in s['roles'])]})
        categories.append({'key': key, 'label': value['label'], 'items': items})
    page = {'engine': record['engine'], 'method': overrides.get('method', ''), 'reviewed': record['reviewed'], 'kept': len(names), 'total': record['items'],
            'packs': sections, 'choose': choose, 'intents': intents, 'cats': categories}
    template = (ROOT / 'assets/gallery/index.html').read_text()
    index = folder / 'index.html'
    index.write_text(template.replace('__DATA__', json.dumps(page).replace('</', '<\\/')))
    print(f'Gallery: {index.as_uri()}')
    if failed:
        print(f'{len(failed)} preview(s) failed: {", ".join(failed)}. Logs are in {folder / "logs"}.')
    if a.open:
        webbrowser.open(index.as_uri())
