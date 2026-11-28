from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
from tempfile import NamedTemporaryFile

ROOT = Path(__file__).resolve().parents[1]
backend = Path("src/main/backend")
target = ROOT / "target" / "studio-backend.zip"
target.parent.mkdir(exist_ok=True)
entries = [
    *((backend / name, backend / name) for name in (
        "src", "scripts", "resources", "migrations", "package.json", "package-lock.json",
        "requirements.txt", "tsconfig.json", ".env.example"
    )),
    *((Path("src/shared") / name, Path("src/shared") / name)
      for name in ("types.ts", "voices.ts", "edit.ts", "narration.ts")),
    (Path(".agents/skills"), Path(".agents/skills")),
    (Path("src/main/frontend/public/studio-fonts"), Path("storage/templates/pro-fonts")),
    *((Path(name), Path(name)) for name in (
        "workflows/n8n-video-generation.json", "scripts/setup-n8n.mjs", "docker-compose.yml", "README.md",
        "THIRD_PARTY_LICENSES.md", "THIRD_PARTY_NOTICES.txt"
    )),
]
with NamedTemporaryFile(dir=target.parent, suffix=".zip", delete=False) as tmp:
    temp = Path(tmp.name)
try:
    with ZipFile(temp, "w", ZIP_DEFLATED) as archive:
        for source, destination in entries:
            source = ROOT / source
            if source.is_dir():
                for file in sorted(source.rglob("*")):
                    if file.is_file() and "__pycache__" not in file.parts:
                        archive.write(file, destination / file.relative_to(source))
            else:
                archive.write(source, destination)
    temp.replace(target)
finally:
    temp.unlink(missing_ok=True)
print(target)
