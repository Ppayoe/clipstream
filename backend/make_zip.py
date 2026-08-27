import zipfile
from pathlib import Path

backend_dir = Path("d:/ytpro/backend")
zip_path = Path("d:/ytpro/backend_deploy.zip")

if zip_path.exists():
    zip_path.unlink()

items_to_zip = [
    "app",
    "static_site",
    "main.py",
    "requirements.txt",
    "cookies.txt"
]

with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED) as zf:
    for item in items_to_zip:
        p = backend_dir / item
        if p.is_dir():
            for f in p.rglob("*"):
                if "__pycache__" in f.parts or ".pytest_cache" in f.parts:
                    continue
                rel_path = f.relative_to(backend_dir)
                zf.write(f, str(rel_path).replace("\\", "/"))
        elif p.is_file():
            zf.write(p, p.name)

print(f"Deployment ZIP created: {zip_path.name} ({zip_path.stat().st_size / 1024 / 1024:.2f} MB)")
