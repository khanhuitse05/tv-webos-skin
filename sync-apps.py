#!/usr/bin/env python3
"""Fetch the TV's apps, icons and HDMI inputs into app/apps.js and app/icons/.

webOS does not let a third-party app list installed apps, so the launcher reads them from here.

    python3 sync-apps.py 192.168.1.50          # sync
    python3 sync-apps.py 192.168.1.50 --list   # just print app ids and titles

Needs: pip install websockets
"""
import asyncio
import concurrent.futures
import json
import os
import re
import shutil
import struct
import subprocess
import sys
import urllib.request

import lgtv

APP_DIR = os.path.join(lgtv.HERE, "app")
MAX_ICON_SIZE = 384


def png_dimensions(path):
    """Return (width, height) if path is a valid PNG, else None."""
    try:
        with open(path, "rb") as f:
            header = f.read(24)
        if len(header) == 24 and header[:8] == b"\x89PNG\r\n\x1a\n" and header[12:16] == b"IHDR":
            return struct.unpack(">II", header[16:24])
    except OSError:
        pass
    return None


def image_dimensions(path):
    """Return (width, height) for PNG, or query sips/magick for JPEG/WebP/etc."""
    dims = png_dimensions(path)
    if dims:
        return dims
    if shutil.which("sips"):
        try:
            out = subprocess.check_output(
                ["sips", "-g", "pixelWidth", "-g", "pixelHeight", path],
                stderr=subprocess.DEVNULL, text=True
            )
            w = re.search(r"pixelWidth:\s*(\d+)", out)
            h = re.search(r"pixelHeight:\s*(\d+)", out)
            if w and h:
                return (int(w.group(1)), int(h.group(1)))
        except (OSError, subprocess.SubprocessError):
            pass
    return None


def copy_and_resize_icon(src, dest, max_size=MAX_ICON_SIZE):
    """Copy a custom icon to dest and resize in-place if larger than max_size."""
    shutil.copyfile(src, dest)
    dims = image_dimensions(dest)
    if dims and dims[0] <= max_size and dims[1] <= max_size:
        return
    cmd = None
    if dims and shutil.which("sips"):
        cmd = ["sips", "-Z", str(max_size), dest]
    elif shutil.which("magick"):
        cmd = ["magick", dest, "-resize", f"{max_size}x{max_size}>", dest]
    elif shutil.which("convert"):
        cmd = ["convert", dest, "-resize", f"{max_size}x{max_size}>", dest]
    elif shutil.which("sips"):
        cmd = ["sips", "-Z", str(max_size), dest]
    if cmd:
        try:
            subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        except (OSError, subprocess.SubprocessError):
            pass


def _sync_one_app(p, icon_dir, ctx):
    name = "".join(ch if ch.isalnum() or ch in "._-" else "_" for ch in p["id"]) + ".png"
    dest = os.path.join(icon_dir, name)
    custom = os.path.join(lgtv.HERE, "icons-custom", name)
    icon_rel = "icons/" + name
    if os.path.exists(custom):
        # A hand-made replacement icon wins outright: the TV's own icon is
        # never fetched, so a broken TV icon URL cannot lose the app.
        copy_and_resize_icon(custom, dest)
        msg = f"  custom icon: {name}"
    else:
        large = str(p.get("largeIcon", "") or "")
        small = str(p.get("icon", "") or "")
        url = large if large.startswith(("http://", "https://")) else small
        msg = None
        try:
            if not url.startswith(("http://", "https://")):
                raise ValueError("missing HTTP icon URL")
            data = urllib.request.urlopen(url, context=ctx, timeout=10).read()
            with open(dest, "wb") as f:
                f.write(data)
        except Exception as e:
            # Keep the app with an empty icon so the UI renders a clean monogram tile.
            msg = f"  no icon for {p['id']} ({e}); using monogram fallback"
            name = None
            icon_rel = ""
    entry = {
        "id": p["id"],
        "title": p["title"],
        "icon": icon_rel,
        "iconColor": p.get("iconColor") or p.get("bgColor") or "",
    }
    return entry, name, msg


async def main(host, list_only):
    ws = await lgtv.session(host)
    try:
        points = (await lgtv.call(ws, "ssap://com.webos.applicationManager/listLaunchPoints")).get("launchPoints", [])
        inputs = (await lgtv.call(ws, "ssap://tv/getExternalInputList")).get("devices", [])
    finally:
        await ws.close()

    if list_only:
        for p in points:
            print(f'{p["id"]:45} {p["title"]}')
        return

    icon_dir = os.path.join(APP_DIR, "icons")
    os.makedirs(icon_dir, exist_ok=True)
    ctx = lgtv.insecure_ctx()
    visible_points = [p for p in points if not p.get("hidden")]

    apps = []
    synced_icons = set()
    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
        results = list(pool.map(lambda p: _sync_one_app(p, icon_dir, ctx), visible_points))

    for entry, icon_name, msg in results:
        if msg:
            print(msg)
        if icon_name:
            synced_icons.add(icon_name)
        apps.append(entry)

    if not any(a["id"] == "com.palm.app.settings" for a in apps):
        name = "com.palm.app.settings.png"
        dest = os.path.join(icon_dir, name)
        custom = os.path.join(lgtv.HERE, "icons-custom", name)
        icon_rel = ""
        if os.path.exists(custom):
            copy_and_resize_icon(custom, dest)
            synced_icons.add(name)
            icon_rel = "icons/" + name
        apps.append({"id": "com.palm.app.settings", "title": "Settings",
                     "icon": icon_rel, "iconColor": "#74747a"})
        print("  synthetic tile: Settings")

    if not any(a["id"] == "com.gathin.tvhome.inputs" for a in apps):
        name = "com.gathin.tvhome.inputs.png"
        dest = os.path.join(icon_dir, name)
        custom = os.path.join(lgtv.HERE, "icons-custom", name)
        icon_rel = ""
        if os.path.exists(custom):
            copy_and_resize_icon(custom, dest)
            synced_icons.add(name)
            icon_rel = "icons/" + name
        apps.append({"id": "com.gathin.tvhome.inputs", "title": "Inputs",
                     "icon": icon_rel, "iconColor": "#636366"})
        print("  synthetic tile: Inputs")

    for entry in os.listdir(icon_dir):
        if entry.endswith(".png") and entry not in synced_icons:
            try:
                os.remove(os.path.join(icon_dir, entry))
            except OSError:
                pass

    out = {
        "apps": apps,
        "inputs": [{"appId": d["appId"], "label": d.get("label") or d["id"]} for d in inputs if d.get("appId")],
    }
    with open(os.path.join(APP_DIR, "apps.js"), "w") as f:
        f.write("// Generated by sync-apps.py: the TV's apps and inputs.\n")
        f.write("window.TV_APPS = " + json.dumps(out, indent=1, ensure_ascii=False) + ";\n")
    print(f"Synced {len(apps)} apps and {len(out['inputs'])} inputs.")


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    host = args[0] if args else os.environ.get("TV_HOST")
    if not host:
        sys.exit("usage: sync-apps.py <TV IP> [--list]")
    try:
        asyncio.run(main(host, "--list" in sys.argv))
    except (lgtv.PairingError, lgtv.PairingTimeoutError) as e:
        sys.exit(str(e))
