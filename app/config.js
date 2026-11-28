// Launcher configuration. Edit this file, then run webos-launcher/install.sh.
// App ids: run `python3 sync-apps.py --list` (or look in app/apps.js after a sync).
window.CONFIG = {
  // Pinned favorite apps shown in the bottom dock on first launch (in order, max 8).
  // TV-saved dock customizations are preserved across reinstalls unless resetFavorites is true.
  // All other non-hidden apps are accessible in the All Apps overlay (press Down or select "All Apps").
  maxFavorites: 8,
  resetFavorites: false,  // set true for one install to reset TV-saved dock order back to dockApps
  dockApps: [
    'youtube.leanback.v4',
    'netflix',
    'com.viettel.media.tv360',
    'com.fpt.fptplay',
    'com.vtvgotv.app',
    'youtube.leanback.kids.v4',
    'com.webos.app.browser',
    'tv.twitch.tv.starshot.lg'
  ],

  // Extra apps placed right after favorites at the top of the All Apps overlay.
  pinFirst: [
    'youtube.leanback.kids.v4',
    'com.webos.app.browser',
    'com.webos.app.mediadiscovery'
  ],

  // Apps never shown as tiles (inputs and Live TV are already in the Inputs menu).
  hiddenApps: [
    'com.gathin.tvhome',
    'com.webos.app.livetv',
    'com.webos.app.hdmi1', 'com.webos.app.hdmi2', 'com.webos.app.hdmi3', 'com.webos.app.hdmi4',
    'com.webos.app.lgchannels',   // LG Channels
    'shortcutcopilot',            // Copilot
    'com.miniclip.eightballpool'  // 8 Ball Pool
  ],

  // The Live TV app, offered at the end of the Inputs menu. Leave empty to omit.
  liveTvApp: 'com.webos.app.livetv',

  // Weather shown next to the clock (Open-Meteo, free, no account needed).
  // Set your own coordinates, display name and timezone here.
  weather: { latitude: 10.8231, longitude: 106.6297, label: 'Ho Chi Minh City', timezone: 'Asia/Ho_Chi_Minh' },

  // Wallpapers available to cycle through from the top-right Wallpaper button (saved on TV).
  wallpapers: [
    'wallpaper-1.jpeg',
    'wallpaper-2.jpeg',
    'wallpaper-3.jpeg',
  ],

  // Clock, date language, and temperature unit.
  clock24h: false,        // set true for 24-hour clock (e.g. 14:30)
  locale: 'en-US',        // e.g. 'en-US' or 'vi-VN'
  temperatureUnit: 'C',   // 'C' or 'F'

  // Seconds of inactivity before entering burn-in-safe Ambient Mode (0 disables).
  ambientTimeoutSec: 180,

  // On-TV display defaults (can also be toggled live from the top-right Skin pill).
  alwaysShowLabels: false, // true to always show dock app names, false for focused tile only
  wallpaperAuto: 'off',    // 'off' | 'launch' | 'daily'

  // Shorten verbose TV-reported app titles on tiles and All Apps.
  titleOverrides: {
    'com.vtvgotv.app': 'VTVGo',
    'com.webos.app.mediadiscovery': 'Media Player',
    'com.webos.app.roomconnect': 'Room Share',
    'com.webos.app.homeconnect': 'Home Dashboard',
    'com.webos.app.sportsteamsettings': 'Sports Alert',
    'com.webos.app.browser': 'Browser',
    'com.playworks.app.spongebob': 'SpongeBob Bounce'
  }
};
