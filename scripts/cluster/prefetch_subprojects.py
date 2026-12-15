"""Fetches the build dependencies of a PyVRP source tree (the Meson "wrap" files in its subprojects directory) by hand.

PyVRP's sdist builds with Meson, which downloads spdlog and pybind11 while it builds: from github.com/<owner>/<repo>/archive
(codeload.github.com) and from wrapdb.mesonbuild.com. On a machine behind a firewall that lets git and github.com through but
not those hosts, the build then stops with "WrapDB connection failed". This script reads each .wrap file and fetches the
same files from every address it lists (the source, then the fallback; the patch, then its fallback); when none of the
addresses for a source works and the source is a GitHub tag, it takes the tag with git. Sources and patches are checked
against the hashes of the wrap file (a source taken with git cannot be: a note says so). It unpacks both next to the wrap
file, where Meson finds them and downloads nothing.

    python3 -I prefetch_subprojects.py PYVRP_SOURCE_DIR
"""
from __future__ import annotations

import configparser
import hashlib
import re
import shutil
import subprocess
import sys
import tarfile
import tempfile
import urllib.request
import zipfile
from pathlib import Path


def fetch(urls: list[str], sha256: str, dest: Path) -> str | None:
    """Downloads the first address that works and whose content has the hash; returns that address."""
    for url in urls:
        try:
            with urllib.request.urlopen(url, timeout=60) as r:
                data = r.read()
        except Exception as e:  # any network error: try the next address
            print(f"  not reachable: {url} ({type(e).__name__}: {e})")
            continue
        if hashlib.sha256(data).hexdigest() != sha256:
            print(f"  wrong hash: {url}")
            continue
        dest.write_bytes(data)
        return url
    return None


def main(src: Path) -> int:
    sub = src / "subprojects"
    wraps = sorted(sub.glob("*.wrap"))
    if not wraps:
        print(f"no .wrap files in {sub}")
        return 1
    tmp = Path(tempfile.mkdtemp(prefix="wraps-"))
    status = 0
    for wrap in wraps:
        cp = configparser.ConfigParser()
        cp.read(wrap)
        w = cp["wrap-file"]
        directory = w["directory"]
        print(f"{wrap.name}: {directory}")
        if (sub / directory).is_dir():
            print("  already there")
            continue
        archive = tmp / w["source_filename"]
        got = fetch([u for u in (w.get("source_url"), w.get("source_fallback_url")) if u], w["source_hash"], archive)
        if got:
            with tarfile.open(archive) as t:
                t.extractall(sub, filter="data")
            print(f"  source from {got}")
        else:
            m = re.match(r"https://github\.com/([^/]+/[^/]+)/archive/refs/tags/(.+)\.tar\.gz$", w.get("source_url", ""))
            if not m:
                print("  no way to fetch the source")
                status = 1
                continue
            repo, tag = m.groups()
            subprocess.run(["git", "-c", "advice.detachedHead=false", "clone", "-q", "--depth", "1", "--branch", tag, f"https://github.com/{repo}.git",
                            str(sub / directory)], check=True)
            shutil.rmtree(sub / directory / ".git")
            print(f"  source from git tag {tag} of github.com/{repo} (its hash cannot be checked against the wrap file)")
        if w.get("patch_filename"):
            pz = tmp / w["patch_filename"]
            # WrapDB also keeps every patch as a GitHub release asset named after the patch file; some wrap files do not list it
            release = "https://github.com/mesonbuild/wrapdb/releases/download/" + w["patch_filename"].removesuffix("_patch.zip") + "/" + w["patch_filename"]
            got = fetch([u for u in (w.get("patch_url"), w.get("patch_fallback_url"), release) if u], w["patch_hash"], pz)
            if not got:
                print("  no way to fetch the patch")
                status = 1
                continue
            with zipfile.ZipFile(pz) as z:
                z.extractall(sub)
            print(f"  patch from {got}")
    shutil.rmtree(tmp, ignore_errors=True)
    return status


if __name__ == "__main__":
    sys.exit(main(Path(sys.argv[1])))
