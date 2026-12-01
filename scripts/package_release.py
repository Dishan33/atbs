"""Package an existing dist build with deterministic ZIP paths and timestamps."""
from pathlib import Path
import hashlib
import json
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / 'dist'
manifest = json.loads((DIST / 'release.json').read_text())
files = sorted((p for p in DIST.rglob('*') if p.is_file()), key=lambda p: p.relative_to(DIST).as_posix())
assert len(files) == manifest['files'] + 1, 'Rebuild dist before packaging'
digest = hashlib.sha256()
for path in files:
    relative = path.relative_to(DIST).as_posix()
    if relative == 'release.json':
        continue
    digest.update(relative.encode())
    digest.update(b'\0')
    digest.update(path.read_bytes())
    digest.update(b'\0')
assert digest.hexdigest()[:16] == manifest['id'], 'Release content changed; rebuild first'
output = ROOT / 'release'
output.mkdir(exist_ok=True)
archive = output / 'ignou-coursework.zip'
with ZipFile(archive, 'w', compression=ZIP_DEFLATED, compresslevel=9) as bundle:
    for path in files:
        info = ZipInfo(path.relative_to(DIST).as_posix(), date_time=(2026, 1, 1, 0, 0, 0))
        info.compress_type = ZIP_DEFLATED
        info.external_attr = 0o100644 << 16
        bundle.writestr(info, path.read_bytes())
with ZipFile(archive) as bundle:
    assert bundle.testzip() is None
    assert 'index.html' in bundle.namelist()
checksum = hashlib.sha256(archive.read_bytes()).hexdigest()
(output / 'ignou-coursework.zip.sha256').write_text(f'{checksum}  {archive.name}\n')
print(f'Packaged release {manifest["id"]}: {archive.name}, {archive.stat().st_size / 1e6:.1f} MB; ZIP integrity passed.')
