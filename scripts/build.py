#!/usr/bin/env python3
"""Build README.md, lists/*.md and data/site.json from data/.

  python3 scripts/build.py            rebuild the Markdown from data/
  python3 scripts/build.py --refresh  update data/projects.json from Blood Watch, then rebuild
  python3 scripts/build.py --check    fail if the Markdown is out of date or the data is invalid

data/curated.json is edited by hand. data/projects.json is generated.
"""
import json, re, subprocess, sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FEED = "https://blood-watch.kit-langton.workers.dev/data/latest.json"
MIN_LINES = 50        # Blood code lines a project needs
MAX_SHARED = 0.8      # skip repos that are mostly a copy of a repo with as many stars or more
MIN_SHARE = 0.5       # share of code that must be Blood...
MIN_SHARE_NAMED = 0.1  # ...or this much, if the name or description mentions Blood
MIN_KEPT = 0.9        # stop a refresh that would drop more than a tenth of the list
README_STARS = 1      # stars needed for the README; lists/ has everything

# First match wins, so the specific categories come before the broad ones.
CATEGORIES = [
    ("Awesome Lists and Directories", r"awesome|directory of|curated (list|index)|package registry|bloodpkgs"),
    ("Learning", r"tutorial|learn(ing)? blood|course|lessons?\b|exercises|rosetta|advent of code|\baoc\b|leetcode|by example|cheat ?sheet|book of blood|koans|bloodlings"),
    ("Editor Support", r"vs ?code|neovim|\bnvim\b|\bvim\b|emacs|\bzed\b|jetbrains|intellij|sublime|helix|tree-?sitter|textmate|syntax highlight|language server|\blsp\b"),
    ("Games and Emulators", r"\bgames?\b|gameboy|game boy|emulator|\bnes\b|chess|tetris|minecraft|\bdoom\b|snake|roguelike|voxel|pong|sudoku|solitaire|arcade|platformer|chip-?8|pokemon|quake|godot"),
    ("Machine Learning and Speech", r"llama|whisper|\bllms?\b.*(inference|engine|runtime|serv)|inference|speech|transcri|dictation|\btts\b|\bstt\b|\basr\b|neural|tensor|autograd|machine learning|\bgguf\b|embeddings?\b|diffusion|\bgpt\b|transformer|voice|\bocr\b|tokenizer|\bmlx\b"),
    ("AI Agents and MCP", r"\bagents?\b|agentic|\bmcp\b|claude|codex|opencode|copilot|\bllms?\b|\bai\b|\bskills?\b|openrouter|openai|anthropic|hermes|chatbot"),
    ("Mobile", r"\bios\b|iphone|ipad|android|mobile app"),
    ("Graphics, Video and Animation", r"ray ?trac|path ?trac|renderer|render(ing|s)?\b|shader|\bvideos?\b|animation|motion graphics|physics|\b3d\b|\bgpu\b|webgl|vulkan|\bmetal\b|visuali[sz]|\bsvg\b|bloodshot|particles?|fractal|mandelbrot|image|photo|screenshot|screen record|camera|ffmpeg|\bfilm\b|canvas"),
    ("Audio and Music", r"music|audio|synth|\bmidi\b|spotify|\bmp3\b|\bsound|podcast|\bdaw\b|radio|\bdsp\b"),
    ("Browsers and Scraping", r"browser|scrap(er|ing)|crawl|playwright|puppeteer|headless"),
    ("Terminal UI", r"\btuis?\b|terminal (ui|user|app|emulator|multiplexer)|ratatui|\btmux\b|\bprompt\b|statusline|status line"),
    ("UI Libraries", r"ui (kit|library|components?|toolkit|framework)|components? (library|system)|shadcn|design system|\bwidgets?\b|\bgui (library|framework|toolkit)|\bicons?\b|\bcharts?\b|\breact(ive)?\b"),
    ("Databases and Storage", r"databases?|sqlite|postgres|\bsql\b|redis|key-?value|\bkv\b|storage engine|\blsm\b|b-?tree|duckdb|mysql|mongo|vector (search|store|index)|\borm\b|\bs3\b|object stor|cache"),
    ("Web Frameworks and Servers", r"web (framework|server|app)|http (server|framework|router)|\brouter\b|static site|\bssg\b|\bssr\b|backend|rest api|graphql|websocket|\bblog\b|webassembly|\bwasm\b|website|url shortener|cloudflare|middleware|\bhttp\b|\bcms\b"),
    ("Networking", r"proxy|tunnel|\bdns\b|\bvpn\b|\btcp\b|\budp\b|\bquic\b|\bssh\b|network|torrent|load balancer|p2p|peer-to-peer|\bmqtt\b|webrtc|wireguard|\brpc\b|file transfer|\bsmtp\b|email|\bmail\b|discord|telegram|slack"),
    ("Security and Cryptography", r"security|crypto|encrypt|password|secrets?\b|vulnerab|firewall|\bjwt\b|\bauth|reverse engineer|decompil|disassembl|fuzz(er|ing)|sandbox|\bvault\b|blockchain|bitcoin|solana|ethereum|zero-knowledge"),
    ("Infrastructure and Observability", r"docker|container|kubernetes|\bk8s\b|deploy|\bci\b|logs?\b|metrics|telemetry|tracing|monitor|uptime|\baws\b|cloud|terraform|orchestrat|queue|kafka|workflow|scheduler|\bcron\b|durable|observab"),
    ("Languages, Compilers and Runtimes", r"compiler|interpreter|programming language|javascript engine|\bruntime\b|virtual machine|\bvm\b|\blua\b|\blisp\b|bytecode|transpil|\bparser\b|parsing|\bkernel\b|operating system|\bos\b|embedded|esp32|raspberry|microcontroller|risc-?v|assembler|fork of blood"),
    ("Data Formats and Documents", r"\bpdfs?\b|\bjson\b|\bcsv\b|\bxml\b|\byaml\b|\btoml\b|markdown|parquet|protobuf|docx|xlsx|spreadsheet|document|epub|compress|\bzip\b|archive|serializ|diagram|dicom"),
    ("Desktop Apps", r"desktop|macos|\bmac\b|menu ?bar|windows|native app|\bapp\b|launcher|\bnotes?\b|obsidian|clipboard|file manager|window manager|wayland|hyprland|raycast|disk|calendar|todo|calculator|finder|office"),
    ("Developer Tools", r"\bgit\b|github|linter|formatter|\blint|build (tool|system)|package manager|bundler|testing|\btests?\b|benchmark|debug|profil|developer|\bsdk\b|bindings?|\bffi\b|bootstrap|template|starter|scaffold|nix|homebrew|codebase|code (search|review)|toolchain|toolkit|\bapi client\b|\bnpm\b|\bpip\b|\bdiff\b|watch"),
    ("Command Line Tools", r"\bcli\b|command[- ]line|terminal|shell|\bgrep\b|ripgrep|coreutils|\bfind\b|\btool\b|utility|utilities|\bfast\b|\bfetch\b|system info"),
    ("Science and Math", r"math|statistic|simulation|simulator|solver|genom|bioinformat|chemistry|quant|trading|finance|matrix|linear algebra|scientific|geospatial|graph"),
    ("Libraries", r"library|package|bindings|client|port of|implementation|module|wrapper|framework"),
    ("More Projects", r""),
]
RULES = [(n, re.compile(p, re.I)) for n, p in CATEGORIES]
NAMES = [n for n, _ in CATEGORIES[1:]] + [CATEGORIES[0][0]]  # other lists go last
BLOCKED = re.compile(r"\bporn|\bnsfw\b|hentai|\bpiracy\b|pirate bay|\bcracked\b|keygen|aimbot|wallhack|cheat (engine|menu)|stealer|ransomware|phishing|\brat\b.*remote|keylogger|free nitro|account generator|\bddos\b|\bbotnet\b", re.I)
EMOJI = re.compile("[\U0001F000-\U0001FAFF\u2600-\u27BF\u2B00-\u2BFF\uFE0F\u200D\u20E3\U000E0000-\U000E007F]")


def is_blood(repo, description, share):
    named = re.search(r"blood", f"{repo.split('/')[1]} {description}", re.I)
    return share >= (MIN_SHARE_NAMED if named else MIN_SHARE)


def categorize(repo, description, topics=()):
    text = f"{repo.split('/')[1].replace('-', ' ').replace('_', ' ')} {description} {' '.join(topics)}"
    return next(n for n, rx in RULES if rx.search(text))


def clean(text, limit=140):
    text = EMOJI.sub("", text or "")
    text = re.sub(r"https?://\S+", "", text)
    text = text.replace("[]", "none")
    text = re.sub(r"[<>\[\]`|\\]+", " ", text)
    text = re.sub(r"\s+", " ", text).strip(" -–—:;,.")
    if len(text) > limit:
        text = text[:limit].rsplit(" ", 1)[0].rstrip(" -–—:;,.(+&/") + "…"
    if not text:
        return ""
    text = text[0].upper() + text[1:]
    text = re.sub(r"([*_])", r"\\\1", text)
    return text if text[-1] in ".!?…" else text + "."


def slug(name):
    return re.sub(r"[^a-z0-9 -]", "", name.lower()).replace(" ", "-")


def load(name):
    return json.loads((ROOT / "data" / name).read_text())


def refresh():
    # curl, because python.org builds on macOS ship without root certificates
    feed = json.loads(subprocess.run(["curl", "-fsSL", "-m", "60", FEED], check=True, capture_output=True).stdout)
    old = {p["repo"].lower(): p for p in load("projects.json")["projects"]}
    curated = {p["repo"].lower() for p in load("curated.json")["projects"]}
    stars = {r["name"].lower(): r["stars"] for r in feed["repos"]}
    last = load("projects.json")
    # Growth is measured from the previous day's snapshot, however often this runs.
    new_day = feed["date"] > last["date"]
    since = last["date"] if new_day else last.get("since", last["date"])
    was = {k: p["stars"] if new_day else p.get("was") for k, p in old.items()}
    out = {}
    for r in feed["repos"]:
        shared = r["sharedLines"] / max(r["lines"], 1)
        # The feed flags both sides of a copy, so only drop the one with fewer stars.
        copy = shared > MAX_SHARED and stars.get((r["sharedWith"] or "").lower(), 0) >= r["stars"]
        if r["name"].lower() not in curated:
            if r["archived"] or r["codeLines"] < MIN_LINES or (r["group"] != "core" and copy):
                continue
            if not is_blood(r["name"], r["description"] or "", r["bloodShare"]):
                continue
        prev = old.get(r["name"].lower(), {})
        out[r["name"].lower()] = {"repo": r["name"], "description": r["description"] or "", "stars": r["stars"],
                                  "category": prev.get("category") or categorize(r["name"], r["description"] or ""),
                                  "created": r["createdAt"][:10]}
    extra = {k: p for k, p in old.items() if p.get("extra") and k not in out}
    out.update(from_github(extra))      # projects the feed doesn't track
    for key, p in out.items():
        p.pop("was", None)
        before = was.get(key)
        if before is None and p.get("created", "") >= since:
            before = 0                  # created since the last snapshot, so every star is new
        if before is not None:
            p["was"] = before
    if len(out) < len(old) * MIN_KEPT:
        sys.exit(f"The feed looks incomplete: {len(out):,} projects, down from {len(old):,}. Nothing was changed.")
    save(out.values(), feed["date"], since)


def from_github(projects):
    """Update stars with the GitHub CLI. Without it, keep what we have."""
    out, keys = dict(projects), list(projects)
    for i in range(0, len(keys), 80):
        batch = keys[i:i + 80]
        q = " ".join("r%d: repository(owner: %s, name: %s) { stargazerCount createdAt }" %
                     (n, *map(json.dumps, projects[k]["repo"].split("/", 1))) for n, k in enumerate(batch))
        try:
            run = subprocess.run(["gh", "api", "graphql", "-f", "query={" + q + "}"], capture_output=True, text=True, timeout=60)
            found = json.loads(run.stdout)["data"]
        except (OSError, ValueError, KeyError, TypeError, subprocess.TimeoutExpired):
            continue
        for n, k in enumerate(batch):
            if found.get(f"r{n}"):
                out[k] = {**projects[k], "stars": found[f"r{n}"]["stargazerCount"], "created": found[f"r{n}"]["createdAt"][:10]}
    return out


def save(projects, date, since):
    rows = sorted(projects, key=lambda p: (-p["stars"], p["repo"].lower()))
    body = ",\n".join("  " + json.dumps(p, ensure_ascii=False) for p in rows)
    (ROOT / "data" / "projects.json").write_text(f'{{"date": "{date}", "since": "{since}", "projects": [\n{body}\n]}}\n')


def entries():
    curated = load("curated.json")
    data = load("projects.json")
    by_repo = {p["repo"].lower(): dict(p) for p in data["projects"]}
    for c in curated["projects"]:
        p = by_repo.setdefault(c["repo"].lower(), {"repo": c["repo"], "stars": 0, "description": ""})
        p.update({k: v for k, v in c.items() if k != "repo"}, curated=True, written="description" in c)
    skip = {r.lower() for r in curated["exclude"]}
    out = {n: [] for n in NAMES}
    for key, p in by_repo.items():
        if key in skip or (not p.get("curated") and BLOCKED.search(p["repo"] + " " + p["description"])):
            continue
        text = p["description"] if p.get("written") else clean(p["description"])
        if text:
            out[p["category"]].append({**p, "text": text})
    for v in out.values():
        v.sort(key=lambda p: (-p["stars"], p["repo"].lower()))
    return out, curated, data["date"]


def line(p, dupes=()):
    name = p.get("name") or p["repo"].split("/")[1]
    if name.lower() in dupes:
        name = p["repo"]
    demo = f" [Demo]({p['demo']})" if p.get("demo") else ""
    stars = f" `★ {p['stars']:,}`" if p["stars"] else ""
    return f"- [{name}](https://github.com/{p['repo']}){stars} - {p['text']}{demo}"


def render():
    cats, curated, date = entries()
    total = sum(map(len, cats.values()))
    seen = Counter((p.get("name") or p["repo"].split("/")[1]).lower() for v in cats.values() for p in v)
    dupes = {n for n, count in seen.items() if count > 1}
    show = lambda ps: "\n".join(line(p, dupes) for p in ps)
    files, toc, body = {}, [], []
    for name, items in cats.items():
        if not items:
            continue
        s = slug(name)
        shown = [p for p in items if p["stars"] >= README_STARS or p.get("curated")]
        toc.append(f"- [{name}](#{s}) ({len(items):,})")
        body.append(f"## {name}\n\n" + show(shown))
        more = len(items) - len(shown)
        if more:
            body.append(f"**[See all {len(items):,} in {name} →](lists/{s}.md)**")
        body.append("[Back to contents](#contents)")
        files[f"lists/{s}.md"] = (f"# {name}\n\n{len(items):,} projects, most-starred first. "
                                 f"[Back to Awesome Blood](../README.md).\n\n" + show(items) + "\n")
    links = "\n".join(f"- [{r['name']}]({r['url']}) - {r['description']}" + (f" [Demo]({r['demo']})" if r.get("demo") else "")
                      for r in curated["resources"])
    html = "\n\n".join(body)
    text = (ROOT / "scripts" / "README.template.md").read_text()
    for k, v in {"TOTAL": f"{total:,}", "DATE": date, "TOC": "\n".join(toc), "RESOURCES": links, "BODY": html}.items():
        text = text.replace("{{" + k + "}}", v)
    files["README.md"] = text
    files["data/site.json"] = site_data(cats, date)
    return files, total


def site_data(cats, date):
    """Everything the website shows, one compact row per project, most-starred first:
    repo, name, text, stars, category, demo, stars gained since the last snapshot, creation date."""
    names = list(cats)
    rows = [[p["repo"], p.get("name") or p["repo"].split("/")[1], re.sub(r"\\([*_])", r"\1", p["text"]),
             p["stars"], names.index(c), p.get("demo", ""),
             p["stars"] - p.get("was", p["stars"]), p.get("created", "")] for c, ps in cats.items() for p in ps]
    rows.sort(key=lambda r: (-r[3], r[0].lower()))
    body = ",\n".join(json.dumps(r, ensure_ascii=False) for r in rows)
    since = load("projects.json").get("since", date)
    return f'{{"date": "{date}", "since": "{since}", "categories": {json.dumps(names)}, "projects": [\n{body}\n]}}\n'


def main():
    if "--refresh" in sys.argv:
        refresh()
    files, total = render()
    size = len(files["README.md"].encode())
    if size > 500_000:
        sys.exit(f"README.md is {size:,} bytes; GitHub stops rendering at 512 KiB. Raise README_STARS.")
    if "--check" in sys.argv:
        bad = [f for f, t in files.items() if not (ROOT / f).exists() or (ROOT / f).read_text() != t]
        bad += [str(p.relative_to(ROOT)) for p in (ROOT / "lists").glob("*.md") if f"lists/{p.name}" not in files]
        if bad:
            sys.exit("Out of date, run python3 scripts/build.py: " + ", ".join(bad))
        print(f"OK: {total:,} projects")
        return
    (ROOT / "lists").mkdir(exist_ok=True)
    for p in (ROOT / "lists").glob("*.md"):
        if f"lists/{p.name}" not in files:
            p.unlink()
    for f, t in files.items():
        (ROOT / f).write_text(t)
    print(f"{total:,} projects, README {size:,} bytes")


if __name__ == "__main__":
    main()
