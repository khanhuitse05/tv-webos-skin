# webos-homeskin

A clean, Apple TV / tvOS-style home launcher for LG webOS TVs.

It replaces the default LG home screen with:
- Full-screen wallpaper with an on-TV wallpaper switcher (cycles through bundled wallpapers)
- Large clock, date, and live weather (via Open-Meteo)
- Top-right action pills (Wallpaper, Inputs, Wi-Fi, Settings)
- Single bottom dock of sharp square app tiles with smooth scrolling and hold-to-rearrange

## ⚠️ Warning

This software runs via LG TV Developer Mode. Install and use it at your own risk. TV firmware updates may reset Developer Mode or remove sideloaded apps. If that happens, simply reinstall following the instructions below.

## Quick Start

### 1. Enable Developer Mode on TV
1. Install and open the **Developer Mode** app from LG Content Store (sign in with your LG account).
2. Turn on **Dev Mode Status** and **Key Server** (TV will reboot).
3. Note the **IP address** and **Passphrase** displayed on the TV screen.

### 2. Pair TV with Your Computer (One-time)
Run these commands from your computer (Node.js required), replacing `192.168.1.6` and `<passphrase>` with your TV's details:

```bash
npx -y -p @webos-tools/cli ares-setup-device -a lgtv -i "{'host':'192.168.1.6','port':'9922','username':'prisoner'}"
npx -y -p @webos-tools/cli ares-novacom --device lgtv --getkey
npx -y -p @webos-tools/cli ares-setup-device -m lgtv -i "{'privatekey':'lgtv_webos','passphrase':'<passphrase>'}"
```

### 3. Install Launcher
Run the install script with your TV's IP:

```bash
TV_HOST=192.168.1.6 bash install.sh
```

> **Note:** During the first sync, accept the pairing prompt displayed on the TV screen.

## Controls & Usage

- **Left / Right:** Scroll through dock apps
- **Up:** Move to top bar (Wallpaper switcher, Inputs, Wi-Fi, Settings)
- **Down:** Return from top bar to the app dock
- **Hold OK (on any app tile):** Enter edit mode to rearrange tiles using Left/Right
- **OK (on top-right Wallpaper pill):** Cycle wallpapers (selection is automatically saved)

For detailed customization (weather location, app order, custom icons, or setting up the Home button override), see **[GUIDE.md](GUIDE.md)**.

## Credits

- Based on [webos-vibehack](https://github.com/OmkarK97/webos-vibehack) by OmkarK97 and [cleanyourtv](https://github.com/Gathin23/cleanyourtv) by Gathin.
- Skin based on [LGtv-Webos-homeskin](https://github.com/khuonguyenhcm-bit/LGtv-Webos-homeskin) by khuonguyenhcm-bit.
- Maintained and improved by [Lưu Đức Hiệp (bachiep)](https://github.com/bachiep).
