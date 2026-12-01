#!/usr/bin/env python3
"""Writes the licence notices of everything built into the app.

Usage: python licenses.py <target-triple> <output-file>
"""
import json
import pathlib
import subprocess
import sys

target, output = sys.argv[1], sys.argv[2]
metadata = json.loads(
    subprocess.check_output(
        ["cargo", "metadata", "--format-version", "1", "--locked", "--filter-platform", target]
    )
)
# `cargo tree` knows which optional dependencies are really switched on.
tree = subprocess.check_output(
    ["cargo", "tree", "--locked", "--target", target, "-e", "normal", "--prefix", "none", "-f", "{p}"],
    text=True,
)
used = {(parts[0], parts[1].lstrip("v")) for parts in map(str.split, tree.splitlines()) if parts}
packages = sorted(
    (p for p in metadata["packages"] if (p["name"], p["version"]) in used and p["source"]),
    key=lambda p: (p["name"], p["version"]),
)

texts = {}  # licence text -> crates carrying it
listing = []
bare = []  # crates that ship no licence file
for package in packages:
    name = f'{package["name"]} {package["version"]}'
    listing.append(f'{name}: {package["license"] or "see its licence file"}')
    root = pathlib.Path(package["manifest_path"]).parent
    found = False
    for path in sorted(root.glob("*")) + sorted(root.glob("LICENSES/*")):
        if path.is_file() and path.name.upper().startswith(
            ("LICENSE", "LICENCE", "COPYING", "COPYRIGHT", "NOTICE", "UNLICENSE", "APACHE", "MIT", "GPL")
        ):
            text = path.read_text(encoding="utf-8", errors="replace").strip()
            texts.setdefault(text, []).append(name)
            found = True
    if not found:
        authors = ", ".join(package["authors"]) or "its authors"
        bare.append(f'{name}: {package["license"]}, by {authors} {package["repository"] or ""}')

out = [
    "Third-party software in PC Multitool Desktop",
    "",
    "Slint is used under the Slint Royalty-free Desktop, Mobile, and Web",
    "Applications License 2.0: https://slint.dev",
    "",
    *listing,
]
if bare:
    out += ["", "These ship no licence file. Their standard licence texts apply:", "", *bare]
for text, crates in texts.items():
    out += ["", "=" * 72, "Applies to: " + ", ".join(sorted(set(crates))), "=" * 72, "", text]
font = pathlib.Path(__file__).parent / "ui" / "fonts" / "LICENSE"
out += ["", "=" * 72, "Applies to: the JetBrains Mono Nerd Font", "=" * 72, "", font.read_text(encoding="utf-8").strip()]
pathlib.Path(output).write_text("\n".join(out) + "\n", encoding="utf-8")
print(f"{len(packages)} packages, {len(texts)} licence texts, without a file: {len(bare)}")
for line in bare:
    print(" ", line)
