"""Collects the licences of everything we ship into THIRD-PARTY.txt.

  python3 tools/notices.py CORE_METADATA.json LAB_METADATA.json APP_NODE_MODULES > THIRD-PARTY.txt
  python3 tools/notices.py --table ENGINE_WASM_METADATA.json PHASE_CLIENT > table/built/THIRD-PARTY.txt

The metadata files come from `cargo metadata --filter-platform wasm32-unknown-unknown`.
"""
import json, re, sys
from pathlib import Path

LIKE = re.compile(r"^(licen[cs]e|copying|notice|copyright|unlicense)", re.I)
packages = {}


def texts(folder):
    return [p.read_text(encoding="utf8", errors="replace").strip() for p in sorted(folder.iterdir()) if p.is_file() and LIKE.match(p.name)]


table = sys.argv[1] == "--table"
for file in sys.argv[2:3] if table else sys.argv[1:3]:
    meta = json.loads(Path(file).read_text())
    by_id = {p["id"]: p for p in meta["packages"]}
    nodes = {n["id"]: n for n in meta["resolve"]["nodes"]}
    todo, seen = [meta["resolve"]["root"] or next(i for i in nodes if by_id[i]["name"] == "engine-wasm")], set()
    while todo:
        i = todo.pop()
        if i in seen:
            continue
        seen.add(i)
        # Only what ends up in the file: not tools that run while building, not tests.
        todo += [d["pkg"] for d in nodes[i]["deps"] if any(k["kind"] is None for k in d["dep_kinds"])]
    for i in seen - {meta["resolve"]["root"]}:
        p = by_id[i]
        here = Path(p["manifest_path"]).parent
        found = texts(here)
        for up in here.parents[:3]:
            found = found or (texts(up) if p["name"].startswith("phase") or p["name"] in ("engine",) else [])
        packages[f"{p['name']} {p['version']}"] = (p["license"] or "see below", p["repository"] or "", found)
if not table:
    for name in ["react", "react-dom", "scheduler", "@fontsource-variable/commissioner", "@fontsource/grenze", *sorted("@supabase/" + p.name for p in (Path(sys.argv[3]) / "@supabase").iterdir())]:
        here = Path(sys.argv[3]) / name
        p = json.loads((here / "package.json").read_text())
        packages[f"{name} {p['version']}"] = (p.get("license", ""), p.get("homepage", ""), texts(here))
else:
    client = Path(sys.argv[3]).resolve()
    todo, seen = [(client, n) for n in json.loads((client / "package.json").read_text())["dependencies"]], set()
    while todo:
        home, name = todo.pop()
        # A package's own needs sit beside it, or further up, the way Node looks for them.
        here = next((p / "node_modules" / name for p in [home, *home.parents] if (p / "node_modules" / name).exists()), None)
        if not here or here.resolve() in seen:
            continue
        here = here.resolve()
        seen.add(here)
        p = json.loads((here / "package.json").read_text())
        repo = p.get("repository") or ""
        packages[f"{name} {p['version']}"] = (str(p.get("license") or ""), p.get("homepage") or (repo if isinstance(repo, str) else repo.get("url", "")), texts(here))
        todo += [(here, n) for n in p.get("dependencies", {})]

print("Lotusweft contains the work below. Thank you.\n")
said = {}
for name, (licence, url, found) in sorted(packages.items()):
    print(f"{name}  ({licence})  {url}".rstrip())
    for t in found:
        said.setdefault(t, []).append(name)
for t, names in said.items():
    print("\n" + "=" * 78 + "\n" + ", ".join(names) + "\n" + "-" * 78 + "\n" + t)
missing = [n for n, v in packages.items() if not v[2]]
print("no licence file found:", len(missing), missing, file=sys.stderr)
