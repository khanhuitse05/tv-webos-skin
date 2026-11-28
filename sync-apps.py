#!/usr/bin/env python3
"""Fetch the TV's apps, icons and HDMI inputs into app/apps.js and app/icons/.

webOS does not let a third-party app list installed apps, so the launcher reads them from here.

    python3 sync-apps.py 192.168.1.50          # sync
    python3 sync-apps.py 192.168.1.50 --list   # just print app ids and titles

Needs: pip install websockets
"""
import asyncio
import json
import os
import shutil
import struct
import subprocess
import sys
import urllib.request
import zlib

import lgtv

APP_DIR = os.path.join(lgtv.HERE, "app")
MAX_ICON_SIZE = 384


def placeholder_png(size=256):
    """A minimal valid PNG (solid dark square) so an app keeps a tile even when
    its icon cannot be fetched and no custom icon exists."""
    def chunk(tag, data):
        return (struct.pack(">I", len(data)) + tag + data
                + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF))
    raw = b"".join(b"\x00" + b"\x2c\x2c\x2e\xff" * size for _ in range(size))
    ihdr = struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0)
    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr)
            + chunk(b"IDAT", zlib.compress(raw)) + chunk(b"IEND", b""))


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


def copy_and_resize_icon(src, dest, max_size=MAX_ICON_SIZE):
    """Copy a custom icon to dest and resize in-place if larger than max_size."""
    shutil.copyfile(src, dest)
    dims = png_dimensions(dest)
    if not dims or (dims[0] <= max_size and dims[1] <= max_size):
        return
    cmd = None
    if shutil.which("sips"):
        cmd = ["sips", "-Z", str(max_size), dest]
    elif shutil.which("magick"):
        cmd = ["magick", dest, "-resize", f"{max_size}x{max_size}>", dest]
    elif shutil.which("convert"):
        cmd = ["convert", dest, "-resize", f"{max_size}x{max_size}>", dest]
    if cmd:
        try:
            subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        except (OSError, subprocess.SubprocessError):
            pass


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
    apps = []
    synced_icons = set()
    for p in points:
        if p.get("hidden"):
            continue
        name = "".join(ch if ch.isalnum() or ch in "._-" else "_" for ch in p["id"]) + ".png"
        dest = os.path.join(icon_dir, name)
        custom = os.path.join(lgtv.HERE, "icons-custom", name)
        synced_icons.add(name)
        if os.path.exists(custom):
            # A hand-made replacement icon wins outright: the TV's own icon is
            # never fetched, so a broken TV icon URL cannot lose the app.
            copy_and_resize_icon(custom, dest)
            print(f"  custom icon: {name}")
        else:
            url = p.get("largeIcon") if str(p.get("largeIcon", "")).startswith("http") else p.get("icon")
            try:
                if not url:
                    raise ValueError("missing icon URL")
                data = urllib.request.urlopen(url, context=ctx, timeout=10).read()
                with open(dest, "wb") as f:
                    f.write(data)
            except Exception as e:
                # Keep the app with a placeholder tile instead of dropping it:
                # a missing icon must never make an installed app disappear.
                print(f"  no icon for {p['id']} ({e}); using placeholder")
                with open(dest, "wb") as f:
                    f.write(placeholder_png())
        apps.append({
            "id": p["id"],
            "title": p["title"],
            "icon": "icons/" + name,
            "iconColor": p.get("iconColor") or p.get("bgColor") or "",
        })

    if not any(a["id"] == "com.palm.app.settings" for a in apps):
        name = "com.palm.app.settings.png"
        dest = os.path.join(icon_dir, name)
        custom = os.path.join(lgtv.HERE, "icons-custom", name)
        synced_icons.add(name)
        if os.path.exists(custom):
            copy_and_resize_icon(custom, dest)
        else:
            with open(dest, "wb") as f:
                f.write(placeholder_png())
        apps.append({"id": "com.palm.app.settings", "title": "Settings",
                     "icon": "icons/" + name, "iconColor": "#74747a"})
        print("  synthetic tile: Settings")

    if not any(a["id"] == "com.gathin.tvhome.inputs" for a in apps):
        name = "com.gathin.tvhome.inputs.png"
        dest = os.path.join(icon_dir, name)
        custom = os.path.join(lgtv.HERE, "icons-custom", name)
        synced_icons.add(name)
        if os.path.exists(custom):
            copy_and_resize_icon(custom, dest)
        else:
            with open(dest, "wb") as f:
                f.write(placeholder_png())
        apps.append({"id": "com.gathin.tvhome.inputs", "title": "Inputs",
                     "icon": "icons/" + name, "iconColor": "#636366"})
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
