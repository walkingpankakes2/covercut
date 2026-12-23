"""Rebuild the standalone editor, embedded extension and universal download."""
from base64 import b64encode
from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path
import re
from zipfile import ZipFile, ZipInfo, ZIP_STORED

ROOT = Path(__file__).resolve().parents[1]
APP = ROOT / "extension"
VERSION = json.loads((APP / "manifest.json").read_text(encoding="utf-8"))["version"]
FILES = (
    "manifest.json", "shared.js", "detect.js", "page.js", "worker.js", "bridge.js", "ui.js",
    "base.css", "popup.html", "popup.css", "popup.js",
    "assets/16.png", "assets/32.png", "assets/48.png", "assets/128.png",
    "studio/index.html", "studio/studio.css", "studio/studio.js",
    "studio/drawing.js", "studio/media.js", "studio/geometry.js",
    "studio/archive.js", "studio/tools.js",
)
LAUNCHERS = ("Open-Windows.cmd", "Open-macOS.command", "Open-Linux.sh")


def read(path):
    if path.is_symlink() or ROOT not in path.resolve().parents:
        raise ValueError(f"Unexpected path {path.name}")
    if path.suffix in (".png", ".zip"):
        return path.read_bytes()
    text = path.read_text(encoding="utf-8")
    if path.suffix == ".cmd":
        text = text.replace("\n", "\r\n")
    return text.encode()


def make_zip(files):
    stream = BytesIO()
    with ZipFile(stream, "w") as archive:
        for name, data in sorted(files.items()):
            info = ZipInfo(name, (2026, 1, 1, 0, 0, 0))
            info.create_system = 3
            info.external_attr = (0o100755 if name.endswith((".command", ".sh")) else 0o100644) << 16
            archive.writestr(info, data, compress_type=ZIP_STORED)
    with ZipFile(stream) as archive:
        if archive.testzip() or set(archive.namelist()) != set(files):
            raise ValueError("Invalid archive")
    return stream.getvalue()


def standalone(files, extension):
    html = files["studio/index.html"].decode()
    def inline_script(m):
        key = m[1].removeprefix("../") if m[1].startswith("../") else "studio/" + m[1]
        js = files[key].decode()
        if "</script" in js.lower():
            raise ValueError("Script contains a closing tag")
        return "<script>\n" + js + "\n</script>"
    for ref, key in [("../base.css","base.css"), ("studio.css","studio/studio.css")]:
        html = html.replace(f'<link rel="stylesheet" href="{ref}">', "<style>\n" + files[key].decode() + "</style>")
    html = re.sub(r'<script src="([^"]+)"></script>', inline_script, html)
    html = html.replace("../assets/48.png", "data:image/png;base64," + b64encode(files["assets/48.png"]).decode())
    panel = read(ROOT / "tools/standalone.html").decode().replace("ARCHIVE_DATA", b64encode(extension).decode())
    html = html.replace("<!-- standalone-extension-button -->", panel)
    script = """<script>
document.getElementById('get-extension').onclick = () => document.getElementById('extension-dialog').showModal();
</script>"""
    html = html.replace("</body>", script + "\n</body>")
    # Keep charset in the first 1024 bytes, even with the bundled MIT notice.
    hashes = " ".join("'sha256-" + b64encode(sha256(script.encode()).digest()).decode() + "'"
                      for script in re.findall(r"<script>(.*?)</script>", html, re.DOTALL))
    policy = (f"default-src 'none'; script-src {hashes}; style-src 'unsafe-inline'; "
              "img-src data: blob:; media-src blob:; base-uri 'none'; form-action 'none'")
    meta = '<meta charset="utf-8">'
    html = html.replace(meta, meta + '\n  <meta http-equiv="Content-Security-Policy" content="' + policy +
                        '">\n<!--\n' + files["LICENSE"].decode() + "\n-->")
    if '<script src=' in html or 'rel="stylesheet"' in html or 'data:application/zip;base64,' not in html:
        raise ValueError("Incomplete offline app")
    return html.encode()


def build():
    files = {name: read(APP / name) for name in FILES}
    files["LICENSE"] = read(ROOT / "LICENSE")
    extension = make_zip(files)
    app = standalone(files, extension)
    folder = ROOT / "downloads"
    folder.mkdir(exist_ok=True)
    (folder / "Covercut.html").write_bytes(app)
    package = {"Covercut.html": app, "START-HERE.txt": read(ROOT / "desktop/START-HERE.txt"),
               "LICENSE": files["LICENSE"], "PRIVACY.md": read(ROOT / "PRIVACY.md")}
    package.update({"extension/" + name: data for name, data in files.items()})
    package.update({"desktop/" + name: read(ROOT / "desktop" / name) for name in LAUNCHERS})
    universal = make_zip(package)
    (folder / "Covercut.zip").write_bytes(universal)
    sums = "".join(sha256(data).hexdigest() + "  " + name + "\n"
                   for name, data in [("Covercut.zip", universal), ("Covercut.html", app)])
    (folder / "SHA256SUMS.txt").write_bytes(sums.encode())
    print("Covercut", VERSION, "built in downloads/")
    print(sums)


if __name__ == "__main__":
    build()
