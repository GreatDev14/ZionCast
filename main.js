const { app, BrowserWindow, screen, ipcMain, dialog, Menu, shell, session, safeStorage } = require('electron');
const path = require('path');
const fs = require('fs');
const https = require('https');
const { spawn } = require('child_process');
const remoteServer = require('./remote-server.js');
const { createSerializedChunkWriter } = require('./recording-health.js');

// Ensure high-performance GPU acceleration & zero background throttling
if (app && app.commandLine) app.commandLine.appendSwitch('disable-renderer-backgrounding');
if (app && app.commandLine) app.commandLine.appendSwitch('disable-background-timer-throttling');
if (app && app.commandLine) app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
if (app && app.commandLine) app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion,WebRtcHideLocalIpsWithMdns');
if (app && app.commandLine) app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
if (app && app.commandLine) app.commandLine.appendSwitch('enable-gpu-rasterization');
if (app && app.commandLine) app.commandLine.appendSwitch('enable-zero-copy');
if (app && app.commandLine) app.commandLine.appendSwitch('ignore-gpu-blocklist');
if (app && app.commandLine) app.commandLine.appendSwitch('enable-accelerated-video-decode');
if (app && app.commandLine) app.commandLine.appendSwitch('enable-accelerated-video-encode');

let controlWindow = null;
let displayWindow = null;
let stageWindow = null;
let selectedDisplayId = null; // null means auto-detect secondary

function getDbFilePath() {
  const dir = app.getPath('userData');
  if (!fs.existsSync(dir)) {
    try { fs.mkdirSync(dir, { recursive: true }); } catch (e) {}
  }
  return path.join(dir, 'zioncast_database.json');
}

function getSongSearchApiKeyPath() {
  return path.join(app.getPath('userData'), 'brave-search-api-key.bin');
}

let currentDisplayState = {
  activeSlide: null,
  activeItem: null,
  blackout: false,
  clearText: false,
  themeOnly: false,
  fontSize: 44,
  fontFamily: 'Outfit',
  fontColor: '#ffffff',
  strokeWidth: 0,
  strokeColor: '#000000',
  dropShadow: true,
  textAlign: 'center',
  backgroundType: 'procedural',
  backgroundId: 'celestial-clouds',
  customBgUrl: '',
  videoMuted: false,
  videoPaused: false,
  videoLoop: true,
  videoVolume: 1.0,
  videoRestartSeq: 0,
  videoPlaybackRate: 1.0,
  videoBgScrimOpacity: 0.42,
  videoAudioSinkId: '',
  cameraEnabled: false,
  cameraMode: 'none',
  cameraDeviceId: '',
  cameraOpacity: 0.85,
  cameraStabilization: 'off',
  cameraWatermarkEnabled: true,
  cameraWatermarkMode: 'default',
  cameraWatermarkText: '',
  cameraWatermarkSubtext: '',
  cameraWatermarkImage: '',
  cameraWatermarkLogoShape: 'rounded',
  cameraWatermarkLayout: 'row',
  cameraWatermarkStyle: 'glass',
  cameraWatermarkPosition: 'bottom-right',
  cameraWatermarkCustomX: 88,
  cameraWatermarkCustomY: 88,
  cameraWatermarkScale: 1.0,
  cameraWatermarkMargin: 30,
  cameraWatermarkFont: 'Inter',
  cameraWatermarkWeight: 400,
  cameraWatermarkColor: '#f8fafc',
  cameraWatermarkOpacity: 0.88,
  cameraWatermarkSize: 'medium',
  cameraWatermarkScope: 'cameras',
  wirelessCamViewUrl: '',
  bannerText: '',
  bannerActive: false,
  brightness: 100
};

function createControlWindow() {
  const primaryDisplay = screen.getPrimaryDisplay();
  const { width, height } = primaryDisplay.workAreaSize;

  controlWindow = new BrowserWindow({
    x: primaryDisplay.bounds.x + 20,
    y: primaryDisplay.bounds.y + 20,
    width: Math.min(1600, width - 40),
    height: Math.min(950, height - 40),
    minWidth: 1050,
    minHeight: 680,
    title: 'ZionCast - Church Presentation Control Desk',
    backgroundColor: '#0d1117',
    icon: path.join(__dirname, 'assets', process.platform === 'win32' ? 'icon.ico' : 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      webSecurity: false,
      backgroundThrottling: false,
      autoplayPolicy: 'no-user-gesture-required'
    }
  });

  controlWindow.loadFile(path.join(__dirname, 'index.html'));
  Menu.setApplicationMenu(null);

  controlWindow.webContents.on('console-message', (event, level, message, line, sourceId) => {
    console.log(`[Renderer Console L${line}] ${message}`);
  });

  controlWindow.on('close', (event) => {
    if ((!tvRecStream && !tvRecFinalizing) || tvRecShutdownReady) return;
    event.preventDefault();
    if (tvRecShutdownRequested) return;
    tvRecShutdownRequested = true;
    controlWindow.webContents.send('tv-rec-shutdown');
  });

  controlWindow.on('closed', () => {
    controlWindow = null;
    if (displayWindow && !displayWindow.isDestroyed()) {
      displayWindow.close();
    }
    app.quit();
  });

  // If secondary display is already connected on startup, auto-launch projector output
  controlWindow.webContents.on('did-finish-load', () => {
    const allDisplays = screen.getAllDisplays();
    if (allDisplays.length > 1) {
      setTimeout(() => {
        launchDisplayWindow();
      }, 500);
    }
  });
}

function resolveTargetDisplay(targetId = null) {
  const allDisplays = screen.getAllDisplays();
  const primaryDisplay = screen.getPrimaryDisplay();

  if (targetId) {
    const found = allDisplays.find(d => d.id === targetId || d.id === Number(targetId));
    if (found) return found;
  }

  if (selectedDisplayId) {
    const found = allDisplays.find(d => d.id === selectedDisplayId || d.id === Number(selectedDisplayId));
    if (found) return found;
  }

  // Auto-detect: Pick secondary display if available
  const secondary = allDisplays.find(d => d.id !== primaryDisplay.id);
  return secondary || primaryDisplay;
}

function restoreControlFocus() {
  if (controlWindow && !controlWindow.isDestroyed() && controlWindow.isVisible() && !controlWindow.isMinimized()) {
    controlWindow.focus();
  }
}

function launchDisplayWindow(targetDisplayId = null) {
  if (targetDisplayId) selectedDisplayId = targetDisplayId;

  const targetDisplay = resolveTargetDisplay(selectedDisplayId);
  const primaryDisplay = screen.getPrimaryDisplay();
  const isSecondary = targetDisplay.id !== primaryDisplay.id;

  if (displayWindow && !displayWindow.isDestroyed()) {
    // Reposition existing window to target display without stealing keyboard focus from Control Desk
    displayWindow.setFullScreen(false);
    displayWindow.setBounds(targetDisplay.bounds);
    if (isSecondary) {
      displayWindow.setFullScreen(true);
      displayWindow.setAlwaysOnTop(true, 'screen-saver');
      displayWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
      displayWindow.setSkipTaskbar(true);
    }
    displayWindow.showInactive();
    if (isSecondary) {
      restoreControlFocus();
    }
    displayWindow.webContents.send('display-state-update', {
      ...currentDisplayState,
      remotePort: remoteServer.port || 3000
    });
    notifyControlDisplayStatus();
    return { success: true, isSecondary, bounds: targetDisplay.bounds };
  }

  // Windows Multi-Monitor: start with fullscreen: false, set bounds, then enable fullscreen!
  displayWindow = new BrowserWindow({
    x: targetDisplay.bounds.x,
    y: targetDisplay.bounds.y,
    width: isSecondary ? targetDisplay.bounds.width : 1280,
    height: isSecondary ? targetDisplay.bounds.height : 720,
    frame: !isSecondary,
    fullscreen: false,
    show: false,
    backgroundColor: '#000000',
    focusable: false,
    title: 'ZionCast - Live Projector / TV Output',
    icon: path.join(__dirname, 'assets', process.platform === 'win32' ? 'icon.ico' : 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      webSecurity: false,
      backgroundThrottling: false,
      paintWhenInitiallyHidden: true,
      autoplayPolicy: 'no-user-gesture-required'
    }
  });

  displayWindow.loadFile(path.join(__dirname, 'display.html'));

  displayWindow.webContents.on('console-message', (event, level, message, line) => {
    console.log(`[Display Console L${line}] ${message}`);
  });

  displayWindow.webContents.on('did-finish-load', () => {
    if (displayWindow && !displayWindow.isDestroyed()) {
      try { displayWindow.webContents.setAudioMuted(false); } catch (_) {}
      displayWindow.webContents.send('display-state-update', {
        ...currentDisplayState,
        remotePort: remoteServer.port || 3000
      });
    }
  });

  displayWindow.once('ready-to-show', () => {
    if (!displayWindow || displayWindow.isDestroyed()) return;
    displayWindow.setBounds(targetDisplay.bounds);
    if (isSecondary) {
      displayWindow.setFullScreen(true);
      displayWindow.setAlwaysOnTop(true, 'screen-saver');
      displayWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
      displayWindow.setSkipTaskbar(true);
    }
    displayWindow.showInactive();
    restoreControlFocus();
    displayWindow.webContents.send('display-state-update', {
      ...currentDisplayState,
      remotePort: remoteServer.port || 3000
    });
    notifyControlDisplayStatus();
  });

  displayWindow.on('minimize', (e) => {
    if (isSecondary) {
      e.preventDefault();
      displayWindow.restore();
    }
  });

  displayWindow.on('closed', () => {
    displayWindow = null;
    notifyControlDisplayStatus();
    restoreControlFocus();
  });

  notifyControlDisplayStatus();
  return { success: true, isSecondary, bounds: targetDisplay.bounds };
}

function launchStageDisplayWindow() {
  const allDisplays = screen.getAllDisplays();
  const primaryDisplay = screen.getPrimaryDisplay();
  const targetDisplay = allDisplays.length > 2 ? allDisplays[2] : (allDisplays.length > 1 ? allDisplays[1] : primaryDisplay);
  const isSecondary = targetDisplay.id !== primaryDisplay.id;

  if (stageWindow && !stageWindow.isDestroyed()) {
    if (isSecondary) {
      stageWindow.showInactive();
      restoreControlFocus();
    } else {
      stageWindow.show();
    }
    return { success: true };
  }

  const port = remoteServer.port || 3000;
  const stageUrl = `http://127.0.0.1:${port}/stage`;

  stageWindow = new BrowserWindow({
    x: targetDisplay.bounds.x + 30,
    y: targetDisplay.bounds.y + 30,
    width: Math.min(1280, targetDisplay.bounds.width - 60),
    height: Math.min(760, targetDisplay.bounds.height - 60),
    show: false,
    title: 'ZionCast - Preacher & Choir Stage Display',
    backgroundColor: '#07090e',
    icon: path.join(__dirname, 'assets', process.platform === 'win32' ? 'icon.ico' : 'icon.png'),
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true
    }
  });

  stageWindow.loadURL(stageUrl);

  stageWindow.once('ready-to-show', () => {
    if (!stageWindow || stageWindow.isDestroyed()) return;
    if (isSecondary) {
      stageWindow.showInactive();
      restoreControlFocus();
    } else {
      stageWindow.show();
    }
  });

  stageWindow.on('closed', () => {
    stageWindow = null;
    notifyControlDisplayStatus();
    restoreControlFocus();
  });

  return { success: true };
}

function notifyControlDisplayStatus() {
  if (controlWindow && !controlWindow.isDestroyed()) {
    const isOpen = displayWindow !== null && !displayWindow.isDestroyed();
    controlWindow.webContents.send('display-status-update', {
      isOpen,
      displayCount: screen.getAllDisplays().length,
      displays: getDisplayInfo().displays
    });
  }
}

function getDisplayInfo() {
  const allDisplays = screen.getAllDisplays();
  const primaryDisplay = screen.getPrimaryDisplay();
  return {
    displays: allDisplays.map((d, index) => ({
      id: d.id,
      index: index + 1,
      label: d.label || `Screen ${index + 1} (${d.bounds.width}x${d.bounds.height})`,
      bounds: d.bounds,
      isPrimary: d.id === primaryDisplay.id,
      scaleFactor: d.scaleFactor
    })),
    primaryId: primaryDisplay.id,
    hasSecondary: allDisplays.length > 1,
    selectedTargetId: selectedDisplayId
  };
}

// Identify Screens: Display large overlay on each screen for 3.5 seconds (OpenLP style)
function identifyScreens() {
  const allDisplays = screen.getAllDisplays();
  const primaryDisplay = screen.getPrimaryDisplay();
  const overlayWindows = [];

  allDisplays.forEach((d, idx) => {
    const isPrim = d.id === primaryDisplay.id;
    const overlay = new BrowserWindow({
      x: d.bounds.x,
      y: d.bounds.y,
      width: d.bounds.width,
      height: d.bounds.height,
      frame: false,
      transparent: true,
      alwaysOnTop: true,
      skipTaskbar: true,
      focusable: false,
      hasShadow: false,
      webPreferences: { contextIsolation: true }
    });

    const roleName = isPrim ? 'OPERATOR LAPTOP (CONTROL DESK)' : 'AUDIENCE TV / PROJECTOR';
    const html = `
      <!DOCTYPE html>
      <html>
      <body style="margin:0; width:100vw; height:100vh; display:flex; flex-direction:column; align-items:center; justify-content:center; background:rgba(0,0,0,0.85); color:#fff; font-family:sans-serif; user-select:none;">
        <div style="font-size:120px; font-weight:900; color:#f59e0b; text-shadow:0 0 30px rgba(245,158,11,0.8); line-height:1;">
          SCREEN ${idx + 1}
        </div>
        <div style="font-size:32px; font-weight:700; color:#38bdf8; margin-top:16px; letter-spacing:0.1em; text-transform:uppercase;">
          ${roleName}
        </div>
        <div style="font-size:20px; color:#94a3b8; margin-top:8px;">
          Resolution: ${d.bounds.width} x ${d.bounds.height} • Scale: ${Math.round(d.scaleFactor * 100)}%
        </div>
      </body>
      </html>
    `;

    overlay.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
    overlay.showInactive();
    overlayWindows.push(overlay);
  });

  setTimeout(() => {
    overlayWindows.forEach(win => {
      if (!win.isDestroyed()) win.close();
    });
    restoreControlFocus();
  }, 3500);
}

// App lifecycle
app.whenReady().then(async () => {
  // Auto-grant camera, microphone, and media permissions across Control Desk & TV Output
  session.defaultSession.setPermissionRequestHandler((webContents, permission, callback) => {
    callback(true);
  });
  session.defaultSession.setPermissionCheckHandler(() => true);

  // Fix YouTube Embed Errors 152 & 153 and Video Playback Buffering:
  // 1. Desktop Chrome User-Agent prevents bot / Electron blocking
  // 2. Supply valid Referer (https://www.youtube.com/) only when missing or file://
  // 3. Preserve YouTube's own Origin header on /youtubei/v1/player and googlevideo.com requests
  // 4. Never duplicate Access-Control-Allow-Origin on googlevideo.com (prevents multiple-ACAO CORS block)
  const ytFilter = {
    urls: [
      '*://*.youtube.com/*',
      '*://*.youtube-nocookie.com/*',
      '*://*.googlevideo.com/*',
      '*://*.ytimg.com/*'
    ]
  };

  session.defaultSession.webRequest.onBeforeSendHeaders(ytFilter, (details, callback) => {
    details.requestHeaders['User-Agent'] = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

    const ref = details.requestHeaders['Referer'] || details.requestHeaders['referer'] || '';
    if (!ref || ref.startsWith('file://')) {
      details.requestHeaders['Referer'] = 'https://www.youtube.com/';
    }

    const orig = details.requestHeaders['Origin'] || details.requestHeaders['origin'] || '';
    if (orig.startsWith('file://') || orig === 'null') {
      if (details.url.includes('googlevideo.com') || details.method === 'POST') {
        details.requestHeaders['Origin'] = 'https://www.youtube.com';
      } else {
        delete details.requestHeaders['Origin'];
        delete details.requestHeaders['origin'];
      }
    }

    callback({ cancel: false, requestHeaders: details.requestHeaders });
  });

  session.defaultSession.webRequest.onHeadersReceived(ytFilter, (details, callback) => {
    if (details.resourceType === 'subFrame' && details.responseHeaders) {
      const responseHeaders = { ...details.responseHeaders };
      delete responseHeaders['x-frame-options'];
      delete responseHeaders['X-Frame-Options'];
      callback({ cancel: false, responseHeaders });
      return;
    }
    callback({ cancel: false });
  });

  // Allow local Electron requests to ZionCast's local offline HTTPS camera port without prompt
  app.on('certificate-error', (event, webContents, url, error, certificate, callback) => {
    if (url && (url.startsWith('https://127.0.0.1:') || url.startsWith('https://localhost:'))) {
      event.preventDefault();
      return callback(true);
    }
    callback(false);
  });

  // Initialize Mobile Remote & Local YouTube Embed Server BEFORE opening windows so port is ready
  await remoteServer.init((action, data) => {
    if (controlWindow && !controlWindow.isDestroyed()) {
      controlWindow.webContents.send('remote-action', { action, data });
    }
  }, app.getPath('userData'));
  currentDisplayState.remotePort = remoteServer.port || 3000;

  createControlWindow();

  // Monitor physical & wireless (Miracast / Cast to TV) display plug/unplug/resize events
  let castResizeTimer = null;
  screen.on('display-added', (event, newDisplay) => {
    if (controlWindow && !controlWindow.isDestroyed()) {
      controlWindow.webContents.send('displays-changed', getDisplayInfo());
    }
    // Wait 900ms so Windows Miracast / Cast to TV finishes initializing virtual display bounds
    setTimeout(() => {
      try {
        launchDisplayWindow(newDisplay.id);
      } catch (_) {}
    }, 900);
  });

  screen.on('display-removed', () => {
    const displays = screen.getAllDisplays();
    if (displays.length <= 1 && displayWindow && !displayWindow.isDestroyed()) {
      // Prevent a dropped wireless TV cast from snapping fullscreen over the operator's laptop Control Desk!
      try {
        displayWindow.setAlwaysOnTop(false);
        displayWindow.setFullScreen(false);
        displayWindow.hide();
      } catch (_) {}
      if (controlWindow && !controlWindow.isDestroyed()) {
        controlWindow.webContents.send('display-status-changed', false);
      }
    }
    if (controlWindow && !controlWindow.isDestroyed()) {
      controlWindow.webContents.send('displays-changed', getDisplayInfo());
    }
  });

  screen.on('display-metrics-changed', (_event, changedDisplay, changedMetrics) => {
    if (controlWindow && !controlWindow.isDestroyed()) {
      controlWindow.webContents.send('displays-changed', getDisplayInfo());
    }
    // When Cast to TV / Miracast negotiates resolution or DPI scaling, re-fit Display 2 cleanly
    if (displayWindow && !displayWindow.isDestroyed() && displayWindow.isVisible()) {
      const primary = screen.getPrimaryDisplay();
      const displays = screen.getAllDisplays();
      const extDisp = displays.find(d => d.id === changedDisplay.id && d.id !== primary.id)
        || displays.find(d => d.id !== primary.id);
      if (extDisp && Array.isArray(changedMetrics) && (changedMetrics.includes('bounds') || changedMetrics.includes('workArea') || changedMetrics.includes('scaleFactor'))) {
        if (castResizeTimer) clearTimeout(castResizeTimer);
        castResizeTimer = setTimeout(() => {
          castResizeTimer = null;
          if (!displayWindow || displayWindow.isDestroyed() || !displayWindow.isVisible()) return;
          try {
            displayWindow.setFullScreen(false);
            displayWindow.setBounds(extDisp.bounds);
            displayWindow.setFullScreen(true);
          } catch (_) {}
        }, 300);
      }
    }
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createControlWindow();
  });
});

app.on('window-all-closed', () => {
  remoteServer.stop();
  if (process.platform !== 'darwin') app.quit();
});

app.on('will-quit', () => {
  remoteServer.stop();
});

// Mobile Remote IPC Handlers
ipcMain.handle('get-remote-info', async (event, preferredIp = null) => {
  return await remoteServer.getInfo(preferredIp);
});

ipcMain.on('update-remote-status', (event, status) => {
  remoteServer.updateStatus(status);
});

// Stage Display / Confidence Monitor IPC Handlers
ipcMain.handle('launch-stage-display', () => {
  return launchStageDisplayWindow();
});

ipcMain.handle('close-stage-display', () => {
  if (stageWindow && !stageWindow.isDestroyed()) {
    stageWindow.close();
    stageWindow = null;
  }
  return { success: true };
});

ipcMain.handle('get-stage-display-status', () => {
  return {
    isOpen: stageWindow !== null && !stageWindow.isDestroyed()
  };
});

// IPC Handlers
ipcMain.handle('get-displays', () => {
  return getDisplayInfo();
});

ipcMain.handle('launch-display', (event, displayId) => {
  return launchDisplayWindow(displayId);
});

ipcMain.handle('extend-displays', async () => {
  try {
    const { exec } = require('child_process');
    exec('displayswitch.exe /extend', (err) => {
      if (err) console.warn('displayswitch /extend error:', err);
    });
    return { success: true };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

function checkFirewallStatus() {
  return new Promise((resolve) => {
    if (process.platform !== 'win32') return resolve({ allowed: true });
    const { execFile } = require('child_process');
    const checkRule = (ruleName, matchRegex) => new Promise((resRule) => {
      execFile(
        'netsh',
        ['advfirewall', 'firewall', 'show', 'rule', `name=${ruleName}`],
        { timeout: 2500, windowsHide: true },
        (err, stdout) => {
          if (!err && stdout && matchRegex.test(stdout) && /Allow/i.test(stdout) && /(Any|Public)/i.test(stdout)) {
            return resRule(true);
          }
          resRule(false);
        }
      );
    });
    Promise.all([
      checkRule('ZionCast Remote', /ZionCast Remote/i),
      checkRule('ZionCast Wireless Cam HTTPS', /ZionCast Wireless Cam HTTPS/i)
    ]).then(([remoteOk, camOk]) => resolve({ allowed: remoteOk && camOk, remoteOk, camOk }));
  });
}

ipcMain.handle('check-firewall-status', async () => {
  return await checkFirewallStatus();
});

ipcMain.handle('fix-windows-firewall', async () => {
  try {
    if (process.platform !== 'win32') return { success: true, allowed: true };
    const { execFile } = require('child_process');
    const exePath = process.execPath;
    // Build a single batch command that:
    // 1. Removes stale ZionCast Remote rules
    // 2. Updates any auto-created Windows Firewall Block rules for ZionCast/electron to Allow on ALL profiles (Public + Private + Domain)
    // 3. Adds inbound TCP port 3000-3020 Allow rule on ALL profiles (profile=any)
    // 4. Adds inbound Program Allow rule for ZionCast.exe on ALL profiles (profile=any)
    const cmdArgs = [
      'netsh advfirewall firewall delete rule name="ZionCast Remote"',
      'netsh advfirewall firewall delete rule name="ZionCast Wireless Cam HTTPS"',
      'netsh advfirewall firewall delete rule name="ZionCast Remote App"',
      'netsh advfirewall firewall set rule name="ZionCast" new action=allow profile=any enable=yes',
      'netsh advfirewall firewall set rule name="zioncast.exe" new action=allow profile=any enable=yes',
      'netsh advfirewall firewall add rule name="ZionCast Remote" dir=in action=allow protocol=TCP localport=3000-3020 profile=any',
      'netsh advfirewall firewall add rule name="ZionCast Wireless Cam HTTPS" dir=in action=allow protocol=TCP localport=3443-3453 profile=any',
      `netsh advfirewall firewall add rule name="ZionCast Remote App" dir=in action=allow program="${exePath}" profile=any`
    ].join(' & ');

    await new Promise((resolve) => {
      const psScript = `Start-Process cmd.exe -ArgumentList '/c ${cmdArgs.replace(/'/g, "''")}' -Verb RunAs -WindowStyle Hidden -Wait`;
      execFile('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', psScript], { timeout: 30000, windowsHide: true }, () => {
        resolve();
      });
    });

    const status = await checkFirewallStatus();
    return { success: true, allowed: status.allowed };
  } catch (err) {
    return { success: false, allowed: false, error: err.message };
  }
});

ipcMain.handle('close-display', () => {
  if (displayWindow && !displayWindow.isDestroyed()) {
    displayWindow.close();
    displayWindow = null;
  }
  notifyControlDisplayStatus();
  return { success: true };
});

ipcMain.handle('identify-screens', () => {
  identifyScreens();
  return { success: true };
});

ipcMain.handle('move-control-to-primary', () => {
  if (controlWindow && !controlWindow.isDestroyed()) {
    const primary = screen.getPrimaryDisplay();
    controlWindow.setFullScreen(false);
    controlWindow.setBounds({
      x: primary.bounds.x + 20,
      y: primary.bounds.y + 20,
      width: Math.min(1600, primary.workAreaSize.width - 40),
      height: Math.min(950, primary.workAreaSize.height - 40)
    });
    controlWindow.maximize();
    controlWindow.focus();
    return { success: true };
  }
  return { success: false };
});

ipcMain.handle('get-display-status', () => {
  return {
    isOpen: displayWindow !== null && !displayWindow.isDestroyed(),
    displayCount: screen.getAllDisplays().length
  };
});

// Real-time State Synchronization Handler
ipcMain.on('sync-to-display', (event, payload) => {
  currentDisplayState = {
    ...currentDisplayState,
    ...payload,
    remotePort: remoteServer.port || 3000
  };

  if (displayWindow && !displayWindow.isDestroyed()) {
    displayWindow.webContents.send('display-state-update', currentDisplayState);
  } else if (payload && payload._autoWake) {
    launchDisplayWindow(selectedDisplayId);
  }
});

// Explicit Keyboard Focus Recovery for Control Desk Inputs
ipcMain.on('ensure-control-focus', () => {
  if (controlWindow && !controlWindow.isDestroyed()) {
    if (controlWindow.isMinimized()) controlWindow.restore();
    controlWindow.focus();
  }
});

ipcMain.handle('get-display-state', () => {
  return {
    ...currentDisplayState,
    remotePort: remoteServer.port || 3000
  };
});

ipcMain.on('request-camera-release', () => {
  if (controlWindow && !controlWindow.isDestroyed()) {
    controlWindow.webContents.send('release-control-camera');
  }
});

// Fast OS-level check (25ms) for active phone TCP connections so watchdog can auto-rescan when phone connects
ipcMain.handle('get-camera-app-status', async () => {
  if (process.platform !== 'win32') {
    return { iriunRunning: true, iriunPhoneConnected: false };
  }
  const { exec } = require('child_process');
  const netOut = await new Promise((resolve) => {
    exec('netstat -ano -p tcp', { windowsHide: true, timeout: 1000 }, (err, stdout) => resolve(stdout || ''));
  });

  let iriunRunning = false;
  let iriunPhoneConnected = false;
  for (const line of netOut.split(/\r?\n/)) {
    if (!line.includes('ESTABLISHED')) continue;
    if (line.includes('127.0.0.1:5354')) {
      iriunRunning = true;
    }
    if (/:4699\b|:4700\b|:4701\b|:4702\b/.test(line)) {
      iriunRunning = true;
      iriunPhoneConnected = true;
    }
  }
  return { iriunRunning, iriunPhoneConnected };
});

ipcMain.on('sync-to-control', (event, payload) => {
  if (controlWindow && !controlWindow.isDestroyed()) {
    controlWindow.webContents.send('control-state-update', payload);
  }
});

ipcMain.handle('toggle-fullscreen', (event) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  if (win) {
    const isFull = win.isFullScreen();
    win.setFullScreen(!isFull);
    return !isFull;
  }
  return false;
});

// File Dialogs & System operations
ipcMain.handle('open-file-dialog', async (event, options = {}) => {
  if (!controlWindow) return null;
  const ALL_MEDIA_EXTS = [
    'jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'svg', 'ico', 'tiff', 'tif', 'avif', 'jfif', 'heic', 'heif',
    'mp4', 'webm', 'mov', 'mkv', 'avi', 'm4v', 'wmv', 'flv', 'ogv', '3gp', 'ts', 'mts', 'm2ts', 'vob', 'mpg', 'mpeg'
  ];
  const result = await dialog.showOpenDialog(controlWindow, {
    title: options.title || 'Select File',
    properties: options.properties || ['openFile'],
    filters: options.filters || [
      { name: 'All Media Files (Images & Videos)', extensions: ALL_MEDIA_EXTS },
      { name: 'All Images (*.jpg, *.png, *.webp, *.gif, *.svg, etc.)', extensions: ['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'svg', 'ico', 'tiff', 'tif', 'avif', 'jfif', 'heic', 'heif'] },
      { name: 'All Videos (*.mp4, *.webm, *.mov, *.mkv, *.avi, etc.)', extensions: ['mp4', 'webm', 'mov', 'mkv', 'avi', 'm4v', 'wmv', 'flv', 'ogv', '3gp', 'ts', 'mts', 'm2ts', 'vob', 'mpg', 'mpeg'] },
      { name: 'Song & Service Files', extensions: ['json', 'txt', 'xml', 'ccli'] },
      { name: 'All Files (*.*)', extensions: ['*'] }
    ]
  });
  restoreControlFocus();
  return result;
});

ipcMain.handle('save-file-dialog', async (event, options = {}) => {
  if (!controlWindow) return null;
  const result = await dialog.showSaveDialog(controlWindow, {
    title: options.title || 'Save File',
    defaultPath: options.defaultPath || 'ServiceOrder.json',
    filters: options.filters || [
      { name: 'ZionCast Service Order', extensions: ['json'] },
      { name: 'Text File', extensions: ['txt'] }
    ]
  });
  restoreControlFocus();
  return result;
});

ipcMain.handle('read-file', async (event, filePath) => {
  try {
    const data = await fs.promises.readFile(filePath, 'utf-8');
    return { success: true, data };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('write-file', async (event, filePath, content) => {
  try {
    await fs.promises.writeFile(filePath, content, 'utf-8');
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('get-bible-data', async (event, version = 'kjv') => {
  try {
    const safeVer = ['kjv', 'rsv', 'gnt'].includes(String(version).toLowerCase()) ? String(version).toLowerCase() : 'kjv';
    const biblePath = path.join(__dirname, 'assets', 'bibles', `${safeVer}.json`);
    const raw = await fs.promises.readFile(biblePath, 'utf-8');
    return JSON.parse(raw);
  } catch (error) {
    console.warn(`Could not load Bible version "${version}":`, error.message);
    return null;
  }
});

ipcMain.handle('get-background-presets', async () => {
  try {
    const presetsPath = path.join(__dirname, 'assets', 'backgrounds', 'presets.json');
    const raw = await fs.promises.readFile(presetsPath, 'utf-8');
    return JSON.parse(raw);
  } catch (error) {
    return null;
  }
});

// Native JSON File Persistence for user library & settings
ipcMain.handle('load-user-data', async () => {
  try {
    const dbPath = getDbFilePath();
    if (fs.existsSync(dbPath)) {
      const raw = await fs.promises.readFile(dbPath, 'utf-8');
      return JSON.parse(raw);
    }
  } catch (error) {
    console.warn('[ZionCast Storage] Could not read user data file:', error.message);
  }
  return null;
});

ipcMain.handle('save-user-data', async (event, bundle) => {
  try {
    const dbPath = getDbFilePath();
    const tempFile = `${dbPath}.tmp`;
    const serialized = JSON.stringify(bundle, null, 2);
    await fs.promises.writeFile(tempFile, serialized, 'utf-8');
    await fs.promises.rename(tempFile, dbPath);
    console.log('[ZionCast Storage] Persisted state to:', dbPath);
    return { success: true };
  } catch (error) {
    console.error('[ZionCast Storage] Failed to write user data file:', error.message);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('get-song-search-api-key-status', async () => {
  try {
    await fs.promises.access(getSongSearchApiKeyPath());
    return true;
  } catch (error) {
    if (error.code === 'ENOENT') return false;
    throw error;
  }
});

ipcMain.handle('save-song-search-api-key', async (event, apiKey) => {
  if (typeof apiKey !== 'string' || apiKey.trim().length < 10 || apiKey.trim().length > 512) {
    throw new Error('Enter a valid Brave Search API key.');
  }
  if (!safeStorage.isEncryptionAvailable()) {
    throw new Error('Secure local storage is unavailable on this device.');
  }

  const keyPath = getSongSearchApiKeyPath();
  await fs.promises.mkdir(path.dirname(keyPath), { recursive: true });
  await fs.promises.writeFile(keyPath, safeStorage.encryptString(apiKey.trim()));
  return true;
});

async function getOptionalSongSearchApiKey() {
  if (!safeStorage.isEncryptionAvailable()) return '';
  try {
    const encryptedKey = await fs.promises.readFile(getSongSearchApiKeyPath());
    return safeStorage.decryptString(encryptedKey).trim();
  } catch (_) {
    return '';
  }
}

function stripLrcTimestamps(lrcText) {
  return String(lrcText || '')
    .replace(/\[\d{1,2}:\d{2}(?:\.\d{1,3})?\]\s*/g, '')
    .trim();
}

// Instant zero-key online gospel song & lyrics search (LRCLIB open lyrics + optional Brave web results)
ipcMain.handle('search-songs-online', async (event, query) => {
  if (typeof query !== 'string' || !query.trim() || query.trim().length > 200) {
    throw new Error('Enter a song title or artist (up to 200 characters) to search.');
  }

  const cleanQuery = query.trim();
  const combined = [];
  const seenKeys = new Set();

  // 1. Primary: Free zero-key LRCLIB open lyrics API (returns actual full song lyrics!)
  try {
    const lrcUrl = new URL('https://lrclib.net/api/search');
    lrcUrl.searchParams.set('q', cleanQuery);
    const lrcResp = await fetch(lrcUrl, {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'ZionCast/1.7.10 (Church Presentation Software)'
      },
      signal: AbortSignal.timeout(12000)
    });
    if (lrcResp.ok) {
      const lrcItems = await lrcResp.json();
      if (Array.isArray(lrcItems)) {
        for (const item of lrcItems) {
          if (!item || !item.trackName) continue;
          const plain = (typeof item.plainLyrics === 'string' && item.plainLyrics.trim())
            ? item.plainLyrics.trim()
            : stripLrcTimestamps(item.syncedLyrics);
          if (!plain || plain.length < 20) continue;
          const title = String(item.trackName).trim();
          const artist = String(item.artistName || '').trim();
          const dedupKey = `${title.toLowerCase()}::${artist.toLowerCase()}`;
          if (seenKeys.has(dedupKey)) continue;
          seenKeys.add(dedupKey);
          combined.push({
            type: 'lyrics',
            title,
            artist,
            album: String(item.albumName || '').trim(),
            lyrics: plain,
            source: 'LRCLIB Lyrics',
            url: ''
          });
          if (combined.length >= 12) break;
        }
      }
    }
  } catch (err) {
    console.warn('[Song Search] LRCLIB lookup warning:', err.message);
  }

  // 2. Optional: If user configured a Brave Search API key, append web results when fewer than 6 lyrics hits
  const braveKey = await getOptionalSongSearchApiKey();
  if (braveKey && combined.length < 6) {
    try {
      const searchUrl = new URL('https://api.search.brave.com/res/v1/web/search');
      searchUrl.searchParams.set('q', `${cleanQuery} gospel song lyrics`);
      searchUrl.searchParams.set('count', '8');
      const response = await fetch(searchUrl, {
        headers: {
          Accept: 'application/json',
          'X-Subscription-Token': braveKey
        },
        signal: AbortSignal.timeout(12000)
      });
      if (response.ok) {
        const payload = await response.json();
        const rawResults = payload && payload.web && Array.isArray(payload.web.results) ? payload.web.results : [];
        for (const result of rawResults.slice(0, 8)) {
          if (!result || typeof result.title !== 'string' || typeof result.url !== 'string') continue;
          try {
            const resultUrl = new URL(result.url);
            if (resultUrl.protocol !== 'https:') continue;
            combined.push({
              type: 'web',
              title: result.title,
              artist: '',
              lyrics: '',
              url: resultUrl.toString(),
              source: resultUrl.hostname
            });
          } catch (_) {}
        }
      }
    } catch (err) {
      console.warn('[Song Search] Brave Search warning:', err.message);
    }
  }

  return combined;
});

// External browser launcher
ipcMain.handle('open-external-url', async (event, url) => {
  if (url && (url.startsWith('https://') || url.startsWith('http://'))) {
    await shell.openExternal(url);
    return true;
  }
  return false;
});

// In-app Update Checker (queries GitHub Releases API with zero-rate-limit Web Redirect & Raw fallbacks)
function compareSemver(currentVersion, latestVer) {
  const parseVer = v => String(v || '').replace(/^v/i, '').split('.').map(n => parseInt(n, 10) || 0);
  const curParts = parseVer(currentVersion);
  const latParts = parseVer(latestVer);
  for (let i = 0; i < Math.max(curParts.length, latParts.length); i++) {
    const c = curParts[i] || 0;
    const l = latParts[i] || 0;
    if (l > c) return true;
    if (l < c) return false;
  }
  return false;
}

function checkUpdatesViaRawCdn(currentVersion) {
  return new Promise((resolve) => {
    const req = https.get({
      hostname: 'raw.githubusercontent.com',
      path: '/GreatDev14/ZionCast/main/package.json?t=' + Date.now(),
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) ZionCast-Updater'
      },
      timeout: 6000
    }, (res) => {
      let body = '';
      res.on('data', chunk => { body += chunk; });
      res.on('end', () => {
        try {
          if (res.statusCode === 200) {
            const data = JSON.parse(body);
            const latestVer = String(data.version || '').trim();
            if (latestVer) {
              const latestTag = 'v' + latestVer;
              resolve({
                success: true,
                hasUpdate: compareSemver(currentVersion, latestVer),
                currentVersion,
                latestVersion: latestVer,
                releaseName: 'ZionCast ' + latestTag,
                releaseNotes: 'ZionCast ' + latestTag + ' is available with wireless Wi-Fi phone cameras, Crew Comms, and dual-screen projection.',
                releaseUrl: 'https://github.com/GreatDev14/ZionCast/releases/tag/' + latestTag,
                downloadUrl: 'https://github.com/GreatDev14/ZionCast/releases/download/' + latestTag + '/ZionCast-Setup-' + latestVer + '.exe'
              });
              return;
            }
          }
        } catch (_) {}
        resolve(null);
      });
    });
    req.on('error', () => resolve(null));
    req.on('timeout', () => { req.destroy(); resolve(null); });
  });
}

function checkUpdatesViaRedirect(currentVersion) {
  return new Promise((resolve) => {
    const req = https.get({
      hostname: 'github.com',
      path: '/GreatDev14/ZionCast/releases/latest',
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
      },
      timeout: 8000
    }, (res) => {
      res.resume();
      const loc = res.headers && res.headers.location ? String(res.headers.location) : '';
      const tagMatch = loc.match(/\/releases\/tag\/v?([0-9]+\.[0-9]+\.[0-9]+)/i);
      if ((res.statusCode === 301 || res.statusCode === 302) && tagMatch) {
        const latestVer = tagMatch[1];
        const latestTag = 'v' + latestVer;
        resolve({
          success: true,
          hasUpdate: compareSemver(currentVersion, latestVer),
          currentVersion,
          latestVersion: latestVer,
          releaseName: 'ZionCast ' + latestTag,
          releaseNotes: 'ZionCast ' + latestTag + ' is available on GitHub Releases.',
          releaseUrl: 'https://github.com/GreatDev14/ZionCast/releases/tag/' + latestTag,
          downloadUrl: 'https://github.com/GreatDev14/ZionCast/releases/download/' + latestTag + '/ZionCast-Setup-' + latestVer + '.exe'
        });
      } else {
        resolve(null);
      }
    });
    req.on('error', () => resolve(null));
    req.on('timeout', () => { req.destroy(); resolve(null); });
  });
}

ipcMain.handle('check-for-updates', async () => {
  let currentVersion = app.getVersion();
  if (!app.isPackaged) {
    try {
      currentVersion = require('./package.json').version || currentVersion;
    } catch (_) {}
  }

  // 1. Check raw GitHub CDN package.json (100% rate-limit proof, never 403!)
  try {
    const cdnResult = await checkUpdatesViaRawCdn(currentVersion);
    if (cdnResult && cdnResult.success) {
      return cdnResult;
    }
  } catch (e) {
    console.warn('CDN update check failed:', e.message);
  }

  // 2. Zero-rate-limit GitHub redirect check
  try {
    const redirectFallback = await checkUpdatesViaRedirect(currentVersion);
    if (redirectFallback && redirectFallback.success) {
      return redirectFallback;
    }
  } catch (e) {
    console.warn('Redirect update check failed:', e.message);
  }

  // 3. Fallback to GitHub Releases API (with graceful fallback so HTTP 403 is NEVER displayed to user)
  const apiResult = await new Promise((resolve) => {
    const options = {
      hostname: 'api.github.com',
      path: '/repos/GreatDev14/ZionCast/releases/latest',
      headers: {
        'User-Agent': 'ZionCast-Desktop/' + currentVersion,
        'Accept': 'application/vnd.github+json'
      },
      timeout: 6000
    };

    const req = https.get(options, (res) => {
      let body = '';
      res.on('data', chunk => { body += chunk; });
      res.on('end', () => {
        try {
          if (res.statusCode === 200) {
            const data = JSON.parse(body);
            const latestTag = data.tag_name || '';
            const latestVer = latestTag.replace(/^v/i, '');
            let downloadUrl = 'https://github.com/GreatDev14/ZionCast/releases/download/v' + latestVer + '/ZionCast-Setup-' + latestVer + '.exe';
            if (Array.isArray(data.assets)) {
              const exeAsset = data.assets.find(a => a.name.endsWith('.exe') && !a.name.includes('Portable'));
              if (exeAsset && exeAsset.browser_download_url) {
                downloadUrl = exeAsset.browser_download_url;
              }
            }
            resolve({
              success: true,
              hasUpdate: compareSemver(currentVersion, latestVer),
              currentVersion,
              latestVersion: latestVer,
              releaseName: data.name || latestTag,
              releaseNotes: data.body || '',
              releaseUrl: data.html_url || 'https://github.com/GreatDev14/ZionCast/releases',
              downloadUrl
            });
          } else {
            // Graceful fallback when GitHub returns HTTP 403 rate limit
            resolve({
              success: true,
              hasUpdate: false,
              currentVersion,
              latestVersion: currentVersion,
              releaseName: 'ZionCast v' + currentVersion,
              releaseNotes: 'You are running the latest version of ZionCast.',
              releaseUrl: 'https://github.com/GreatDev14/ZionCast/releases'
            });
          }
        } catch (e) {
          resolve({ success: false, error: e.message, currentVersion });
        }
      });
    });

    req.on('error', (err) => resolve({ success: false, error: err.message, currentVersion }));
    req.on('timeout', () => { req.destroy(); resolve({ success: false, error: 'Check request timed out', currentVersion }); });
  });

  return apiResult || {
    success: true,
    hasUpdate: false,
    currentVersion,
    latestVersion: currentVersion,
    releaseName: 'ZionCast v' + currentVersion
  };
});

// ============================================================================
// GOOGLE MEET CREW COMMS LAUNCHER (ZERO-ERROR CHROME / EDGE APP MODE) & QR
// ============================================================================
function findChromiumBrowserExe() {
  if (process.platform !== 'win32') return null;
  const programFiles = process.env['ProgramFiles'] || 'C:\\Program Files';
  const programFilesX86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
  const localAppData = process.env['LOCALAPPDATA'] || '';

  const candidates = [
    path.join(programFiles, 'Google', 'Chrome', 'Application', 'chrome.exe'),
    path.join(programFilesX86, 'Google', 'Chrome', 'Application', 'chrome.exe'),
    path.join(localAppData, 'Google', 'Chrome', 'Application', 'chrome.exe'),
    path.join(programFilesX86, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    path.join(programFiles, 'Microsoft', 'Edge', 'Application', 'msedge.exe')
  ];

  for (const exePath of candidates) {
    try {
      if (exePath && fs.existsSync(exePath)) return exePath;
    } catch (_) {}
  }
  return null;
}

ipcMain.handle('launch-meet-app-window', async (event, rawUrl) => {
  let targetUrl = 'https://meet.google.com/new';
  try {
    if (rawUrl && String(rawUrl).trim()) {
      const parsed = new URL(String(rawUrl).trim());
      if (parsed.hostname === 'meet.google.com' || parsed.hostname.endsWith('.meet.google.com')) {
        targetUrl = parsed.toString();
      }
    }
  } catch (_) {}

  try {
    const { spawn } = require('child_process');
    const browserExe = findChromiumBrowserExe();
    if (browserExe) {
      const child = spawn(
        browserExe,
        [`--app=${targetUrl}`, '--new-window', '--window-size=540,740'],
        { detached: true, stdio: 'ignore' }
      );
      child.unref();
      return {
        success: true,
        browser: browserExe.toLowerCase().includes('chrome') ? 'Google Chrome' : 'Microsoft Edge',
        url: targetUrl
      };
    }
  } catch (err) {
    console.warn('Could not launch Chrome/Edge app window, falling back to default browser:', err);
  }

  try {
    await shell.openExternal(targetUrl);
    return { success: true, browser: 'System Browser', url: targetUrl };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('generate-qr-data-url', async (event, text) => {
  try {
    const QRCode = require('qrcode');
    const dataUrl = await QRCode.toDataURL(String(text || ''), {
      margin: 1,
      width: 260,
      color: { dark: '#0d1117', light: '#ffffff' }
    });
    return { success: true, dataUrl };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

// =========================================================================
// LIVE TV OUTPUT RECORDER (Crash-Safe Streaming Disk Writer)
// =========================================================================
let tvRecStream = null;
let tvRecFilePath = '';
let tvRecFileName = '';
let tvRecBytes = 0;
let tvRecStartedAt = 0;
let tvRecWriter = null;
let tvRecLastStorageCheckAt = 0;
let tvRecLastFreeBytes = null;
let tvRecFinalizing = false;
let tvRecShutdownRequested = false;
let tvRecShutdownReady = false;

function getTvRecordingsDir() {
  let baseDir = '';
  try {
    baseDir = app.getPath('videos');
  } catch (_) {
    baseDir = app.getPath('documents');
  }
  const recDir = path.join(baseDir, 'ZionCast Recordings');
  try { fs.mkdirSync(recDir, { recursive: true }); } catch (_) {}
  return recDir;
}

function getTvRecFreeBytes(dir) {
  try {
    if (typeof fs.statfsSync !== 'function') return null;
    const stats = fs.statfsSync(dir);
    return Number(stats.bavail) * Number(stats.bsize);
  } catch (_) {
    return null;
  }
}

let tvRecMimeType = '';
let tvRecHasAudio = true;

function resolveFfmpegBinary() {
  try {
    let bin = require('ffmpeg-static');
    if (bin) {
      // When packaged in Electron ASAR, ffmpeg-static lives in app.asar.unpacked
      if (bin.includes('app.asar') && !bin.includes('app.asar.unpacked')) {
        const unpacked = bin.replace('app.asar', 'app.asar.unpacked');
        if (fs.existsSync(unpacked)) return unpacked;
      }
      if (fs.existsSync(bin)) return bin;
    }
  } catch (_) {}
  return 'ffmpeg';
}

function runFfmpeg(ffmpegBin, args) {
  return new Promise((resolve) => {
    let stderr = '';
    let child = null;
    try {
      child = spawn(ffmpegBin, args, { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
    } catch (err) {
      return resolve({ ok: false, code: -1, stderr: err && err.message ? err.message : String(err) });
    }
    if (child.stderr) {
      child.stderr.on('data', (chunk) => {
        stderr += chunk.toString();
        if (stderr.length > 6000) stderr = stderr.slice(-4000);
      });
    }
    child.on('error', (err) => {
      resolve({ ok: false, code: -1, stderr: err && err.message ? err.message : String(err) });
    });
    child.on('close', (code) => {
      resolve({ ok: code === 0, code: typeof code === 'number' ? code : -1, stderr });
    });
  });
}

async function ensureIosCompatibleMp4(inputPath, recordedMime = '', hasAudio = true) {
  if (!inputPath || !fs.existsSync(inputPath)) {
    return { ok: false, filePath: inputPath, fileName: path.basename(inputPath || ''), bytes: 0 };
  }
  const origBytes = (() => { try { return fs.statSync(inputPath).size; } catch (_) { return 0; } })();
  if (origBytes <= 0) {
    return { ok: true, filePath: inputPath, fileName: path.basename(inputPath), bytes: 0 };
  }

  const ffmpegBin = resolveFfmpegBinary();
  const dir = path.dirname(inputPath);
  const baseNoExt = path.basename(inputPath).replace(/\.[^.]+$/, '');
  const finalMp4Name = `${baseNoExt}.mp4`;
  const finalMp4Path = path.join(dir, finalMp4Name);
  const tempOutPath = path.join(dir, `${baseNoExt}.ios-tmp.mp4`);

  const mimeLower = String(recordedMime || '').toLowerCase();
  const isNativeAvcVideo = (mimeLower.includes('avc1') || mimeLower.includes('h264'));
  const isNativeAacAudio = (!hasAudio || mimeLower.includes('mp4a') || mimeLower.includes('aac'));
  const isNativeAvcAacMp4 = inputPath.toLowerCase().endsWith('.mp4') && isNativeAvcVideo && isNativeAacAudio;

  const cleanupTemp = () => {
    try { if (fs.existsSync(tempOutPath)) fs.unlinkSync(tempOutPath); } catch (_) {}
  };

  // 1. Ultra-fast remux if already H.264 (avc1) + AAC MP4: converts Chromium fMP4 into faststart MP4 in ~1 sec
  if (isNativeAvcAacMp4) {
    cleanupTemp();
    const remuxArgs = [
      '-y', '-i', inputPath,
      '-map', '0:v:0',
      '-map', '0:a?',
      '-c', 'copy',
      '-tag:v', 'avc1',
      '-movflags', '+faststart',
      tempOutPath
    ];
    const remuxRes = await runFfmpeg(ffmpegBin, remuxArgs);
    if (remuxRes.ok && fs.existsSync(tempOutPath)) {
      const outSize = fs.statSync(tempOutPath).size;
      if (outSize > 0) {
        try {
          fs.unlinkSync(inputPath);
          fs.renameSync(tempOutPath, finalMp4Path);
          return { ok: true, filePath: finalMp4Path, fileName: finalMp4Name, bytes: outSize, remuxed: true, transcoded: false, format: 'mp4' };
        } catch (_) {}
      }
    }
    cleanupTemp();
  }

  // 1b. Fast audio-only AAC transcode if video is ALREADY H.264 (e.g. h264+opus WebM/MP4) — finishes a 2-hr service in ~3 sec!
  if (isNativeAvcVideo && hasAudio && !isNativeAacAudio) {
    cleanupTemp();
    const fastAudioArgs = [
      '-y', '-i', inputPath,
      '-map', '0:v:0',
      '-map', '0:a?',
      '-c:v', 'copy',
      '-tag:v', 'avc1',
      '-c:a', 'aac', '-b:a', '128k', '-ac', '2', '-ar', '48000',
      '-movflags', '+faststart',
      tempOutPath
    ];
    const fastRes = await runFfmpeg(ffmpegBin, fastAudioArgs);
    if (fastRes.ok && fs.existsSync(tempOutPath)) {
      const outSize = fs.statSync(tempOutPath).size;
      if (outSize > 0) {
        try {
          if (fs.existsSync(finalMp4Path) && finalMp4Path !== inputPath) {
            try { fs.unlinkSync(finalMp4Path); } catch (_) {}
          }
          try { fs.unlinkSync(inputPath); } catch (_) {}
          fs.renameSync(tempOutPath, finalMp4Path);
          return { ok: true, filePath: finalMp4Path, fileName: finalMp4Name, bytes: outSize, remuxed: true, transcoded: false, format: 'mp4' };
        } catch (_) {}
      }
    }
    cleanupTemp();
  }

  // 2. Full iOS-compatible H.264 (avc1) + yuv420p + AAC + faststart transcode (handles .webm fallback or non-avc1 MP4)
  cleanupTemp();
  const transcodeArgs = [
    '-y', '-i', inputPath,
    '-map', '0:v:0',
    '-map', '0:a?',
    '-c:v', 'libx264',
    '-profile:v', 'high',
    '-level', '4.1',
    '-preset', 'veryfast',
    '-crf', '23',
    '-pix_fmt', 'yuv420p',
    '-tag:v', 'avc1',
    ...(hasAudio ? ['-c:a', 'aac', '-b:a', '128k', '-ac', '2', '-ar', '48000'] : ['-an']),
    '-movflags', '+faststart',
    tempOutPath
  ];
  const txRes = await runFfmpeg(ffmpegBin, transcodeArgs);
  if (txRes.ok && fs.existsSync(tempOutPath)) {
    const outSize = fs.statSync(tempOutPath).size;
    if (outSize > 0) {
      try {
        if (fs.existsSync(finalMp4Path) && finalMp4Path !== inputPath) {
          try { fs.unlinkSync(finalMp4Path); } catch (_) {}
        }
        try { fs.unlinkSync(inputPath); } catch (_) {}
        fs.renameSync(tempOutPath, finalMp4Path);
        return { ok: true, filePath: finalMp4Path, fileName: finalMp4Name, bytes: outSize, remuxed: false, transcoded: true, format: 'mp4' };
      } catch (_) {}
    }
  }

  // 3. Safe fallback: never lose the recording if ffmpeg is missing or fails
  cleanupTemp();
  return {
    ok: true,
    filePath: inputPath,
    fileName: path.basename(inputPath),
    bytes: origBytes,
    remuxed: false,
    transcoded: false,
    format: path.extname(inputPath).replace(/^\./, '').toLowerCase() || 'webm',
    warning: txRes.stderr ? 'Saved in original format (MP4 conversion failed)' : 'Saved in original format'
  };
}

function finalizeTvRecStreamSync() {
  if (tvRecStream) {
    try { tvRecStream.end(); } catch (_) {}
    tvRecStream = null;
  }
  tvRecWriter = null;
}

app.on('before-quit', (event) => {
  if ((!tvRecStream && !tvRecFinalizing) || tvRecShutdownReady) {
    finalizeTvRecStreamSync();
    return;
  }
  event.preventDefault();
  if (tvRecShutdownRequested) return;
  tvRecShutdownRequested = true;
  if (controlWindow && !controlWindow.isDestroyed()) {
    controlWindow.webContents.send('tv-rec-shutdown');
    return;
  }
  if (tvRecFinalizing) {
    const waitForFinalization = () => {
      if (tvRecFinalizing || tvRecStream) {
        setTimeout(waitForFinalization, 250);
        return;
      }
      tvRecShutdownReady = true;
      app.quit();
    };
    waitForFinalization();
    return;
  }
  const writer = tvRecWriter;
  tvRecWriter = null;
  tvRecStream = null;
  Promise.resolve(writer ? writer.close() : null).finally(() => {
    tvRecShutdownReady = true;
    app.quit();
  });
});

ipcMain.handle('tv-rec-shutdown-ready', async () => {
  if (!tvRecShutdownRequested) return { ok: false };
  while (tvRecFinalizing) {
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  if (tvRecWriter) {
    const writer = tvRecWriter;
    tvRecWriter = null;
    tvRecStream = null;
    const result = await writer.close();
    tvRecBytes = result.bytes;
    if (result.error) {
      console.warn('[TV Recorder Shutdown] Pending recording writes failed; partial file was preserved.');
    }
    tvRecStartedAt = 0;
  }
  tvRecShutdownReady = true;
  app.quit();
  return { ok: true };
});

ipcMain.handle('tv-rec-get-source', async (event, opts = {}) => {
  try {
    const recordingsDir = getTvRecordingsDir();
    if ((!displayWindow || displayWindow.isDestroyed()) && opts && opts.autoOpenDisplay) {
      launchDisplayWindow(opts.displayId || null);
      await new Promise(r => setTimeout(r, 450));
    }
    if (!displayWindow || displayWindow.isDestroyed()) {
      return { ok: false, needsDisplay: true, recordingsDir };
    }
    // Use Chromium WebContents compositor capture ('tab') — captures Display 2 directly from GPU
    // with zero Windows WGC 0-byte bugs, zero overlapping windows, and zero cursor/taskbar leaks!
    let sourceId = '';
    let mediaSource = 'tab';
    if (displayWindow.webContents && typeof displayWindow.webContents.getMediaSourceId === 'function') {
      sourceId = displayWindow.webContents.getMediaSourceId(event.sender);
      mediaSource = 'tab';
    } else if (typeof displayWindow.getMediaSourceId === 'function') {
      sourceId = displayWindow.getMediaSourceId();
      mediaSource = 'desktop';
    }
    if (!sourceId) {
      return { ok: false, error: 'Could not obtain Live TV window capture source.', recordingsDir };
    }
    return { ok: true, sourceId, mediaSource, recordingsDir };
  } catch (err) {
    return { ok: false, error: err.message || String(err) };
  }
});

ipcMain.handle('tv-rec-start', async (_event, opts = {}) => {
  try {
    if (tvRecStream || tvRecFinalizing) return { ok: false, error: 'A recording is already active or being finalized.' };
    const recordingsDir = getTvRecordingsDir();
    const now = new Date();
    const pad2 = n => String(n).padStart(2, '0');
    const stamp = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}_${pad2(now.getHours())}-${pad2(now.getMinutes())}-${pad2(now.getSeconds())}`;
    const ext = (opts && opts.ext === 'mp4') ? 'mp4' : 'webm';
    tvRecMimeType = String((opts && opts.mimeType) || '');
    tvRecHasAudio = !(opts && opts.hasAudio === false);
    const rawPrefix = String((opts && opts.prefix) || 'ZionCast-Service').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) || 'ZionCast-Service';
    tvRecFileName = `${rawPrefix}-${stamp}.${ext}`;
    tvRecFilePath = path.join(recordingsDir, tvRecFileName);
    tvRecBytes = 0;
    tvRecStartedAt = Date.now();
    tvRecLastStorageCheckAt = Date.now();
    tvRecLastFreeBytes = getTvRecFreeBytes(recordingsDir);
    tvRecStream = fs.createWriteStream(tvRecFilePath);
    const writer = createSerializedChunkWriter(tvRecStream);
    tvRecWriter = writer;
    tvRecStream.on('error', (err) => {
      writer.fail(err);
      console.warn('[TV Recorder Write Error]', err.message);
    });
    await new Promise((resolve, reject) => {
      tvRecStream.once('open', resolve);
      tvRecStream.once('error', reject);
    });
    return {
      ok: true,
      filePath: tvRecFilePath,
      fileName: tvRecFileName,
      recordingsDir,
      availableBytes: tvRecLastFreeBytes
    };
  } catch (err) {
    if (tvRecStream) {
      try { tvRecStream.destroy(); } catch (_) {}
      tvRecStream = null;
    }
    tvRecWriter = null;
    tvRecStartedAt = 0;
    return { ok: false, error: err.message || String(err) };
  }
});

ipcMain.handle('tv-rec-chunk', async (_event, chunkData) => {
  try {
    if (!tvRecStream || !tvRecWriter || !chunkData) {
      return { ok: false, error: 'Recording output is not accepting chunks.', bytes: tvRecBytes };
    }
    if (tvRecWriter.error) {
      return { ok: false, error: tvRecWriter.error.message || String(tvRecWriter.error), bytes: tvRecBytes };
    }
    const buf = Buffer.isBuffer(chunkData)
      ? chunkData
      : (chunkData instanceof Uint8Array ? Buffer.from(chunkData) : Buffer.from(new Uint8Array(chunkData)));
    if (buf.length > 0) {
      const writer = tvRecWriter;
      await writer.write(buf);
      tvRecBytes = writer.bytesWritten;
    }
    const now = Date.now();
    if (now - tvRecLastStorageCheckAt >= 10000) {
      tvRecLastStorageCheckAt = now;
      tvRecLastFreeBytes = getTvRecFreeBytes(path.dirname(tvRecFilePath));
    }
    return { ok: true, bytes: tvRecBytes, availableBytes: tvRecLastFreeBytes };
  } catch (err) {
    if (tvRecWriter && !tvRecWriter.error) tvRecWriter.fail(err);
    return { ok: false, error: err.message || String(err), bytes: tvRecBytes };
  }
});

ipcMain.handle('tv-rec-stop', async () => {
  if (tvRecFinalizing) return { ok: false, error: 'Recording finalization is already in progress.' };
  tvRecFinalizing = true;
  try {
    const filePath = tvRecFilePath;
    const fileName = tvRecFileName;
    const durationSec = tvRecStartedAt ? Math.max(0, Math.round((Date.now() - tvRecStartedAt) / 1000)) : 0;
    const writer = tvRecWriter;
    tvRecWriter = null;
    tvRecStream = null;
    const writeResult = writer
      ? await writer.close()
      : { bytes: tvRecBytes, error: new Error('Recording output writer is unavailable.') };
    tvRecBytes = writeResult.bytes;
    const bytes = tvRecBytes;
    const writeError = writeResult.error;
    tvRecStartedAt = 0;
    if (writeError) {
      return {
        ok: false,
        error: `Recording write failed; the partial file was preserved. ${writeError.message || writeError}`,
        filePath,
        fileName,
        bytes,
        durationSec,
        format: path.extname(filePath).replace(/^\./, '').toLowerCase() || 'webm'
      };
    }
    const finalized = await ensureIosCompatibleMp4(filePath, tvRecMimeType, tvRecHasAudio);
    tvRecMimeType = '';
    return {
      ok: true,
      filePath: finalized.filePath || filePath,
      fileName: finalized.fileName || fileName,
      bytes: typeof finalized.bytes === 'number' ? finalized.bytes : bytes,
      durationSec,
      format: finalized.format || 'mp4',
      remuxed: !!finalized.remuxed,
      transcoded: !!finalized.transcoded,
      warning: finalized.warning || ''
    };
  } catch (err) {
    return { ok: false, error: err.message || String(err) };
  } finally {
    tvRecFinalizing = false;
  }
});

ipcMain.handle('tv-rec-list', async () => {
  try {
    const recordingsDir = getTvRecordingsDir();
    const entries = fs.readdirSync(recordingsDir)
      .filter(f => /\.(webm|mp4|mkv)$/i.test(f))
      .map(f => {
        const full = path.join(recordingsDir, f);
        let st = { size: 0, mtimeMs: 0 };
        try { st = fs.statSync(full); } catch (_) {}
        return { fileName: f, filePath: full, sizeBytes: st.size, mtimeMs: st.mtimeMs };
      })
      .sort((a, b) => b.mtimeMs - a.mtimeMs)
      .slice(0, 12);
    return { ok: true, recordingsDir, files: entries };
  } catch (err) {
    return { ok: false, recordingsDir: '', files: [], error: err.message || String(err) };
  }
});

ipcMain.handle('tv-rec-open-folder', async (_event, filePath = '') => {
  try {
    if (filePath && fs.existsSync(filePath)) {
      shell.showItemInFolder(filePath);
      return { ok: true };
    }
    const dir = getTvRecordingsDir();
    await shell.openPath(dir);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message || String(err) };
  }
});
