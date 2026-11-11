#!/usr/bin/env python3
"""Prepare local brand assets for Hyperframes without changing authored HTML."""
import argparse
import json
from pathlib import Path
import shutil
import sys
import uuid

ROOT = Path(__file__).resolve().parent.parent
ENGINE_TOKENS = {
    'bg': ('ground', ''), 'fg': ('ink', ''), 'surface': ('card', ''), 'border': ('line', ''),
    'muted': ('mute', ''), 'brand': ('accent', ''), 'accent-2': ('accent2', ''),
    'font-display': ('display', ', system-ui, sans-serif'), 'font-body': ('text', ', system-ui, sans-serif'),
    'font-mono': ('mono', ', ui-monospace, monospace'),
}


def dependency(name):
    """Locate the pinned dependency in a standalone install or parent workspace."""
    expected = json.loads((ROOT / 'package.json').read_text())['dependencies'].get(name)
    for parent in (ROOT, *ROOT.parents):
        folder = parent / 'node_modules' / name
        manifest = folder / 'package.json'
        if manifest.is_file() and (not expected or json.loads(manifest.read_text())['version'] == expected):
            return folder
    raise ValueError(f'Missing pinned dependency {name}; run setup.sh')


def contrast(a, b):
    def luminance(hex_color):
        rgb = [int(hex_color.lstrip('#')[i:i + 2], 16) / 255 for i in (0, 2, 4)]
        return sum((c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4) * w
                   for c, w in zip(rgb, (.2126, .7152, .0722)))
    x, y = sorted((luminance(a), luminance(b)))
    return (y + .05) / (x + .05)


def brand_pack(name, start):
    """Return the repository's own copy of brand kit `name` found beside `start` or its parents, else the bundled preset."""
    for folder in (start, *start.parents):
        local = folder / 'templates' / name
        if (local / 'look-light.json').is_file():
            return local
    return ROOT / 'assets/brands' / name


def adopt(pack, library):
    """Copy a bundled brand preset into a repository template library once, so CleanTake and clean_video share one copy."""
    if pack.parent != ROOT / 'assets/brands':
        return pack
    target = library / pack.name
    if not target.exists():
        shutil.copytree(pack, target)
        manifest = {'schema': 2, 'id': uuid.uuid4().hex[:16], 'kind': 'brand', 'name': pack.name.replace('-', ' ').title(), 'entry': 'README.md'}
        (target / 'template.json').write_text(json.dumps(manifest, indent=2) + '\n')
    return target


def prepare(out, *, pack=None, theme='light', font_dir=None):
    look_path = pack / f'look-{theme}.json' if pack else ROOT / 'assets/looks' / f'{theme}.json'
    look = json.loads(look_path.read_text())
    colors, types = look['color'], look['type']
    if contrast(colors['ink'], colors['ground']) < 4.5:
        raise ValueError(f'apply {look_path}: text contrast is below 4.5:1; adjust ink or ground')
    # Default faces ship with the package, not inside any brand pack.
    font_sources = ROOT / 'assets' / 'fonts'
    fonts = {'Inter': [(100, 900, font_sources / 'Inter.ttf')],
             'Geist Mono': [(100, 900, font_sources / 'GeistMono.ttf')]}
    display = types['display']
    preferred = display.get('preferred_face')
    if font_dir and not preferred:
        raise ValueError('apply fonts: no preferred_face in this look; remove --font-dir')
    if preferred:
        folder = font_dir or pack / 'assets/fonts'
        weights = {'Regular': 400, 'Medium': 500, 'SemiBold': 600, 'Bold': 700, 'Heavy': 900}
        available = [(w, w, folder / f'{preferred}-{name}.otf') for name, w in weights.items()
                     if (folder / f'{preferred}-{name}.otf').is_file()]
        if not available and font_dir:
            raise ValueError(f'apply fonts: no full {preferred} fonts in {folder}; supply OTF files')
        if available:
            requested = display['weight']
            weight = min((w for w, _, _ in available), key=lambda w: (abs(w - requested), -w))
            display.update(face=preferred, weight=weight)
            fonts[preferred] = available
            if weight != requested:
                print(f'brand: {preferred} {requested} unavailable; using {weight}', file=sys.stderr)
        else:
            print(f'brand: {preferred} unavailable; draft uses Inter headings', file=sys.stderr)
    # Any variable TTF a pack ships is available to any role, keyed by the face name in its
    # look file. This is how a pack brings its own mono or body face, not only a display one.
    if pack:
        for source in sorted((pack / 'assets/fonts').glob('*.ttf')):
            fonts.setdefault(source.stem.replace('-', ' '), [(100, 900, source)])
    for role in types.values():
        if role['face'] not in fonts:
            raise ValueError(f"apply fonts: unsupported face {role['face']}; add {role['face']}.ttf "
                             f"to the pack's assets/fonts, or use Inter or Geist Mono")
    # Ship only the faces this look actually uses. A pack with its own mono should not drag
    # the package defaults into every project.
    fonts = {face: variants for face, variants in fonts.items()
             if face in {role['face'] for role in types.values()}}
    for variants in fonts.values():
        for _, _, source in variants:
            if not source.is_file():
                raise ValueError(f'apply fonts: missing {source}; restore bundled fonts')
    # Full files retain coverage for later copy edits. No PDF subset extraction.
    destination = out / 'assets/fonts'
    destination.mkdir(parents=True, exist_ok=True)
    css = []
    for face, variants in fonts.items():
        for low, high, source in variants:
            shutil.copy2(source, destination / source.name)
            weight = str(low) if low == high else f'{low} {high}'
            css.append(f'@font-face {{ font-family: {json.dumps(face)}; src: url("../assets/fonts/{source.name}"); font-weight: {weight}; font-style: normal; }}')
    # Each shipped font carries its own licence, named <font stem>-OFL.txt beside it.
    licences = [p.with_name(f'{p.stem}-OFL.txt') for variants in fonts.values() for _, _, p in variants]
    for source in [p for p in licences if p.is_file()]:
        shutil.copy2(source, destination / source.name)
    # Only a selected pack contributes brand assets. With the default look the film carries no
    # logo at all: the subject's own marks are evidence the author gathers and places, never
    # something the tool injects.
    if pack and (pack / 'assets').is_dir():
        shutil.copytree(pack / 'assets', out / 'assets/brand', dirs_exist_ok=True)
    tokens = [f'  --{name}: {value};' for name, value in colors.items()]
    for name, role in types.items():
        tokens += [f'  --{name}: {json.dumps(role["face"])};',
                   f'  --{name}-weight: {role["weight"]};',
                   f'  --{name}-tracking: {role["tracking"]}em;']
    tokens += [f'  --{engine}: var(--{ours}){fallback};' for engine, (ours, fallback) in ENGINE_TOKENS.items()
               if ours in colors or ours in types]
    css += [':root {\n' + '\n'.join(tokens) + '\n}',
            'html, body { background: var(--ground); color: var(--ink); font-family: var(--text); font-synthesis: none; }']
    if pack and (pack / 'brand.css').exists():
        css.append((pack / 'brand.css').read_text())
        if theme == 'dark':
            css.append(':root { --body: var(--ink); --page-gradient: var(--ground); --card-surface: var(--card); --border-surface: var(--line); --callout-surface: var(--deep); --row-surface: var(--deep); }')
    (out / 'styles').mkdir(exist_ok=True)
    (out / 'styles/brand.css').write_text('\n'.join(css) + '\n')
    (out / 'metadata').mkdir(exist_ok=True)
    (out / 'metadata/brand.json').write_text(json.dumps(look, indent=2) + '\n')
    print(f'brand: {look["name"]}; {display["face"]} {display["weight"]}; authored HTML unchanged')
    return look


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    group = ap.add_mutually_exclusive_group()
    group.add_argument('--brand', help='a pack name under assets/brands/; omit for the default look')
    group.add_argument('--brand-dir', type=Path, help='a brand pack outside the package')
    ap.add_argument('--theme', choices=('light', 'dark'), default='light')
    ap.add_argument('--out', type=Path, required=True)
    ap.add_argument('--font-dir', type=Path)
    a = ap.parse_args()
    pack = a.brand_dir or (brand_pack(a.brand, a.out.resolve()) if a.brand else None)
    if pack and not pack.is_dir():
        ap.error(f'select brand {pack}: no such pack; see assets/brands/ or pass --brand-dir')
    try:
        prepare(a.out, pack=pack, theme=a.theme, font_dir=a.font_dir)
    except (OSError, ValueError, KeyError) as e:
        ap.error(f'prepare brand for {a.out}: {e}; check the brand pack and fonts')


if __name__ == '__main__':
    main()
