"""Extract authored HTML text for prose and quoted-code checks, excluding runtime and archived files."""
import json
from html.parser import HTMLParser
from pathlib import Path
import sys


class Copy(HTMLParser):
    def __init__(self):
        super().__init__()
        self.hidden = 0
        self.code = 0
        self.path = False
        self.prose = []
        self.quoted = []

    def handle_starttag(self, tag, attrs):
        if tag in ('script', 'style'):
            self.hidden += 1
        if tag == 'code':
            self.code += 1
        if tag == 'div' and 'path' in dict(attrs).get('class', '').split():
            self.path = True

    def handle_endtag(self, tag):
        if tag in ('script', 'style'):
            self.hidden = max(0, self.hidden - 1)
        if tag == 'code':
            self.code = max(0, self.code - 1)
        if tag == 'div':
            self.path = False

    def handle_data(self, data):
        if not self.hidden and data.strip():
            (self.quoted if self.code or self.path else self.prose).append(data.strip())


project = Path(sys.argv[1])
copy = Copy()
for folder in ('candidates', 'compositions', 'thumbnails'):
    for file in sorted((project / folder).rglob('*.html')):
        copy.feed(file.read_text())
metadata = project / 'metadata'
(metadata / 'copy.json').write_text(json.dumps(copy.prose, ensure_ascii=False, indent=2) + '\n')
(metadata / 'code-copy.json').write_text(json.dumps(copy.quoted, ensure_ascii=False, indent=2) + '\n')
