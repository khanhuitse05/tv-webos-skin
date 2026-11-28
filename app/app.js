/*
 * tvOS style home for webOS: full-bleed wallpaper, clock + weather, clean favorites dock + All Apps grid.
 *
 * webOS does not let third-party apps list installed apps, so sync-apps.py writes them into apps.js.
 */
(function () {
  'use strict';

  var MAX_FAVORITES = Math.max(1, CONFIG.maxFavorites || 8);
  var TILE_W = 144, TILE_H = 144;
  var PITCH = 194;              // 144px tile + 50px gap; 9 tiles fit in 1696px centered on 1920px
  var ROW_TOP = 790;            // overscan-safe bottom margin with room for labels and dock cue
  var INPUTS_ID = 'com.gathin.tvhome.inputs';
  var ALL_APPS_ID = 'com.gathin.tvhome.allapps';
  var FAVORITES_KEY = 'tvhome.favorites';
  var PREFS_KEY = 'tvhome.prefs';
  var WALLPAPER_DATE_KEY = 'tvhome.wallpaperDate';
  var KEY_CLICK_GUARD_MS = 350;
  var WEATHER_REFRESH_MS = 1800000;
  var PAGE_STEP = 5;
  var GRID_COLS = 6;
  var POINTER_THRESHOLD = 16;
  var AMBIENT_OPTIONS = [0, 60, 180, 300, 600];
  var WALLPAPER_AUTO_OPTIONS = ['off', 'launch', 'daily'];
  var AMBIENT_SHIFTS = [[0, 0], [10, 6], [18, 12], [8, 18], [-6, 12], [-10, 4]];

  var KEY = {
    LEFT: 37, UP: 38, RIGHT: 39, DOWN: 40, OK: 13, BACK: 461, ESC: 27,
    CH_UP: 427, CH_DOWN: 428, PAGE_UP: 33, PAGE_DOWN: 34,
    FF: 417, REW: 412, HOME: 36, END: 35
  };

  var DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September',
    'October', 'November', 'December'];

  var ICON_INPUT = 'M18,7V4c0,-1.1 -0.9,-2 -2,-2H8C6.9,2 6,2.9 6,4v3H5v6l3,6v3h8v-3l3,-6V7H18zM8,4h8v3h-2V5h-1v2h-2V5h-1v2H8V4z';
  var ICON_LIVETV = 'M21,6h-7.59l3.29,-3.29L16,2l-4,4l-4,-4l-0.71,0.71L10.59,6H3c-1.1,0 -2,0.89 -2,2v12c0,1.1 0.9,2 2,2h18c1.1,0 2,-0.89 2,-2V8C23,6.89 22.1,6 21,6zM21,20H3V8h18V20zM9,10v8l7,-4L9,10z';
  var ICON_ALL_APPS = 'M4 8h4V4H4v4zm6 12h4v-4h-4v4zm-6 0h4v-4H4v4zm0-6h4v-4H4v4zm6 0h4v-4h-4v4zm6-10v4h4V4h-4zm-6 4h4V4h-4v4zm6 6h4v-4h-4v4zm0 6h4v-4h-4v4z';
  var ICON_STAR = 'M12 17.27 18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z';
  var ICON_WIFI = 'M12 18c1.1 0 2 .9 2 2s-.9 2-2 2-2-.9-2-2 .9-2 2-2zm-4.9-2.3 1.4 1.4C9.5 16.4 10.7 16 12 16s2.5.4 3.5 1.1l1.4-1.4C15.5 14.6 13.8 14 12 14s-3.5.6-4.9 1.7zm-2.8-2.8 1.4 1.4C7.4 12.9 9.6 12 12 12s4.6.9 6.3 2.3l1.4-1.4C17.6 11.1 14.9 10 12 10s-5.6 1.1-7.7 2.9zm-2.8-2.8 1.4 1.4C5.4 9.3 8.5 8 12 8s6.6 1.3 9.1 3.5l1.4-1.4C19.6 7.5 15.9 6 12 6s-7.6 1.5-10.5 4.1z';
  var ICON_ETHERNET = 'M7.77 6.76 6.23 5.48.82 12l5.41 6.52 1.54-1.28L3.42 12l4.35-5.24zM7 13h2v-2H7v2zm10-2h-2v2h2v-2zm-6 2h2v-2h-2v2zm6.77-7.52-1.54 1.28L20.58 12l-4.35 5.24 1.54 1.28L23.18 12l-5.41-6.52z';
  var ICON_OFFLINE = 'M23.64 7c-.45-.34-4.93-4-11.64-4-1.5 0-2.89.19-4.15.48L18.18 13.8 23.64 7zm-6.6 8.22L3.27 1.44 2 2.72l2.05 2.06C1.91 5.76.59 6.82.36 7L12 21.5l3.07-3.83 3.31 3.31 1.27-1.27-2.61-2.49z';

  var $ = function (id) { return document.getElementById(id); };
  var stage = $('stage'), tilesEl = $('tiles'), leftBlock = $('leftBlock');
  var bgLayers = [$('bgA'), $('bgB')], bgFront = 0, bgToken = 0;
  var pills = [$('btnWallpaper'), $('btnInputs'), $('btnNetwork'), $('btnPrefs'), $('btnSettings')].filter(Boolean);
  var btnNetwork = $('btnNetwork'), networkIcon = $('networkIcon'), networkLabel = $('networkLabel');
  var panel = $('inputsPanel');
  var edgeLeft = $('edgeLeft'), edgeRight = $('edgeRight');
  var dockScrollGroup = $('dockScrollGroup');
  var dockAllAppsCue = $('dockAllAppsCue'), dockAllAppsLabel = $('dockAllAppsLabel');
  var dockTrack = $('dockTrack'), dockThumb = $('dockThumb'), dockCounter = $('dockCounter');
  var allAppsOverlay = $('allAppsOverlay'), allAppsSheet = $('allAppsSheet');
  var allAppsTitle = $('allAppsTitle'), allAppsCount = $('allAppsCount'), allAppsClose = $('allAppsClose');
  var allAppsViewport = $('allAppsViewport'), allAppsGrid = $('allAppsGrid');
  var allAppsFadeTop = $('allAppsFadeTop'), allAppsFadeBottom = $('allAppsFadeBottom');
  var allAppsScrollTrack = $('allAppsScrollTrack'), allAppsScrollThumb = $('allAppsScrollThumb');
  var prefsOverlay = $('prefsOverlay'), prefsSheet = $('prefsSheet');
  var prefsTitle = $('prefsTitle'), prefsCount = $('prefsCount'), prefsHint = $('prefsHint');
  var prefsBack = $('prefsBack'), prefsClose = $('prefsClose');
  var prefsViewport = $('prefsViewport'), prefsList = $('prefsList');

  var prefs = loadPrefs();
  var items = [];               // {app, el, card, shown}
  var favoriteIds = [];
  var gridItems = [];           // {app, el, card, pin}
  var allAppsBuilt = false, allAppsDirty = false;
  var gridFocus = 0, gridScrollY = 0;
  var gridViewH = 720, gridMaxScroll = 0, gridItemTops = [], gridItemHeights = [];
  var prefsView = 'main', prefsFocus = 0, prefsMainFocus = 0, prefsRows = [];
  var prefsScrollY = 0, prefsMaxScroll = 0, prefsItemTops = [], prefsItemHeights = [], prefsViewH = 680;
  var prefsReturnZone = 'top', prefsReturnPill = 0;
  var zone = 'grid';            // 'grid' | 'top' | 'inputs' | 'allapps' | 'prefs' | 'none'
  var focused = 0, pillFocus = 0, inputFocus = 0, inputRows = [];
  var inputsReturnZone = 'grid', inputsReturnPill = 0;
  var offset = 0;
  var editing = null;           // {item, snapshot} while a tile is being moved
  var lastKeyOkAt = 0;
  var lastResumeAt = 0;
  var animateTimers = [];
  var pointerActive = false, pointerOriginX = null, pointerOriginY = null;
  var ambient = false, ambientTimer = null, ambientShiftTimer = null, ambientShiftIdx = 0;
  var networkMode = 'wifi', networkDetail = '';
  var weatherLoaded = false, lastWeatherAt = 0, weatherInFlight = false;
  var clockTimer = null;
  var uiScale = 1;

  var STRINGS = {
    en: {
      allApps: 'All Apps',
      wallpaperCount: 'Wallpaper {n}/{total}',
      wallpaperToast: 'Wallpaper {n} of {total}',
      inputs: 'Inputs',
      wifi: 'Wi-Fi',
      wired: 'Ethernet',
      offline: 'Offline',
      network: 'Network',
      skin: 'Skin',
      settings: 'Settings',
      liveTv: 'Live TV',
      noInputs: 'No inputs found',
      cantOpen: "Can't open {name}",
      pinToDock: 'Pin to Dock',
      unpinFromDock: 'Unpin from Dock',
      pinnedToast: 'Pinned {name} to Dock',
      removedToast: 'Removed {name} from Dock',
      maxFavToast: 'Max {max} favorites reached. Unpin one first.',
      orderSaved: 'App order saved',
      close: 'Close',
      move: 'Move',
      place: 'Place',
      cancel: 'Cancel',
      open: 'Open',
      holdOk: 'Hold OK',
      pinUnpin: 'Pin / Unpin',
      back: 'Back',
      change: 'Change',
      toggle: 'Toggle',
      prefsTitle: 'Quick Preferences',
      manageAppsTitle: 'Hidden Apps',
      prefClock: 'Clock Format',
      prefTemp: 'Temperature Unit',
      prefLang: 'Language',
      prefAmbient: 'Ambient Idle Mode',
      prefLabels: 'Dock App Labels',
      prefWallpaperAuto: 'Auto-Rotate Wallpaper',
      prefHiddenApps: 'Hidden Apps',
      prefResetDock: 'Reset Dock Order',
      off: 'Off',
      minUnit: '{n} min',
      focusedOnly: 'Focused only',
      alwaysShow: 'Always show',
      wpOff: 'Off',
      wpLaunch: 'On launch',
      wpDaily: 'Daily',
      shown: 'Shown',
      hidden: 'Hidden',
      manageCount: '{n} hidden',
      resetAction: 'Reset',
      dockResetToast: 'Dock order reset to default',
      weatherHigh: 'H',
      weatherLow: 'L'
    },
    vi: {
      allApps: 'Tất cả ứng dụng',
      wallpaperCount: 'Hình nền {n}/{total}',
      wallpaperToast: 'Hình nền {n}/{total}',
      inputs: 'Ngõ vào',
      wifi: 'Wi-Fi',
      wired: 'Mạng dây',
      offline: 'Ngoại tuyến',
      network: 'Mạng',
      skin: 'Giao diện',
      settings: 'Cài đặt',
      liveTv: 'Truyền hình',
      noInputs: 'Không tìm thấy ngõ vào',
      cantOpen: 'Không thể mở {name}',
      pinToDock: 'Ghim vào thanh chính',
      unpinFromDock: 'Bỏ ghim khỏi thanh chính',
      pinnedToast: 'Đã ghim {name} vào thanh chính',
      removedToast: 'Đã bỏ {name} khỏi thanh chính',
      maxFavToast: 'Tối đa {max} ứng dụng yêu thích. Hãy bỏ ghim bớt.',
      orderSaved: 'Đã lưu thứ tự ứng dụng',
      close: 'Đóng',
      move: 'Di chuyển',
      place: 'Đặt',
      cancel: 'Hủy',
      open: 'Mở',
      holdOk: 'Giữ OK',
      pinUnpin: 'Ghim / Bỏ ghim',
      back: 'Quay lại',
      change: 'Đổi',
      toggle: 'Bật / Tắt',
      prefsTitle: 'Tùy chỉnh nhanh',
      manageAppsTitle: 'Ẩn / Hiện ứng dụng',
      prefClock: 'Định dạng giờ',
      prefTemp: 'Đơn vị nhiệt độ',
      prefLang: 'Ngôn ngữ',
      prefAmbient: 'Chế độ chờ (Ambient)',
      prefLabels: 'Tên ứng dụng ở thanh chính',
      prefWallpaperAuto: 'Tự đổi hình nền',
      prefHiddenApps: 'Ẩn / Hiện ứng dụng',
      prefResetDock: 'Đặt lại thanh chính',
      off: 'Tắt',
      minUnit: '{n} phút',
      focusedOnly: 'Chỉ khi chọn',
      alwaysShow: 'Luôn hiện',
      wpOff: 'Tắt',
      wpLaunch: 'Mỗi lần mở',
      wpDaily: 'Hàng ngày',
      shown: 'Hiện',
      hidden: 'Đang ẩn',
      manageCount: 'Đang ẩn {n}',
      resetAction: 'Đặt lại',
      dockResetToast: 'Đã đặt lại thứ tự thanh chính',
      weatherHigh: 'Cao',
      weatherLow: 'Thấp'
    }
  };

  function t(key, vars) {
    var lang = isVietnameseLocale() ? STRINGS.vi : STRINGS.en;
    var s = lang[key] != null ? lang[key] : (STRINGS.en[key] || key);
    if (vars) {
      Object.keys(vars).forEach(function (k) {
        s = s.replace('{' + k + '}', String(vars[k]));
      });
    }
    return s;
  }

  function applyLocaleStrings() {
    if ($('inputsLabel')) $('inputsLabel').textContent = t('inputs');
    if ($('prefsLabel')) $('prefsLabel').textContent = t('skin');
    if ($('settingsLabel')) $('settingsLabel').textContent = t('settings');
    updateNetworkUI(networkMode, networkDetail);
    if (dockAllAppsLabel) dockAllAppsLabel.textContent = t('allApps');
    if (allAppsTitle) allAppsTitle.textContent = t('allApps');
    if (allAppsClose) allAppsClose.title = t('close');
    if (prefsClose) prefsClose.title = t('close');
    if (prefsBack) prefsBack.title = t('back');
    if ($('wallpaperLabel')) {
      $('wallpaperLabel').textContent = t('wallpaperCount', { n: wallpaperIdx + 1, total: wallpapers.length });
    }
    if ($('editBanner')) {
      $('editBanner').innerHTML =
        '<span class="hintKey">&#9664; &#9654;</span> ' + t('move') +
        '<span class="hintSep">&middot;</span>' +
        '<span class="hintKey">OK</span> ' + t('place') +
        '<span class="hintSep">&middot;</span>' +
        '<span class="hintKey">' + t('back') + '</span> ' + t('cancel');
    }
    if ($('allAppsHint')) {
      $('allAppsHint').innerHTML =
        '<span class="hintKey">OK</span> ' + t('open') +
        '<span class="hintSep">&middot;</span>' +
        '<span class="hintKey">' + t('holdOk') + '</span> ' + t('pinUnpin') +
        '<span class="hintSep">&middot;</span>' +
        '<span class="hintKey">' + t('back') + '</span> ' + t('close');
    }
    if (zone === 'prefs') {
      renderPrefsView();
      focusPrefRow(prefsFocus);
    }
  }

  // ---- preferences ---------------------------------------------------------------------------

  function loadPrefs() {
    try {
      var raw = JSON.parse(localStorage.getItem(PREFS_KEY));
      if (raw && typeof raw === 'object') return raw;
    } catch (e) { /* ignore storage errors */ }
    return {};
  }

  function savePrefs() {
    try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch (e) {}
  }

  function prefClock24h() {
    return prefs.clock24h != null ? Boolean(prefs.clock24h) : Boolean(CONFIG.clock24h);
  }

  function prefLocale() {
    return prefs.locale || CONFIG.locale || 'en-US';
  }

  function prefTempUnit() {
    var u = prefs.temperatureUnit || CONFIG.temperatureUnit || 'C';
    return String(u).toUpperCase() === 'F' ? 'F' : 'C';
  }

  function prefAmbientMs() {
    var sec = prefs.ambientTimeoutSec != null
      ? prefs.ambientTimeoutSec
      : (CONFIG.ambientTimeoutSec == null ? 180 : CONFIG.ambientTimeoutSec);
    return Math.max(0, Number(sec) || 0) * 1000;
  }

  function prefAlwaysLabels() {
    return prefs.alwaysShowLabels != null ? Boolean(prefs.alwaysShowLabels) : Boolean(CONFIG.alwaysShowLabels);
  }

  function prefWallpaperAuto() {
    var v = prefs.wallpaperAuto != null ? prefs.wallpaperAuto : (CONFIG.wallpaperAuto || 'off');
    return WALLPAPER_AUTO_OPTIONS.indexOf(v) >= 0 ? v : 'off';
  }

  function applyVisualPrefs() {
    document.body.classList[prefAlwaysLabels() ? 'add' : 'remove']('always-labels');
  }

  // ---- viewport scaling ----------------------------------------------------------------------

  function updateViewportScale() {
    var vw = window.innerWidth, vh = window.innerHeight;
    if (!vw || !vh || (vw === 1920 && vh === 1080)) {
      uiScale = 1;
      document.body.style.transform = '';
      return;
    }
    uiScale = Math.min(vw / 1920, vh / 1080);
    var ox = Math.round((vw - 1920 * uiScale) / 2);
    var oy = Math.round((vh - 1080 * uiScale) / 2);
    document.body.style.transform = 'translate(' + ox + 'px,' + oy + 'px) scale(' + uiScale + ')';
  }

  function stageRect(el) {
    var r = el.getBoundingClientRect();
    var br = document.body.getBoundingClientRect ? document.body.getBoundingClientRect() : { left: 0, top: 0 };
    var s = uiScale || 1;
    return {
      left: (r.left - br.left) / s,
      right: (r.right - br.left) / s,
      top: (r.top - br.top) / s,
      bottom: (r.bottom - br.top) / s,
      width: r.width / s,
      height: r.height / s
    };
  }

  // ---- luna bus ------------------------------------------------------------------------------

  var bridges = [];   // keep a reference: a collected bridge drops its callback

  function luna(uri, params, cb) {
    try {
      var b = new PalmServiceBridge();
      b.onservicecallback = function (msg) {
        var res;
        try { res = JSON.parse(msg); } catch (e) { res = { returnValue: false }; }
        if (cb) cb(res);
        if (!params || !params.subscribe) bridges.splice(bridges.indexOf(b), 1);
      };
      bridges.push(b);
      b.call(uri, JSON.stringify(params || {}));
    } catch (e) {
      if (cb) cb({ returnValue: false, errorText: String(e) });   // not on a TV (desktop preview)
    }
  }

  function launch(id, title, params) {
    luna('luna://com.webos.applicationManager/launch', { id: id, params: params || {} }, function (res) {
      if (res.returnValue === false) toast(t('cantOpen', { name: title || id }));
    });
  }

  var toastTimer;
  function toast(text) {
    var t = $('toast');
    t.textContent = text;
    t.classList.add('shown');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('shown'); }, 2200);
  }

  // ---- apps & favorites ----------------------------------------------------------------------

  function allAppsTitleText() {
    return t('allApps');
  }

  function hiddenMap() {
    var hidden = {};
    (CONFIG.hiddenApps || []).forEach(function (id) { hidden[id] = true; });
    if (Array.isArray(prefs.unhiddenApps)) {
      prefs.unhiddenApps.forEach(function (id) { delete hidden[id]; });
    }
    if (Array.isArray(prefs.hiddenApps)) {
      prefs.hiddenApps.forEach(function (id) { hidden[id] = true; });
    }
    hidden[ALL_APPS_ID] = true;
    hidden['com.gathin.tvhome'] = true;
    return hidden;
  }

  function appTitle(app) {
    if (!app) return '';
    var overrides = CONFIG.titleOverrides || {};
    return overrides[app.id] || app.title || app.id || '';
  }

  function byTitle(a, b) {
    return appTitle(a).localeCompare(appTitle(b), undefined, { sensitivity: 'base' });
  }

  function allVisibleApps() {
    var all = (window.TV_APPS && TV_APPS.apps) || [];
    var hidden = hiddenMap();
    return all.filter(function (a) { return !hidden[a.id]; });
  }

  function appMap(list) {
    var map = {};
    list.forEach(function (a) { map[a.id] = a; });
    return map;
  }

  function loadFavorites() {
    var visible = allVisibleApps();
    var byId = appMap(visible);
    var seen = {};

    if (CONFIG.resetFavorites === true) {
      try { localStorage.removeItem(FAVORITES_KEY); } catch (e) { /* ignore storage errors */ }
    } else {
      try {
        var s = JSON.parse(localStorage.getItem(FAVORITES_KEY));
        if (s && Array.isArray(s.ids)) {
          var savedIds = [];
          s.ids.forEach(function (id) {
            if (byId[id] && !seen[id]) { seen[id] = true; savedIds.push(id); }
          });
          if (savedIds.length) return savedIds.slice(0, MAX_FAVORITES);
        }
      } catch (e) { /* ignore storage errors */ }
    }

    var defaults = [];
    (CONFIG.dockApps || []).forEach(function (id) {
      if (byId[id] && !seen[id]) { seen[id] = true; defaults.push(id); }
    });
    if (!defaults.length && visible.length) {
      visible.slice().sort(byTitle).slice(0, MAX_FAVORITES).forEach(function (a) {
        defaults.push(a.id);
      });
    }
    return defaults.slice(0, MAX_FAVORITES);
  }

  function saveFavorites() {
    try {
      localStorage.setItem(FAVORITES_KEY, JSON.stringify({
        dock: (CONFIG.dockApps || []).join(','),
        ids: favoriteIds.slice(0, MAX_FAVORITES)
      }));
    } catch (e) { /* storage unavailable: favorites last until restart */ }
  }

  function dockAppList() {
    var byId = appMap(allVisibleApps());
    var list = [];
    favoriteIds.slice(0, MAX_FAVORITES).forEach(function (id) {
      if (byId[id]) list.push(byId[id]);
    });
    list.push({ id: ALL_APPS_ID, title: allAppsTitleText(), isAllApps: true });
    return list;
  }

  function allAppsOrdered() {
    var visible = allVisibleApps();
    var byId = appMap(visible);
    var placed = {};
    var result = [];

    favoriteIds.forEach(function (id) {
      if (byId[id] && !placed[id]) { placed[id] = true; result.push(byId[id]); }
    });

    var rest = visible.filter(function (a) { return !placed[a.id]; });
    rest.sort(byTitle);

    var pinned = [];
    (CONFIG.pinFirst || []).forEach(function (id) {
      var i = rest.findIndex(function (a) { return a.id === id; });
      if (i >= 0) pinned.push(rest.splice(i, 1)[0]);
    });

    return result.concat(pinned, rest);
  }

  function rowLeft() {
    var totalW = items.length ? ((items.length - 1) * PITCH + TILE_W) : 0;
    return Math.max(96, Math.round((1920 - totalW) / 2));
  }
  function tileLeft(i) { return rowLeft() + i * PITCH; }
  function tileTop() { return ROW_TOP; }

  function clearAnimateTimers() {
    while (animateTimers.length) clearTimeout(animateTimers.pop());
  }

  function applyTileTransform(it, i) {
    var y = tileTop() + (it.shown ? 0 : 24);
    it.el.style.transform = 'translate3d(' + tileLeft(i) + 'px,' + y + 'px,0)';
  }

  function appInitials(title) {
    var words = String(title || '?').trim().split(/\s+/).filter(Boolean);
    if (!words.length) return '?';
    if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
    return (words[0].charAt(0) + words[1].charAt(0)).toUpperCase();
  }

  function appendMonogram(card, title) {
    var mono = document.createElement('div');
    mono.className = 'card-monogram';
    mono.textContent = appInitials(title);
    card.appendChild(mono);
  }

  function focusGlowColor(hex) {
    var c = parseColor(hex);
    if (!c) return 'rgba(255, 255, 255, 0.28)';
    var hsv = rgbToHsv(c);
    if (hsv[1] >= 0.2 && hsv[2] >= 0.2) {
      return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',0.45)';
    }
    return 'rgba(255, 255, 255, 0.28)';
  }

  function populateCardIcon(card, app) {
    var title = appTitle(app);
    card.style.background = glyphBackground(app.iconColor);
    card.style.setProperty('--focus-glow', focusGlowColor(app.iconColor));
    if (!app.icon) {
      appendMonogram(card, title);
      return;
    }
    var img = document.createElement('img');
    img.decoding = 'async';
    img.onerror = function () {
      if (img.parentNode === card) card.removeChild(img);
      appendMonogram(card, title);
    };
    img.src = app.icon;
    card.appendChild(img);
  }

  function renderDockItems(markShown) {
    clearAnimateTimers();
    tilesEl.innerHTML = '';
    items = dockAppList().map(function (app) {
      var el = document.createElement('div');
      el.className = markShown ? 'item shown' : 'item';
      var card = document.createElement('div');
      card.className = app.isAllApps ? 'card allapps-card' : 'card';
      var item = { app: app, el: el, card: card, shown: Boolean(markShown) };

      if (app.isAllApps) {
        card.innerHTML = '<svg viewBox="0 0 24 24"><path d="' + ICON_ALL_APPS + '"/></svg>';
      } else {
        populateCardIcon(card, app);
      }

      el.appendChild(card);
      var name = document.createElement('div');
      name.className = 'name';
      name.textContent = appTitle(app);
      el.appendChild(name);
      el.addEventListener('mouseover', function () {
        if (!pointerActive) return;
        if (zone !== 'inputs' && zone !== 'allapps' && zone !== 'prefs' && !editing) focusTile(items.indexOf(item));
      });
      el.addEventListener('click', function (e) {
        e.stopPropagation();
        if (Date.now() - lastKeyOkAt < KEY_CLICK_GUARD_MS) return;
        if (zone === 'inputs') { hideInputs(); return; }
        if (zone === 'allapps' || zone === 'prefs') return;
        if (editing) finishEdit(true);
        else if (app.id === ALL_APPS_ID) openAllApps();
        else if (app.id === INPUTS_ID) showInputs();
        else launch(app.id, appTitle(app));
      });
      tilesEl.appendChild(el);
      return item;
    });
    layout();
  }

  function build() {
    favoriteIds = loadFavorites();
    if (dockAllAppsLabel) dockAllAppsLabel.textContent = allAppsTitleText();
    if (allAppsTitle) allAppsTitle.textContent = allAppsTitleText();
    renderDockItems(false);
    if (!items.length) updateScrollUI(0);
  }

  function rebuildDockKeepingFocus() {
    renderDockItems(true);
    focused = Math.max(0, Math.min(focused, items.length - 1));
    var maxOff = Math.max(0, rowLeft() + (items.length - 1) * PITCH + TILE_W + 60 - 1920);
    offset = Math.max(0, Math.min(offset, maxOff));
    stage.style.transform = 'translate3d(' + (-offset) + 'px,0,0)';
    updateScrollUI(maxOff);
  }

  /** Places every tile by its position in items; tiles glide when the order changes. */
  function layout() {
    items.forEach(function (it, i) {
      applyTileTransform(it, i);
    });
  }

  function animateIn() {
    clearAnimateTimers();
    items.forEach(function (it, i) {
      it.shown = false;
      it.el.classList.remove('shown');
      applyTileTransform(it, i);
      animateTimers.push(setTimeout(function () {
        it.shown = true;
        it.el.classList.add('shown');
        applyTileTransform(it, i);
      }, 60 + Math.min(i, 16) * 40));
    });
  }

  function glyphBackground(hex) {
    var c = parseColor(hex);
    if (!c) return '#2c2c2e';
    var hsv = rgbToHsv(c);
    if (hsv[1] < 0.15 && (hsv[2] > 0.85 || hsv[2] < 0.1)) return '#2c2c2e';   // white or black glyph colour
    return 'rgb(' + c.join(',') + ')';
  }

  function parseColor(hex) {
    var m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
    if (!m) return null;
    var v = parseInt(m[1], 16);
    return [v >> 16 & 255, v >> 8 & 255, v & 255];
  }

  function rgbToHsv(c) {
    var r = c[0] / 255, g = c[1] / 255, b = c[2] / 255;
    var max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min, h = 0;
    if (d) {
      if (max === r) h = ((g - b) / d) % 6;
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60;
      if (h < 0) h += 360;
    }
    return [h, max ? d / max : 0, max];
  }

  // ---- focus & scroll affordance -------------------------------------------------------------

  function updateScrollUI(maxOff) {
    if (edgeLeft) edgeLeft.classList[offset > 4 ? 'add' : 'remove']('visible');
    if (edgeRight) edgeRight.classList[(maxOff > 4 && offset < maxOff - 4) ? 'add' : 'remove']('visible');

    if (!dockScrollGroup || !dockTrack || !dockThumb || !dockCounter) return;
    if (items.length <= 1 || maxOff <= 0) {
      dockScrollGroup.classList.add('hidden');
      return;
    }
    dockScrollGroup.classList.remove('hidden');
    dockCounter.textContent = (focused + 1) + ' / ' + items.length;
    var trackW = 220;
    var totalW = rowLeft() + (items.length - 1) * PITCH + TILE_W + 60;
    var thumbW = Math.max(36, Math.round(trackW * Math.min(1, 1920 / totalW)));
    var ratio = maxOff > 0 ? (offset / maxOff) : 0;
    var thumbX = Math.round((trackW - thumbW) * ratio);
    dockThumb.style.width = thumbW + 'px';
    dockThumb.style.transform = 'translateX(' + thumbX + 'px)';
  }

  function focusTile(i) {
    if (!items.length) return;
    i = Math.max(0, Math.min(i, items.length - 1));
    setZone('grid');
    if (items[focused]) items[focused].el.classList.remove('focused');
    focused = i;
    items[i].el.classList.add('focused');

    // Scroll sideways only if more items exceed 1920px.
    var maxOff = Math.max(0, rowLeft() + (items.length - 1) * PITCH + TILE_W + 60 - 1920);
    if (tileLeft(i) - offset + TILE_W > 1800) offset = tileLeft(i) + TILE_W - 1800;
    if (tileLeft(i) - offset < 60) offset = tileLeft(i) - 60;
    offset = Math.max(0, Math.min(offset, maxOff));
    stage.style.transform = 'translate3d(' + (-offset) + 'px,0,0)';

    updateScrollUI(maxOff);
  }

  function focusPill(i) {
    setZone('top');
    if (pills[pillFocus]) pills[pillFocus].classList.remove('focused');
    pillFocus = Math.max(0, Math.min(i, pills.length - 1));
    if (pills[pillFocus]) pills[pillFocus].classList.add('focused');
  }

  function setZone(z) {
    if (zone === z) return;
    cancelOkHold();
    if (zone === 'top' && pills[pillFocus]) pills[pillFocus].classList.remove('focused');
    if (zone === 'grid' && items[focused]) items[focused].el.classList.remove('focused');
    zone = z;
  }

  /** The pill straight above a dock tile, by screen horizontal distance (accounting for scroll offset). */
  function pillAbove(i) {
    var cx = tileLeft(i) - offset + TILE_W / 2, best = 0, bestD = Infinity;
    pills.forEach(function (p, k) {
      var r = stageRect(p);
      var d = Math.abs(r.left + r.width / 2 - cx);
      if (d < bestD) { bestD = d; best = k; }
    });
    return best;
  }

  // ---- all apps overlay ----------------------------------------------------------------------

  function buildAllApps() {
    if (!allAppsGrid) return;
    allAppsGrid.innerHTML = '';
    var ordered = allAppsOrdered();
    var favSet = {};
    favoriteIds.forEach(function (id) { favSet[id] = true; });
    if (allAppsTitle) allAppsTitle.textContent = allAppsTitleText();
    if (allAppsCount) allAppsCount.textContent = String(ordered.length);

    gridItems = ordered.map(function (app, idx) {
      var el = document.createElement('div');
      el.className = favSet[app.id] ? 'grid-item pinned' : 'grid-item';
      var wrap = document.createElement('div');
      wrap.className = 'grid-card-wrap';
      var card = document.createElement('div');
      card.className = 'grid-card';
      populateCardIcon(card, app);
      wrap.appendChild(card);

      var pin = document.createElement('div');
      pin.className = 'grid-pin';
      pin.title = favSet[app.id] ? t('unpinFromDock') : t('pinToDock');
      pin.innerHTML = '<svg viewBox="0 0 24 24"><path d="' + ICON_STAR + '"/></svg>';
      var gItem = { app: app, el: el, card: card, pin: pin };
      pin.addEventListener('click', function (e) {
        e.stopPropagation();
        if (Date.now() - lastKeyOkAt < KEY_CLICK_GUARD_MS) return;
        toggleFavorite(app, gItem);
      });
      wrap.appendChild(pin);
      el.appendChild(wrap);

      var name = document.createElement('div');
      name.className = 'grid-name';
      name.textContent = appTitle(app);
      el.appendChild(name);

      el.addEventListener('mouseover', function () {
        if (!pointerActive) return;
        if (zone === 'allapps') focusGridTile(idx);
      });
      el.addEventListener('click', function (e) {
        e.stopPropagation();
        if (Date.now() - lastKeyOkAt < KEY_CLICK_GUARD_MS) return;
        launchFromAllApps(app);
      });
      allAppsGrid.appendChild(el);
      return gItem;
    });
    allAppsBuilt = true;
  }

  function syncAllAppsPinnedState() {
    var favSet = {};
    favoriteIds.forEach(function (id) { favSet[id] = true; });
    for (var i = 0; i < gridItems.length; i++) {
      var g = gridItems[i];
      var isPinned = Boolean(favSet[g.app.id]);
      g.el.classList[isPinned ? 'add' : 'remove']('pinned');
      if (g.pin) g.pin.title = isPinned ? t('unpinFromDock') : t('pinToDock');
    }
  }

  function measureGridMetrics() {
    if (!allAppsViewport || !allAppsGrid) return;
    gridViewH = allAppsViewport.clientHeight || 720;
    var cs = window.getComputedStyle ? window.getComputedStyle(allAppsViewport) : null;
    var padTop = cs ? (parseFloat(cs.paddingTop) || 0) : 32;
    var padBottom = cs ? (parseFloat(cs.paddingBottom) || 0) : 40;
    var totalH = (allAppsGrid.scrollHeight || 0) + padTop + padBottom;
    gridMaxScroll = Math.max(0, totalH - gridViewH);
    gridItemTops = [];
    gridItemHeights = [];
    for (var i = 0; i < gridItems.length; i++) {
      var el = gridItems[i].el;
      gridItemTops.push(el.offsetTop || 0);
      gridItemHeights.push(el.offsetHeight || 200);
    }
  }

  function launchFromAllApps(app) {
    if (!app) return;
    if (app.id === INPUTS_ID) {
      closeAllApps();
      showInputs();
    } else {
      closeAllApps();
      launch(app.id, appTitle(app));
    }
  }

  function updateAllAppsScrollUI() {
    if (allAppsCount) {
      allAppsCount.textContent = gridItems.length ? ((gridFocus + 1) + ' / ' + gridItems.length) : '0';
    }
    if (allAppsFadeTop) allAppsFadeTop.classList[gridScrollY > 4 ? 'add' : 'remove']('visible');
    if (allAppsFadeBottom) {
      allAppsFadeBottom.classList[(gridMaxScroll > 4 && gridScrollY < gridMaxScroll - 4) ? 'add' : 'remove']('visible');
    }
    if (!allAppsScrollTrack || !allAppsScrollThumb) return;
    if (gridMaxScroll <= 4) {
      allAppsScrollTrack.classList.add('hidden');
      return;
    }
    allAppsScrollTrack.classList.remove('hidden');
    var trackH = allAppsScrollTrack.clientHeight || Math.max(120, gridViewH - 72);
    var thumbH = Math.max(44, Math.round(trackH * (gridViewH / (gridViewH + gridMaxScroll))));
    var ratio = gridMaxScroll > 0 ? (gridScrollY / gridMaxScroll) : 0;
    var thumbY = Math.round((trackH - thumbH) * ratio);
    allAppsScrollThumb.style.height = thumbH + 'px';
    allAppsScrollThumb.style.transform = 'translateY(' + thumbY + 'px)';
  }

  function openAllApps() {
    if (editing) finishEdit(false);
    if (!allAppsBuilt || allAppsDirty) {
      buildAllApps();
      allAppsDirty = false;
    } else {
      syncAllAppsPinnedState();
    }
    gridScrollY = 0;
    if (allAppsGrid) allAppsGrid.style.transform = 'translate3d(0,0,0)';
    if (allAppsOverlay) {
      allAppsOverlay.classList.remove('hidden');
      allAppsOverlay.setAttribute('aria-hidden', 'false');
    }
    measureGridMetrics();
    setZone('allapps');
    focusGridTile(0);
    updateAllAppsScrollUI();
  }

  function closeAllApps() {
    if (allAppsOverlay) {
      allAppsOverlay.classList.add('hidden');
      allAppsOverlay.setAttribute('aria-hidden', 'true');
    }
    zone = 'none';
    focusTile(Math.min(focused, Math.max(0, items.length - 1)));
  }

  function focusGridTile(i) {
    if (!gridItems.length) return;
    i = Math.max(0, Math.min(i, gridItems.length - 1));
    if (gridItems[gridFocus]) gridItems[gridFocus].el.classList.remove('focused');
    gridFocus = i;
    gridItems[i].el.classList.add('focused');

    if (allAppsGrid) {
      var top = gridItemTops[i] != null ? gridItemTops[i] : 0;
      var h = gridItemHeights[i] != null ? gridItemHeights[i] : 200;
      if (top - gridScrollY < 32) gridScrollY = Math.max(0, top - 32);
      else if (top + h - gridScrollY > gridViewH - 36) gridScrollY = Math.min(gridMaxScroll, top + h - gridViewH + 36);
      gridScrollY = Math.max(0, Math.min(gridScrollY, gridMaxScroll));
      allAppsGrid.style.transform = 'translate3d(0,' + (-gridScrollY) + 'px,0)';
    }
    updateAllAppsScrollUI();
  }

  function toggleFavorite(app, gItem) {
    if (!app || app.id === ALL_APPS_ID) return;
    var title = appTitle(app);
    var idx = favoriteIds.indexOf(app.id);
    if (idx >= 0) {
      favoriteIds.splice(idx, 1);
      if (gItem) {
        gItem.el.classList.remove('pinned');
        if (gItem.pin) gItem.pin.title = t('pinToDock');
      }
      toast(t('removedToast', { name: title }));
    } else {
      if (favoriteIds.length >= MAX_FAVORITES) {
        toast(t('maxFavToast', { max: MAX_FAVORITES }));
        return;
      }
      favoriteIds.push(app.id);
      if (gItem) {
        gItem.el.classList.add('pinned');
        if (gItem.pin) gItem.pin.title = t('unpinFromDock');
      }
      toast(t('pinnedToast', { name: title }));
    }
    allAppsDirty = true;
    saveFavorites();
    rebuildDockKeepingFocus();
    updateAllAppsScrollUI();
  }

  // ---- top bar -------------------------------------------------------------------------------

  function isVietnameseLocale() {
    return String(prefLocale()).toLowerCase().indexOf('vi') === 0;
  }

  function formatDate(now) {
    var loc = prefLocale();
    try {
      if (typeof Intl !== 'undefined' && Intl.DateTimeFormat) {
        var formatted = new Intl.DateTimeFormat(loc, {
          weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
        }).format(now);
        if (formatted) return formatted.charAt(0).toUpperCase() + formatted.slice(1);
      }
    } catch (e) { /* fall back to built-in arrays */ }
    return DAYS[now.getDay()] + ', ' + now.getDate() + ' ' + MONTHS[now.getMonth()] + ' ' + now.getFullYear();
  }

  function updateClock() {
    var now = new Date(), h = now.getHours(), m = now.getMinutes();
    var mStr = (m < 10 ? '0' : '') + m;
    if (prefClock24h()) {
      $('clock').textContent = (h < 10 ? '0' : '') + h + ':' + mStr;
      $('ampm').style.display = 'none';
    } else {
      $('clock').textContent = ((h % 12) || 12) + ':' + mStr;
      $('ampm').textContent = h < 12 ? 'am' : 'pm';
      $('ampm').style.display = '';
    }
    $('date').textContent = formatDate(now);
  }

  function scheduleClock() {
    clearTimeout(clockTimer);
    updateClock();
    var msToNextMin = 60000 - (Date.now() % 60000) + 50;
    clockTimer = setTimeout(scheduleClock, msToNextMin);
  }

  function updateNetworkUI(mode, detail) {
    networkMode = mode || 'wifi';
    networkDetail = detail || '';
    if (!btnNetwork || !networkIcon || !networkLabel) return;
    var icon = ICON_WIFI;
    var label = t('wifi');
    if (networkMode === 'wired') {
      icon = ICON_ETHERNET;
      label = t('wired');
    } else if (networkMode === 'offline') {
      icon = ICON_OFFLINE;
      label = t('offline');
    }
    networkIcon.innerHTML = '<path d="' + icon + '"/>';
    networkLabel.textContent = label;
    btnNetwork.classList[networkMode === 'offline' ? 'add' : 'remove']('offline');
    btnNetwork.title = networkDetail ? (label + ' (' + networkDetail + ')') : label;
  }

  /** Retries weather fetch and updates the Network pill automatically when connectivity changes. */
  function watchNetwork() {
    luna('luna://com.palm.connectionmanager/getStatus', { subscribe: true }, function (res) {
      if (res.returnValue === false && !res.wifi && !res.wired) {
        updateNetworkUI(navigator.onLine === false ? 'offline' : 'wifi', '');
        return;
      }
      var wiredOn = Boolean(res.wired && res.wired.state === 'connected');
      var wifiOn = Boolean(res.wifi && res.wifi.state === 'connected');
      var hasNet = res.isInternetConnectionAvailable !== false &&
        (wiredOn || wifiOn || res.isInternetConnectionAvailable === true);
      if (wiredOn && hasNet) {
        updateNetworkUI('wired', '');
      } else if (wifiOn && hasNet) {
        updateNetworkUI('wifi', res.wifi.ssid || '');
      } else if ((!wiredOn && !wifiOn) || res.isInternetConnectionAvailable === false) {
        updateNetworkUI('offline', '');
      } else {
        updateNetworkUI('wifi', '');
      }
      if (hasNet && (!weatherLoaded || (Date.now() - lastWeatherAt >= WEATHER_REFRESH_MS))) {
        fetchWeather();
      }
    });
  }

  var WMO_TEXT = { 0: 'Clear', 1: 'Mostly clear', 2: 'Partly cloudy', 3: 'Overcast', 45: 'Fog', 48: 'Fog',
    51: 'Drizzle', 53: 'Drizzle', 55: 'Drizzle', 61: 'Rain', 63: 'Rain', 65: 'Heavy rain', 66: 'Freezing rain',
    67: 'Freezing rain', 71: 'Snow', 73: 'Snow', 75: 'Snow', 77: 'Snow', 80: 'Showers', 81: 'Showers',
    82: 'Showers', 85: 'Snow', 86: 'Snow', 95: 'Thunderstorm', 96: 'Thunderstorm', 99: 'Thunderstorm' };

  var WMO_TEXT_VI = { 0: 'Quang đãng', 1: 'Ít mây', 2: 'Có mây', 3: 'Nhiều mây', 45: 'Sương mù', 48: 'Sương mù',
    51: 'Mưa phùn', 53: 'Mưa phùn', 55: 'Mưa phùn', 61: 'Mưa nhẹ', 63: 'Có mưa', 65: 'Mưa to', 66: 'Mưa lạnh',
    67: 'Mưa lạnh', 71: 'Tuyết', 73: 'Tuyết', 75: 'Tuyết', 77: 'Tuyết', 80: 'Mưa rào', 81: 'Mưa rào',
    82: 'Mưa rào', 85: 'Tuyết', 86: 'Tuyết', 95: 'Giông bão', 96: 'Giông bão', 99: 'Giông bão' };

  function weatherIconPaths(code, isDay) {
    var night = isDay === 0;
    if (code === 0 || code === 1) {
      if (night) {
        return '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>';
      }
      return '<circle cx="12" cy="12" r="5"/>' +
        '<path d="M11 1h2v3h-2zM11 20h2v3h-2zM3.51 4.93l1.42-1.42 2.12 2.12-1.42 1.42zM16.95 18.36l1.42-1.42 2.12 2.12-1.42 1.42zM1 11h3v2H1zM20 11h3v2h-3zM4.93 20.49l-1.42-1.42 2.12-2.12 1.42 1.42zM18.36 7.05l-1.42-1.42 2.12-2.12 1.42 1.42z"/>';
    }
    if (code === 2) {
      if (night) {
        return '<path d="M17.5 11a4.5 4.5 0 0 1-3.9-6.75A5 5 0 1 0 19.75 10.4 4.5 4.5 0 0 1 17.5 11z"/>' +
          '<path d="M16.5 13a4.5 4.5 0 0 0-8.69-1.4A3.5 3.5 0 0 0 8.5 18.5h8a3.5 3.5 0 0 0 0-5.5z"/>';
      }
      return '<circle cx="8.5" cy="8.5" r="3.5"/>' +
        '<path d="M7.75 2h1.5v2h-1.5zM2 7.75h2v1.5H2zM3.7 4.76l1.06-1.06 1.41 1.41-1.06 1.06zM12.24 3.7l1.06 1.06-1.41 1.41-1.06-1.06z"/>' +
        '<path d="M17 13a4.5 4.5 0 0 0-8.57-1.6A3.5 3.5 0 0 0 9 18.5h8a3.5 3.5 0 0 0 0-5.5z"/>';
    }
    if (code === 3) {
      return '<path d="M18 10h-1.26A6 6 0 1 0 6 16h12a4 4 0 0 0 0-6z"/>';
    }
    if (code === 45 || code === 48) {
      return '<path d="M17.5 12H16.4A5 5 0 1 0 7 12H6.5a3 3 0 0 0 0 2h11a3 3 0 0 0 0-2z"/>' +
        '<path d="M4 16h16v2H4zM6 20h12v2H6z"/>';
    }
    if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) {
      return '<path d="M18 9h-1.26A5.5 5.5 0 1 0 6.5 14H18a3.5 3.5 0 0 0 0-5z"/>' +
        '<path d="M8 16l-1.5 4h1.7l1.5-4zM13 16l-1.5 4h1.7l1.5-4zM17 16l-1.5 4h1.7l1.5-4z"/>';
    }
    if ((code >= 71 && code <= 77) || code === 85 || code === 86) {
      return '<path d="M18 9h-1.26A5.5 5.5 0 1 0 6.5 14H18a3.5 3.5 0 0 0 0-5z"/>' +
        '<circle cx="8" cy="18" r="1.4"/><circle cx="12.5" cy="19.5" r="1.4"/><circle cx="16.5" cy="18" r="1.4"/>';
    }
    if (code === 95 || code === 96 || code === 99) {
      return '<path d="M18 9h-1.26A5.5 5.5 0 1 0 6.5 14H18a3.5 3.5 0 0 0 0-5z"/>' +
        '<path d="M13 14l-3 5h2.5l-1 4 4.5-6h-2.5z"/>';
    }
    return '<path d="M18 10h-1.26A6 6 0 1 0 6 16h12a4 4 0 0 0 0-6z"/>';
  }

  /** Current weather + today's high/low for the configured place; silent if the TV is offline. */
  function fetchWeather() {
    if (weatherInFlight) return;
    var w = CONFIG.weather || {};
    var lat = w.latitude != null ? w.latitude : 10.8231;
    var lon = w.longitude != null ? w.longitude : 106.6297;
    var place = w.label || 'Ho Chi Minh City';
    var tz = encodeURIComponent(w.timezone || 'Asia/Ho_Chi_Minh');
    var unit = prefTempUnit();
    var unitQuery = unit === 'F' ? '&temperature_unit=fahrenheit' : '';
    var textMap = isVietnameseLocale() ? WMO_TEXT_VI : WMO_TEXT;
    weatherInFlight = true;
    try {
      var xhr = new XMLHttpRequest();
      xhr.open('GET', 'https://api.open-meteo.com/v1/forecast?latitude=' + lat + '&longitude=' + lon +
        '&current=temperature_2m,weather_code,is_day&daily=temperature_2m_max,temperature_2m_min' +
        '&timezone=' + tz + unitQuery, true);
      xhr.timeout = 10000;
      xhr.onreadystatechange = function () {
        if (xhr.readyState !== 4) return;
        weatherInFlight = false;
        if (xhr.status !== 200) return;
        try {
          var d = JSON.parse(xhr.responseText);
          var code = d.current.weather_code;
          var label = textMap[code] || WMO_TEXT[code] || '';
          if ($('weatherIcon')) {
            $('weatherIcon').innerHTML = weatherIconPaths(code, d.current.is_day);
          }
          $('weatherText').textContent = place + ' \u00B7 ' + Math.round(d.current.temperature_2m) +
            '\u00B0' + unit + (label ? ' ' + label : '') +
            ' \u00B7 ' + t('weatherHigh') + ' ' + Math.round(d.daily.temperature_2m_max[0]) +
            '\u00B0 ' + t('weatherLow') + ' ' + Math.round(d.daily.temperature_2m_min[0]) + '\u00B0';
          $('weather').classList.remove('empty');
          weatherLoaded = true;
          lastWeatherAt = Date.now();
        } catch (e) { /* keep existing state */ }
      };
      xhr.onerror = function () { weatherInFlight = false; };
      xhr.ontimeout = function () { weatherInFlight = false; };
      xhr.send();
    } catch (e) {
      weatherInFlight = false;
    }
  }

  var WALLPAPER_KEY = 'tvhome.wallpaper';
  var wallpapers = (CONFIG.wallpapers && CONFIG.wallpapers.length)
    ? CONFIG.wallpapers
    : ['wallpaper-1.jpeg', 'wallpaper-2.jpeg', 'wallpaper-3.jpeg', 'wallpaper-4.jpeg', 'wallpaper.jpg'];
  var wallpaperIdx = 0;

  function showWallpaperImmediate(file) {
    var layer = bgLayers[bgFront];
    var other = bgLayers[1 - bgFront];
    layer.style.transition = 'none';
    other.style.transition = 'none';
    layer.style.backgroundImage = "url('" + file + "')";
    layer.style.opacity = '1';
    other.style.opacity = '0';
    layer.offsetWidth;
    layer.style.transition = '';
    other.style.transition = '';
  }

  function swapWallpaperCrossfade(file) {
    var front = bgLayers[bgFront];
    var back = bgLayers[1 - bgFront];
    back.style.backgroundImage = "url('" + file + "')";
    back.style.opacity = '1';
    front.style.opacity = '0';
    bgFront = 1 - bgFront;
  }

  function applyWallpaper(idx, announce, immediate) {
    wallpaperIdx = ((idx % wallpapers.length) + wallpapers.length) % wallpapers.length;
    var file = wallpapers[wallpaperIdx];
    if ($('wallpaperLabel')) {
      $('wallpaperLabel').textContent = t('wallpaperCount', { n: wallpaperIdx + 1, total: wallpapers.length });
    }
    try { localStorage.setItem(WALLPAPER_KEY, file); } catch (e) {}
    if (announce) toast(t('wallpaperToast', { n: wallpaperIdx + 1, total: wallpapers.length }));

    var token = ++bgToken;
    if (immediate) {
      showWallpaperImmediate(file);
      return;
    }
    var img = new Image();
    img.onload = function () {
      if (token !== bgToken) return;
      swapWallpaperCrossfade(file);
    };
    img.onerror = function () {
      if (token !== bgToken) return;
      swapWallpaperCrossfade(file);
    };
    img.src = file;
  }

  function todayKey() {
    var d = new Date();
    var m = d.getMonth() + 1, day = d.getDate();
    return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day;
  }

  function markWallpaperDate() {
    try { localStorage.setItem(WALLPAPER_DATE_KEY, todayKey()); } catch (e) {}
  }

  function maybeAutoRotateWallpaper(isResume) {
    if (wallpapers.length <= 1) return;
    var mode = prefWallpaperAuto();
    if (mode === 'launch') {
      applyWallpaper(wallpaperIdx + 1, false, !isResume);
      markWallpaperDate();
    } else if (mode === 'daily') {
      var today = todayKey();
      var lastDate = null;
      try { lastDate = localStorage.getItem(WALLPAPER_DATE_KEY); } catch (e) {}
      if (lastDate && lastDate !== today) {
        applyWallpaper(wallpaperIdx + 1, false, !isResume);
      }
      markWallpaperDate();
    }
  }

  function loadWallpaper() {
    var idx = 0;
    try {
      var saved = localStorage.getItem(WALLPAPER_KEY);
      var found = saved ? wallpapers.indexOf(saved) : 0;
      idx = found >= 0 ? found : 0;
    } catch (e) { idx = 0; }
    wallpaperIdx = idx;
    var mode = prefWallpaperAuto();
    var today = todayKey();
    var lastDate = null;
    try { lastDate = localStorage.getItem(WALLPAPER_DATE_KEY); } catch (e) {}
    if (wallpapers.length > 1 && (mode === 'launch' || (mode === 'daily' && lastDate && lastDate !== today))) {
      wallpaperIdx = (wallpaperIdx + 1) % wallpapers.length;
    }
    if (mode === 'daily' || mode === 'launch') markWallpaperDate();
    applyWallpaper(wallpaperIdx, false, true);
  }

  function activatePill(i) {
    var p = pills[i];
    if (!p) return;
    if (p.id === 'btnWallpaper') {
      applyWallpaper(wallpaperIdx + 1, true, false);
      markWallpaperDate();
    } else if (p.id === 'btnInputs') showInputs(p);
    else if (p.id === 'btnNetwork') launch('com.palm.app.settings', t('network'), { target: 'network' });
    else if (p.id === 'btnPrefs') openPrefs(p);
    else launch('com.palm.app.settings', t('settings'));
  }

  // ---- inputs dropdown -----------------------------------------------------------------------

  function showInputs(anchorEl) {
    var fromTop = Boolean(anchorEl && anchorEl.id === 'btnInputs');
    if (zone === 'inputs' && fromTop) {
      hideInputs();
      return;
    }
    inputsReturnZone = fromTop ? 'top' : 'grid';
    inputsReturnPill = fromTop ? Math.max(0, pills.indexOf(anchorEl)) : pillFocus;

    panel.innerHTML = '';
    inputRows = [];
    var inputs = (window.TV_APPS && TV_APPS.inputs) || [];
    inputs.forEach(function (inp) { addInputRow(ICON_INPUT, inp.label, inp.appId); });
    if (CONFIG.liveTvApp) {
      if (inputRows.length) panel.appendChild(Object.assign(document.createElement('div'), { className: 'separator' }));
      addInputRow(ICON_LIVETV, t('liveTv'), CONFIG.liveTvApp);
    }
    if (!inputRows.length) { toast(t('noInputs')); return; }

    // Anchor above the dock tile, or below the top-right Inputs pill when opened from the top bar.
    panel.style.minWidth = '380px';
    if (fromTop) {
      var r = stageRect(anchorEl);
      var leftTop = Math.max(74, Math.min(r.left, 1920 - 454));
      panel.style.left = leftTop + 'px';
      panel.style.top = (r.bottom + 16) + 'px';
      panel.style.bottom = 'auto';
      panel.style.transformOrigin = 'top';
    } else {
      var tileX = items[focused] ? (tileLeft(focused) - offset) : 112;
      var leftDock = Math.max(74, Math.min(tileX, 1920 - 454));
      panel.style.left = leftDock + 'px';
      panel.style.top = 'auto';
      panel.style.bottom = (1080 - ROW_TOP + 34) + 'px';
      panel.style.transformOrigin = 'bottom';
    }
    panel.classList.remove('hidden');
    setZone('inputs');
    focusInput(0);
  }

  function addInputRow(icon, label, appId) {
    var row = document.createElement('div');
    row.className = 'inputRow';
    row.innerHTML = '<svg viewBox="0 0 24 24"><path d="' + icon + '"/></svg>';
    row.appendChild(document.createTextNode(label));
    var idx = inputRows.length;
    row.addEventListener('mouseover', function () {
      if (!pointerActive) return;
      focusInput(idx);
    });
    row.addEventListener('click', function (e) {
      e.stopPropagation();
      if (Date.now() - lastKeyOkAt < KEY_CLICK_GUARD_MS) return;
      hideInputs();
      launch(appId, label);
    });
    row.appId = appId;
    row.label = label;
    inputRows.push(row);
    panel.appendChild(row);
  }

  function focusInput(i) {
    if (inputRows[inputFocus]) inputRows[inputFocus].classList.remove('focused');
    inputFocus = Math.max(0, Math.min(i, inputRows.length - 1));
    if (inputRows[inputFocus]) inputRows[inputFocus].classList.add('focused');
  }

  function hideInputs() {
    panel.classList.add('hidden');
    zone = 'none';
    if (inputsReturnZone === 'top') focusPill(inputsReturnPill);
    else focusTile(focused);
  }

  // ---- rearranging ---------------------------------------------------------------------------

  /** Hold OK on a tile: it wiggles, the arrows move it, OK places it, Back puts everything back. */
  function startEdit() {
    var it = items[focused];
    if (!it || it.app.id === ALL_APPS_ID) return;
    editing = { item: it, snapshot: items.slice() };
    it.el.classList.add('moving');
    document.body.classList.add('editing');
  }

  function maxMoveIndex() {
    if (!items.length) return 0;
    return items[items.length - 1].app.id === ALL_APPS_ID ? Math.max(0, items.length - 2) : items.length - 1;
  }

  function moveTo(to) {
    var maxMove = maxMoveIndex();
    to = Math.max(0, Math.min(to, maxMove));
    if (to === focused) return;
    items.splice(to, 0, items.splice(focused, 1)[0]);
    focused = to;
    layout();
    focusTile(to);
  }

  function finishEdit(keep) {
    var it = editing.item;
    if (!keep) {
      items = editing.snapshot;
      layout();
    }
    editing = null;
    it.el.classList.remove('moving');
    document.body.classList.remove('editing');
    if (keep) {
      favoriteIds = items
        .filter(function (x) { return x.app.id !== ALL_APPS_ID; })
        .map(function (x) { return x.app.id; });
      allAppsDirty = true;
      saveFavorites();
      toast(t('orderSaved'));
    }
    focused = items.indexOf(it);
    focusTile(focused);
  }

  // ---- quick preferences modal ---------------------------------------------------------------

  function manageableApps() {
    var all = (window.TV_APPS && TV_APPS.apps) || [];
    var excluded = { 'com.gathin.tvhome': true };
    excluded[ALL_APPS_ID] = true;
    if (CONFIG.liveTvApp) excluded[CONFIG.liveTvApp] = true;
    ((window.TV_APPS && TV_APPS.inputs) || []).forEach(function (inp) {
      if (inp.appId) excluded[inp.appId] = true;
    });
    return all.filter(function (a) { return !excluded[a.id]; }).slice().sort(byTitle);
  }

  function countHiddenManageableApps() {
    var h = hiddenMap();
    return manageableApps().filter(function (a) { return Boolean(h[a.id]); }).length;
  }

  function isAppHidden(id) {
    return Boolean(hiddenMap()[id]);
  }

  function toggleAppHidden(app) {
    var id = app.id;
    var curHidden = isAppHidden(id);
    var cfgHidden = (CONFIG.hiddenApps || []).indexOf(id) >= 0;
    var hList = Array.isArray(prefs.hiddenApps) ? prefs.hiddenApps.slice() : [];
    var uList = Array.isArray(prefs.unhiddenApps) ? prefs.unhiddenApps.slice() : [];
    hList = hList.filter(function (x) { return x !== id; });
    uList = uList.filter(function (x) { return x !== id; });
    if (curHidden) {
      if (cfgHidden) uList.push(id);
    } else {
      if (!cfgHidden) hList.push(id);
      var fIdx = favoriteIds.indexOf(id);
      if (fIdx >= 0) {
        favoriteIds.splice(fIdx, 1);
        saveFavorites();
      }
    }
    prefs.hiddenApps = hList;
    prefs.unhiddenApps = uList;
    savePrefs();
    allAppsDirty = true;
    rebuildDockKeepingFocus();
  }

  function ambientValueLabel() {
    var sec = Math.round(prefAmbientMs() / 1000);
    if (!sec) return t('off');
    return t('minUnit', { n: Math.max(1, Math.round(sec / 60)) });
  }

  function wallpaperAutoLabel() {
    var m = prefWallpaperAuto();
    if (m === 'launch') return t('wpLaunch');
    if (m === 'daily') return t('wpDaily');
    return t('wpOff');
  }

  function cycleOption(list, current, dir) {
    var idx = list.indexOf(current);
    if (idx < 0) idx = 0;
    return list[(idx + (dir || 1) + list.length) % list.length];
  }

  function mainPrefDefs() {
    return [
      {
        label: t('prefClock'),
        value: prefClock24h() ? '24h' : '12h',
        act: function () {
          prefs.clock24h = !prefClock24h();
          savePrefs();
          updateClock();
        }
      },
      {
        label: t('prefTemp'),
        value: '\u00B0' + prefTempUnit(),
        act: function () {
          prefs.temperatureUnit = prefTempUnit() === 'C' ? 'F' : 'C';
          savePrefs();
          fetchWeather();
        }
      },
      {
        label: t('prefLang'),
        value: isVietnameseLocale() ? 'Ti\u1EBFng Vi\u1EC7t' : 'English',
        act: function () {
          prefs.locale = isVietnameseLocale() ? 'en-US' : 'vi-VN';
          savePrefs();
          updateClock();
          applyLocaleStrings();
          fetchWeather();
          rebuildDockKeepingFocus();
          allAppsDirty = true;
        }
      },
      {
        label: t('prefAmbient'),
        value: ambientValueLabel(),
        muted: prefAmbientMs() === 0,
        act: function (dir) {
          var cur = Math.round(prefAmbientMs() / 1000);
          if (AMBIENT_OPTIONS.indexOf(cur) < 0) cur = 180;
          prefs.ambientTimeoutSec = cycleOption(AMBIENT_OPTIONS, cur, dir);
          savePrefs();
          resetAmbientTimer();
        }
      },
      {
        label: t('prefLabels'),
        value: prefAlwaysLabels() ? t('alwaysShow') : t('focusedOnly'),
        act: function () {
          prefs.alwaysShowLabels = !prefAlwaysLabels();
          savePrefs();
          applyVisualPrefs();
        }
      },
      {
        label: t('prefWallpaperAuto'),
        value: wallpaperAutoLabel(),
        muted: prefWallpaperAuto() === 'off',
        act: function (dir) {
          prefs.wallpaperAuto = cycleOption(WALLPAPER_AUTO_OPTIONS, prefWallpaperAuto(), dir);
          savePrefs();
          if (prefs.wallpaperAuto === 'daily') markWallpaperDate();
        }
      },
      {
        label: t('prefHiddenApps'),
        value: t('manageCount', { n: countHiddenManageableApps() }) + ' \u203A',
        nav: true,
        act: function () {
          prefsMainFocus = prefsFocus;
          prefsView = 'apps';
          prefsFocus = 0;
          prefsScrollY = 0;
          renderPrefsView();
          focusPrefRow(0);
        }
      },
      {
        label: t('prefResetDock'),
        value: t('resetAction'),
        danger: true,
        act: function () {
          try { localStorage.removeItem(FAVORITES_KEY); } catch (e) {}
          favoriteIds = loadFavorites();
          allAppsDirty = true;
          rebuildDockKeepingFocus();
          toast(t('dockResetToast'));
        }
      }
    ];
  }

  function renderPrefsView() {
    if (!prefsList) return;
    prefsList.innerHTML = '';
    prefsRows = [];
    prefsScrollY = 0;
    prefsList.style.transform = 'translate3d(0,0,0)';

    if (prefsView === 'apps') {
      if (prefsTitle) prefsTitle.textContent = t('manageAppsTitle');
      if (prefsBack) prefsBack.classList.remove('hidden');
      if (prefsCount) prefsCount.classList.remove('hidden');
      if (prefsHint) {
        prefsHint.innerHTML =
          '<span class="hintKey">OK</span> ' + t('toggle') +
          '<span class="hintSep">&middot;</span>' +
          '<span class="hintKey">' + t('back') + '</span> ' + t('back');
      }
      var apps = manageableApps();
      apps.forEach(function (app, idx) {
        var row = document.createElement('div');
        row.className = 'pref-row';
        var left = document.createElement('div');
        left.className = 'pref-left';
        if (app.icon) {
          var img = document.createElement('img');
          img.className = 'pref-app-thumb';
          img.src = app.icon;
          img.onerror = function () {
            if (img.parentNode === left) left.removeChild(img);
            var m = document.createElement('div');
            m.className = 'pref-app-mono';
            m.textContent = appInitials(appTitle(app));
            left.insertBefore(m, left.firstChild);
          };
          left.appendChild(img);
        } else {
          var mono = document.createElement('div');
          mono.className = 'pref-app-mono';
          mono.textContent = appInitials(appTitle(app));
          left.appendChild(mono);
        }
        var label = document.createElement('span');
        label.className = 'pref-label';
        label.textContent = appTitle(app);
        left.appendChild(label);
        row.appendChild(left);

        var badge = document.createElement('span');
        var hid = isAppHidden(app.id);
        badge.className = hid ? 'pref-value muted' : 'pref-value';
        badge.textContent = hid ? t('hidden') : t('shown');
        row.appendChild(badge);

        row.addEventListener('mouseover', function () {
          if (!pointerActive || zone !== 'prefs') return;
          focusPrefRow(idx);
        });
        row.addEventListener('click', function (e) {
          e.stopPropagation();
          if (Date.now() - lastKeyOkAt < KEY_CLICK_GUARD_MS) return;
          focusPrefRow(idx);
          activatePrefRow(idx, 1);
        });
        prefsList.appendChild(row);
        prefsRows.push({ el: row, badge: badge, app: app });
      });
    } else {
      if (prefsTitle) prefsTitle.textContent = t('prefsTitle');
      if (prefsBack) prefsBack.classList.add('hidden');
      if (prefsCount) prefsCount.classList.add('hidden');
      if (prefsHint) {
        prefsHint.innerHTML =
          '<span class="hintKey">&#9664; &#9654; / OK</span> ' + t('change') +
          '<span class="hintSep">&middot;</span>' +
          '<span class="hintKey">' + t('back') + '</span> ' + t('close');
      }
      var defs = mainPrefDefs();
      defs.forEach(function (def, idx) {
        var row = document.createElement('div');
        row.className = def.danger ? 'pref-row danger' : 'pref-row';
        var left = document.createElement('div');
        left.className = 'pref-left';
        var label = document.createElement('span');
        label.className = 'pref-label';
        label.textContent = def.label;
        left.appendChild(label);
        row.appendChild(left);

        var val = document.createElement('span');
        val.className = def.muted ? 'pref-value muted' : 'pref-value';
        val.textContent = def.value;
        row.appendChild(val);

        row.addEventListener('mouseover', function () {
          if (!pointerActive || zone !== 'prefs') return;
          focusPrefRow(idx);
        });
        row.addEventListener('click', function (e) {
          e.stopPropagation();
          if (Date.now() - lastKeyOkAt < KEY_CLICK_GUARD_MS) return;
          focusPrefRow(idx);
          activatePrefRow(idx, 1);
        });
        prefsList.appendChild(row);
        prefsRows.push({ el: row, badge: val, def: def });
      });
    }
    measurePrefsMetrics();
  }

  function measurePrefsMetrics() {
    if (!prefsViewport || !prefsList) return;
    prefsViewH = prefsViewport.clientHeight || 680;
    var cs = window.getComputedStyle ? window.getComputedStyle(prefsViewport) : null;
    var padTop = cs ? (parseFloat(cs.paddingTop) || 0) : 20;
    var padBottom = cs ? (parseFloat(cs.paddingBottom) || 0) : 28;
    prefsMaxScroll = Math.max(0, (prefsList.scrollHeight || 0) + padTop + padBottom - prefsViewH);
    prefsItemTops = [];
    prefsItemHeights = [];
    for (var i = 0; i < prefsRows.length; i++) {
      var el = prefsRows[i].el;
      prefsItemTops.push(el.offsetTop || 0);
      prefsItemHeights.push(el.offsetHeight || 76);
    }
  }

  function focusPrefRow(i) {
    if (!prefsRows.length) return;
    i = Math.max(0, Math.min(i, prefsRows.length - 1));
    if (prefsRows[prefsFocus]) prefsRows[prefsFocus].el.classList.remove('focused');
    prefsFocus = i;
    prefsRows[i].el.classList.add('focused');
    if (prefsView === 'apps' && prefsCount) {
      prefsCount.textContent = (i + 1) + ' / ' + prefsRows.length;
    }
    if (prefsList) {
      var top = prefsItemTops[i] != null ? prefsItemTops[i] : 0;
      var h = prefsItemHeights[i] != null ? prefsItemHeights[i] : 76;
      if (top - prefsScrollY < 20) prefsScrollY = Math.max(0, top - 20);
      else if (top + h - prefsScrollY > prefsViewH - 24) prefsScrollY = Math.min(prefsMaxScroll, top + h - prefsViewH + 24);
      prefsScrollY = Math.max(0, Math.min(prefsScrollY, prefsMaxScroll));
      prefsList.style.transform = 'translate3d(0,' + (-prefsScrollY) + 'px,0)';
    }
  }

  function activatePrefRow(i, dir) {
    var r = prefsRows[i];
    if (!r) return;
    if (prefsView === 'apps') {
      toggleAppHidden(r.app);
      var hid = isAppHidden(r.app.id);
      r.badge.className = hid ? 'pref-value muted' : 'pref-value';
      r.badge.textContent = hid ? t('hidden') : t('shown');
      return;
    }
    if (r.def && r.def.act) {
      r.def.act(dir);
      if (prefsView === 'main') {
        var defs = mainPrefDefs();
        prefsRows.forEach(function (row, idx) {
          if (!defs[idx]) return;
          row.def = defs[idx];
          row.el.querySelector('.pref-label').textContent = defs[idx].label;
          row.badge.className = defs[idx].muted ? 'pref-value muted' : 'pref-value';
          row.badge.textContent = defs[idx].value;
        });
      }
    }
  }

  function openPrefs(anchorEl) {
    if (editing) finishEdit(false);
    prefsReturnZone = anchorEl ? 'top' : 'grid';
    prefsReturnPill = anchorEl ? Math.max(0, pills.indexOf(anchorEl)) : pillFocus;
    prefsView = 'main';
    prefsFocus = prefsMainFocus;
    if (prefsOverlay) {
      prefsOverlay.classList.remove('hidden');
      prefsOverlay.setAttribute('aria-hidden', 'false');
    }
    renderPrefsView();
    setZone('prefs');
    focusPrefRow(prefsFocus);
  }

  function closePrefs() {
    if (prefsOverlay) {
      prefsOverlay.classList.add('hidden');
      prefsOverlay.setAttribute('aria-hidden', 'true');
    }
    zone = 'none';
    if (prefsReturnZone === 'top') focusPill(prefsReturnPill);
    else focusTile(focused);
  }

  // ---- ambient idle mode (burn-in protection) ------------------------------------------------

  function clearAmbientTimers() {
    if (ambientTimer) { clearTimeout(ambientTimer); ambientTimer = null; }
    if (ambientShiftTimer) { clearInterval(ambientShiftTimer); ambientShiftTimer = null; }
  }

  function applyAmbientShift() {
    if (!leftBlock) return;
    var s = AMBIENT_SHIFTS[ambientShiftIdx % AMBIENT_SHIFTS.length];
    leftBlock.style.transform = 'translate3d(' + s[0] + 'px,' + s[1] + 'px,0)';
    ambientShiftIdx = (ambientShiftIdx + 1) % AMBIENT_SHIFTS.length;
  }

  function enterAmbient() {
    if (!prefAmbientMs() || editing || document.hidden || ambient) return;
    if (zone === 'inputs') hideInputs();
    if (zone === 'allapps') closeAllApps();
    if (zone === 'prefs') closePrefs();
    ambient = true;
    ambientShiftIdx = 1;
    document.body.classList.add('ambient');
    applyAmbientShift();
    if (ambientShiftTimer) clearInterval(ambientShiftTimer);
    ambientShiftTimer = setInterval(applyAmbientShift, 60000);
  }

  function exitAmbient() {
    if (ambientShiftTimer) { clearInterval(ambientShiftTimer); ambientShiftTimer = null; }
    if (leftBlock) leftBlock.style.transform = '';
    if (ambient) {
      ambient = false;
      document.body.classList.remove('ambient');
    }
    resetAmbientTimer();
  }

  function resetAmbientTimer() {
    if (ambientTimer) { clearTimeout(ambientTimer); ambientTimer = null; }
    var ms = prefAmbientMs();
    if (ms > 0 && !ambient && !document.hidden) {
      ambientTimer = setTimeout(enterAmbient, ms);
    }
  }

  // ---- keys ----------------------------------------------------------------------------------

  var LONG_PRESS_MS = 600;
  var okDown = false, okLongFired = false, okTimer = null;

  function cancelOkHold() {
    okDown = false;
    okLongFired = false;
    if (okTimer) {
      clearTimeout(okTimer);
      okTimer = null;
    }
  }

  // On tiles OK acts on release, so a held OK can start rearranging or pinning instead of opening.
  document.addEventListener('keyup', function (e) {
    if (e.keyCode !== KEY.OK) return;
    okDown = false;
    if (okLongFired) {
      okLongFired = false;
      lastKeyOkAt = Date.now();
      return;
    }
    if (!okTimer) return;
    clearTimeout(okTimer);
    okTimer = null;
    if (zone === 'allapps') {
      var gIt = gridItems[gridFocus];
      if (gIt) {
        lastKeyOkAt = Date.now();
        launchFromAllApps(gIt.app);
      }
      return;
    }
    var it = items[focused];
    if (zone === 'grid' && it && !editing) {
      lastKeyOkAt = Date.now();
      if (it.app.id === ALL_APPS_ID) openAllApps();
      else if (it.app.id === INPUTS_ID) showInputs();
      else launch(it.app.id, appTitle(it.app));
    }
  });

  document.addEventListener('mousemove', function (e) {
    if (pointerOriginX === null) {
      pointerOriginX = e.clientX;
      pointerOriginY = e.clientY;
      return;
    }
    var moved = Math.abs(e.clientX - pointerOriginX) + Math.abs(e.clientY - pointerOriginY);
    if (!pointerActive && moved >= POINTER_THRESHOLD) {
      pointerActive = true;
      pointerOriginX = e.clientX;
      pointerOriginY = e.clientY;
      if (ambient) exitAmbient();
      else resetAmbientTimer();
    } else if (pointerActive && moved >= POINTER_THRESHOLD) {
      pointerOriginX = e.clientX;
      pointerOriginY = e.clientY;
      if (ambient) exitAmbient();
      else resetAmbientTimer();
    }
  });

  document.addEventListener('keydown', function (e) {
    if (ambient) {
      exitAmbient();
      e.preventDefault();
      return;
    }
    resetAmbientTimer();
    pointerActive = false;
    pointerOriginX = null;
    pointerOriginY = null;

    var k = e.keyCode;
    if (k === KEY.OK && okDown) { e.preventDefault(); return; }   // key repeat while held
    if (k !== KEY.OK && okTimer) { clearTimeout(okTimer); okTimer = null; }
    if (k === KEY.OK) { okDown = true; okLongFired = false; }

    if (editing) {
      if (k === KEY.LEFT) moveTo(focused - 1);
      else if (k === KEY.RIGHT) moveTo(focused + 1);
      else if (k === KEY.CH_UP || k === KEY.PAGE_DOWN || k === KEY.FF) moveTo(focused + PAGE_STEP);
      else if (k === KEY.CH_DOWN || k === KEY.PAGE_UP || k === KEY.REW) moveTo(focused - PAGE_STEP);
      else if (k === KEY.HOME) moveTo(0);
      else if (k === KEY.END) moveTo(maxMoveIndex());
      else if (k === KEY.OK) { lastKeyOkAt = Date.now(); finishEdit(true); }
      else if (k === KEY.BACK || k === KEY.ESC) finishEdit(false);
      else return;
    } else if (zone === 'allapps') {
      var gLast = gridItems.length - 1;
      if (k === KEY.LEFT) { if (gridFocus > 0) focusGridTile(gridFocus - 1); }
      else if (k === KEY.RIGHT) { if (gridFocus < gLast) focusGridTile(gridFocus + 1); }
      else if (k === KEY.UP) {
        if (gridFocus < GRID_COLS) closeAllApps();
        else focusGridTile(gridFocus - GRID_COLS);
      } else if (k === KEY.DOWN) focusGridTile(Math.min(gLast, gridFocus + GRID_COLS));
      else if (k === KEY.CH_UP || k === KEY.PAGE_DOWN || k === KEY.FF) {
        focusGridTile(Math.min(gLast, gridFocus + GRID_COLS * 2));
      } else if (k === KEY.CH_DOWN || k === KEY.PAGE_UP || k === KEY.REW) {
        focusGridTile(Math.max(0, gridFocus - GRID_COLS * 2));
      } else if (k === KEY.HOME) focusGridTile(0);
      else if (k === KEY.END) focusGridTile(gLast);
      else if (k === KEY.BACK || k === KEY.ESC) closeAllApps();
      else if (k === KEY.OK) {
        okTimer = setTimeout(function () {
          okTimer = null;
          if (zone === 'allapps' && okDown && gridItems[gridFocus]) {
            okLongFired = true;
            lastKeyOkAt = Date.now();
            toggleFavorite(gridItems[gridFocus].app, gridItems[gridFocus]);
          }
        }, LONG_PRESS_MS);
      } else return;
    } else if (zone === 'prefs') {
      var pLast = prefsRows.length - 1;
      if (k === KEY.UP) focusPrefRow(prefsFocus - 1);
      else if (k === KEY.DOWN) focusPrefRow(prefsFocus + 1);
      else if (k === KEY.CH_UP || k === KEY.PAGE_DOWN || k === KEY.FF) focusPrefRow(Math.min(pLast, prefsFocus + 5));
      else if (k === KEY.CH_DOWN || k === KEY.PAGE_UP || k === KEY.REW) focusPrefRow(Math.max(0, prefsFocus - 5));
      else if (k === KEY.HOME) focusPrefRow(0);
      else if (k === KEY.END) focusPrefRow(pLast);
      else if (k === KEY.LEFT) {
        if (prefsView === 'apps') {
          prefsView = 'main';
          prefsFocus = prefsMainFocus;
          renderPrefsView();
          focusPrefRow(prefsFocus);
        } else {
          var curRow = prefsRows[prefsFocus];
          if (curRow && curRow.def && !curRow.def.nav && !curRow.def.danger) activatePrefRow(prefsFocus, -1);
        }
      } else if (k === KEY.RIGHT) {
        var rRow = prefsRows[prefsFocus];
        if (prefsView === 'main' && rRow && rRow.def && !rRow.def.danger) activatePrefRow(prefsFocus, 1);
        else if (prefsView === 'apps') activatePrefRow(prefsFocus, 1);
      } else if (k === KEY.OK) {
        lastKeyOkAt = Date.now();
        activatePrefRow(prefsFocus, 1);
      } else if (k === KEY.BACK || k === KEY.ESC) {
        if (prefsView === 'apps') {
          prefsView = 'main';
          prefsFocus = prefsMainFocus;
          renderPrefsView();
          focusPrefRow(prefsFocus);
        } else {
          closePrefs();
        }
      } else return;
    } else if (zone === 'inputs') {
      if (k === KEY.UP) focusInput(inputFocus - 1);
      else if (k === KEY.DOWN) focusInput(inputFocus + 1);
      else if (k === KEY.OK) {
        lastKeyOkAt = Date.now();
        var row = inputRows[inputFocus];
        hideInputs();
        if (row) launch(row.appId, row.label);
      } else if (k === KEY.BACK || k === KEY.ESC || k === KEY.LEFT || k === KEY.RIGHT) hideInputs();
      else return;
    } else if (zone === 'top') {
      if (k === KEY.LEFT) focusPill(pillFocus - 1);
      else if (k === KEY.RIGHT) focusPill(pillFocus + 1);
      else if (k === KEY.DOWN) focusTile(focused);
      else if (k === KEY.OK) { lastKeyOkAt = Date.now(); activatePill(pillFocus); }
      else if (k === KEY.BACK) { /* home screen: Back goes nowhere */ }
      else return;
    } else {
      var last = items.length - 1;
      if (k === KEY.LEFT) { if (focused > 0) focusTile(focused - 1); }
      else if (k === KEY.RIGHT) { if (focused < last) focusTile(focused + 1); }
      else if (k === KEY.DOWN) openAllApps();
      else if (k === KEY.CH_UP || k === KEY.PAGE_DOWN || k === KEY.FF) {
        focusTile(Math.min(last, focused + PAGE_STEP));
      } else if (k === KEY.CH_DOWN || k === KEY.PAGE_UP || k === KEY.REW) {
        focusTile(Math.max(0, focused - PAGE_STEP));
      } else if (k === KEY.HOME) focusTile(0);
      else if (k === KEY.END) focusTile(last);
      else if (k === KEY.UP) focusPill(pillAbove(focused));
      else if (k === KEY.OK) {
        var cur = items[focused];
        if (cur && cur.app.id === ALL_APPS_ID) {
          okDown = false;
          lastKeyOkAt = Date.now();
          openAllApps();
        } else {
          okTimer = setTimeout(function () {
            okTimer = null;
            if (zone === 'grid' && !editing && okDown) {
              okLongFired = true;
              lastKeyOkAt = Date.now();
              startEdit();
            }
          }, LONG_PRESS_MS);
        }
      } else if (k === KEY.BACK || k === KEY.ESC) {
        if (focused > 0) focusTile(0);
      } else return;
    }
    e.preventDefault();
  });

  pills.forEach(function (p, i) {
    p.addEventListener('mouseover', function () {
      if (!pointerActive) return;
      if (zone !== 'inputs' && zone !== 'allapps' && zone !== 'prefs' && !editing) focusPill(i);
    });
    p.addEventListener('click', function (e) {
      e.stopPropagation();
      if (Date.now() - lastKeyOkAt < KEY_CLICK_GUARD_MS) return;
      if (editing || zone === 'allapps' || zone === 'prefs') return;
      if (zone === 'inputs') {
        if (p.id === 'btnInputs') { hideInputs(); return; }
        hideInputs();
      }
      activatePill(i);
    });
  });

  if (dockAllAppsCue) {
    dockAllAppsCue.addEventListener('click', function (e) {
      e.stopPropagation();
      if (Date.now() - lastKeyOkAt < KEY_CLICK_GUARD_MS) return;
      if (!editing && zone !== 'allapps' && zone !== 'prefs') openAllApps();
    });
  }

  if (allAppsClose) {
    allAppsClose.addEventListener('click', function (e) {
      e.stopPropagation();
      if (Date.now() - lastKeyOkAt < KEY_CLICK_GUARD_MS) return;
      if (zone === 'allapps') closeAllApps();
    });
  }

  if (allAppsOverlay) {
    allAppsOverlay.addEventListener('click', function () {
      if (Date.now() - lastKeyOkAt < KEY_CLICK_GUARD_MS) return;
      if (zone === 'allapps') closeAllApps();
    });
  }

  if (allAppsSheet) {
    allAppsSheet.addEventListener('click', function (e) { e.stopPropagation(); });
  }

  if (allAppsViewport) {
    allAppsViewport.addEventListener('wheel', function (e) {
      if (zone !== 'allapps' || !allAppsGrid) return;
      e.preventDefault();
      gridScrollY = Math.max(0, Math.min(gridScrollY + e.deltaY, gridMaxScroll));
      allAppsGrid.style.transform = 'translate3d(0,' + (-gridScrollY) + 'px,0)';
      updateAllAppsScrollUI();
    });
  }

  if (prefsClose) {
    prefsClose.addEventListener('click', function (e) {
      e.stopPropagation();
      if (Date.now() - lastKeyOkAt < KEY_CLICK_GUARD_MS) return;
      if (zone === 'prefs') closePrefs();
    });
  }

  if (prefsBack) {
    prefsBack.addEventListener('click', function (e) {
      e.stopPropagation();
      if (Date.now() - lastKeyOkAt < KEY_CLICK_GUARD_MS) return;
      if (zone === 'prefs' && prefsView === 'apps') {
        prefsView = 'main';
        prefsFocus = prefsMainFocus;
        renderPrefsView();
        focusPrefRow(prefsFocus);
      }
    });
  }

  if (prefsOverlay) {
    prefsOverlay.addEventListener('click', function () {
      if (Date.now() - lastKeyOkAt < KEY_CLICK_GUARD_MS) return;
      if (zone === 'prefs') closePrefs();
    });
  }

  if (prefsSheet) {
    prefsSheet.addEventListener('click', function (e) { e.stopPropagation(); });
  }

  if (prefsViewport) {
    prefsViewport.addEventListener('wheel', function (e) {
      if (zone !== 'prefs' || !prefsList) return;
      e.preventDefault();
      prefsScrollY = Math.max(0, Math.min(prefsScrollY + e.deltaY, prefsMaxScroll));
      prefsList.style.transform = 'translate3d(0,' + (-prefsScrollY) + 'px,0)';
    });
  }

  panel.addEventListener('click', function (e) {
    e.stopPropagation();
  });

  document.addEventListener('click', function (e) {
    if (ambient) {
      exitAmbient();
      e.stopPropagation();
      e.preventDefault();
      return;
    }
    resetAmbientTimer();
  }, true);

  document.addEventListener('click', function (e) {
    if (Date.now() - lastKeyOkAt < KEY_CLICK_GUARD_MS) return;
    if (zone === 'inputs' && !panel.contains(e.target)) hideInputs();
  });

  window.addEventListener('wheel', function () {
    if (ambient) exitAmbient();
    else resetAmbientTimer();
  }, { passive: true });

  window.addEventListener('resize', updateViewportScale);
  window.addEventListener('blur', cancelOkHold);
  window.addEventListener('online', function () {
    if (networkMode === 'offline') updateNetworkUI('wifi', '');
    if (!weatherLoaded) fetchWeather();
  });
  window.addEventListener('offline', function () {
    updateNetworkUI('offline', '');
  });

  // ---- lifecycle -----------------------------------------------------------------------------

  /** Back from another app (or opened again from the shortcut): replay the entrance, keep the tile. */
  function resume() {
    var now = Date.now();
    if (now - lastResumeAt < 400) return;
    lastResumeAt = now;

    cancelOkHold();
    if (editing) finishEdit(false);
    updateViewportScale();
    scheduleClock();
    if (!weatherLoaded || (now - lastWeatherAt >= WEATHER_REFRESH_MS)) fetchWeather();
    if (zone === 'inputs') panel.classList.add('hidden');
    if (zone === 'allapps' && allAppsOverlay) {
      allAppsOverlay.classList.add('hidden');
      allAppsOverlay.setAttribute('aria-hidden', 'true');
    }
    if (zone === 'prefs' && prefsOverlay) {
      prefsOverlay.classList.add('hidden');
      prefsOverlay.setAttribute('aria-hidden', 'true');
    }
    pills.forEach(function (p) { p.classList.remove('focused'); });
    zone = 'none';
    maybeAutoRotateWallpaper(true);
    animateIn();
    focusTile(focused);
    exitAmbient();
  }

  document.addEventListener('webOSRelaunch', resume);
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      cancelOkHold();
      clearAmbientTimers();
      ambient = false;
      document.body.classList.remove('ambient');
      if (leftBlock) leftBlock.style.transform = '';
    } else {
      resume();
    }
  });

  applyVisualPrefs();
  applyLocaleStrings();
  updateNetworkUI(navigator.onLine === false ? 'offline' : 'wifi', '');
  updateViewportScale();
  loadWallpaper();
  build();
  scheduleClock();
  fetchWeather();
  setInterval(fetchWeather, WEATHER_REFRESH_MS);
  watchNetwork();
  animateIn();
  zone = 'none';
  focusTile(0);
  resetAmbientTimer();
  setTimeout(function () { if (!allAppsBuilt) buildAllApps(); }, 700);
})();
