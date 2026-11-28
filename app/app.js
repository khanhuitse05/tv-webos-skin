/*
 * tvOS style home for webOS: full-bleed wallpaper, clock + weather, clean favorites dock + All Apps grid.
 *
 * webOS does not let third-party apps list installed apps, so sync-apps.py writes them into apps.js.
 */
(function () {
  'use strict';

  var COLUMNS = Math.max(1, CONFIG.columns || 8);
  var MAX_FAVORITES = Math.max(1, CONFIG.maxFavorites || 8);
  var TILE_W = 144, TILE_H = 144;
  var PITCH = 194;              // 144px tile + 50px gap; 9 tiles fit in 1696px centered on 1920px
  var ROW_TOP = 808;            // room below for widened labels and dock cue
  var INPUTS_ID = 'com.gathin.tvhome.inputs';
  var ALL_APPS_ID = 'com.gathin.tvhome.allapps';
  var FAVORITES_KEY = 'tvhome.favorites';
  var KEY_CLICK_GUARD_MS = 350;
  var WEATHER_REFRESH_MS = 1800000;
  var PAGE_STEP = 5;
  var GRID_COLS = 6;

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

  var $ = function (id) { return document.getElementById(id); };
  var stage = $('stage'), tilesEl = $('tiles');
  var bgLayers = [$('bgA'), $('bgB')], bgFront = 0, bgToken = 0;
  var pills = [$('btnWallpaper'), $('btnInputs'), $('btnSettings')].filter(Boolean);
  var panel = $('inputsPanel');
  var edgeLeft = $('edgeLeft'), edgeRight = $('edgeRight');
  var dockScrollGroup = $('dockScrollGroup');
  var dockAllAppsCue = $('dockAllAppsCue'), dockAllAppsLabel = $('dockAllAppsLabel');
  var dockTrack = $('dockTrack'), dockThumb = $('dockThumb'), dockCounter = $('dockCounter');
  var allAppsOverlay = $('allAppsOverlay'), allAppsSheet = $('allAppsSheet');
  var allAppsTitle = $('allAppsTitle'), allAppsCount = $('allAppsCount'), allAppsClose = $('allAppsClose');
  var allAppsViewport = $('allAppsViewport'), allAppsGrid = $('allAppsGrid');

  var items = [];               // {app, el, card}
  var favoriteIds = [];
  var gridItems = [];           // {app, el, card, pin}
  var allAppsBuilt = false;
  var gridFocus = 0, gridScrollY = 0;
  var gridViewH = 720, gridMaxScroll = 0, gridItemTops = [], gridItemHeights = [];
  var zone = 'grid';            // 'grid' | 'top' | 'inputs' | 'allapps' | 'none'
  var focused = 0, pillFocus = 0, inputFocus = 0, inputRows = [];
  var inputsReturnZone = 'grid', inputsReturnPill = 0;
  var offset = 0;
  var editing = null;           // {item, snapshot} while a tile is being moved
  var lastKeyOkAt = 0;
  var weatherLoaded = false, lastWeatherAt = 0, weatherInFlight = false;
  var clockTimer = null;
  var uiScale = 1;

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
      if (res.returnValue === false) toast("Can't open " + (title || id));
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
    return isVietnameseLocale() ? 'Tất cả ứng dụng' : 'All Apps';
  }

  function hiddenMap() {
    var hidden = {};
    (CONFIG.hiddenApps || []).forEach(function (id) { hidden[id] = true; });
    hidden[ALL_APPS_ID] = true;
    return hidden;
  }

  function byTitle(a, b) {
    return (a.title || '').localeCompare(b.title || '', undefined, { sensitivity: 'base' });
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
    var dockKey = (CONFIG.dockApps || []).join(',');

    try {
      var s = JSON.parse(localStorage.getItem(FAVORITES_KEY));
      if (s && s.dock === dockKey && Array.isArray(s.ids)) {
        var savedIds = [];
        s.ids.forEach(function (id) {
          if (byId[id] && !seen[id]) { seen[id] = true; savedIds.push(id); }
        });
        return savedIds.slice(0, MAX_FAVORITES);
      }
    } catch (e) { /* ignore storage errors */ }

    var defaults = [];
    (CONFIG.dockApps || []).forEach(function (id) {
      if (byId[id] && !seen[id]) { seen[id] = true; defaults.push(id); }
    });
    if (!defaults.length && visible.length) {
      visible.slice().sort(byTitle).slice(0, Math.min(COLUMNS, MAX_FAVORITES)).forEach(function (a) {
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

  function renderDockItems(markShown) {
    tilesEl.innerHTML = '';
    items = dockAppList().map(function (app) {
      var el = document.createElement('div');
      el.className = markShown ? 'item shown' : 'item';
      var card = document.createElement('div');
      card.className = app.isAllApps ? 'card allapps-card' : 'card';
      var item = { app: app, el: el, card: card };

      if (app.isAllApps) {
        card.innerHTML = '<svg viewBox="0 0 24 24"><path d="' + ICON_ALL_APPS + '"/></svg>';
      } else {
        card.style.background = glyphBackground(app.iconColor);
        var img = document.createElement('img');
        img.decoding = 'async';
        img.src = app.icon;
        card.appendChild(img);
      }

      el.appendChild(card);
      var name = document.createElement('div');
      name.className = 'name';
      name.textContent = app.title;
      el.appendChild(name);
      el.addEventListener('mouseover', function () {
        if (zone !== 'inputs' && zone !== 'allapps' && !editing) focusTile(items.indexOf(item));
      });
      el.addEventListener('click', function (e) {
        e.stopPropagation();
        if (Date.now() - lastKeyOkAt < KEY_CLICK_GUARD_MS) return;
        if (zone === 'inputs') { hideInputs(); return; }
        if (zone === 'allapps') return;
        if (editing) finishEdit(true);
        else if (app.id === ALL_APPS_ID) openAllApps();
        else if (app.id === INPUTS_ID) showInputs();
        else launch(app.id, app.title);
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
      it.el.style.left = tileLeft(i) + 'px';
      it.el.style.top = tileTop(i) + 'px';
    });
  }

  function animateIn() {
    items.forEach(function (it, i) {
      it.el.classList.remove('shown');
      setTimeout(function () { it.el.classList.add('shown'); }, 60 + Math.min(i, 16) * 40);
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
      var card = document.createElement('div');
      card.className = 'grid-card';
      card.style.background = glyphBackground(app.iconColor);
      var img = document.createElement('img');
      img.decoding = 'async';
      img.src = app.icon;
      card.appendChild(img);
      el.appendChild(card);

      var pin = document.createElement('div');
      pin.className = 'grid-pin';
      pin.title = favSet[app.id] ? 'Unpin from Dock' : 'Pin to Dock';
      pin.innerHTML = '<svg viewBox="0 0 24 24"><path d="' + ICON_STAR + '"/></svg>';
      var gItem = { app: app, el: el, card: card, pin: pin };
      pin.addEventListener('click', function (e) {
        e.stopPropagation();
        if (Date.now() - lastKeyOkAt < KEY_CLICK_GUARD_MS) return;
        toggleFavorite(app, gItem);
      });
      el.appendChild(pin);

      var name = document.createElement('div');
      name.className = 'grid-name';
      name.textContent = app.title;
      el.appendChild(name);

      el.addEventListener('mouseover', function () {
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
      if (g.pin) g.pin.title = isPinned ? 'Unpin from Dock' : 'Pin to Dock';
    }
  }

  function measureGridMetrics() {
    if (!allAppsViewport || !allAppsGrid) return;
    gridViewH = allAppsViewport.clientHeight || 720;
    var totalH = allAppsGrid.scrollHeight || 0;
    gridMaxScroll = Math.max(0, totalH - gridViewH + 28);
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
      launch(app.id, app.title);
    }
  }

  function openAllApps() {
    if (editing) finishEdit(false);
    if (!allAppsBuilt) buildAllApps();
    else syncAllAppsPinnedState();
    gridScrollY = 0;
    if (allAppsGrid) allAppsGrid.style.transform = 'translate3d(0,0,0)';
    if (allAppsOverlay) {
      allAppsOverlay.classList.remove('hidden');
      allAppsOverlay.setAttribute('aria-hidden', 'false');
    }
    measureGridMetrics();
    setZone('allapps');
    focusGridTile(0);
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
      if (top - gridScrollY < 24) gridScrollY = Math.max(0, top - 24);
      else if (top + h - gridScrollY > gridViewH - 24) gridScrollY = Math.min(gridMaxScroll, top + h - gridViewH + 24);
      gridScrollY = Math.max(0, Math.min(gridScrollY, gridMaxScroll));
      allAppsGrid.style.transform = 'translate3d(0,' + (-gridScrollY) + 'px,0)';
    }
  }

  function toggleFavorite(app, gItem) {
    if (!app || app.id === ALL_APPS_ID) return;
    var idx = favoriteIds.indexOf(app.id);
    if (idx >= 0) {
      favoriteIds.splice(idx, 1);
      if (gItem) {
        gItem.el.classList.remove('pinned');
        if (gItem.pin) gItem.pin.title = 'Pin to Dock';
      }
      toast('Removed ' + app.title + ' from Dock');
    } else {
      if (favoriteIds.length >= MAX_FAVORITES) {
        toast(isVietnameseLocale()
          ? ('Tối đa ' + MAX_FAVORITES + ' ứng dụng yêu thích. Hãy bỏ ghim bớt.')
          : ('Max ' + MAX_FAVORITES + ' favorites reached. Unpin one first.'));
        return;
      }
      favoriteIds.push(app.id);
      if (gItem) {
        gItem.el.classList.add('pinned');
        if (gItem.pin) gItem.pin.title = 'Unpin from Dock';
      }
      toast('Pinned ' + app.title + ' to Dock');
    }
    saveFavorites();
    rebuildDockKeepingFocus();
  }

  // ---- top bar -------------------------------------------------------------------------------

  function isVietnameseLocale() {
    return String(CONFIG.locale || '').toLowerCase().indexOf('vi') === 0;
  }

  function formatDate(now) {
    var loc = CONFIG.locale || 'en-US';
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
    if (CONFIG.clock24h) {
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

  /** Retries weather fetch automatically when the TV comes online. */
  function watchNetwork() {
    luna('luna://com.palm.connectionmanager/getStatus', { subscribe: true }, function (res) {
      if (res.returnValue === false && !res.wifi && !res.wired) return;
      var connected = Boolean(
        (res.wired && res.wired.state === 'connected') ||
        (res.wifi && res.wifi.state === 'connected') ||
        res.isInternetConnectionAvailable === true
      );
      if (connected && (!weatherLoaded || (Date.now() - lastWeatherAt >= WEATHER_REFRESH_MS))) {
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
    var unit = String(CONFIG.temperatureUnit || 'C').toUpperCase() === 'F' ? 'F' : 'C';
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
            ' \u00B7 H ' + Math.round(d.daily.temperature_2m_max[0]) +
            '\u00B0 L ' + Math.round(d.daily.temperature_2m_min[0]) + '\u00B0';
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
      $('wallpaperLabel').textContent = 'Wallpaper ' + (wallpaperIdx + 1) + '/' + wallpapers.length;
    }
    try { localStorage.setItem(WALLPAPER_KEY, file); } catch (e) {}
    if (announce) toast('Wallpaper ' + (wallpaperIdx + 1) + ' of ' + wallpapers.length);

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

  function loadWallpaper() {
    try {
      var saved = localStorage.getItem(WALLPAPER_KEY);
      var idx = saved ? wallpapers.indexOf(saved) : 0;
      applyWallpaper(idx >= 0 ? idx : 0, false, true);
    } catch (e) {
      applyWallpaper(0, false, true);
    }
  }

  function activatePill(i) {
    var p = pills[i];
    if (!p) return;
    if (p.id === 'btnWallpaper') applyWallpaper(wallpaperIdx + 1, true, false);
    else if (p.id === 'btnInputs') showInputs(p);
    else launch('com.palm.app.settings', 'Settings');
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
      addInputRow(ICON_LIVETV, 'Live TV', CONFIG.liveTvApp);
    }
    if (!inputRows.length) { toast('No inputs found'); return; }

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
    row.addEventListener('mouseover', function () { focusInput(idx); });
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
      saveFavorites();
      toast('App order saved');
    }
    focused = items.indexOf(it);
    focusTile(focused);
  }

  // ---- keys ----------------------------------------------------------------------------------

  var LONG_PRESS_MS = 600;
  var okDown = false, okTimer = null;

  function cancelOkHold() {
    okDown = false;
    if (okTimer) {
      clearTimeout(okTimer);
      okTimer = null;
    }
  }

  // On tiles OK acts on release, so a held OK can start rearranging or pinning instead of opening.
  document.addEventListener('keyup', function (e) {
    if (e.keyCode !== KEY.OK) return;
    okDown = false;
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
      else launch(it.app.id, it.app.title);
    }
  });

  document.addEventListener('keydown', function (e) {
    var k = e.keyCode;
    if (k === KEY.OK && okDown) { e.preventDefault(); return; }   // key repeat while held
    if (k !== KEY.OK && okTimer) { clearTimeout(okTimer); okTimer = null; }
    if (k === KEY.OK) okDown = true;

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
            toggleFavorite(gridItems[gridFocus].app, gridItems[gridFocus]);
          }
        }, LONG_PRESS_MS);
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
        okTimer = setTimeout(function () {
          okTimer = null;
          if (zone === 'grid' && !editing && okDown) startEdit();
        }, LONG_PRESS_MS);
      } else if (k === KEY.BACK || k === KEY.ESC) {
        if (focused > 0) focusTile(0);
      } else return;
    }
    e.preventDefault();
  });

  pills.forEach(function (p, i) {
    p.addEventListener('mouseover', function () {
      if (zone !== 'inputs' && zone !== 'allapps' && !editing) focusPill(i);
    });
    p.addEventListener('click', function (e) {
      e.stopPropagation();
      if (Date.now() - lastKeyOkAt < KEY_CLICK_GUARD_MS) return;
      if (editing || zone === 'allapps') return;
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
      if (!editing && zone !== 'allapps') openAllApps();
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
    });
  }

  panel.addEventListener('click', function (e) {
    e.stopPropagation();
  });

  document.addEventListener('click', function (e) {
    if (Date.now() - lastKeyOkAt < KEY_CLICK_GUARD_MS) return;
    if (zone === 'inputs' && !panel.contains(e.target)) hideInputs();
  });

  window.addEventListener('resize', updateViewportScale);
  window.addEventListener('blur', cancelOkHold);
  window.addEventListener('online', function () {
    if (!weatherLoaded) fetchWeather();
  });

  // ---- lifecycle -----------------------------------------------------------------------------

  /** Back from another app (or opened again from the shortcut): replay the entrance, keep the tile. */
  function resume() {
    cancelOkHold();
    if (editing) finishEdit(false);
    updateViewportScale();
    scheduleClock();
    fetchWeather();
    if (zone === 'inputs') panel.classList.add('hidden');
    if (zone === 'allapps' && allAppsOverlay) {
      allAppsOverlay.classList.add('hidden');
      allAppsOverlay.setAttribute('aria-hidden', 'true');
    }
    pills.forEach(function (p) { p.classList.remove('focused'); });
    zone = 'none';
    animateIn();
    focusTile(focused);
  }

  document.addEventListener('webOSRelaunch', resume);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) resume(); });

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
  setTimeout(function () { if (!allAppsBuilt) buildAllApps(); }, 700);
})();
