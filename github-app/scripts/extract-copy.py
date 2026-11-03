"""Extract authored HTML text for prose and quoted-code checks, excluding runtime and archived files."""
import json
from html.parser import HTMLParser
from pathlib import Path
import re
import sys


class Copy(HTMLParser):
    def __init__(self):
        super().__init__()
        self.hidden = 0
        self.code = 0
        self.prose = []
        self.quoted = []

    def handle_starttag(self, tag, attrs):
        if tag in ('script', 'style'):
            self.hidden += 1
        if tag == 'code':
            self.code += 1

    def handle_endtag(self, tag):
        if tag in ('script', 'style'):
            self.hidden = max(0, self.hidden - 1)
        if tag == 'code':
            self.code = max(0, self.code - 1)

    def handle_data(self, data):
        if not self.hidden and data.strip():
            (self.quoted if self.code else self.prose).append(data.strip())


project = Path(sys.argv[1])
copy = Copy()
for folder in ('candidates', 'compositions', 'thumbnails'):
    for file in sorted((project / folder).rglob('*.html')):
        copy.feed(file.read_text())
metadata = project / 'metadata'
(metadata / 'copy.json').write_text(json.dumps(copy.prose, ensure_ascii=False, indent=2) + '\n')
(metadata / 'code-copy.json').write_text(json.dumps(copy.quoted, ensure_ascii=False, indent=2) + '\n')
allowed = sorted(set(re.findall(r'\b[A-Z]{4,}\b', '\n'.join(copy.quoted))))
print(','.join(allowed))
