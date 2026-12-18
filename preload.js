const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('zionApi', {
  // Dual-screen & window management
  getDisplays: () => ipcRenderer.invoke('get-displays'),
  extendDisplays: () => ipcRenderer.invoke('extend-displays'),
  checkFirewallStatus: () => ipcRenderer.invoke('check-firewall-status'),
  fixWindowsFirewall: () => ipcRenderer.invoke('fix-windows-firewall'),
  launchDisplay: (displayId) => ipcRenderer.invoke('launch-display', displayId),
  closeDisplay: () => ipcRenderer.invoke('close-display'),
  getDisplayStatus: () => ipcRenderer.invoke('get-display-status'),
  onDisplaysChanged: (callback) => {
    ipcRenderer.on('displays-changed', (event, data) => callback(data));
  },
  onDisplayStatusUpdate: (callback) => {
    ipcRenderer.on('display-status-update', (event, data) => callback(data));
  },
  identifyScreens: () => ipcRenderer.invoke('identify-screens'),
  moveControlToPrimary: () => ipcRenderer.invoke('move-control-to-primary'),

  // State synchronization between Control Desk and Audience Display
  sendToDisplay: (payload) => ipcRenderer.send('sync-to-display', payload),
  getDisplayState: () => ipcRenderer.invoke('get-display-state'),
  onDisplayStateUpdate: (callback) => {
    ipcRenderer.on('display-state-update', (event, data) => callback(data));
  },
  sendToControl: (payload) => ipcRenderer.send('sync-to-control', payload),
  onControlStateUpdate: (callback) => {
    ipcRenderer.on('control-state-update', (event, data) => callback(data));
  },
  requestCameraRelease: () => ipcRenderer.send('request-camera-release'),
  getCameraAppStatus: () => ipcRenderer.invoke('get-camera-app-status'),
  onReleaseControlCamera: (callback) => {
    ipcRenderer.on('release-control-camera', () => callback());
  },

  // Window utilities
  toggleFullscreen: () => ipcRenderer.invoke('toggle-fullscreen'),
  ensureControlFocus: () => ipcRenderer.send('ensure-control-focus'),

  // Native File dialogs & System operations
  openFileDialog: (options) => ipcRenderer.invoke('open-file-dialog', options),
  saveFileDialog: (options) => ipcRenderer.invoke('save-file-dialog', options),
  readFile: (filePath) => ipcRenderer.invoke('read-file', filePath),
  writeFile: (filePath, content) => ipcRenderer.invoke('write-file', filePath, content),

  // Bundled asset providers
  getBibleData: (version = 'kjv') => ipcRenderer.invoke('get-bible-data', version),
  getBackgroundPresets: () => ipcRenderer.invoke('get-background-presets'),

  // Native Disk Persistence
  loadUserData: () => ipcRenderer.invoke('load-user-data'),
  saveUserData: (data) => ipcRenderer.invoke('save-user-data', data),

  // In-app Updates & External Links
  checkForUpdates: () => ipcRenderer.invoke('check-for-updates'),
  getSongSearchApiKeyStatus: () => ipcRenderer.invoke('get-song-search-api-key-status'),
  saveSongSearchApiKey: (apiKey) => ipcRenderer.invoke('save-song-search-api-key', apiKey),
  searchSongsOnline: (query) => ipcRenderer.invoke('search-songs-online', query),
  openExternalUrl: (url) => ipcRenderer.invoke('open-external-url', url),
  // Google Meet Crew Comms & QR Helper APIs
  launchMeetAppWindow: (url) => ipcRenderer.invoke('launch-meet-app-window', url),
  generateQrDataUrl: (text) => ipcRenderer.invoke('generate-qr-data-url', text),
  getVersion: () => '1.7.15',

  // Mobile Wi-Fi Remote Control APIs
  getRemoteInfo: (preferredIp = null) => ipcRenderer.invoke('get-remote-info', preferredIp),
  updateRemoteStatus: (status) => ipcRenderer.send('update-remote-status', status),
  onRemoteAction: (callback) => {
    ipcRenderer.on('remote-action', (event, data) => callback(data));
  },

  // Stage Display / Confidence Monitor APIs
  launchStageDisplay: () => ipcRenderer.invoke('launch-stage-display'),
  closeStageDisplay: () => ipcRenderer.invoke('close-stage-display'),
  getStageDisplayStatus: () => ipcRenderer.invoke('get-stage-display-status'),

  // Live TV Output Service Recorder APIs
  tvRecGetSource: (opts) => ipcRenderer.invoke('tv-rec-get-source', opts),
  tvRecStart: (opts) => ipcRenderer.invoke('tv-rec-start', opts),
  tvRecChunk: (chunk) => ipcRenderer.invoke('tv-rec-chunk', chunk),
  tvRecStop: () => ipcRenderer.invoke('tv-rec-stop'),
  tvRecCancelFinalization: () => ipcRenderer.invoke('tv-rec-cancel-finalization'),
  onTvRecFinalizationProgress: (callback) => {
    ipcRenderer.on('tv-rec-finalization-progress', (_event, data) => callback(data));
  },
  tvRecList: () => ipcRenderer.invoke('tv-rec-list'),
  tvRecOpenFolder: (filePath) => ipcRenderer.invoke('tv-rec-open-folder', filePath),
  onTvRecShutdown: (callback) => {
    ipcRenderer.once('tv-rec-shutdown', () => callback());
  },
  tvRecShutdownReady: () => ipcRenderer.invoke('tv-rec-shutdown-ready'),

  // Platform
  platform: process.platform
});
