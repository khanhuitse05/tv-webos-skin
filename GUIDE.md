# Install guide — LG webOS Home Skin (all-in-one, one install)

This repo is **fully self-contained**: download just this repo, run one command, and your TV gets the new home screen — **no need to install the original repo first, no manual file copying**.

What you get:

- A full-screen scenic wallpaper
- A big clock + date + **weather** in the top-left corner
- **One bottom row of square icons** with the app name under each tile, side-scrolling with Left/Right
- Sharp 1024×1024 icons instead of the blurry 130px ones the TV serves
- Built-in **Settings** and **Inputs** tiles right in the row

Battle-tested on an LG QNED 55" running webOS 25.

> ⚠️ **Use at your own risk:** this is community software running on Developer Mode. In particular, a **TV firmware upgrade** can wipe Developer Mode, remove sideloaded apps, or break the launcher — think before upgrading, and if the launcher is gone after an upgrade, reinstall from scratch with this guide.

## 0. The fast path

Three steps, in order:

1. **Setup** (section 1): enable Developer Mode on the TV and pair your computer with it (one time only).
2. **Download this repo** (section 2).
3. **Install with one command** (section 3): `TV_HOST=<TV IP> bash install.sh`.

Two manual steps remain — both are LG's own gates: type the passphrase when pairing, and accept the connection prompt on the TV during sync. Install takes 1–2 minutes.

## 1. Setup

**On the TV — enable Developer Mode (one time):**

1. Open the LG Content Store, install the **Developer Mode** app, open it and sign in with an LG account (free).
2. Turn on **Dev Mode Status** and **Key Server**. The TV reboots once.
3. Note the two values shown in the Developer Mode app: the **TV's IP address** and the **Passphrase** (6 characters). Dev Mode sessions expire — open the app and press **Extend** when the remaining time runs low.

**On your computer (Mac, or any machine with Node.js + Python 3), same Wi-Fi as the TV:**

- You need **Node.js** (to run LG's `ares` tools via `npx`) and **Python 3**. If Node is missing, get the LTS build from nodejs.org.
- Pair the computer with the TV (one time). Run these three commands in a terminal, replacing `192.168.1.6` with your TV's IP and `<passphrase>` with the code from above:

```bash
npx -y -p @webos-tools/cli ares-setup-device -a lgtv -i "{'host':'192.168.1.6','port':'9922','username':'prisoner'}"
npx -y -p @webos-tools/cli ares-novacom --device lgtv --getkey   # type the passphrase when asked
npx -y -p @webos-tools/cli ares-setup-device -m lgtv -i "{'privatekey':'lgtv_webos','passphrase':'<passphrase>'}"
```

## 2. Download this repo

```bash
git clone https://github.com/bachiep/webos-homeskin.git
cd webos-homeskin
```

Or use **Code → Download ZIP** on GitHub, unzip it, and open a terminal in that folder.

## 3. Install to the TV — one command

TV on, showing its home screen. From inside the repo folder, run:

```bash
TV_HOST=192.168.1.6 bash install.sh    # use your TV's IP
```

- ares pairing is the one-time step in section 1 (the three `ares-setup-device`/`ares-novacom` commands); later installs don't repeat it.
- On the first run, `install.sh` creates its own Python environment (`venv`) and installs what it needs — nothing else for you to do.
- The first connection shows an **SSAP pairing prompt on the TV — accept it**, otherwise the app sync step times out.
- The `ares install` step usually takes 1–2 minutes — that is not a hang. You're done when the log shows `Success` and `Launched application com.gathin.tvhome` — the new launcher opens on the TV right away.

## 4. (Optional) Make the Home button open this launcher

By default the remote's Home button goes to LG's own home screen. To make Home open this launcher instead, install the watcher on your computer (the computer must stay on/awake):

```bash
TV_HOST=192.168.1.6 bash home-watch-mac.sh
```

Remove it with `bash home-watch-mac.sh uninstall`. Pressing Home twice within 3 seconds still takes you to LG's home (handy for apps that aren't in the launcher).

## 5. Customising

- **Wallpaper:** press **Up** on the remote to reach the top-right **Wallpaper** button and press **OK** to cycle through the 5 bundled wallpapers (`wallpaper-1.jpeg` to `wallpaper-4.jpeg` and `wallpaper.jpg`). Your choice is saved on the TV. To add your own 16:9 images, drop them into `app/`, add their filenames to `wallpapers` in `app/config.js`, and re-run step 3.
- **Weather city:** open `app/config.js` and edit the `weather` entry (`latitude`, `longitude`, `label`, `timezone`). Weather comes from Open-Meteo (free, no API key) and refreshes every 30 minutes. Default: Ho Chi Minh City.
- **App order:** list ids in `dockApps` in `app/config.js` in exactly the order you want (up to `maxFavorites`, default `8`, so all favorites fit cleanly without scrolling); everything else appears in the **All Apps** overlay (press **Down** from the dock or open the **All Apps** tile). On the TV you can also **hold OK** on a dock tile to move it elsewhere, or **hold OK** inside **All Apps** to pin/unpin favorites — changes are saved on the TV and preserved across reinstalls (set `resetFavorites: true` in `app/config.js` if you ever want to reset back to `dockApps`). A dock tile's name only appears while that tile is focused.
- **Hide an app:** add its id to `hiddenApps` in `app/config.js` (the sample already hides 8 Ball Pool). List ids with `venv/bin/python sync-apps.py <TV IP> --list`.
- **Per-app icons:** drop a square PNG (1024×1024 recommended) into `icons-custom/`, named exactly like the app's icon file in `app/icons/` after your first install. From then on your icon wins on every install.
- **Short app names (`titleOverrides`):** map any app id to a shorter label in `titleOverrides` in `app/config.js` so long TV app names don't truncate.
- **Ambient Mode (`ambientTimeoutSec`):** after `ambientTimeoutSec` seconds of inactivity (default `180`, `0` disables), the dock and top pills fade out and the clock + weather shift gently every minute for OLED/QNED burn-in protection; press any key to wake.
- **On-TV Quick Preferences (`Skin` pill):** press **Up** to open the **Skin** pill in the top-right bar to toggle 12h/24h clock, °C/°F, English/Vietnamese, Ambient Mode timeout, always-show dock labels, wallpaper auto-rotation (`Off` / `On launch` / `Daily`), hidden apps, or reset dock order — all saved on the TV without reinstalling.

## 6. Updating / reinstalling

Download the new version over the old folder (keep two things: `.lgtv-key.json` — your TV's pairing key — and the `venv` folder if you don't want it rebuilt), then re-run step 3.

## 7. How it works (for the curious)

- The base is the webos-vibehack launcher (see credits, section 9); this repo bundles the base and the skin together, so one install is all it takes.
- The TV serves icons at a maximum of 130×130 over its API, so stock icons get upscaled ~3× on a 4K panel and turn to mush. The patched `sync-apps.py` overwrites them with the files in `icons-custom/` after every sync.
- LG's real Settings app (`com.palm.app.settings`) is not in the app list the TV returns, so `sync-apps.py` injects a synthetic Settings tile (and an Inputs tile). Settings opens the TV's own Settings; Inputs opens the HDMI/Live TV list.
- Navigation is built for a single dock row plus an All Apps grid: Left/Right move across the dock, Up reaches the Wallpaper / Inputs / Network / Skin / Settings pills in the top-right corner, and Down opens the All Apps overlay (or returns from the top bar to the dock).

## 8. Troubleshooting

- **`Permission denied` running `./install.sh`:** ZIP downloads don't preserve the executable bit — use `bash install.sh` as shown (or `chmod +x install.sh`).
- **`TimeoutError ... opening handshake` during sync:** the TV is off, or the SSAP pairing prompt wasn't accepted on the TV, or the Developer Mode session expired (open the Developer Mode app, check the hours, press Extend). Fix and re-run.
- **ares pairing fails / you changed TVs:** delete `.lgtv-key.json` in this folder and redo the pairing in section 1.
- **Still the old look after installing:** open another app, then press Home to reload the launcher; check the install log shows both `Success` and `Launched`.
- **No weather line:** the TV has no internet route, or Open-Meteo hiccuped — it will appear at the next refresh (30 min) or when the launcher is reopened.
- **One app's icon is still blurry:** that app has no file in `icons-custom/` yet. Add one per section 5.

## 9. Credits

Original launcher: [webos-vibehack](https://github.com/OmkarK97/webos-vibehack) by OmkarK97, based on [cleanyourtv / tv-vibehack](https://github.com/Gathin23/cleanyourtv) by Gathin (see `LICENSE`). This repo is an all-in-one bundle of that launcher plus a skin, an icon set, and small utilities, shared for the LG webOS community. The wallpaper is Dragon Ball fan art (Kame House) found on Pinterest; app icons belong to their respective brands — personal use only.
