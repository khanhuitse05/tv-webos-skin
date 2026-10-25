// Launcher configuration. Edit this file, then run webos-launcher/install.sh.
// App ids: run `python3 sync-apps.py --list` (or look in app/apps.js after a sync).
window.CONFIG = {
  // The front of the row, in this exact order. Missing apps are skipped.
  // Everything after these is alphabetical. Raise `columns` to match the count.
  dockApps: [
    'youtube.leanback.v4',
    'netflix',
    'com.viettel.media.tv360',
    'com.fpt.fptplay',
    'com.vtvgotv.app',
    'com.apple.appletv',
    'amazon',
    'tv.twitch.tv.starshot.lg',
    'com.gathin.tvhome.inputs',
    'com.palm.app.settings',
    'com.webos.app.discovery'
  ],

  // Extra tiles placed right after the dockApps, ahead of the alphabetical rest.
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
    'wallpaper-4.jpeg'
  ],

  // How many dockApps the row takes before the alphabetical rest (see above).
  columns: 11
};
