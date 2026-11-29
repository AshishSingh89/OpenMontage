#!/usr/bin/env python3
"""Copy a finished prompt file into prompts/ and print the command that starts the work.

Usage: python3 tools/pull_prompt.py <path-to-prompt.md> [--no-run]

After you confirm, the file is copied into prompts/ and claude is launched to read it and
follow it. Pass --no-run to copy only and just print the command.

Standard library only. Never searches for files, never moves/edits/deletes the original,
never overwrites anything in prompts/.
"""
from __future__ import annotations

import argparse
import re
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PROMPTS_DIR = ROOT / "prompts"
NAME_RE = re.compile(r"^.+_prompt_\d{3}(?: \(\d+\))?\.md$")
USAGE = "usage: make pull-prompt FILE=~/Downloads/<name>_prompt_NNN.md   (add NORUN=1 to copy only)"


def fail(msg: str) -> "None":
    print(f"STOP: {msg}", file=sys.stderr)
    sys.exit(1)


def header_value(text: str, key: str) -> str:
    for line in text.splitlines()[:12]:
        if line.lower().startswith(f"- {key.lower()}:"):
            return line.split(":", 1)[1].strip()
    return "(not found in header)"


def confirm(question: str) -> bool:
    try:
        return input(f"{question} [y/N] ").strip().lower() in ("y", "yes")
    except EOFError:
        return False


def unique_dest(name: str) -> Path:
    dest = PROMPTS_DIR / name
    stem, suffix, n = dest.stem, dest.suffix, 2
    while dest.exists():
        dest = PROMPTS_DIR / f"{stem}_{n}{suffix}"
        n += 1
    return dest


def main() -> None:
    ap = argparse.ArgumentParser(usage=USAGE, add_help=True)
    ap.add_argument("file", nargs="?", help="exact path to the prompt file")
    ap.add_argument("--no-run", action="store_true", help="copy only; do not launch claude")
    ap.add_argument("--run", action="store_true", help=argparse.SUPPRESS)  # old flag, now the default
    args = ap.parse_args()

    if not args.file or not args.file.strip():
        print(USAGE)
        sys.exit(1)

    src = Path(args.file).expanduser()
    if not NAME_RE.match(src.name):
        fail(f"'{src.name}' does not match *_prompt_NNN.md (three digits, optional ' (n)' before .md).")
    try:
        exists = src.is_file()
    except OSError:
        exists = False
    if not exists:
        if src.parent.exists() and (src.parent / f".{src.name}.icloud").exists():
            fail("this looks like an iCloud placeholder (not downloaded yet). Download it in Finder first.")
        fail(f"file not found: {src}")
    size = src.stat().st_size
    if size == 0:
        fail("file is empty (zero bytes). If it lives in iCloud, it may be an undownloaded placeholder.")

    text = src.read_text(encoding="utf-8", errors="replace")
    print(f"File:         {src.name}")
    print(f"Size:         {size} bytes")
    print(f"Idea:         {header_value(text, 'Idea')}")
    print(f"Story format: {header_value(text, 'Story format')}")
    print(f"Will copy to: {unique_dest(src.name).relative_to(ROOT)}")

    launch = not args.no_run and shutil.which("claude") is not None and sys.stdin.isatty()
    question = (
        "Copy this file into prompts/ and start the work with claude?"
        if launch
        else "Copy this file into prompts/?"
    )
    if not confirm(question):
        print("Cancelled. Nothing was copied.")
        return

    PROMPTS_DIR.mkdir(exist_ok=True)
    dest = unique_dest(src.name)
    shutil.copy2(src, dest)
    rel = dest.relative_to(ROOT)
    print(f"Copied to {rel} (original left untouched).")

    prompt = f"Read {rel} and follow it."
    if launch:
        print(f"\nStarting: claude \"{prompt}\"")
        sys.exit(subprocess.call(["claude", prompt], cwd=ROOT))

    print("\nTo start the work, run this from the project folder:")
    print(f'  claude "{prompt}"')
    if not args.no_run and shutil.which("claude") is None:
        print("(claude was not found on PATH, so it was not launched.)")


if __name__ == "__main__":
    main()
