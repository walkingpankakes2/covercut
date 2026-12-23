"""Check the downloads as users receive them, independently of the builder."""
from base64 import b64decode, b64encode
from hashlib import sha256
from io import BytesIO
from pathlib import Path
import re
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
folder = ROOT / 'downloads'
readme = (ROOT / 'README.md').read_text(encoding='utf-8')
for name in ['Covercut.zip', 'Covercut.html']:
    assert f'./downloads/{name}?raw=1' in readme
    assert (folder / name).is_file()
for line in (folder / 'SHA256SUMS.txt').read_text().splitlines():
    digest, name = line.split('  ')
    assert sha256((folder / name).read_bytes()).hexdigest() == digest
html = (folder / 'Covercut.html').read_bytes()
assert b'<meta charset="utf-8">' in html[:1024]
for script in re.findall(rb"<script>(.*?)</script>", html, re.DOTALL):
    assert b"sha256-" + b64encode(sha256(script).digest()) in html[:1400]
match = re.search(rb'data:application/zip;base64,([A-Za-z0-9+/=]+)"', html)
assert match and b'<script src=' not in html and b'ARCHIVE_DATA' not in html
with ZipFile(BytesIO(b64decode(match[1], validate=True))) as extension, ZipFile(folder / 'Covercut.zip') as archive:
    assert not extension.testzip() and not archive.testzip()
    assert archive.read('Covercut.html') == html
    assert 'manifest.json' in extension.namelist()
    assert 'LICENSE' in extension.namelist()
    for entry in extension.namelist():
        assert archive.read('extension/' + entry) == extension.read(entry)
        path = ROOT / 'LICENSE' if entry == 'LICENSE' else ROOT / 'extension' / entry
        assert path.read_bytes() == extension.read(entry), entry
    assert set(name[10:] for name in archive.namelist() if name.startswith('extension/')) == set(extension.namelist())
    for name in ['Open-macOS.command','Open-Linux.sh']:
        assert archive.getinfo('desktop/' + name).external_attr >> 16 & 0o111
    assert b'\r\n' in archive.read('desktop/Open-Windows.cmd')
    assert all('..' not in Path(n).parts and not n.startswith('/') for n in archive.namelist())
print('Verified portable HTML, both extension copies, desktop launchers and download checksums.')
