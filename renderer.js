/**
 * ZionCast Presentation Control Desk - Production Renderer Engine
 * Dual-Screen Projector Engine, OpenLP 3-Panel Workflow, DroidCam/OBS Video Hardware,
 * Offline Scripture Lookup, Real-Time Synchronizer.
 */

(() => {
  // =========================================================================
  // 1. STATE & STORAGE
  // =========================================================================
  const state = {
    // Current presentation selection
    activeItem: null,       // Currently loaded presentation item (song, scripture, custom)
    activeItemSource: '',   // 'library' or 'service'
    activeSlideIndex: 0,    // Currently broadcasting slide index
    previewItem: null,      // Currently previewed item in operator preview monitor
    previewSlideIndex: 0,   // Currently previewed slide index
    presentationMode: 'normal',
    lyricsAnimation: window.ZionLyricsAnimation.defaults(),
    savedLyricsPresets: [],

    // Display & Styling State (synchronized with Display 2)
    displayOpen: false,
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
    themeFilterCategory: 'all',
    videoTitle: '',
    videoIsStandalone: false,
    videoAudioSinkId: '',
    meetUrl: '',
    meetCode: '',
    meetCueText: '',
    meetCueTime: 0,
    cameraEnabled: false,
    cameraMode: 'none',    // 'none', 'background', 'preacher'
    cameraDeviceId: '',
    cameraDeviceLabel: '',
    wirelessCamViewUrl: '',
    cameraOpacity: 0.75,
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
    cameraWatermarkScope: 'cameras',
    cameraWatermarkTab: 'content',
    cameraWatermarkDrawerOpen: false,
    vdoRoomId: '',
    activeVdoCamSlots: [],
    offlineWirelessCams: [],
    wcamSetupMode: 'offline',
    wcamSelectedSlot: '1',
    wcamFacing: 'environment',
    wcamDrawerOpen: false,
    wcamServerInfo: null,
    bannerText: '',
    bannerActive: false,
    bannerStyle: 'urgent-red',
    bannerLayout: 'bar',
    bannerAutoDismiss: 60,
    brightness: 100,
    showClockOnTv: false,

    // YouTube Live & Online Stream Player
    youtubeVideoId: '',
    youtubeUrl: '',
    youtubeTitle: '',
    youtubeMuted: false,
    youtubeActive: false,

    // Hardware and displays
    displays: [],
    primaryDisplayId: null,
    videoDevices: []
  };

  // BroadcastChannel Fallback for cross-window communication
  let syncChannel = null;
  try {
    syncChannel = new BroadcastChannel('zioncast-sync');
  } catch (err) {
    console.warn('BroadcastChannel fallback not supported:', err);
  }

  // Comprehensive Media Formats Support (Any Image & Any Video)
  const ALL_IMAGE_EXTS = new Set([
    'jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'svg', 'ico', 'tiff', 'tif', 'avif', 'jfif', 'heic', 'heif', 'raw', 'cr2', 'nef'
  ]);
  const ALL_VIDEO_EXTS = new Set([
    'mp4', 'webm', 'mov', 'mkv', 'avi', 'm4v', 'wmv', 'flv', 'ogv', '3gp', 'ts', 'mts', 'm2ts', 'vob', 'mpg', 'mpeg', 'asf', 'divx'
  ]);

  function isVideoFile(pathOrUrl) {
    if (!pathOrUrl) return false;
    const clean = String(pathOrUrl).split('?')[0].split('#')[0];
    const ext = clean.split('.').pop().toLowerCase();
    return ALL_VIDEO_EXTS.has(ext) || clean.toLowerCase().includes('video');
  }

  function isImageFile(pathOrUrl) {
    if (!pathOrUrl) return false;
    const clean = String(pathOrUrl).split('?')[0].split('#')[0];
    const ext = clean.split('.').pop().toLowerCase();
    return ALL_IMAGE_EXTS.has(ext);
  }

  function formatLocalMediaUrl(url) {
    if (!url) return '';
    if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('file://') || url.startsWith('data:') || url.startsWith('blob:')) {
      return url;
    }
    const normalized = url.replace(/\\/g, '/');
    if (!normalized.startsWith('/') && !/^[a-zA-Z]:\//.test(normalized)) return normalized;
    const encoded = normalized
      .split('/')
      .map((seg, idx) => (idx === 0 && /^[a-zA-Z]:$/.test(seg)) ? seg : encodeURIComponent(seg))
      .join('/');
    return encoded.startsWith('/') ? 'file://' + encoded : 'file:///' + encoded;
  }

  // Preloaded Church Worship Songs Library (Classic & Modern Anthems)
  let songsLibrary = [
    {
      id: 'song-1',
      title: 'Way Maker',
      author: 'Sinach',
      ccli: 'CCLI #7115744',
      slides: [
        { label: 'Verse 1', body: 'You are here, moving in our midst\nI worship You, I worship You\nYou are here, working in this place\nI worship You, I worship You' },
        { label: 'Chorus', body: 'Way Maker, Miracle Worker\nPromise Keeper, Light in the darkness\nMy God, that is who You are' },
        { label: 'Verse 2', body: 'You are here, touching every heart\nI worship You, I worship You\nYou are here, healing every heart\nI worship You, I worship You' },
        { label: 'Bridge', body: 'Even when I don\'t see it, You\'re working\nEven when I don\'t feel it, You\'re working\nYou never stop, You never stop working' }
      ]
    },
    {
      id: 'song-2',
      title: 'Amazing Grace (My Chains Are Gone)',
      author: 'John Newton / Chris Tomlin',
      ccli: 'CCLI #4768151',
      slides: [
        { label: 'Verse 1', body: 'Amazing grace! How sweet the sound\nThat saved a wretch like me!\nI once was lost, but now am found;\nWas blind, but now I see.' },
        { label: 'Verse 2', body: '\'Twas grace that taught my heart to fear,\nAnd grace my fears relieved;\nHow precious did that grace appear\nThe hour I first believed.' },
        { label: 'Chorus', body: 'My chains are gone, I\'ve been set free\nMy God, my Savior has ransomed me\nAnd like a flood His mercy reigns\nUnending love, amazing grace' },
        { label: 'Verse 3', body: 'The Lord has promised good to me,\nHis word my hope secures;\nHe will my shield and portion be,\nAs long as life endures.' }
      ]
    },
    {
      id: 'song-3',
      title: 'Goodness of God',
      author: 'Bethel Music / Jenn Johnson',
      ccli: 'CCLI #7117726',
      slides: [
        { label: 'Verse 1', body: 'I love You, Lord\nFor Your mercy never fails me\nAll my days, I\'ve been held in Your hands\nFrom the moment that I wake up\nUntil I lay my head\nOh, I will sing of the goodness of God' },
        { label: 'Chorus', body: '\'Cause all my life You have been faithful\nAnd all my life You have been so, so good\nWith every breath that I am able\nOh, I will sing of the goodness of God' },
        { label: 'Verse 2', body: 'I love Your voice\nYou have led me through the fire\nIn darkest night You are close like no other\nI\'ve known You as a Father\nI\'ve known You as a Friend\nAnd I have lived in the goodness of God' },
        { label: 'Bridge', body: 'Your goodness is running after\nIt\'s running after me\nWith my life laid down, I surrender now\nI give You everything' }
      ]
    },
    {
      id: 'song-4',
      title: '10,000 Reasons (Bless The Lord)',
      author: 'Matt Redman',
      ccli: 'CCLI #6016351',
      slides: [
        { label: 'Chorus', body: 'Bless the Lord, O my soul, O my soul\nWorship His holy name\nSing like never before, O my soul\nI\'ll worship Your holy name' },
        { label: 'Verse 1', body: 'The sun comes up, it\'s a new day dawning\nIt\'s time to sing Your song again\nWhatever may pass, and whatever lies before me\nLet me be singing when the evening comes' },
        { label: 'Verse 2', body: 'You\'re rich in love, and You\'re slow to anger\nYour name is great, and Your heart is kind\nFor all Your goodness I will keep on singing\nTen thousand reasons for my heart to find' }
      ]
    },
    {
      id: 'song-5',
      title: 'Great Are You Lord',
      author: 'All Sons & Daughters',
      ccli: 'CCLI #6460220',
      slides: [
        { label: 'Verse 1', body: 'You give life, You are love\nYou bring light to the darkness\nYou give hope, You restore\nEvery heart that is broken\nGreat are You, Lord' },
        { label: 'Chorus', body: 'It\'s Your breath in our lungs\nSo we pour out our praise, we pour out our praise\nIt\'s Your breath in our lungs\nSo we pour out our praise to You only' },
        { label: 'Bridge', body: 'All the earth will shout Your praise\nOur hearts will cry, these bones will sing\nGreat are You, Lord!' }
      ]
    }
  ];

  // Preloaded Custom Slides (Welcome, Tithes, Announcements)
  let customSlidesLibrary = [
    {
      id: 'custom-1',
      title: 'WELCOME TO ZION CHURCH',
      subtitle: 'Sunday 10:00 AM • Sanctuary & Online',
      theme: 'celestial-clouds',
      slides: [
        { label: 'Welcome', subtitle: 'Sunday 10:00 AM • Sanctuary & Online', body: '• We are thrilled to worship with you today!\n• Connect • Fellowship • Grow in Christ' },
        { label: 'First Time Guests', body: 'FIRST TIME WITH US?\n\nPlease fill out a Connect Card in the foyer\nor visit www.zionchurch.org/connect\nWe have a special welcome gift for you!' }
      ]
    },
    {
      id: 'custom-2',
      title: 'TITHES & OFFERINGS',
      subtitle: 'Worship Through Giving',
      theme: 'golden-sanctuary',
      slides: [
        { label: 'Scripture', body: '"Honor the Lord with your substance,\nand with the firstfruits of all thine increase."\n— Proverbs 3:9' },
        { label: 'Giving Methods', body: 'WAYS TO GIVE\n\n• Online: www.zionchurch.org/give\n• Mobile Transfer: Zion Church Bank\n• Account: 0123456789\n• Ushers passing giving envelopes now' }
      ]
    },
    {
      id: 'custom-3',
      title: 'MIDWEEK BIBLE STUDY',
      subtitle: 'Wednesday Night In The Word',
      theme: 'deep-gradient-pulse',
      slides: [
        { label: 'Announcement', body: 'DEEP DIVE BIBLE STUDY\n\nJoin us this Wednesday at 7:00 PM\nTopic: The Book of Romans • Walking in Victory\nLive in Sanctuary & Streaming Online' }
      ]
    }
  ];

  // Church Media Library (Images, Videos, Presentations)
  let mediaLibrary = [
    {
      id: 'media-1',
      title: 'Sunday Worship Sanctuary Banner',
      type: 'image',
      url: 'assets/icon.png'
    },
    {
      id: 'media-2',
      title: 'ZionCast Sanctuary Cross',
      type: 'image',
      url: 'assets/icon.png'
    }
  ];

  // Custom User Themes Library
  let customThemes = [
    {
      id: 'custom-theme-1',
      name: 'Sunday Morning Majesty',
      bgType: 'procedural',
      bgId: 'golden-sanctuary',
      fontFamily: 'Cinzel',
      fontSize: 48,
      fontColor: '#ffffff',
      strokeWidth: 0,
      dropShadow: true,
      scrimOpacity: 0.45
    },
    {
      id: 'custom-theme-2',
      name: 'Atmospheric Deep Midnight',
      bgType: 'procedural',
      bgId: 'celestial-clouds',
      fontFamily: 'Outfit',
      fontSize: 44,
      fontColor: '#ffffff',
      strokeWidth: 0,
      dropShadow: true,
      scrimOpacity: 0.5
    }
  ];

  // Sunday Order of Service Timeline
  let serviceOrder = [
    {
      id: 'svc-1',
      type: 'custom',
      title: 'Welcome to Zion Church',
      data: customSlidesLibrary[0]
    },
    {
      id: 'svc-2',
      type: 'song',
      title: 'Way Maker - Sinach',
      data: songsLibrary[0]
    },
    {
      id: 'svc-3',
      type: 'song',
      title: 'Goodness of God',
      data: songsLibrary[2]
    },
    {
      id: 'svc-4',
      type: 'custom',
      title: 'Tithes & Offerings',
      data: customSlidesLibrary[1]
    }
  ];

  let bibleDatabase = null;
  let currentBibleVersion = 'kjv';
  const bibleVersionsCache = {};
  let backgroundPresets = [];

  // =========================================================================
  // 2. DOM REFERENCES
  // =========================================================================
  // Toolbar controls
  const toolbarFontSize = document.getElementById('toolbar-font-size');
  const badgeFontSize = document.getElementById('badge-font-size');
  const toolbarFontFamily = document.getElementById('toolbar-font-family');
  const toolbarFontColor = document.getElementById('toolbar-font-color');
  const toolbarStrokeWidth = document.getElementById('toolbar-stroke-width');
  const badgeStrokeWidth = document.getElementById('badge-stroke-width');
  const btnToggleShadow = document.getElementById('btn-toggle-shadow');
  const btnAlignLeft = document.getElementById('btn-align-left');
  const btnAlignCenter = document.getElementById('btn-align-center');

  // Fast action controls
  const btnFastBlackout = document.getElementById('btn-fast-blackout');
  const btnFastTheme = document.getElementById('btn-fast-theme');
  const btnFastClear = document.getElementById('btn-fast-clear');
  const btnOpenBanner = document.getElementById('btn-open-banner');

  // TV Output & Multi-Screen Controls
  const btnLaunchTv = document.getElementById('btn-launch-tv');
  const btnTvLabel = document.getElementById('btn-tv-label');
  const tvStatusDot = document.getElementById('tv-status-dot');
  const selectTargetScreen = document.getElementById('select-target-screen');
  const btnIdentifyScreens = document.getElementById('btn-identify-screens');
  const btnSnapLaptop = document.getElementById('btn-snap-laptop');

  // Library Tabs & Lists
  const libTabButtons = document.querySelectorAll('.lib-tab-btn');
  const tabPanes = document.querySelectorAll('.tab-pane-content');
  const songsListContainer = document.getElementById('songs-list-container');
  const songsSearchInput = document.getElementById('songs-search-input');
  let onlineSongSearchRequestId = 0;
  const customSlidesList = document.getElementById('custom-slides-list');
  const customSearchInput = document.getElementById('custom-search-input');

  // Bible controls
  const bibleVersionSelect = document.getElementById('bible-version-select');
  const bibleVersionBadge = document.getElementById('bible-version-badge');
  const bibleBookSelect = document.getElementById('bible-book-select');
  const bibleChapterSelect = document.getElementById('bible-chapter-select');
  const bibleVerseSelect = document.getElementById('bible-verse-select');
  const bibleQuickSearch = document.getElementById('bible-quick-search');
  const btnBibleLookup = document.getElementById('btn-bible-lookup');
  const bibleTopicSearch = document.getElementById('bible-topic-search');
  const btnBibleTopicSearch = document.getElementById('btn-bible-topic-search');
  const btnBibleTopicClear = document.getElementById('btn-bible-topic-clear');
  const bibleVersesList = document.getElementById('bible-verses-list');
  let bibleResearchTestament = 'all';
  let bibleResearchActiveQuery = '';
  let bibleResearchLimit = 50;
  let bibleTopicDebounceTimer = null;

  // Camera & Theme controls
  const cameraDeviceSelect = document.getElementById('camera-device-select');
  const btnRefreshDevices = document.getElementById('btn-refresh-devices');
  const camModeButtons = document.querySelectorAll('.cam-mode-btn');
  const cameraDimmerSlider = document.getElementById('camera-dimmer-slider');
  const badgeCameraDimmer = document.getElementById('badge-camera-dimmer');
  const themesPresetContainer = document.getElementById('themes-preset-container');
  const btnPickCustomBg = document.getElementById('btn-pick-custom-bg');

  // Center Monitors & Tiles
  const previewCanvas = document.getElementById('preview-canvas');
  const previewVideoStream = document.getElementById('preview-video-stream');
  const previewWcamIframe = document.getElementById('preview-wcam-iframe');
  const previewTextTitle = document.getElementById('preview-text-title');
  const previewTextBody = document.getElementById('preview-text-body');
  const btnPushLive = document.getElementById('btn-push-live');

  const liveCanvas = document.getElementById('live-canvas');
  const liveVideoStream = document.getElementById('live-video-stream');
  const liveWcamIframe = document.getElementById('live-wcam-iframe');
  const liveTextTitle = document.getElementById('live-text-title');
  const liveTextBody = document.getElementById('live-text-body');
  const liveBlackoutOverlay = document.getElementById('live-blackout-overlay');

  const activeItemTitle = document.getElementById('active-item-title');
  const activeItemMeta = document.getElementById('active-item-meta');
  const slideTilesGrid = document.getElementById('slide-tiles-grid');
  const btnSlidePrev = document.getElementById('btn-slide-prev');
  const btnSlideNext = document.getElementById('btn-slide-next');

  // Right Panel: Service Order
  const serviceTitleInput = document.getElementById('service-title-input');
  const serviceOrderList = document.getElementById('service-order-list');
  const btnServiceMoveUp = document.getElementById('btn-service-move-up');
  const btnServiceMoveDown = document.getElementById('btn-service-move-down');
  const btnServiceRemove = document.getElementById('btn-service-remove');
  const btnServiceClear = document.getElementById('btn-service-clear');
  const btnSaveService = document.getElementById('btn-save-service');
  const btnLoadService = document.getElementById('btn-load-service');

  // Bottom Status & Master Brightness Quick Control
  const labelDisplayStatus = document.getElementById('label-display-status');
  const labelCameraStatus = document.getElementById('label-camera-status');
  const labelActiveSlideRef = document.getElementById('label-active-slide-ref');
  const toolbarBrightness = document.getElementById('toolbar-brightness');
  const badgeBrightness = document.getElementById('badge-brightness');
  const labelBrightnessReset = document.getElementById('label-brightness-reset');
  const liveDimmerOverlay = document.getElementById('live-dimmer-overlay');

  // Modals
  const modalSong = document.getElementById('modal-song');
  const modalImport = document.getElementById('modal-import');
  const modalCustom = document.getElementById('modal-custom');
  const modalBanner = document.getElementById('modal-banner');
  const modalThemeBuilder = document.getElementById('modal-theme-builder');
  const modalUploadMedia = document.getElementById('modal-upload-media');

  // Media Gallery Controls
  const mediaGalleryGrid = document.getElementById('media-gallery-grid');
  const mediaSearchInput = document.getElementById('media-search-input');
  const btnUploadImage = document.getElementById('btn-upload-image');
  const btnUploadVideo = document.getElementById('btn-upload-video');
  const btnOpenYoutubeModal = document.getElementById('btn-open-youtube-modal');

  // Camera Studio Controls (Camo, DroidCam, OBS, USB)
  const cameraStatusBadge = document.getElementById('camera-status-badge') || document.getElementById('droidcam-status-badge');
  const btnProjectPreacher = document.getElementById('btn-project-preacher');
  const btnProjectWorshipBg = document.getElementById('btn-project-worship-bg');
  const btnCameraOff = document.getElementById('btn-camera-off');

  // YouTube Live & Online Video Controls
  const modalYoutube = document.getElementById('modal-youtube');
  const youtubeUrlInput = document.getElementById('youtube-url-input');
  const youtubeTitleInput = document.getElementById('youtube-title-input');
  const youtubeMuteToggle = document.getElementById('youtube-mute-toggle');
  const youtubePreviewImg = document.getElementById('youtube-preview-img');
  const youtubePreviewPlaceholder = document.getElementById('youtube-preview-placeholder');
  const youtubePreviewBadge = document.getElementById('youtube-preview-badge');
  const btnSaveYoutubeLibrary = document.getElementById('btn-save-youtube-library');
  const btnProjectYoutubeWorship = document.getElementById('btn-project-youtube-worship');
  const btnProjectYoutubeLive = document.getElementById('btn-project-youtube-live');
  const activeYoutubeBar = document.getElementById('active-youtube-bar');
  const labelActiveYoutubeTitle = document.getElementById('label-active-youtube-title');
  const btnToggleYoutubeMute = document.getElementById('btn-toggle-youtube-mute');
  const btnStopYoutube = document.getElementById('btn-stop-youtube');

  // Mobile Remote Controls
  const btnOpenRemoteModal = document.getElementById('btn-open-remote-modal');
  const modalRemote = document.getElementById('modal-remote');
  const remoteQrImg = document.getElementById('remote-qr-img');
  const remoteUrlDisplay = document.getElementById('remote-url-display');
  const btnCopyRemoteUrl = document.getElementById('btn-copy-remote-url');
  const btnOpenRemoteBrowser = document.getElementById('btn-open-remote-browser');
  const remoteModalStatusText = document.getElementById('remote-modal-status-text');

  // Theme Builder Controls
  const btnOpenThemeBuilder = document.getElementById('btn-open-theme-builder');
  const themeFormName = document.getElementById('theme-form-name');
  const themeFormBgType = document.getElementById('theme-form-bg-type');
  const themeFormPreset = document.getElementById('theme-form-preset');
  const themeCustomFileRow = document.getElementById('theme-custom-file-row');
  const themeFormFilePath = document.getElementById('theme-form-file-path');
  const btnBrowseThemeFile = document.getElementById('btn-browse-theme-file');
  const themeFormFontFamily = document.getElementById('theme-form-font-family');
  const themeFormFontColor = document.getElementById('theme-form-font-color');
  const themeFormFontSize = document.getElementById('theme-form-font-size');
  const themeFormScrim = document.getElementById('theme-form-scrim');
  const badgeThemeScrim = document.getElementById('badge-theme-scrim');
  const themePreviewBox = document.getElementById('theme-preview-box');
  const themePreviewScrim = document.getElementById('theme-preview-scrim');
  const themePreviewText = document.getElementById('theme-preview-text');
  const btnSaveCustomTheme = document.getElementById('btn-save-custom-theme');

  // Media Upload Modal Controls
  const uploadMediaTitle = document.getElementById('upload-media-title');
  const uploadFormTitle = document.getElementById('upload-form-title');
  const uploadFormType = document.getElementById('upload-form-type');
  const uploadFormFilePath = document.getElementById('upload-form-file-path');
  const btnBrowseUploadFile = document.getElementById('btn-browse-upload-file');
  const btnConfirmUploadMedia = document.getElementById('btn-confirm-upload-media');

  let saveDebounceTimer = null;

  // Stage Display & Tech Booth Private Alert State
  let stageAlertMessageText = '';
  let stageAlertMessageActive = false;

  // Pre-Service Countdown Timer State
  let countdownTimerId = null;
  let countdownRemainingSec = 300;
  let countdownTotalSec = 300;
  let countdownRunning = false;
  let countdownProjected = false;
  let countdownTitleText = 'Service Begins In';
  let countdownPosition = 'top-right';
  let countdownSize = 'compact';
  let countdownSubText = 'Welcome to Worship';
  let remoteLibraryVersion = 1;
  let remoteControlCountdown = null;

  // Dual-Bible Scripture Comparison State
  let isDualBibleCompare = false;
  let secondaryBibleVersion = 'rsv';
  let secondaryBibleDatabase = null;

  function showToast(message) {
    try {
      let toast = document.getElementById('zioncast-toast-pill');
      if (!toast) {
        toast = document.createElement('div');
        toast.id = 'zioncast-toast-pill';
        toast.style.cssText = 'position:fixed;bottom:48px;right:20px;z-index:9999;background:rgba(15,23,42,0.96);color:#fbbf24;border:1px solid rgba(245,158,11,0.5);padding:10px 16px;border-radius:10px;font-size:0.8rem;font-weight:700;box-shadow:0 10px 28px rgba(0,0,0,0.65);transition:opacity 0.25s ease,transform 0.25s ease;pointer-events:none;opacity:0;transform:translateY(8px);';
        document.body.appendChild(toast);
      }
      toast.textContent = message;
      toast.style.opacity = '1';
      toast.style.transform = 'translateY(0)';
      clearTimeout(toast.__hideTimer);
      toast.__hideTimer = setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transform = 'translateY(8px)';
      }, 3200);
    } catch (e) {}
  }

  function triggerAutoSave() {
    if (saveDebounceTimer) clearTimeout(saveDebounceTimer);
    saveDebounceTimer = setTimeout(() => {
      persistAllData();
    }, 200);
  }

  // Alias for backward compatibility + push updated catalog/serviceOrder to Mobile Remote
  function saveStoredLibrary() {
    remoteLibraryVersion++;
    triggerAutoSave();
    syncRemoteStatus(true);
  }

  async function persistAllData() {
    const bundle = {
      version: 1,
      savedAt: new Date().toISOString(),
      songs: songsLibrary,
      customSlides: customSlidesLibrary,
      media: mediaLibrary,
      customThemes: customThemes,
      serviceOrder: serviceOrder,
      serviceTitle: serviceTitleInput ? serviceTitleInput.value : 'Sunday Worship Service',
      settings: {
        fontSize: state.fontSize,
        fontFamily: state.fontFamily,
        fontColor: state.fontColor,
        strokeWidth: state.strokeWidth,
        strokeColor: state.strokeColor,
        dropShadow: state.dropShadow,
        textAlign: state.textAlign,
        backgroundType: state.backgroundType,
        backgroundId: state.backgroundId,
        customBgUrl: state.customBgUrl,
        cameraMode: state.cameraMode,
        cameraDeviceId: state.cameraDeviceId,
        cameraOpacity: state.cameraOpacity,
        cameraStabilization: normalizeStabilizationLevel(state.cameraStabilization),
        videoPlaybackRate: typeof state.videoPlaybackRate === 'number' ? state.videoPlaybackRate : 1.0,
        videoBgScrimOpacity: typeof state.videoBgScrimOpacity === 'number' ? state.videoBgScrimOpacity : 0.42,
        ...getCameraWatermarkPayload(),
        currentBibleVersion: currentBibleVersion,
        bannerText: state.bannerText,
        bannerStyle: state.bannerStyle,
        bannerLayout: state.bannerLayout,
        bannerAutoDismiss: state.bannerAutoDismiss,
        brightness: typeof state.brightness === 'number' ? state.brightness : 100,
        showClockOnTv: !!state.showClockOnTv,
        countdownPosition: countdownPosition || 'top-right',
        countdownSize: countdownSize || 'compact',
        activeItemId: state.activeItem ? state.activeItem.id : null,
        activeItemSource: state.activeItemSource,
        activeSlideIndex: state.activeSlideIndex,
        presentationMode: state.presentationMode,
        lyricsAnimation: state.lyricsAnimation,
        savedLyricsPresets: state.savedLyricsPresets
      }
    };

    // 1. Immediate localStorage cache
    try {
      localStorage.setItem('zioncast_database', JSON.stringify(bundle));
      localStorage.setItem('zioncast_songs', JSON.stringify(songsLibrary));
      localStorage.setItem('zioncast_custom', JSON.stringify(customSlidesLibrary));
      localStorage.setItem('zioncast_media', JSON.stringify(mediaLibrary));
      localStorage.setItem('zioncast_themes', JSON.stringify(customThemes));
      localStorage.setItem('zioncast_service', JSON.stringify(serviceOrder));
      localStorage.setItem('zioncast_settings', JSON.stringify(bundle.settings));
    } catch (e) {
      console.warn('localStorage save warning:', e);
    }

    // 2. Guaranteed native file write on PC disk via Electron
    if (window.zionApi && window.zionApi.saveUserData) {
      try {
        await window.zionApi.saveUserData(bundle);
      } catch (e) {
        console.warn('Native disk save error:', e);
      }
    }
  }

  async function loadAllPersistedData() {
    let bundle = null;

    // 1. Try reading from native disk JSON file first
    if (window.zionApi && window.zionApi.loadUserData) {
      try {
        bundle = await window.zionApi.loadUserData();
      } catch (e) {
        console.warn('Could not read user data from disk:', e);
      }
    }

    // 2. Fallback to unified localStorage database
    if (!bundle) {
      try {
        const stored = localStorage.getItem('zioncast_database');
        if (stored) {
          bundle = JSON.parse(stored);
        }
      } catch (e) {
        console.warn('Could not read user database from localStorage:', e);
      }
    }

    // 3. Fallback to individual legacy localStorage keys
    if (!bundle) {
      try {
        const storedSongs = localStorage.getItem('zioncast_songs');
        const storedCustom = localStorage.getItem('zioncast_custom');
        const storedMedia = localStorage.getItem('zioncast_media');
        const storedThemes = localStorage.getItem('zioncast_themes');
        const storedService = localStorage.getItem('zioncast_service');
        const storedSettings = localStorage.getItem('zioncast_settings');

        if (storedSongs || storedCustom || storedService || storedSettings) {
          bundle = {
            songs: storedSongs ? JSON.parse(storedSongs) : null,
            customSlides: storedCustom ? JSON.parse(storedCustom) : null,
            media: storedMedia ? JSON.parse(storedMedia) : null,
            customThemes: storedThemes ? JSON.parse(storedThemes) : null,
            serviceOrder: storedService ? JSON.parse(storedService) : null,
            settings: storedSettings ? JSON.parse(storedSettings) : null
          };
        }
      } catch (e) {
        console.warn('Individual localStorage fallback error:', e);
      }
    }

    // Apply loaded bundle into state
    if (bundle) {
      if (Array.isArray(bundle.songs) && bundle.songs.length > 0) {
        songsLibrary = bundle.songs;
      }
      if (Array.isArray(bundle.customSlides) && bundle.customSlides.length > 0) {
        customSlidesLibrary = bundle.customSlides;
      }
      if (Array.isArray(bundle.media) && bundle.media.length > 0) {
        mediaLibrary = bundle.media;
      }
      if (Array.isArray(bundle.customThemes) && bundle.customThemes.length > 0) {
        customThemes = bundle.customThemes;
      }
      if (Array.isArray(bundle.serviceOrder)) {
        serviceOrder = bundle.serviceOrder;
      }
      if (bundle.serviceTitle && serviceTitleInput) {
        serviceTitleInput.value = bundle.serviceTitle;
      }

      // Restore user preferences & styles
      if (bundle.settings) {
        const s = bundle.settings;
        if (s.fontSize !== undefined) {
          state.fontSize = s.fontSize;
          if (toolbarFontSize) toolbarFontSize.value = s.fontSize;
          if (badgeFontSize) badgeFontSize.textContent = `${s.fontSize}px`;
        }
        if (s.fontFamily) {
          state.fontFamily = s.fontFamily;
          if (toolbarFontFamily) toolbarFontFamily.value = s.fontFamily;
        }
        if (s.fontColor) {
          state.fontColor = s.fontColor;
          if (toolbarFontColor) toolbarFontColor.value = s.fontColor;
        }
        if (s.strokeWidth !== undefined) {
          state.strokeWidth = s.strokeWidth;
          if (toolbarStrokeWidth) toolbarStrokeWidth.value = s.strokeWidth;
          if (badgeStrokeWidth) badgeStrokeWidth.textContent = `${s.strokeWidth}px`;
        }
        if (s.dropShadow !== undefined) {
          state.dropShadow = s.dropShadow;
          if (btnToggleShadow) {
            btnToggleShadow.style.borderColor = s.dropShadow ? 'var(--accent-gold)' : 'var(--border-subtle)';
            btnToggleShadow.style.color = s.dropShadow ? 'var(--accent-gold)' : 'var(--text-main)';
          }
        }
        if (s.textAlign) {
          state.textAlign = s.textAlign;
          if (btnAlignLeft && btnAlignCenter) {
            btnAlignLeft.style.borderColor = s.textAlign === 'left' ? 'var(--accent-cyan)' : 'var(--border-subtle)';
            btnAlignCenter.style.borderColor = s.textAlign === 'center' ? 'var(--accent-cyan)' : 'var(--border-subtle)';
          }
        }
        if (s.backgroundType) state.backgroundType = s.backgroundType;
        if (s.backgroundId) state.backgroundId = s.backgroundId;
        if (s.customBgUrl) state.customBgUrl = s.customBgUrl;
        if (s.cameraDeviceId) state.cameraDeviceId = s.cameraDeviceId;
        // Always start in standby ('none') on fresh launch so ZionCast never accidentally projects a laptop webcam live
        state.cameraMode = 'none';
        state.cameraEnabled = false;
        if (s.cameraOpacity !== undefined) {
          state.cameraOpacity = s.cameraOpacity;
          if (cameraDimmerSlider) cameraDimmerSlider.value = s.cameraOpacity;
          if (badgeCameraDimmer) badgeCameraDimmer.textContent = `${Math.round(s.cameraOpacity * 100)}%`;
        }
        if (s.cameraStabilization !== undefined) {
          state.cameraStabilization = normalizeStabilizationLevel(s.cameraStabilization);
        }
        if (typeof s.videoPlaybackRate === 'number') {
          state.videoPlaybackRate = Math.max(0.25, Math.min(2.0, s.videoPlaybackRate));
        }
        if (typeof s.videoBgScrimOpacity === 'number') {
          state.videoBgScrimOpacity = Math.max(0, Math.min(0.85, s.videoBgScrimOpacity));
        }
        if (s.cameraWatermarkEnabled !== undefined) state.cameraWatermarkEnabled = !!s.cameraWatermarkEnabled;
        if (s.cameraWatermarkMode) state.cameraWatermarkMode = s.cameraWatermarkMode === 'custom' ? 'custom' : 'default';
        if (typeof s.cameraWatermarkText === 'string') state.cameraWatermarkText = s.cameraWatermarkText;
        if (typeof s.cameraWatermarkSubtext === 'string') state.cameraWatermarkSubtext = s.cameraWatermarkSubtext;
        if (typeof s.cameraWatermarkImage === 'string') state.cameraWatermarkImage = s.cameraWatermarkImage;
        if (s.cameraWatermarkLogoShape) state.cameraWatermarkLogoShape = s.cameraWatermarkLogoShape;
        if (s.cameraWatermarkLayout) state.cameraWatermarkLayout = s.cameraWatermarkLayout;
        if (s.cameraWatermarkStyle) state.cameraWatermarkStyle = s.cameraWatermarkStyle;
        if (s.cameraWatermarkPosition) state.cameraWatermarkPosition = s.cameraWatermarkPosition;
        if (typeof s.cameraWatermarkCustomX === 'number') state.cameraWatermarkCustomX = s.cameraWatermarkCustomX;
        if (typeof s.cameraWatermarkCustomY === 'number') state.cameraWatermarkCustomY = s.cameraWatermarkCustomY;
        if (typeof s.cameraWatermarkScale === 'number') state.cameraWatermarkScale = s.cameraWatermarkScale;
        if (typeof s.cameraWatermarkMargin === 'number') state.cameraWatermarkMargin = s.cameraWatermarkMargin;
        if (s.cameraWatermarkFont) state.cameraWatermarkFont = s.cameraWatermarkFont;
        if (s.cameraWatermarkWeight !== undefined) state.cameraWatermarkWeight = Number(s.cameraWatermarkWeight) || 400;
        if (s.cameraWatermarkColor) state.cameraWatermarkColor = s.cameraWatermarkColor;
        if (typeof s.cameraWatermarkOpacity === 'number') state.cameraWatermarkOpacity = Math.max(0.15, Math.min(1, s.cameraWatermarkOpacity));
        if (s.cameraWatermarkScope) state.cameraWatermarkScope = s.cameraWatermarkScope === 'always' ? 'always' : 'cameras';
        if (s.currentBibleVersion) {
          currentBibleVersion = s.currentBibleVersion;
          if (bibleVersionSelect) bibleVersionSelect.value = s.currentBibleVersion;
          if (bibleVersionBadge) bibleVersionBadge.textContent = s.currentBibleVersion.toUpperCase();
        }
        if (s.bannerText) {
          state.bannerText = s.bannerText;
          const bannerInput = document.getElementById('banner-input-text');
          if (bannerInput) bannerInput.value = s.bannerText;
        }
        if (s.bannerStyle) state.bannerStyle = s.bannerStyle;
        if (s.bannerLayout) state.bannerLayout = s.bannerLayout;
        if (s.bannerAutoDismiss !== undefined) state.bannerAutoDismiss = s.bannerAutoDismiss;
        if (s.brightness !== undefined) {
          state.brightness = Math.max(0, Math.min(200, s.brightness));
          if (toolbarBrightness) toolbarBrightness.value = state.brightness;
          if (badgeBrightness) badgeBrightness.textContent = `${state.brightness}%`;
        }
        if (s.countdownPosition) {
          countdownPosition = s.countdownPosition;
          const selPos = document.getElementById('countdown-select-position');
          if (selPos) selPos.value = countdownPosition;
        }
        if (s.countdownSize) {
          countdownSize = s.countdownSize;
          const selSz = document.getElementById('countdown-select-size');
          if (selSz) selSz.value = countdownSize;
        }
        if (s.showClockOnTv !== undefined) {
          state.showClockOnTv = !!s.showClockOnTv;
          const btnToggleTvClock = document.getElementById('btn-toggle-tv-clock');
          if (btnToggleTvClock && state.showClockOnTv) {
            btnToggleTvClock.innerHTML = '<span>🕒 Clock: ON</span>';
            btnToggleTvClock.style.color = '#34d399';
            btnToggleTvClock.style.borderColor = 'rgba(16, 185, 129, 0.45)';
            btnToggleTvClock.style.background = 'rgba(16, 185, 129, 0.14)';
          }
        }
        if (s.presentationMode === 'animated' || s.presentationMode === 'normal') {
          state.presentationMode = s.presentationMode;
        }
        if (s.lyricsAnimation) {
          state.lyricsAnimation = window.ZionLyricsAnimation.normalize(s.lyricsAnimation);
        }
        if (Array.isArray(s.savedLyricsPresets)) {
          state.savedLyricsPresets = s.savedLyricsPresets
            .filter((preset) => preset && typeof preset.name === 'string' && preset.name.trim())
            .map((preset) => ({
              id: String(preset.id || `custom-${Date.now()}`),
              name: preset.name.trim().slice(0, 40),
              config: window.ZionLyricsAnimation.normalize(preset.config)
            }));
        }
      }
    }
  }

  // =========================================================================
  // 3. INITIALIZATION
  // =========================================================================
  async function initApp() {
    // 1. Attach listeners FIRST so UI tabs, buttons, and inputs work immediately!
    attachEventListeners();
    attachKeyboardShortcuts();

    // 2. Load stored library & all settings from native disk / localStorage
    await loadAllPersistedData();
    initLyricsStudio();
    // Flush initial state to disk so database file is guaranteed to exist
    persistAllData().catch(console.warn);

    // 3. Setup procedural canvases for dual preview monitors
    setupMonitorCanvases();

    // 4. Render initial library lists safely with try/catch
    try { renderSongsList(); } catch (e) { console.error('Songs render error:', e); }
    try { renderCustomSlidesList(); } catch (e) { console.error('Custom slides render error:', e); }
    try { renderMediaGallery(); } catch (e) { console.error('Media render error:', e); }
    try { renderThemesPresetGrid(); } catch (e) { console.error('Themes render error:', e); }
    try { renderServiceOrderList(); } catch (e) { console.error('Service order render error:', e); }

    // 5. Setup initial preview item (starts in operator preview, not live)
    if (songsLibrary.length > 0) {
      try { loadPresentationItem(songsLibrary[0], 'song', false); } catch (e) { console.warn(e); }
    }

    // 6. Asynchronous hardware and database populating in background
    initWirelessCameraEngine();
    initCameraStabilizerControls();
    syncCameraStabilizerUI();
    initCameraWatermarkControls();
    syncCameraWatermarkUI();
    loadBackgroundPresets().catch(console.warn);
    loadBibleData(currentBibleVersion).catch(console.warn);
    enumerateVideoDevices().then(() => {
      // Re-apply persisted camera device & mode if previously configured
      if (state.cameraDeviceId && cameraDeviceSelect) {
        cameraDeviceSelect.value = state.cameraDeviceId;
      }
      if (state.cameraMode && state.cameraMode !== 'none') {
        updateCameraMode(state.cameraMode);
      }
    }).catch(console.warn);
    queryDisplays().catch(console.warn);

    // Initial sync (including full Songs/Media/Notices catalog & Order of Service for Mobile Remote)
    broadcastDisplayState();
    syncRemoteStatus(true);

    // Listen for displays changed event via IPC instead of aggressive polling
    if (window.zionApi && window.zionApi.onDisplaysChanged) {
      window.zionApi.onDisplaysChanged(() => {
        queryDisplays();
      });
    }

    // Periodic check every 5 seconds without DOM thrashing
    setInterval(() => {
      queryDisplays();
    }, 5000);

    // Auto-save on window close or unload
    window.addEventListener('beforeunload', () => {
      persistAllData();
    });
  }

  // =========================================================================
  // 4. MULTI-SCREEN & DISPLAY MANAGEMENT (Display 2 Output)
  // =========================================================================
  let lastDisplaySummary = '';
  async function queryDisplays() {
    if (!window.zionApi) {
      labelDisplayStatus.textContent = 'Display: Web Mode (Single Screen)';
      return;
    }

    const info = await window.zionApi.getDisplays();
    state.displays = info.displays;
    state.primaryDisplayId = info.primaryId;

    const displaySummary = info.displays.map(d => `${d.id}:${d.bounds.width}x${d.bounds.height}`).join(',');
    if (displaySummary !== lastDisplaySummary) {
      lastDisplaySummary = displaySummary;
      // Populate Target Screen Selector (OpenLP style)
      if (selectTargetScreen) {
        const currentVal = selectTargetScreen.value;
        selectTargetScreen.innerHTML = '<option value="">Auto-Detect TV / Projector</option>';
        info.displays.forEach(d => {
          const opt = document.createElement('option');
          opt.value = d.id;
          const role = d.isPrimary ? 'Laptop' : 'Projector/TV';
          opt.textContent = `Screen ${d.index}: ${role} (${d.bounds.width}x${d.bounds.height})`;
          if (info.selectedTargetId && (d.id === info.selectedTargetId || d.id === Number(info.selectedTargetId))) {
            opt.selected = true;
          }
          selectTargetScreen.appendChild(opt);
        });
        if (currentVal && !info.selectedTargetId) {
          selectTargetScreen.value = currentVal;
        }
      }

      const secondary = info.displays.find(d => d.id !== info.primaryId);
      if (secondary) {
        labelDisplayStatus.innerHTML = `TV: <strong style="color: #34d399;">Screen ${secondary.index} (${secondary.bounds.width}x${secondary.bounds.height})</strong>`;
      } else {
        labelDisplayStatus.innerHTML = `TV: <strong style="color: #94a3b8;">1 Screen (Win+P)</strong>`;
      }
    }

    // Check if display window is currently open
    const status = await window.zionApi.getDisplayStatus();
    updateTvStatusUI(status.isOpen);
  }

  function updateTvStatusUI(isOpen) {
    state.displayOpen = isOpen;
    if (isOpen) {
      tvStatusDot.classList.add('online');
      btnLaunchTv.classList.add('tv-online');
      btnTvLabel.textContent = 'Hide TV Output';
    } else {
      tvStatusDot.classList.remove('online');
      btnLaunchTv.classList.remove('tv-online');
      btnTvLabel.textContent = 'Show TV Output';
    }
  }

  // =========================================================================
  // 4b. NON-BLOCKING TOAST, IN-APP CONFIRM & KEYBOARD FOCUS GUARD (Win32 Safe)
  // =========================================================================
  function ensureRendererFocus() {
    if (window.zionApi && typeof window.zionApi.ensureControlFocus === 'function') {
      window.zionApi.ensureControlFocus();
    }
  }

  function focusInputSafely(el, delayMs = 30) {
    if (!el) return;
    setTimeout(() => {
      ensureRendererFocus();
      try {
        el.focus({ preventScroll: false });
        if (typeof el.setSelectionRange === 'function' && el.type !== 'number' && el.type !== 'color' && el.type !== 'range') {
          const len = (el.value || '').length;
          el.setSelectionRange(len, len);
        }
      } catch (_) {}
    }, delayMs);
  }

  function flashInvalidInput(el) {
    if (!el) return;
    el.classList.add('input-invalid-flash');
    focusInputSafely(el, 15);
    setTimeout(() => el.classList.remove('input-invalid-flash'), 1800);
  }

  function showToast(message, type = 'info') {
    const container = document.getElementById('zc-toast-container');
    if (!container) {
      console.log('[Toast]', type, message);
      return;
    }
    const icons = { success: '✓', warning: '⚠️', error: '✕', info: 'ℹ️' };
    const toast = document.createElement('div');
    toast.className = `zc-toast toast-${type}`;
    toast.innerHTML = `<span>${icons[type] || 'ℹ️'}</span><span>${escapeHtml(String(message))}</span>`;
    container.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transition = 'opacity 0.25s ease';
      setTimeout(() => toast.remove(), 260);
    }, 3400);
  }

  // Prevent any accidental native synchronous window.alert() from detaching Win32 keyboard focus
  window.alert = (msg) => showToast(String(msg || ''), 'warning');

  function askConfirm(message, title = 'Confirm Action', confirmLabel = 'Delete') {
    return new Promise((resolve) => {
      const modal = document.getElementById('modal-confirm-dialog');
      const titleEl = document.getElementById('confirm-modal-title');
      const msgEl = document.getElementById('confirm-modal-message');
      const btnOk = document.getElementById('btn-confirm-ok');
      const btnCancel = document.getElementById('btn-confirm-cancel');
      const btnClose = document.getElementById('btn-confirm-close');
      const prevFocused = document.activeElement;

      if (!modal || !btnOk || !btnCancel) {
        resolve(true);
        return;
      }

      if (titleEl) titleEl.textContent = title;
      if (msgEl) msgEl.textContent = message;
      btnOk.textContent = confirmLabel;
      modal.classList.add('open');
      setTimeout(() => btnOk.focus(), 20);

      let settled = false;
      const finish = (result) => {
        if (settled) return;
        settled = true;
        modal.classList.remove('open');
        window.removeEventListener('keydown', onKey, true);
        btnOk.onclick = null;
        btnCancel.onclick = null;
        if (btnClose) btnClose.onclick = null;
        ensureRendererFocus();
        if (prevFocused && (prevFocused.tagName === 'INPUT' || prevFocused.tagName === 'TEXTAREA')) {
          focusInputSafely(prevFocused, 20);
        }
        resolve(result);
      };

      const onKey = (e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          finish(false);
        } else if (e.key === 'Enter') {
          e.preventDefault();
          e.stopPropagation();
          finish(true);
        }
      };

      window.addEventListener('keydown', onKey, true);
      btnOk.onclick = () => finish(true);
      btnCancel.onclick = () => finish(false);
      if (btnClose) btnClose.onclick = () => finish(false);
    });
  }

  // Global OS focus guard: restore window focus when user clicks into the app without disrupting native DOM input caret/typing
  document.addEventListener('mousedown', (e) => {
    if (!document.hasFocus()) {
      ensureRendererFocus();
    }
  }, true);

  async function toggleTvOutput() {
    if (!window.zionApi) {
      showToast('Dual-screen projector management requires ZionCast Desktop.', 'warning');
      return;
    }

    if (state.displayOpen) {
      await window.zionApi.closeDisplay();
      updateTvStatusUI(false);
    } else {
      const targetScreenId = selectTargetScreen ? selectTargetScreen.value : null;
      await window.zionApi.launchDisplay(targetScreenId);
      updateTvStatusUI(true);
      setTimeout(() => broadcastDisplayState(), 250);
    }
  }

  // =========================================================================
  // 5. DIRECT HARDWARE VIDEO CAPTURE (Camo / DroidCam / OBS / HDMI Capture)
  // =========================================================================
  let activeControlCameraId = null;

  if (window.zionApi && window.zionApi.onReleaseControlCamera) {
    window.zionApi.onReleaseControlCamera(() => {
      stopAllCameraCardStreams(false);
      const isWireVf = selectedViewfinderDeviceId && String(selectedViewfinderDeviceId).startsWith('wcam-');
      const isWireLive = state.cameraDeviceId && String(state.cameraDeviceId).startsWith('wcam-');
      if (!isWireVf && previewVideoStream) previewVideoStream.srcObject = null;
      if (!isWireLive && liveVideoStream) liveVideoStream.srcObject = null;
      syncAllMonitorStabilizers();
      if (!isWireLive) activeControlCameraId = null;
      if (state.cameraEnabled && labelCameraStatus) {
        labelCameraStatus.textContent = `Camera: ${state.cameraMode.toUpperCase()} LIVE ON TV`;
      }
    });
  }

  
  // =========================================================================
  // CAMERA DEVICE & WIRELESS PHONE CAMERA ENGINE HELPERS
  // =========================================================================
  function getOrCreateVdoRoomId() {
    if (state.vdoRoomId) return state.vdoRoomId;
    let saved = '';
    try { saved = localStorage.getItem('zioncast_vdo_room_id') || ''; } catch (_) {}
    if (!saved) {
      saved = 'zc' + Math.random().toString(36).slice(2, 8);
      try { localStorage.setItem('zioncast_vdo_room_id', saved); } catch (_) {}
    }
    state.vdoRoomId = saved;
    return saved;
  }

  function loadSavedVdoCamSlots() {
    try {
      const raw = localStorage.getItem('zioncast_active_vdo_slots');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          state.activeVdoCamSlots = parsed.map(String).filter(s => ['1', '2', '3', '4'].includes(s));
        }
      }
    } catch (_) {}
  }

  function saveVdoCamSlots() {
    try {
      localStorage.setItem('zioncast_active_vdo_slots', JSON.stringify(state.activeVdoCamSlots || []));
    } catch (_) {}
  }

  function getVdoPushUrl(slot = '1') {
    const room = getOrCreateVdoRoomId();
    const s = String(slot || '1');
    const lens = state.wcamFacing || 'environment';
    if (lens === 'prompt') {
      return `https://vdo.ninja/?push=${room}_cam${s}&quality=0&codec=h264&maxframerate=30&noaudio`;
    }
    const facingParam = lens === 'user' ? 'user' : 'environment';
    return `https://vdo.ninja/?push=${room}_cam${s}&webcam&facing=${facingParam}&quality=0&codec=h264&maxframerate=30&noaudio&autostart`;
  }

  function getVdoViewUrl(slot = '1', bitrateKbps = 8000) {
    const room = getOrCreateVdoRoomId();
    const s = String(slot || '1');
    return `https://vdo.ninja/?view=${room}_cam${s}&cleanoutput&videobitrate=${bitrateKbps}&codec=h264`;
  }

  function getOfflineCamPushUrl(slot = '1') {
    const s = String(slot || '1');
    const lens = state.wcamFacing === 'user' ? 'user' : 'environment';
    const info = state.wcamServerInfo;
    const base = (info && info.offlineCamBaseUrl)
      ? info.offlineCamBaseUrl
      : `https://${(info && info.ip) ? info.ip : '127.0.0.1'}:${(info && info.httpsPort) ? info.httpsPort : 3443}/cam`;
    return `${base}?slot=${encodeURIComponent(s)}&lens=${lens}`;
  }

  function setMonitorWcamIframe(iframeEl, viewUrl) {
    if (!iframeEl) return;
    if (viewUrl) {
      if (iframeEl.dataset.loadedUrl !== viewUrl) {
        iframeEl.dataset.loadedUrl = viewUrl;
        iframeEl.src = viewUrl;
      }
      iframeEl.style.display = 'block';
    } else {
      if (iframeEl.dataset.loadedUrl) {
        iframeEl.dataset.loadedUrl = '';
        iframeEl.src = 'about:blank';
      }
      iframeEl.style.display = 'none';
    }
  }

  function getOrCreateWcamMirrorImg(videoEl, id) {
    if (!videoEl || !videoEl.parentElement) return null;
    let img = document.getElementById(id);
    if (!img) {
      img = document.createElement('img');
      img.id = id;
      img.className = 'monitor-video-stream';
      img.alt = '';
      img.style.display = 'none';
      videoEl.insertAdjacentElement('afterend', img);
    }
    return img;
  }

  function clearWcamMirrorImages(target = 'both') {
    if (target === 'live' || target === 'both') {
      const liveImg = document.getElementById('live-wcam-mirror-img');
      if (liveImg) liveImg.style.display = 'none';
    }
    if (target === 'preview' || target === 'both') {
      const prevImg = document.getElementById('preview-wcam-mirror-img');
      if (prevImg) prevImg.style.display = 'none';
    }
    if (target === 'both') {
      document.querySelectorAll('img.wcam-live-mirror-img').forEach(el => { el.style.display = 'none'; });
    }
  }

  function setMonitorVideoStream(videoEl, stream) {
    if (!videoEl) return;
    if (stream) {
      if (videoEl === liveVideoStream) clearWcamMirrorImages('live');
      if (videoEl === previewVideoStream) clearWcamMirrorImages('preview');
      videoEl.muted = true;
      videoEl.playsInline = true;
      if (videoEl.srcObject !== stream) {
        videoEl.srcObject = stream;
      }
      videoEl.style.display = 'block';
      if (videoEl.paused || videoEl.readyState < 2) {
        videoEl.play().catch(() => {});
      }
    } else {
      videoEl.srcObject = null;
      videoEl.style.display = 'none';
    }
    syncMonitorStabilizer(videoEl);
  }

  function boostControlSdp(sdpStr, kbps = 8000, minKbps = 1000, startKbps = 3000) {
    try {
      if (!sdpStr) return sdpStr;
      const lines = sdpStr.split(/\r?\n/);
      const videoPts = [];
      for (const l of lines) {
        const m = l.match(/^a=rtpmap:(\d+)\s+(H264|VP8|VP9|AV1)\//i);
        if (m) videoPts.push(m[1]);
      }
      const out = [];
      let inVideo = false;
      let hasBandwidth = false;
      let hasTias = false;
      for (let line of lines) {
        if (line.startsWith('m=video ')) {
          inVideo = true;
          hasBandwidth = false;
          hasTias = false;
          out.push(line);
          continue;
        }
        if (line.startsWith('m=')) inVideo = false;
        if (inVideo && line.startsWith('b=AS:')) {
          out.push(`b=AS:${kbps}`);
          hasBandwidth = true;
          continue;
        }
        if (inVideo && line.startsWith('b=TIAS:')) {
          out.push(`b=TIAS:${kbps * 1000}`);
          hasTias = true;
          continue;
        }
        if (inVideo && line.startsWith('a=fmtp:') && videoPts.length > 0) {
          const fm = line.match(/^a=fmtp:(\d+)\s+/);
          // Do NOT mutate profile-level-id (RFC 6184 mismatch forces Safari to drop hardware H.264 High Profile!)
          if (fm && videoPts.includes(fm[1]) && !line.includes('x-google-max-bitrate')) {
            line = `${line};x-google-min-bitrate=${minKbps};x-google-start-bitrate=${startKbps};x-google-max-bitrate=${kbps}`;
          }
        }
        out.push(line);
        if (inVideo && line.startsWith('c=IN ')) {
          if (!hasBandwidth) { out.push(`b=AS:${kbps}`); hasBandwidth = true; }
          if (!hasTias) { out.push(`b=TIAS:${kbps * 1000}`); hasTias = true; }
        }
      }
      return out.join('\r\n');
    } catch (_) {
      return sdpStr;
    }
  }

  function rankVideoCodecs(codecs) {
    if (!Array.isArray(codecs)) return [];
    const score = (c) => {
      const m = (c.mimeType || '').toLowerCase();
      const fmtp = (c.sdpFmtpLine || '').toLowerCase();
      if (m === 'video/h264') {
        if (fmtp.includes('6400') || fmtp.includes('f400')) return 1; // High Profile (1080p+/60)
        if (fmtp.includes('4d00')) return 2; // Main Profile
        if (fmtp.includes('42e0')) return 3; // Constrained Baseline 42e0
        return 6; // Baseline 4200 (720p max in Level 3.1)
      }
      if (m === 'video/vp9') return 4;
      if (m === 'video/vp8') return 5;
      if (m === 'video/av1') return 7;
      if (m === 'video/rtx') return 8;
      return 9;
    };
    return codecs.slice().sort((a, b) => score(a) - score(b));
  }

  // For 127.0.0.1 loopback relay to Display 2: use fast hardware H.264 or lightweight VP8 (NEVER CPU-heavy software VP9!)
  function rankRelayCodecs(codecs) {
    if (!Array.isArray(codecs)) return [];
    const score = (c) => {
      const m = (c.mimeType || '').toLowerCase();
      const fmtp = (c.sdpFmtpLine || '').toLowerCase();
      if (m === 'video/h264') {
        if (fmtp.includes('6400') || fmtp.includes('f400')) return 1;
        if (fmtp.includes('4d00')) return 2;
        if (fmtp.includes('42e0')) return 3;
        return 4;
      }
      if (m === 'video/vp8') return 5;
      if (m === 'video/vp9') return 7;
      if (m === 'video/av1') return 8;
      if (m === 'video/rtx') return 9;
      return 10;
    };
    return codecs.slice().sort((a, b) => score(a) - score(b));
  }

  const offlineControlWcamStreams = new Map();
  const offlineControlWcamPcs = new Map();
  const offlineControlPendingIce = new Map();
  const offlineControlWcamStats = new Map(); // slot -> '1920×1080 • 8.2M'
  const offlineControlWcamZoom = new Map(); // slot -> 1.0..5.0
  function normalizeStabilizationLevel(level) {
    if (window.ZionCameraStabilizer && typeof window.ZionCameraStabilizer.normalizeLevel === 'function') {
      return window.ZionCameraStabilizer.normalizeLevel(level);
    }
    const raw = String(level || 'off').toLowerCase().trim();
    if (raw === 'med') return 'medium';
    return ['off', 'light', 'medium', 'strong'].includes(raw) ? raw : 'off';
  }

  function getMonitorTargetZoom(videoEl) {
    const devId = videoEl === liveVideoStream ? state.cameraDeviceId : selectedViewfinderDeviceId;
    if (devId && String(devId).startsWith('wcam-offline:')) {
      const slot = String(devId).split(':')[1] || '1';
      return offlineControlWcamZoom.get(slot) || 1;
    }
    return 1;
  }

  function syncMonitorStabilizer(videoEl) {
    if (!videoEl) return;
    const z = getMonitorTargetZoom(videoEl);
    const lvl = normalizeStabilizationLevel(state.cameraStabilization);
    const active = !!(videoEl.srcObject && videoEl.style.display !== 'none');
    if (window.ZionCameraStabilizer) {
      if (active) {
        window.ZionCameraStabilizer.syncVideoTarget(videoEl, { level: lvl, zoom: z });
      } else {
        window.ZionCameraStabilizer.stopVideoTarget(videoEl);
        videoEl.style.transformOrigin = 'center center';
        videoEl.style.transform = z > 1.01 ? `scale(${z.toFixed(2)})` : 'none';
      }
    } else {
      videoEl.style.transformOrigin = 'center center';
      videoEl.style.transform = z > 1.01 ? `scale(${z.toFixed(2)})` : 'none';
    }
  }

  function syncAllMonitorStabilizers() {
    syncMonitorStabilizer(previewVideoStream);
    syncMonitorStabilizer(liveVideoStream);
  }

  function applyOfflineZoomToSlotTargets(slot, zoom) {
    const cleanSlot = String(slot || '1');
    const z = Math.max(1, Math.min(5, Number(zoom) || 1));
    offlineControlWcamZoom.set(cleanSlot, z);
    const tf = z > 1.01 ? `scale(${z.toFixed(2)})` : 'none';
    const devId = `wcam-offline:${cleanSlot}`;
    document.querySelectorAll(`video.wcam-offline-video[data-wcam-slot="${cleanSlot}"]`).forEach(v => {
      v.style.transform = tf;
      v.style.transformOrigin = 'center center';
    });
    if (selectedViewfinderDeviceId === devId && previewVideoStream) {
      syncMonitorStabilizer(previewVideoStream);
    }
    if (state.cameraEnabled && state.cameraDeviceId === devId && liveVideoStream) {
      syncMonitorStabilizer(liveVideoStream);
    }
    if (wcamRelayChan) {
      wcamRelayChan.postMessage({ type: 'relay-zoom', deviceId: devId, zoom: z });
    }
  }
  const talkbackPcs = new Map();
  const talkbackPendingIce = new Map();
  const crewMicPcs = new Map();
  const crewMicPendingIce = new Map();
  const crewIncomingAudioEls = new Map();
  let crewIncomingMuted = false;
  let talkbackStream = null;
  let startTalkbackPeerForSlot = null;
  let offlineControlSse = null;
  const offlineControlViewerId = 'ctrl-' + Math.random().toString(36).slice(2, 8);

  const wcamRelayChan = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('zioncast-wcam-relay') : null;
  const relayPcs = new Map();
  function applyRelayBitrate(pc, maxBps = 3500000) {
    if (!pc || !pc.getSenders) return;
    pc.getSenders().forEach(sender => {
      if (sender.track && sender.track.kind === 'video' && sender.getParameters && sender.setParameters) {
        try {
          const p = sender.getParameters() || {};
          if (!p.encodings || !p.encodings.length) p.encodings = [{}];
          p.encodings[0].maxBitrate = maxBps;
          p.encodings[0].maxFramerate = 30;
          p.encodings[0].scaleResolutionDownBy = 1.0;
          // Prioritize smooth zero-lag frame rate on laptop CPUs while keeping sharp HD TV output
          p.degradationPreference = 'maintain-framerate';
          sender.setParameters(p).catch(() => {
            try {
              const p2 = sender.getParameters() || {};
              if (!p2.encodings || !p2.encodings.length) p2.encodings = [{}];
              p2.encodings[0].maxBitrate = maxBps;
              p2.encodings[0].maxFramerate = 30;
              p2.encodings[0].scaleResolutionDownBy = 1.0;
              sender.setParameters(p2).catch(() => {});
            } catch (_) {}
          });
        } catch (_) {}
      }
    });
  }
  if (wcamRelayChan) {
    wcamRelayChan.onmessage = async (ev) => {
      const msg = ev && ev.data;
      if (!msg || !msg.type) return;
      if (msg.type === 'relay-request' && msg.relayId && msg.deviceId) {
        const devId = String(msg.deviceId);
        let stream = null;
        if (devId.startsWith('wcam-offline:')) {
          const slot = devId.split(':')[1] || '1';
          stream = offlineControlWcamStreams.get(slot) || null;
        } else {
          stream = cameraCardStreams.get(devId) || null;
        }
        const liveTrack = stream && stream.getVideoTracks().find(t => t.readyState === 'live');
        if (!liveTrack) {
          wcamRelayChan.postMessage({ type: 'relay-unavailable', relayId: msg.relayId, deviceId: devId });
          return;
        }
        const prev = relayPcs.get(msg.relayId);
        if (prev && prev.pc) { try { prev.pc.close(); } catch (_) {} }
        const pc = new RTCPeerConnection({ iceServers: [] });
        const entry = { pc, deviceId: devId, pendingIce: [] };
        relayPcs.set(msg.relayId, entry);
        try { liveTrack.contentHint = 'motion'; } catch (_) {}
        const tr = pc.addTransceiver(liveTrack, { direction: 'sendonly', streams: [stream] });
        try {
          if (tr && typeof tr.setCodecPreferences === 'function' && RTCRtpSender.getCapabilities) {
            const caps = RTCRtpSender.getCapabilities('video');
            if (caps && caps.codecs) tr.setCodecPreferences(rankRelayCodecs(caps.codecs));
          }
        } catch (_) {}
        pc.onconnectionstatechange = () => {
          if (pc.connectionState === 'connected') {
            applyRelayBitrate(pc, 3500000);
          } else if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
            if (relayPcs.get(msg.relayId) === entry) {
              try { pc.close(); } catch (_) {}
              relayPcs.delete(msg.relayId);
            }
          }
        };
        pc.onicecandidate = (iceEv) => {
          if (iceEv.candidate) {
            wcamRelayChan.postMessage({
              type: 'relay-ice',
              relayId: msg.relayId,
              candidate: iceEv.candidate.toJSON ? iceEv.candidate.toJSON() : { candidate: iceEv.candidate.candidate, sdpMid: iceEv.candidate.sdpMid, sdpMLineIndex: iceEv.candidate.sdpMLineIndex }
            });
          }
        };
        try {
          const offer = await pc.createOffer();
          const boosted = new RTCSessionDescription({ type: offer.type, sdp: boostControlSdp(offer.sdp, 3500, 600, 2000) });
          await pc.setLocalDescription(boosted);
          applyRelayBitrate(pc, 3500000);
          const curZoom = devId.startsWith('wcam-offline:') ? (offlineControlWcamZoom.get(devId.split(':')[1] || '1') || 1) : 1;
          wcamRelayChan.postMessage({
            type: 'relay-offer',
            relayId: msg.relayId,
            deviceId: devId,
            zoom: curZoom,
            sdp: { type: pc.localDescription.type, sdp: pc.localDescription.sdp }
          });
        } catch (_) {
          wcamRelayChan.postMessage({ type: 'relay-unavailable', relayId: msg.relayId, deviceId: devId });
        }
      } else if (msg.type === 'relay-answer' && msg.relayId && msg.sdp) {
        const entry = relayPcs.get(msg.relayId);
        if (entry && entry.pc) {
          entry.pc.setRemoteDescription(new RTCSessionDescription(msg.sdp)).then(() => {
            const q = entry.pendingIce.slice();
            entry.pendingIce = [];
            q.forEach(c => entry.pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => {}));
          }).catch(() => {});
        }
      } else if (msg.type === 'relay-ice' && msg.relayId && msg.candidate) {
        const entry = relayPcs.get(msg.relayId);
        if (entry && entry.pc) {
          if (entry.pc.remoteDescription && entry.pc.remoteDescription.type) {
            entry.pc.addIceCandidate(new RTCIceCandidate(msg.candidate)).catch(() => {});
          } else {
            entry.pendingIce.push(msg.candidate);
          }
        }
      } else if (msg.type === 'relay-close' && msg.relayId) {
        const entry = relayPcs.get(msg.relayId);
        if (entry && entry.pc) { try { entry.pc.close(); } catch (_) {} }
        relayPcs.delete(msg.relayId);
      } else if (msg.type === 'wcam-live-preview-clear') {
        clearWcamMirrorImages('both');
      } else if (msg.type === 'wcam-live-preview-frame' && msg.dataUrl && msg.deviceId) {
        const devId = String(msg.deviceId);
        const isLiveMatch = !!(
          state.cameraEnabled &&
          state.cameraMode &&
          state.cameraMode !== 'none' &&
          String(state.cameraDeviceId || '') === devId
        );
        if (!isLiveMatch) {
          clearWcamMirrorImages('both');
          return;
        }
        const slot = devId.startsWith('wcam-offline:') ? (devId.split(':')[1] || '1') : '';
        const z = slot ? (offlineControlWcamZoom.get(slot) || 1) : 1;
        const tf = z > 1.01 ? `scale(${z.toFixed(2)})` : 'none';
        const liveImg = getOrCreateWcamMirrorImg(liveVideoStream, 'live-wcam-mirror-img');
        if (liveImg) {
          liveImg.src = msg.dataUrl;
          liveImg.style.transformOrigin = 'center center';
          liveImg.style.transform = tf;
          liveImg.style.display = 'block';
        }
        if (liveVideoStream && liveVideoStream.style.display !== 'none') {
          liveVideoStream.style.display = 'none';
        }
        const shouldMirrorPreview = !selectedViewfinderDeviceId || String(selectedViewfinderDeviceId) === devId;
        if (shouldMirrorPreview) {
          const prevImg = getOrCreateWcamMirrorImg(previewVideoStream, 'preview-wcam-mirror-img');
          if (prevImg) {
            prevImg.src = msg.dataUrl;
            prevImg.style.transformOrigin = 'center center';
            prevImg.style.transform = tf;
            prevImg.style.display = 'block';
          }
          if (previewVideoStream && previewVideoStream.style.display !== 'none') {
            previewVideoStream.style.display = 'none';
          }
        }
        if (state.cameraDisplaySectionOpen && slot) {
          const cardVid = document.querySelector(`.camera-card[data-device-id="wcam-offline:${slot}"] video.wcam-offline-video`);
          if (cardVid && cardVid.parentElement) {
            let cardImg = cardVid.parentElement.querySelector('img.wcam-live-mirror-img');
            if (!cardImg) {
              cardImg = document.createElement('img');
              cardImg.className = 'wcam-live-mirror-img';
              cardImg.alt = '';
              cardImg.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:cover;pointer-events:none;z-index:2;';
              cardVid.insertAdjacentElement('afterend', cardImg);
            }
            cardImg.src = msg.dataUrl;
            cardImg.style.transformOrigin = 'center center';
            cardImg.style.transform = tf;
            cardImg.style.display = 'block';
          }
        }
      }
    };
  }

  function getLocalHttpBase() {
    const port = (state.wcamServerInfo && state.wcamServerInfo.port) ? state.wcamServerInfo.port : 3000;
    return `http://127.0.0.1:${port}`;
  }

  async function sendControlCamSignal(payload) {
    try {
      await fetch(`${getLocalHttpBase()}/api/cam-signal`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
    } catch (_) {}
  }

  function attachOfflineStreamToActiveTargets(slot, stream) {
    const devId = `wcam-offline:${slot}`;
    document.querySelectorAll(`video.wcam-offline-video[data-wcam-slot="${slot}"]`).forEach(v => {
      v.muted = true;
      v.playsInline = true;
      if (v.srcObject !== stream) {
        v.srcObject = stream;
      }
      if (v.paused || v.readyState < 2) {
        v.play().catch(() => {});
      }
    });
    const newTrack = stream && stream.getVideoTracks().find(t => t.readyState === 'live');
    if (newTrack) {
      let swappedHealthyRelay = false;
      relayPcs.forEach((entry, rid) => {
        if (entry.deviceId === devId && entry.pc) {
          const st = entry.pc.connectionState || entry.pc.iceConnectionState || '';
          if (st === 'closed' || st === 'failed' || st === 'disconnected') {
            try { entry.pc.close(); } catch (_) {}
            relayPcs.delete(rid);
            return;
          }
          entry.pc.getSenders().forEach(s => {
            if (!s.track || s.track.kind === 'video') {
              s.replaceTrack(newTrack).catch(() => {});
              swappedHealthyRelay = true;
            }
          });
        }
      });
      if (!swappedHealthyRelay && wcamRelayChan && state.cameraEnabled && state.cameraDeviceId === devId) {
        wcamRelayChan.postMessage({ type: 'relay-renegotiate', deviceId: devId });
      }
    }
    if (selectedViewfinderDeviceId === devId && state.cameraDisplaySectionOpen) {
      setMonitorWcamIframe(previewWcamIframe, '');
      setMonitorVideoStream(previewVideoStream, stream);
    }
    if (state.cameraEnabled && state.cameraDeviceId === devId) {
      setMonitorWcamIframe(liveWcamIframe, '');
      setMonitorVideoStream(liveVideoStream, stream);
      setMonitorWcamIframe(previewWcamIframe, '');
      setMonitorVideoStream(previewVideoStream, stream);
    }
  }

  function getLiveOfflineWcamSlotOnTv() {
    if (state.displayOpen && state.cameraEnabled && state.cameraMode && state.cameraMode !== 'none' &&
        state.cameraDeviceId && String(state.cameraDeviceId).startsWith('wcam-offline:')) {
      return String(state.cameraDeviceId).split(':')[1] || '';
    }
    return '';
  }

  function closeControlOfflineWcamPeer(slot) {
    const cleanSlot = String(slot || '1');
    const oldPc = offlineControlWcamPcs.get(cleanSlot);
    if (oldPc) {
      try { oldPc.close(); } catch (_) {}
      offlineControlWcamPcs.delete(cleanSlot);
      sendControlCamSignal({
        type: 'viewer-bye',
        targetRole: 'publisher',
        slot: cleanSlot,
        viewerId: offlineControlViewerId
      });
    }
    offlineControlPendingIce.delete(cleanSlot);
    offlineControlWcamStreams.delete(cleanSlot);
  }

  function syncControlWcamPeersForLiveState() {
    const liveSlot = getLiveOfflineWcamSlotOnTv();
    if (!liveSlot) clearWcamMirrorImages('both');
    const recNeedsAudio = !!(window.__zcTvRecordingActive && window.__zcTvRecordingNeedsCamAudio);
    const cams = Array.isArray(state.offlineWirelessCams) ? state.offlineWirelessCams : [];
    for (const c of cams) {
      const s = String(c.slot);
      const curPc = offlineControlWcamPcs.get(s);
      if (liveSlot && s === liveSlot) {
        // Option A: This phone is sending video DIRECTLY to Display 2 (TV).
        // Never keep a duplicate video peer on Control Desk so the phone only encodes 1 video stream!
        if (recNeedsAudio) {
          if (!curPc || !curPc.__audioOnly || curPc.connectionState === 'failed' || curPc.connectionState === 'closed') {
            startControlOfflineWcamPeer(s, true, true);
          }
        } else if (curPc) {
          closeControlOfflineWcamPeer(s);
        }
      } else {
        // Off-air phone: keep low-res Desk preview peer open
        if (!curPc || curPc.__audioOnly || curPc.connectionState === 'failed' || curPc.connectionState === 'closed') {
          startControlOfflineWcamPeer(s, true, false);
        }
      }
    }
  }

  async function startControlOfflineWcamPeer(slot, forceRestart = false, audioOnly = false) {
    const cleanSlot = String(slot || '1');
    const liveSlot = getLiveOfflineWcamSlotOnTv();
    // If this slot is currently LIVE directly on TV, never open a duplicate video peer on Desk
    if (!audioOnly && liveSlot && cleanSlot === liveSlot) {
      if (window.__zcTvRecordingActive) {
        return startControlOfflineWcamPeer(cleanSlot, forceRestart, true);
      }
      closeControlOfflineWcamPeer(cleanSlot);
      return null;
    }
    const existingPc = offlineControlWcamPcs.get(cleanSlot);
    const existingStream = offlineControlWcamStreams.get(cleanSlot);
    const hasLiveTrack = audioOnly
      ? !!(existingStream && existingStream.getAudioTracks().some(t => t.readyState === 'live'))
      : !!(existingStream && existingStream.getVideoTracks().some(t => t.readyState === 'live'));
    const existingState = existingPc ? (existingPc.connectionState || existingPc.iceConnectionState || '') : '';
    if (!forceRestart && existingPc && !!existingPc.__audioOnly === !!audioOnly && existingState !== 'failed' && existingState !== 'closed' && existingState !== 'disconnected') {
      if (!audioOnly && hasLiveTrack) {
        attachOfflineStreamToActiveTargets(cleanSlot, existingStream);
      }
      return existingStream || null;
    }
    if (existingPc) {
      try { existingPc.close(); } catch (_) {}
      offlineControlWcamPcs.delete(cleanSlot);
    }
    offlineControlWcamStreams.delete(cleanSlot);
    offlineControlPendingIce.set(cleanSlot, []);

    const pc = new RTCPeerConnection({ iceServers: [] });
    pc.__audioOnly = !!audioOnly;
    offlineControlWcamPcs.set(cleanSlot, pc);
    try {
      if (!audioOnly) {
        const tr = pc.addTransceiver('video', { direction: 'recvonly' });
        if (tr && typeof tr.setCodecPreferences === 'function' && RTCRtpReceiver.getCapabilities) {
          const caps = RTCRtpReceiver.getCapabilities('video');
          if (caps && caps.codecs) {
            tr.setCodecPreferences(rankVideoCodecs(caps.codecs));
          }
        }
      }
      // Receive phone camera microphone audio (kept muted on TV speakers; routed cleanly to Live TV Service Recorder!)
      pc.addTransceiver('audio', { direction: 'recvonly' });
    } catch (_) {}

    let offerWatchdogTimer = null;
    pc.ontrack = (ev) => {
      if (offlineControlWcamPcs.get(cleanSlot) !== pc) return;
      if (offerWatchdogTimer) { clearTimeout(offerWatchdogTimer); offerWatchdogTimer = null; }
      try {
        if (ev.receiver) {
          if ('playoutDelayHint' in ev.receiver) ev.receiver.playoutDelayHint = 0.05;
          if ('jitterBufferTarget' in ev.receiver) ev.receiver.jitterBufferTarget = 50;
        }
      } catch (_) {}
      let stream = offlineControlWcamStreams.get(cleanSlot);
      if (!stream) stream = new MediaStream();
      if (ev.track) {
        // Replace any stale track of the same kind and merge video + audio (which arrive with separate msids
        // to avoid WebRTC A/V-sync jitter buffer drift) into one slot MediaStream for Desk & Recorder.
        stream.getTracks().forEach(t => {
          if (t.kind === ev.track.kind && t.id !== ev.track.id) {
            try { stream.removeTrack(t); } catch (_) {}
          }
        });
        if (!stream.getTracks().some(t => t.id === ev.track.id)) {
          stream.addTrack(ev.track);
        }
      }
      offlineControlWcamStreams.set(cleanSlot, stream);
      if (ev.track && ev.track.kind === 'video') {
        attachOfflineStreamToActiveTargets(cleanSlot, stream);
        ev.track.onunmute = () => attachOfflineStreamToActiveTargets(cleanSlot, stream);
        ev.track.onended = () => {
          if (offlineControlWcamPcs.get(cleanSlot) === pc && (state.offlineWirelessCams || []).some(c => String(c.slot) === cleanSlot)) {
            setTimeout(() => {
              if (offlineControlWcamPcs.get(cleanSlot) === pc) {
                startControlOfflineWcamPeer(cleanSlot, true);
              }
            }, 1000);
          }
        };
      }
    };

    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        sendControlCamSignal({
          type: 'ice',
          targetRole: 'publisher',
          slot: cleanSlot,
          viewerId: offlineControlViewerId,
          candidate: ev.candidate
        });
      }
    };

    let disconnectRecoverTimer = null;
    const handlePeerHealthChange = () => {
      if (offlineControlWcamPcs.get(cleanSlot) !== pc) return;
      const st = pc.iceConnectionState || pc.connectionState;
      if (st === 'connected' || st === 'completed') {
        if (disconnectRecoverTimer) { clearTimeout(disconnectRecoverTimer); disconnectRecoverTimer = null; }
      } else if (st === 'failed') {
        if (disconnectRecoverTimer) { clearTimeout(disconnectRecoverTimer); disconnectRecoverTimer = null; }
        setTimeout(() => {
          if (offlineControlWcamPcs.get(cleanSlot) === pc && (state.offlineWirelessCams || []).some(c => String(c.slot) === cleanSlot)) {
            startControlOfflineWcamPeer(cleanSlot, true);
          }
        }, 1200);
      } else if (st === 'disconnected') {
        if (disconnectRecoverTimer) clearTimeout(disconnectRecoverTimer);
        disconnectRecoverTimer = setTimeout(() => {
          disconnectRecoverTimer = null;
          if (offlineControlWcamPcs.get(cleanSlot) === pc &&
              (pc.iceConnectionState === 'disconnected' || pc.iceConnectionState === 'failed') &&
              (state.offlineWirelessCams || []).some(c => String(c.slot) === cleanSlot)) {
            startControlOfflineWcamPeer(cleanSlot, true);
          }
        }, 4000);
      }
    };
    pc.oniceconnectionstatechange = handlePeerHealthChange;
    pc.onconnectionstatechange = handlePeerHealthChange;

    try {
      const offer = await pc.createOffer({ offerToReceiveVideo: !audioOnly, offerToReceiveAudio: true });
      const finalOffer = audioOnly
        ? offer
        : new RTCSessionDescription({ type: offer.type, sdp: boostControlSdp(offer.sdp, 2600, 300, 1200) });
      await pc.setLocalDescription(finalOffer);
      await sendControlCamSignal({
        type: 'offer',
        targetRole: 'publisher',
        slot: cleanSlot,
        viewerId: offlineControlViewerId,
        audioOnly: !!audioOnly,
        sdp: pc.localDescription
      });
      // Offer/track watchdog: if phone didn't answer or deliver video within 6s, auto-retry cleanly
      offerWatchdogTimer = setTimeout(() => {
        offerWatchdogTimer = null;
        if (offlineControlWcamPcs.get(cleanSlot) !== pc) return;
        const curStream = offlineControlWcamStreams.get(cleanSlot);
        const hasLive = !!(curStream && curStream.getVideoTracks().some(t => t.readyState === 'live'));
        const stillListed = (state.offlineWirelessCams || []).some(c => String(c.slot) === cleanSlot);
        if (!hasLive && stillListed) {
          startControlOfflineWcamPeer(cleanSlot, true);
        }
      }, 6000);
    } catch (err) {
      console.warn('[Control WCam Offer Error]', err);
    }
    return offlineControlWcamStreams.get(cleanSlot) || null;
  }

  // =========================================================================
  // 5b. DEDICATED STAGE SPEAKER MIC PHONE (/mic) — AUDIO-ONLY WEBRTC RECEIVER
  // =========================================================================
  let stageMicPc = null;
  const stageMicRemoteAudio = { track: null, stream: null, sink: null };
  let stageMicPendingIce = [];
  let stageMicPhoneConnected = false;
  let stageMicPhoneStatus = 'checking';
  let stageMicActivePubId = '';
  let stageMicHealthTimer = null;
  let stageMicReconnectTimer = null;
  let stageMicReconnectAttempt = 0;
  let stageMicWasInterrupted = false;
  let stageMicRestoreNoticeTimer = null;
  let stageMicCurrentHealth = 'checking';

  function logStageMicDiagnostic(event, details = {}) {
    const track = stageMicRemoteAudio.track;
    const counters = stageMicPc && stageMicPc.__stageMicCounters;
    console.info('[Stage Mic Diagnostic]', JSON.stringify({
      at: new Date().toISOString(),
      event,
      recordingActive: !!window.__zcTvRecordingActive,
      phoneConnected: stageMicPhoneConnected,
      phoneStatus: stageMicPhoneStatus,
      peerState: stageMicPc ? (stageMicPc.iceConnectionState || stageMicPc.connectionState) : 'unavailable',
      trackState: track ? track.readyState : 'unavailable',
      trackMuted: track ? !!track.muted : null,
      receivedPackets: counters ? counters.packets : null,
      receivedBytes: counters ? counters.bytes : null,
      receivedSamples: counters ? counters.samples : null,
      decodedSampleCounterAvailable: counters ? !!counters.samplesAvailable : null,
      ...details
    }));
  }

  function updateStageMicStatusUI() {
    const lbl = document.getElementById('tv-rec-stage-mic-status');
    const isLive = stageMicPhoneConnected;
    if (lbl) {
      if (isLive) {
        lbl.textContent = stageMicPhoneStatus === 'permission-unavailable'
          ? '⚠ Phone connected — microphone permission unavailable'
          : '● Stage Mic Phone connected';
        lbl.style.color = stageMicPhoneStatus === 'permission-unavailable' ? '#fca5a5' : '#38bdf8';
      } else {
        lbl.textContent = '○ Stage Mic Phone: Not Connected';
        lbl.style.color = '#94a3b8';
      }
    }
  }

  function updateStageMicHealthUI(status) {
    const previousStatus = stageMicCurrentHealth;
    stageMicCurrentHealth = status;
    const health = document.getElementById('tv-rec-audio-health');
    const warning = document.getElementById('tv-rec-audio-warning');
    const headerAlert = document.getElementById('tv-rec-audio-alert');
    const recording = !!window.__zcTvRecordingActive;
    const labels = {
      'phone-disconnected': 'Phone disconnected — audio is not reaching ZionCast',
      'permission-unavailable': 'Microphone permission is unavailable on the phone',
      'track-unavailable': 'Phone connected, but microphone audio track is unavailable',
      muted: 'Microphone is muted on the phone',
      'audio-context-suspended': 'Phone microphone audio processing is suspended',
      'mixer-unavailable': 'Incoming audio samples are not attached to the recording mixer',
      reconnecting: 'Microphone connection interrupted — reconnecting',
      interrupted: 'No microphone audio samples are arriving',
      checking: 'Phone connected — checking for microphone audio',
      receiving: 'Microphone audio samples are arriving'
    };
    const bad = status === 'phone-disconnected' || status === 'permission-unavailable' || status === 'track-unavailable' ||
      status === 'audio-context-suspended' || status === 'muted' ||
      status === 'mixer-unavailable' || status === 'reconnecting' || status === 'interrupted';

    if (recording && status !== previousStatus && (bad || status === 'receiving')) {
      logStageMicDiagnostic(
        status === 'receiving'
          ? (stageMicWasInterrupted ? 'audio-restored' : 'audio-stream-validated')
          : (status === 'interrupted' ? 'incoming-audio-samples-stalled' : 'audio-health-change'),
        { from: previousStatus, to: status }
      );
    }

    if (headerAlert) {
      headerAlert.style.display = recording && bad ? 'inline' : 'none';
      headerAlert.textContent = status === 'phone-disconnected'
        ? '⚠ MIC PHONE OFFLINE'
        : (status === 'audio-context-suspended'
          ? '⚠ PHONE AUDIO SUSPENDED'
          : (status === 'mixer-unavailable' ? '⚠ AUDIO MIXER DETACHED' : '⚠ AUDIO LOST'));
    }

    if (health) {
      health.textContent = `Audio health: ${labels[status] || labels.checking}`;
      health.style.color = bad ? '#fca5a5' : (status === 'receiving' ? '#34d399' : '#fbbf24');
    }

    if (warning) {
      if (status === 'receiving') {
        if (stageMicWasInterrupted && recording) {
          warning.textContent = 'MICROPHONE AUDIO RESTORED — RECORDING CONTINUES.';
          warning.style.display = 'block';
          if (previousStatus !== 'receiving') showToast('🎙️ Microphone audio restored — recording continues.');
          if (stageMicRestoreNoticeTimer) clearTimeout(stageMicRestoreNoticeTimer);
          stageMicRestoreNoticeTimer = setTimeout(() => {
            warning.style.display = 'none';
            stageMicRestoreNoticeTimer = null;
          }, 8000);
        } else {
          warning.style.display = 'none';
        }
        stageMicWasInterrupted = false;
      } else if (bad) {
        stageMicWasInterrupted = true;
        if (recording && previousStatus !== status) {
          showToast('⚠️ Microphone audio has been interrupted. Video recording continues.');
        }
        if (stageMicRestoreNoticeTimer) {
          clearTimeout(stageMicRestoreNoticeTimer);
          stageMicRestoreNoticeTimer = null;
        }
        warning.textContent = recording
          ? status === 'muted'
            ? 'WARNING: MICROPHONE PHONE IS MUTED — VIDEO RECORDING IS STILL ACTIVE.'
            : status === 'audio-context-suspended'
              ? 'WARNING: PHONE AUDIO PROCESSING IS SUSPENDED — VIDEO RECORDING IS STILL ACTIVE.'
              : status === 'mixer-unavailable'
                ? 'WARNING: INCOMING MIC AUDIO IS NOT ATTACHED TO THE RECORDING MIXER — VIDEO RECORDING IS STILL ACTIVE.'
              : 'WARNING: MICROPHONE AUDIO LOST — VIDEO RECORDING IS STILL ACTIVE.'
          : `WARNING: ${labels[status].toUpperCase()}.`;
        warning.style.display = 'block';
      } else if (status !== 'receiving') {
        warning.style.display = 'none';
      }
    }
  }

  function stopStageMicReceiver() {
    if (stageMicHealthTimer) { clearTimeout(stageMicHealthTimer); stageMicHealthTimer = null; }
    if (stageMicReconnectTimer) { clearTimeout(stageMicReconnectTimer); stageMicReconnectTimer = null; }
    if (stageMicPc) {
      try { stageMicPc.close(); } catch (_) {}
      stageMicPc = null;
    }
    stageMicPendingIce = [];
    const health = window.ZionCastRecordingHealth;
    if (health && health.syncRemoteAudioTrack) health.syncRemoteAudioTrack(stageMicRemoteAudio, null);
    updateStageMicStatusUI();
    updateStageMicHealthUI(stageMicPhoneConnected
      ? (stageMicPhoneStatus === 'permission-unavailable' ? 'permission-unavailable' : 'track-unavailable')
      : 'phone-disconnected');
  }

  function scheduleStageMicRecovery(pc, immediate = false) {
    if (stageMicPc !== pc || !stageMicPhoneConnected || stageMicReconnectTimer) return;
    const delay = immediate ? 0 : Math.min(15000, 1000 * (2 ** Math.min(stageMicReconnectAttempt, 4)));
    stageMicReconnectTimer = setTimeout(() => {
      stageMicReconnectTimer = null;
      if (stageMicPc !== pc || !stageMicPhoneConnected) return;
      stageMicReconnectAttempt += 1;
      logStageMicDiagnostic('receiver-reconnect-attempt', { attempt: stageMicReconnectAttempt });
      startStageMicReceiver(true);
    }, delay);
  }

  function monitorStageMic(pc) {
    if (stageMicPc !== pc || pc.__stageMicMonitorStarted) return;
    pc.__stageMicMonitorStarted = true;
    const poll = async () => {
      if (stageMicPc !== pc) return;
      const now = Date.now();
      const track = stageMicRemoteAudio.stream &&
        stageMicRemoteAudio.stream.getAudioTracks().find(t => t.readyState === 'live');
      let health;
      try {
        const stats = await pc.getStats();
        let audioStats = null;
        stats.forEach(report => {
          if (report.type === 'inbound-rtp' && (report.kind === 'audio' || report.mediaType === 'audio')) {
            audioStats = report;
          }
        });
        if (audioStats) {
          const sampleCountAvailable = Number.isFinite(audioStats.totalSamplesReceived);
          const current = {
            bytes: Number(audioStats.bytesReceived) || 0,
            packets: Number(audioStats.packetsReceived) || 0,
            samples: sampleCountAvailable ? Number(audioStats.totalSamplesReceived) : 0,
            samplesAvailable: sampleCountAvailable
          };
          const previous = pc.__stageMicCounters;
          const healthHelper = window.ZionCastRecordingHealth;
          const progressed = healthHelper && healthHelper.audioCountersProgressed
            ? healthHelper.audioCountersProgressed(previous, current)
            : (previous
              ? current.bytes > previous.bytes || current.packets > previous.packets || current.samples > previous.samples
              : current.bytes > 0 || current.packets > 0 || current.samples > 0);
          if (progressed) pc.__stageMicLastSampleAt = now;
          pc.__stageMicCounters = current;
        }
      } catch (err) {
        console.warn('[Stage Mic Health Check]', err && err.message ? err.message : err);
      }
      if (stageMicPc !== pc) return;

      const peerState = pc.iceConnectionState || pc.connectionState || 'new';
      if (track && track.muted) pc.__stageMicMutedSince = pc.__stageMicMutedSince || now;
      else pc.__stageMicMutedSince = 0;
      const helper = window.ZionCastRecordingHealth;
      health = helper ? helper.classifyStageMicHealth({
        phoneConnected: stageMicPhoneConnected,
        phoneStatus: stageMicPhoneStatus,
        peerState,
        track,
        trackStartedAt: pc.__stageMicTrackStartedAt || now,
        lastSampleAt: pc.__stageMicLastSampleAt || 0,
        now,
        timeoutMs: 30000
      }) : 'checking';
      if (helper && helper.resolveRecordingAudioHealth) {
        health = helper.resolveRecordingAudioHealth(
          health,
          !!window.__zcTvRecordingActive && !!window.__zcStageMicAudioRequired,
          !!window.__zcStageMicAudioAttached,
          window.__zcRecAudioCtxHealthy !== false
        );
      }
      updateStageMicHealthUI(health);

      const mutedTooLong = !!(pc.__stageMicMutedSince && now - pc.__stageMicMutedSince >= 8000);
      const sampleReference = pc.__stageMicLastSampleAt || pc.__stageMicTrackStartedAt || 0;
      const samplesStalledTooLong = !!(sampleReference && now - sampleReference >= 30000);
      const trackMissingTooLong = !track && pc.__stageMicTrackStartedAt && now - pc.__stageMicTrackStartedAt >= 10000;
      const shouldRecover = health === 'reconnecting' ||
          (health === 'interrupted' && stageMicPhoneStatus !== 'muted' && (mutedTooLong || samplesStalledTooLong)) ||
          (health === 'track-unavailable' && trackMissingTooLong);
      if (shouldRecover) {
        if (stageMicReconnectAttempt > 0 && pc.__stageMicFailureLoggedForAttempt !== stageMicReconnectAttempt) {
          pc.__stageMicFailureLoggedForAttempt = stageMicReconnectAttempt;
          logStageMicDiagnostic('audio-restoration-failed', {
            attempt: stageMicReconnectAttempt,
            health
          });
        }
        scheduleStageMicRecovery(pc, false);
      } else if (health === 'receiving') {
        stageMicReconnectAttempt = 0;
      }
      stageMicHealthTimer = setTimeout(poll, 2000);
    };
    poll();
  }

  async function startStageMicReceiver(forceRecovery = false, incomingPubId = '') {
    if (stageMicReconnectTimer) { clearTimeout(stageMicReconnectTimer); stageMicReconnectTimer = null; }
    const nextPubId = incomingPubId || stageMicActivePubId || '';
    const currentTrack = stageMicRemoteAudio.stream &&
      stageMicRemoteAudio.stream.getAudioTracks().find(t => t.readyState === 'live' && !t.muted);
    if (stageMicPc) {
      const peerState = stageMicPc.iceConnectionState || stageMicPc.connectionState;
      const peerAgeMs = Date.now() - (stageMicPc.__stageMicCreatedAt || 0);
      const helper = window.ZionCastRecordingHealth;
      const shouldReplace = helper && typeof helper.shouldReplaceStageMicPeer === 'function'
        ? helper.shouldReplaceStageMicPeer({
            hasExistingPeer: true,
            forceRecovery,
            currentPubId: stageMicPc.__stageMicPubId || '',
            nextPubId,
            peerState,
            hasLiveUnmutedTrack: !!currentTrack,
            lastSampleAt: stageMicPc.__stageMicLastSampleAt || 0,
            now: Date.now(),
            sampleTimeoutMs: 30000,
            peerAgeMs,
            offerPending: !!stageMicPc.__stageMicOfferPending
          })
        : true;
      if (!shouldReplace) return;
      if (nextPubId && stageMicPc.__stageMicPubId && nextPubId !== stageMicPc.__stageMicPubId) {
        logStageMicDiagnostic('phone-publisher-replaced');
      }
    }
    stopStageMicReceiver();
    const pc = new RTCPeerConnection({ iceServers: [] });
    stageMicPc = pc;
    pc.__stageMicPubId = nextPubId;
    pc.__stageMicCreatedAt = Date.now();
    pc.__stageMicTrackStartedAt = Date.now();
    stageMicPendingIce = [];
    try { pc.addTransceiver('audio', { direction: 'recvonly' }); } catch (_) {}

    pc.ontrack = (ev) => {
      if (stageMicPc !== pc) return;
      if (!ev.track || ev.track.kind !== 'audio') return;
      const health = window.ZionCastRecordingHealth;
      if (!health || typeof health.syncRemoteAudioTrack !== 'function') {
        console.error('[Stage Mic] Audio track handler is unavailable.');
        return;
      }
      const previousTrack = stageMicRemoteAudio.track;
      let result;
      try {
        result = health.syncRemoteAudioTrack(
          stageMicRemoteAudio,
          ev.track,
          track => new MediaStream([track]),
          stream => {
            const el = document.createElement('audio');
            el.autoplay = true;
            el.playsInline = true;
            el.muted = true;
            el.srcObject = stream;
            el.style.display = 'none';
            document.body.appendChild(el);
            return el;
          }
        );
      } catch (err) {
        logStageMicDiagnostic('remote-audio-track-attach-failed', {
          errorName: err && err.name ? err.name : 'Error'
        });
        updateStageMicHealthUI('track-unavailable');
        scheduleStageMicRecovery(pc, true);
        return;
      }
      if (!result.changed) {
        logStageMicDiagnostic('duplicate-remote-audio-track-ignored');
        return;
      }
      pc.__stageMicTrackStartedAt = Date.now();
      pc.__stageMicLastSampleAt = 0;
      pc.__stageMicCounters = null;
      logStageMicDiagnostic(result.action === 'replaced' ? 'remote-audio-track-replaced' : 'remote-audio-track-received', {
        previousTrackState: previousTrack ? previousTrack.readyState : 'unavailable'
      });
      if (stageMicCurrentHealth !== 'checking') updateStageMicHealthUI('checking');
      stageMicRemoteAudio.track.onmute = () => {
        if (stageMicPc !== pc) return;
        updateStageMicHealthUI(stageMicPhoneStatus === 'muted' ? 'muted' : 'interrupted');
      };
      stageMicRemoteAudio.track.onunmute = () => {
        if (stageMicPc === pc) updateStageMicHealthUI('checking');
      };
      stageMicRemoteAudio.track.onended = () => {
        if (stageMicPc !== pc) return;
        updateStageMicHealthUI('track-unavailable');
        scheduleStageMicRecovery(pc, true);
      };
      // Keep a muted audio sink attached so Chromium continuously decodes the live Opus track for the recorder!
      if (stageMicRemoteAudio.sink) stageMicRemoteAudio.sink.play().catch(() => {});
      updateStageMicStatusUI();
      // Auto-select Dedicated Stage Mic in the recorder dropdown if not currently recording
      const selAudio = document.getElementById('tv-rec-audio-source');
      if (selAudio && !window.__zcTvRecordingActive && Array.from(selAudio.options).some(o => o.value === 'stage-mic')) {
        selAudio.value = 'stage-mic';
      }
      showToast('🎙️ Dedicated Stage Mic Phone Connected! Camera operator voices will stay out of the recording.');
      monitorStageMic(pc);
    };

    pc.onicecandidate = (ev) => {
      if (ev.candidate && stageMicPc === pc) {
        sendControlCamSignal({
          type: 'stage-mic-ice',
          targetRole: 'stage-mic',
          viewerId: offlineControlViewerId,
          candidate: ev.candidate
        });
      }
    };

    pc.onconnectionstatechange = () => {
      if (stageMicPc !== pc) return;
      const connectionState = pc.iceConnectionState || pc.connectionState;
      if (connectionState === 'connected' || connectionState === 'completed') {
        logStageMicDiagnostic('peer-connected');
      } else if (connectionState === 'disconnected' || connectionState === 'failed') {
        logStageMicDiagnostic(connectionState === 'failed' ? 'peer-failed' : 'peer-disconnected');
      }
      if (connectionState === 'connected' || connectionState === 'completed') {
        if (stageMicReconnectTimer) { clearTimeout(stageMicReconnectTimer); stageMicReconnectTimer = null; }
      } else if (connectionState === 'failed' || connectionState === 'disconnected') {
        updateStageMicHealthUI('reconnecting');
        scheduleStageMicRecovery(pc, connectionState === 'failed');
      }
    };
    monitorStageMic(pc);

    pc.__stageMicOfferPending = true;
    try {
      const offer = await pc.createOffer({ offerToReceiveAudio: true });
      if (stageMicPc !== pc) return;
      await pc.setLocalDescription(offer);
      if (stageMicPc !== pc) return;
      await sendControlCamSignal({
        type: 'stage-mic-offer',
        targetRole: 'stage-mic',
        viewerId: offlineControlViewerId,
        sdp: pc.localDescription
      });
    } catch (err) {
      logStageMicDiagnostic('receiver-offer-failed', {
        errorName: err && err.name ? err.name : 'Error'
      });
      console.warn('[StageMic Offer Error]', err);
      scheduleStageMicRecovery(pc, false);
    } finally {
      pc.__stageMicOfferPending = false;
    }
  }

  function updateCrewIncomingBarUI() {
    const bar = document.getElementById('crew-incoming-bar');
    const lbl = document.getElementById('crew-incoming-label');
    if (!bar) return;
    const activeSlots = Array.from(crewIncomingAudioEls.keys());
    if (activeSlots.length > 0) {
      bar.style.display = 'flex';
      if (lbl) {
        lbl.textContent = activeSlots.map(s => `Cam ${s}`).join(', ') + ' Talking to Desk...';
      }
    } else {
      bar.style.display = 'none';
    }
  }

  function stopCrewMicReceiverForSlot(slot) {
    const cleanSlot = String(slot || '1');
    const pc = crewMicPcs.get(cleanSlot);
    if (pc) { try { pc.close(); } catch (_) {} crewMicPcs.delete(cleanSlot); }
    crewMicPendingIce.delete(cleanSlot);
    const audioEl = crewIncomingAudioEls.get(cleanSlot);
    if (audioEl) {
      try { audioEl.pause(); audioEl.srcObject = null; audioEl.remove(); } catch (_) {}
      crewIncomingAudioEls.delete(cleanSlot);
    }
    updateCrewIncomingBarUI();
  }

  async function startCrewMicReceiverForSlot(slot) {
    const cleanSlot = String(slot || '1');
    stopCrewMicReceiverForSlot(cleanSlot);
    const pc = new RTCPeerConnection({ iceServers: [] });
    crewMicPcs.set(cleanSlot, pc);
    crewMicPendingIce.set(cleanSlot, []);
    try { pc.addTransceiver('audio', { direction: 'recvonly' }); } catch (_) {}

    pc.ontrack = (ev) => {
      if (crewMicPcs.get(cleanSlot) !== pc) return;
      const stream = (ev.streams && ev.streams[0]) ? ev.streams[0] : new MediaStream([ev.track]);
      const sinkWrap = document.getElementById('crew-incoming-audio-sink') || document.body;
      const el = document.createElement('audio');
      el.autoplay = true;
      el.playsInline = true;
      el.muted = crewIncomingMuted;
      el.volume = 1.0;
      el.srcObject = stream;
      sinkWrap.appendChild(el);
      el.play().catch(() => {});
      crewIncomingAudioEls.set(cleanSlot, el);
      updateCrewIncomingBarUI();
      showToast(`🎙️ Cam ${cleanSlot} talking to Desk`);
    };

    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        sendControlCamSignal({
          type: 'crew-mic-ice',
          targetRole: 'publisher',
          slot: cleanSlot,
          viewerId: offlineControlViewerId,
          candidate: ev.candidate
        });
      }
    };

    try {
      const offer = await pc.createOffer({ offerToReceiveAudio: true });
      await pc.setLocalDescription(offer);
      await sendControlCamSignal({
        type: 'crew-mic-offer',
        targetRole: 'publisher',
        slot: cleanSlot,
        viewerId: offlineControlViewerId,
        sdp: pc.localDescription
      });
    } catch (cmErr) {
      console.warn('[CrewMic Receiver Offer Error]', cmErr);
    }
  }

  // Poll incoming offline WebRTC resolution, bitrate & frozen-stream watchdog (runs on ALL tabs while wireless cams are active!)
  setInterval(async () => {
    if (offlineControlWcamPcs.size === 0) return;
    const now = Date.now();
    for (const [slot, pc] of offlineControlWcamPcs.entries()) {
      if (!pc || pc.connectionState === 'closed') continue;
      try {
        const stats = await pc.getStats();
        let w = 0, h = 0, bytes = 0, fps = 0, dropped = 0, jbDelay = 0, jbEmitted = 0, decTime = 0, decFrames = 0, decImpl = '', rttMs = null;
        stats.forEach(r => {
          if (r.type === 'inbound-rtp' && r.kind === 'video') {
            w = r.frameWidth || w;
            h = r.frameHeight || h;
            bytes = r.bytesReceived || bytes;
            fps = r.framesPerSecond || fps;
            dropped = r.framesDropped || dropped;
            jbDelay = r.jitterBufferDelay || jbDelay;
            jbEmitted = r.jitterBufferEmittedCount || jbEmitted;
            decTime = r.totalDecodeTime || decTime;
            decFrames = r.framesDecoded || decFrames;
            decImpl = r.decoderImplementation || decImpl;
          } else if (r.type === 'candidate-pair' && r.state === 'succeeded' && typeof r.currentRoundTripTime === 'number') {
            rttMs = Math.round(r.currentRoundTripTime * 1000);
          }
        });
        const prev = pc.__lastRxStats || { bytes: 0, ts: now, stalledTicks: 0, lastRestartAt: 0, jbDelay: 0, jbEmitted: 0, decTime: 0, decFrames: 0 };
        const dt = Math.max(0.5, (now - prev.ts) / 1000);
        const kbps = bytes > prev.bytes ? Math.round(((bytes - prev.bytes) * 8) / dt / 1000) : 0;
        const mbps = bytes > prev.bytes ? (((bytes - prev.bytes) * 8) / dt / 1000000).toFixed(1) : '';
        const dJbCount = Math.max(0, jbEmitted - (prev.jbEmitted || 0));
        const jbMs = dJbCount > 0 ? Number((((jbDelay - (prev.jbDelay || 0)) / dJbCount) * 1000).toFixed(1)) : null;
        const dDecFrames = Math.max(0, decFrames - (prev.decFrames || 0));
        const decMsPerFrame = dDecFrames > 0 ? Number((((decTime - (prev.decTime || 0)) / dDecFrames) * 1000).toFixed(2)) : null;
        const st = pc.iceConnectionState || pc.connectionState || '';
        const isFlowing = bytes > prev.bytes;
        const stalledTicks = isFlowing ? 0 : ((st === 'connected' || st === 'completed' || st === 'disconnected') ? (prev.stalledTicks || 0) + 1 : 0);
        pc.__lastRxStats = { bytes, ts: now, stalledTicks, lastRestartAt: prev.lastRestartAt || 0, jbDelay, jbEmitted, decTime, decFrames };

        if (state.cameraDisplaySectionOpen) {
          const isDirectLive = String(slot) === getLiveOfflineWcamSlotOnTv();
          const txt = isDirectLive ? 'LIVE ON TV (Direct)' : ((w && h) ? `${w}×${h}${mbps ? ` • ${mbps}M` : ''}` : 'Offline HTTPS');
          offlineControlWcamStats.set(slot, txt);
          const badgeEl = document.querySelector(`.camera-card[data-device-id="wcam-offline:${slot}"] .camera-type-badge`);
          if (badgeEl) badgeEl.textContent = txt;
        }

        // Auto-heal zombie/frozen WebRTC feeds (0 bytes for 7.5s while phone is still registered)
        const stillListed = (state.offlineWirelessCams || []).some(c => String(c.slot) === String(slot));
        if (!pc.__audioOnly && stillListed && stalledTicks >= 3 && (now - (prev.lastRestartAt || 0)) > 10000) {
          pc.__lastRxStats.lastRestartAt = now;
          pc.__lastRxStats.stalledTicks = 0;
          if (offlineControlWcamPcs.get(slot) === pc) {
            startControlOfflineWcamPeer(slot, true);
          }
        }
      } catch (_) {}
    }
  }, 2500);

  function ensureControlOfflineWcamSse() {
    if (!state.wcamServerInfo || !state.wcamServerInfo.isRunning) {
      if (window.zionApi && window.zionApi.getRemoteInfo) {
        fetchWcamServerInfo().then((info) => {
          if (info && info.isRunning) {
            ensureControlOfflineWcamSse();
          } else {
            setTimeout(() => ensureControlOfflineWcamSse(), 400);
          }
        }).catch(() => {});
      }
      return;
    }
    const targetPort = state.wcamServerInfo.port || 3000;
    if (offlineControlSse && offlineControlSse.readyState !== 2 && offlineControlSse.__port === targetPort) return;
    if (offlineControlSse) {
      try { offlineControlSse.close(); } catch (_) {}
      offlineControlSse = null;
    }
    try {
      const sse = new EventSource(`${getLocalHttpBase()}/api/cam-events?role=viewer&viewerId=${encodeURIComponent(offlineControlViewerId)}`);
      sse.__port = targetPort;
      offlineControlSse = sse;
      sse.onerror = () => {
        try { sse.close(); } catch (_) {}
        if (offlineControlSse === sse) offlineControlSse = null;
        setTimeout(() => ensureControlOfflineWcamSse(), 2000);
      };
      sse.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          if (msg.type === 'wcam-sync' && Array.isArray(msg.cams)) {
            state.offlineWirelessCams = msg.cams;
            const wasStageMicConnected = stageMicPhoneConnected;
            const previousStageMicStatus = stageMicPhoneStatus;
            stageMicPhoneConnected = !!msg.stageMic;
            stageMicPhoneStatus = msg.stageMic && msg.stageMic.micStatus ? msg.stageMic.micStatus : 'checking';
            stageMicActivePubId = msg.stageMic && msg.stageMic.pubId ? String(msg.stageMic.pubId) : '';
            if (!wasStageMicConnected && stageMicPhoneConnected) {
              logStageMicDiagnostic('phone-connected');
            } else if (wasStageMicConnected && !stageMicPhoneConnected) {
              logStageMicDiagnostic('phone-disconnected');
            } else if (stageMicPhoneConnected && previousStageMicStatus !== stageMicPhoneStatus) {
              logStageMicDiagnostic('phone-status-changed', {
                from: previousStageMicStatus,
                to: stageMicPhoneStatus
              });
            }
            updateStageMicStatusUI();
            if (!stageMicPhoneConnected) {
              if (stageMicPc) stopStageMicReceiver();
              else updateStageMicHealthUI('phone-disconnected');
            }
            if ((stageMicPhoneStatus === 'permission-unavailable' || stageMicPhoneStatus === 'track-unavailable') && stageMicPc) {
              stopStageMicReceiver();
            }
            msg.cams.forEach(c => {
              startControlOfflineWcamPeer(c.slot);
              if (state.talkbackActive && talkbackStream && typeof startTalkbackPeerForSlot === 'function') {
                startTalkbackPeerForSlot(c.slot);
              }
            });
            if (msg.camZooms && typeof msg.camZooms === 'object') {
              Object.keys(msg.camZooms).forEach(zSlot => applyOfflineZoomToSlotTargets(zSlot, msg.camZooms[zSlot]));
            }
            if (Array.isArray(msg.crewMicSlots)) {
              msg.crewMicSlots.forEach(cmSlot => {
                const s = String(cmSlot);
                if (!crewMicPcs.has(s)) startCrewMicReceiverForSlot(s);
              });
            }
            if (state.talkbackActive) {
              const lblTb = document.getElementById('label-talkback-mic');
              const cCount = state.offlineWirelessCams.length;
              if (lblTb) lblTb.textContent = cCount > 0 ? `LIVE (${cCount} Cam${cCount === 1 ? '' : 's'})` : 'Mic LIVE (0 Offline Cams)';
            }
            renderSidebarCameraList();
            if (state.cameraDisplaySectionOpen) renderCameraDisplaySection();
            if (msg.stageMic && (stageMicPhoneStatus === 'ready' || stageMicPhoneStatus === 'checking') &&
                (!stageMicPc || stageMicPc.connectionState === 'closed' || stageMicPc.connectionState === 'failed' || stageMicPc.connectionState === 'disconnected' ||
                  (stageMicActivePubId && stageMicPc.__stageMicPubId && stageMicActivePubId !== stageMicPc.__stageMicPubId))) {
              startStageMicReceiver(false, stageMicActivePubId);
            } else if (msg.stageMic && stageMicPhoneStatus !== 'ready' && stageMicPhoneStatus !== 'checking') {
              const status = stageMicPhoneStatus === 'permission-unavailable'
                ? 'permission-unavailable'
                : (stageMicPhoneStatus === 'track-unavailable'
                  ? 'track-unavailable'
                  : (stageMicPhoneStatus === 'muted'
                    ? 'muted'
                    : (stageMicPhoneStatus === 'audio-context-suspended' ? 'audio-context-suspended' : 'interrupted')));
              updateStageMicHealthUI(status);
            }
          } else if (msg.type === 'talkback-request' && msg.slot) {
            if (state.talkbackActive && talkbackStream && typeof startTalkbackPeerForSlot === 'function') {
              startTalkbackPeerForSlot(String(msg.slot));
            }
          } else if (msg.type === 'crew-mic-start' && msg.slot) {
            const s = String(msg.slot);
            const activePc = crewMicPcs.get(s);
            if (!(activePc && activePc.connectionState === 'connected' && crewIncomingAudioEls.has(s))) {
              startCrewMicReceiverForSlot(s);
            }
          } else if (msg.type === 'crew-mic-stop' && msg.slot) {
            stopCrewMicReceiverForSlot(String(msg.slot));
          } else if (msg.type === 'crew-mic-answer' && msg.slot && msg.sdp) {
            const slot = String(msg.slot);
            const pc = crewMicPcs.get(slot);
            if (pc) {
              pc.setRemoteDescription(new RTCSessionDescription(msg.sdp)).then(() => {
                const queued = crewMicPendingIce.get(slot) || [];
                crewMicPendingIce.set(slot, []);
                queued.forEach(cand => pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {}));
              }).catch(() => {});
            }
          } else if (msg.type === 'crew-mic-ice' && msg.slot && msg.candidate) {
            const slot = String(msg.slot);
            const pc = crewMicPcs.get(slot);
            if (pc && pc.remoteDescription && pc.remoteDescription.type) {
              pc.addIceCandidate(new RTCIceCandidate(msg.candidate)).catch(() => {});
            } else if (pc) {
              const list = crewMicPendingIce.get(slot) || [];
              list.push(msg.candidate);
              crewMicPendingIce.set(slot, list);
            }
          } else if (msg.type === 'cam-zoom' && msg.slot) {
            applyOfflineZoomToSlotTargets(String(msg.slot), msg.zoom);
          } else if (msg.type === 'stage-mic-joined') {
            const wasStageMicConnected = stageMicPhoneConnected;
            const previousStageMicStatus = stageMicPhoneStatus;
            const incomingPubId = msg.mic && msg.mic.pubId ? String(msg.mic.pubId) : '';
            stageMicPhoneConnected = true;
            stageMicPhoneStatus = msg.mic && msg.mic.micStatus ? msg.mic.micStatus : 'checking';
            if (incomingPubId) stageMicActivePubId = incomingPubId;
            if (!wasStageMicConnected) {
              logStageMicDiagnostic('phone-connected');
            } else if (previousStageMicStatus !== stageMicPhoneStatus) {
              logStageMicDiagnostic('phone-status-changed', {
                from: previousStageMicStatus,
                to: stageMicPhoneStatus
              });
            }
            updateStageMicStatusUI();
            if (stageMicPhoneStatus === 'permission-unavailable' || stageMicPhoneStatus === 'track-unavailable') {
              if (stageMicPc) stopStageMicReceiver();
              updateStageMicHealthUI(stageMicPhoneStatus);
            } else if (stageMicPhoneStatus === 'ready' || stageMicPhoneStatus === 'checking') {
              startStageMicReceiver(false, incomingPubId);
            } else {
              updateStageMicHealthUI(stageMicPhoneStatus === 'track-unavailable'
                ? 'track-unavailable'
                : (stageMicPhoneStatus === 'muted'
                  ? 'muted'
                  : (stageMicPhoneStatus === 'audio-context-suspended' ? 'audio-context-suspended' : 'interrupted')));
            }
          } else if (msg.type === 'stage-mic-left') {
            const wasStageMicConnected = stageMicPhoneConnected;
            stageMicPhoneConnected = false;
            stageMicPhoneStatus = 'checking';
            stageMicActivePubId = '';
            if (wasStageMicConnected) logStageMicDiagnostic('phone-disconnected');
            stopStageMicReceiver();
            showToast('🎙️ Stage Mic Phone disconnected');
          } else if (msg.type === 'stage-mic-answer' && msg.sdp && stageMicPc) {
            stageMicPc.setRemoteDescription(new RTCSessionDescription(msg.sdp)).then(() => {
              const q = stageMicPendingIce.slice();
              stageMicPendingIce = [];
              q.forEach(c => stageMicPc && stageMicPc.addIceCandidate(new RTCIceCandidate(c)).catch(() => {}));
            }).catch(() => {});
          } else if (msg.type === 'stage-mic-ice' && msg.candidate && stageMicPc) {
            if (stageMicPc.remoteDescription && stageMicPc.remoteDescription.type) {
              stageMicPc.addIceCandidate(new RTCIceCandidate(msg.candidate)).catch(() => {});
            } else {
              stageMicPendingIce.push(msg.candidate);
            }
          } else if (msg.type === 'cam-joined' && msg.cam) {
            const slot = String(msg.cam.slot);
            if (!state.offlineWirelessCams.some(c => String(c.slot) === slot)) {
              state.offlineWirelessCams.push(msg.cam);
            }
            // Only renegotiate if track changed or the existing peer isn't already healthy & live
            const curPc = offlineControlWcamPcs.get(slot);
            const curSt = curPc ? (curPc.iceConnectionState || curPc.connectionState) : '';
            const curStream = offlineControlWcamStreams.get(slot);
            const isHealthy = !msg.trackChanged && !!(curPc && (curSt === 'connected' || curSt === 'completed') && curStream && curStream.getVideoTracks().some(t => t.readyState === 'live'));
            if (!isHealthy) {
              startControlOfflineWcamPeer(slot, true);
            } else {
              attachOfflineStreamToActiveTargets(slot, curStream);
            }
            if (state.talkbackActive && talkbackStream && typeof startTalkbackPeerForSlot === 'function') {
              startTalkbackPeerForSlot(slot);
              const lblTb = document.getElementById('label-talkback-mic');
              const cCount = state.offlineWirelessCams.length;
              if (lblTb) lblTb.textContent = `LIVE (${cCount} Cam${cCount === 1 ? '' : 's'})`;
            }
            renderSidebarCameraList();
            if (state.cameraDisplaySectionOpen) renderCameraDisplaySection();
          } else if (msg.type === 'cam-left' && msg.slot) {
            const slot = String(msg.slot);
            // If this wasn't an explicit user Stop ('bye') AND our direct WebRTC video is STILL actively connected,
            // NEVER kill a live camera just because SSE dropped!
            const livePc = offlineControlWcamPcs.get(slot);
            const liveSt = livePc ? (livePc.iceConnectionState || livePc.connectionState) : '';
            const liveStream = offlineControlWcamStreams.get(slot);
            const hasActiveVideo = !!(livePc && (liveSt === 'connected' || liveSt === 'completed') && liveStream && liveStream.getVideoTracks().some(t => t.readyState === 'live'));
            if (!msg.explicit && hasActiveVideo) {
              return;
            }
            state.offlineWirelessCams = state.offlineWirelessCams.filter(c => String(c.slot) !== slot);
            const oldPc = offlineControlWcamPcs.get(slot);
            if (oldPc) { try { oldPc.close(); } catch (_) {} offlineControlWcamPcs.delete(slot); }
            offlineControlPendingIce.delete(slot);
            offlineControlWcamStreams.delete(slot);
            offlineControlWcamStats.delete(slot);
            offlineControlWcamZoom.delete(slot);
            stopCrewMicReceiverForSlot(slot);
            const oldTbPc = talkbackPcs.get(slot);
            if (oldTbPc) { try { oldTbPc.close(); } catch (_) {} talkbackPcs.delete(slot); }
            talkbackPendingIce.delete(slot);
            if (state.talkbackActive) {
              const lblTb = document.getElementById('label-talkback-mic');
              const cCount = state.offlineWirelessCams.length;
              if (lblTb) lblTb.textContent = cCount > 0 ? `LIVE (${cCount} Cam${cCount === 1 ? '' : 's'})` : 'Mic LIVE (0 Offline Cams)';
            }
            renderSidebarCameraList();
            if (state.cameraDisplaySectionOpen) renderCameraDisplaySection();
          } else if (msg.type === 'talkback-answer' && msg.slot && msg.sdp) {
            const slot = String(msg.slot);
            const pc = talkbackPcs.get(slot);
            if (pc) {
              pc.setRemoteDescription(new RTCSessionDescription(msg.sdp)).then(() => {
                const queued = talkbackPendingIce.get(slot) || [];
                talkbackPendingIce.set(slot, []);
                queued.forEach(cand => pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {}));
              }).catch(() => {});
            }
          } else if (msg.type === 'talkback-ice' && msg.slot && msg.candidate) {
            const slot = String(msg.slot);
            const pc = talkbackPcs.get(slot);
            if (pc && pc.remoteDescription && pc.remoteDescription.type) {
              pc.addIceCandidate(new RTCIceCandidate(msg.candidate)).catch(() => {});
            } else if (pc) {
              const list = talkbackPendingIce.get(slot) || [];
              list.push(msg.candidate);
              talkbackPendingIce.set(slot, list);
            }
          } else if (msg.type === 'answer' && msg.slot && msg.sdp) {
            const slot = String(msg.slot);
            const pc = offlineControlWcamPcs.get(slot);
            if (pc) {
              pc.setRemoteDescription(new RTCSessionDescription(msg.sdp)).then(() => {
                const queued = offlineControlPendingIce.get(slot) || [];
                offlineControlPendingIce.set(slot, []);
                queued.forEach(cand => pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {}));
              }).catch(() => {});
            }
          } else if (msg.type === 'ice' && msg.slot && msg.candidate) {
            const slot = String(msg.slot);
            const pc = offlineControlWcamPcs.get(slot);
            if (pc && pc.remoteDescription && pc.remoteDescription.type) {
              pc.addIceCandidate(new RTCIceCandidate(msg.candidate)).catch(() => {});
            } else if (pc) {
              const list = offlineControlPendingIce.get(slot) || [];
              list.push(msg.candidate);
              offlineControlPendingIce.set(slot, list);
            }
          }
        } catch (err) {
          console.warn('[Control WCam SSE Message Error]', err);
        }
      };
    } catch (sseInitErr) {
      console.warn('[Control WCam SSE Init Error]', sseInitErr);
    }
  }

  async function bindSourceToMonitor(deviceId, target = 'preview') {
    const updatePreview = target === 'preview' || target === 'both';
    const updateLive = target === 'live' || target === 'both';
    if (!deviceId) {
      if (updatePreview) { setMonitorWcamIframe(previewWcamIframe, ''); setMonitorVideoStream(previewVideoStream, null); }
      if (updateLive) { setMonitorWcamIframe(liveWcamIframe, ''); setMonitorVideoStream(liveVideoStream, null); }
      return '';
    }

    const idStr = String(deviceId);
    if (idStr.startsWith('wcam-vdo:')) {
      const slot = idStr.split(':')[1] || '1';
      const monitorViewUrl = getVdoViewUrl(slot, 2000);
      const tvViewUrl = getVdoViewUrl(slot, 6000);
      if (updatePreview) { setMonitorVideoStream(previewVideoStream, null); setMonitorWcamIframe(previewWcamIframe, monitorViewUrl); }
      if (updateLive) { setMonitorVideoStream(liveVideoStream, null); setMonitorWcamIframe(liveWcamIframe, monitorViewUrl); }
      return tvViewUrl;
    }

    if (idStr.startsWith('wcam-offline:')) {
      const slot = idStr.split(':')[1] || '1';
      ensureControlOfflineWcamSse();
      let stream = offlineControlWcamStreams.get(slot);
      if (!stream) stream = await startControlOfflineWcamPeer(slot);
      if (updatePreview) { setMonitorWcamIframe(previewWcamIframe, ''); setMonitorVideoStream(previewVideoStream, stream || null); }
      if (updateLive) { setMonitorWcamIframe(liveWcamIframe, ''); setMonitorVideoStream(liveVideoStream, stream || null); }
      return '';
    }

    try {
      const stream = await acquireSharedCameraStream(idStr);
      if (updatePreview) { setMonitorWcamIframe(previewWcamIframe, ''); setMonitorVideoStream(previewVideoStream, stream); }
      if (updateLive) { setMonitorWcamIframe(liveWcamIframe, ''); setMonitorVideoStream(liveVideoStream, stream); }
    } catch (e) {
      console.warn('Could not bind monitor camera stream:', e);
    }
    return '';
  }

  function getAllCameraSources() {
    const out = [];
    (state.videoDevices || []).forEach((dev, index) => {
      const info = parseCameraDeviceInfo(dev, index);
      out.push({
        id: dev.deviceId,
        kind: 'hardware',
        slot: '',
        cleanName: info.cleanName,
        typeBadge: info.typeBadge,
        icon: info.isIriun ? '📱' : (info.typeBadge.includes('Camo') ? '✨' : '📹'),
        rawLabel: dev.label || '',
        camNumber: info.camNumber,
        isIriun: info.isIriun
      });
    });

    (state.offlineWirelessCams || []).forEach((cam) => {
      const slot = String(cam.slot || '1');
      out.push({
        id: `wcam-offline:${slot}`,
        kind: 'offline',
        slot,
        cleanName: cam.label || `Wi-Fi Phone Cam ${slot} (Offline)`,
        typeBadge: 'Offline Wi-Fi HTTPS',
        icon: '📱',
        rawLabel: cam.label || `Offline Wi-Fi Cam ${slot}`,
        camNumber: parseInt(slot, 10) || 1,
        isIriun: false
      });
    });

    (state.activeVdoCamSlots || []).forEach((slotVal) => {
      const slot = String(slotVal);
      out.push({
        id: `wcam-vdo:${slot}`,
        kind: 'vdo',
        slot,
        cleanName: `Wi-Fi Phone Cam ${slot} (Zero-Cert)`,
        typeBadge: 'Zero-Cert Wi-Fi',
        icon: '📱',
        rawLabel: `VDO.Ninja Room Cam ${slot}`,
        camNumber: parseInt(slot, 10) || 1,
        isIriun: false
      });
    });
    return out;
  }

  async function fetchWcamServerInfo(preferredIp = null) {
    if (!window.zionApi || !window.zionApi.getRemoteInfo) return null;
    try {
      const info = await window.zionApi.getRemoteInfo(preferredIp);
      if (info) {
        state.wcamServerInfo = info;
        if (Array.isArray(info.offlineCams)) {
          state.offlineWirelessCams = info.offlineCams;
        }
      }
      return info;
    } catch (_) {
      return null;
    }
  }

  let wcamDrawerPollTimer = null;

  function syncWcamIpControls(info) {
    const ipSel = document.getElementById('wcam-ip-select');
    const ipStatus = document.getElementById('wcam-ip-status');
    const cands = (info && Array.isArray(info.networkCandidates)) ? info.networkCandidates : [];
    const activeIp = (info && (info.selectedIp || (info.localIps && info.localIps[0]))) || '127.0.0.1';

    if (ipSel) {
      const sig = `${activeIp}::${cands.map(c => `${c.ip}|${c.label}`).join(';;')}`;
      if (ipSel.dataset.lastSig !== sig) {
        ipSel.dataset.lastSig = sig;
        ipSel.innerHTML = '';
        if (cands.length === 0) {
          const opt = document.createElement('option');
          opt.value = '127.0.0.1';
          opt.textContent = 'No Wi-Fi / Hotspot detected (127.0.0.1)';
          ipSel.appendChild(opt);
        } else {
          cands.forEach(c => {
            const opt = document.createElement('option');
            opt.value = c.ip;
            opt.textContent = c.label;
            if (c.ip === activeIp) opt.selected = true;
            ipSel.appendChild(opt);
          });
        }
      }
    }

    if (ipStatus) {
      if (!activeIp || activeIp === '127.0.0.1') {
        ipStatus.className = 'wcam-ip-status warn';
        ipStatus.textContent = '⚠️ Connect laptop & phones to same Wi-Fi / Hotspot, then click Refresh IP';
      } else {
        ipStatus.className = 'wcam-ip-status';
        ipStatus.textContent = info && info.wifiSsid
          ? `📶 "${info.wifiSsid}" • ${activeIp}`
          : `📶 Active IP: ${activeIp}`;
      }
    }
  }

  function startWcamDrawerPoll() {
    if (wcamDrawerPollTimer) clearInterval(wcamDrawerPollTimer);
    wcamDrawerPollTimer = setInterval(() => {
      const drawer = document.getElementById('wcam-setup-drawer');
      if (!state.wcamDrawerOpen || !drawer || drawer.style.display === 'none') {
        clearInterval(wcamDrawerPollTimer);
        wcamDrawerPollTimer = null;
        return;
      }
      refreshWcamSetupDrawer(null);
    }, 2500);
  }

  let wcamDrawerRefreshSeq = 0;

  async function applyWcamSetupDrawerDOM(info) {
    if (info) syncWcamIpControls(info);

    const isOffline = state.wcamSetupMode === 'offline';
    const slot = state.wcamSelectedSlot || '1';
    const url = isOffline ? getOfflineCamPushUrl(slot) : getVdoPushUrl(slot);

    const btnVdo = document.getElementById('btn-wcam-mode-vdo');
    const btnOff = document.getElementById('btn-wcam-mode-offline');
    if (btnVdo) btnVdo.classList.toggle('active', !isOffline);
    if (btnOff) btnOff.classList.toggle('active', isOffline);

    const descEl = document.getElementById('wcam-mode-desc');
    if (descEl) {
      descEl.innerHTML = isOffline
        ? `<strong>Offline /cam Mode (Cues + Talkback + 1080p):</strong> Streams directly to ZionCast on port <strong>${(state.wcamServerInfo && state.wcamServerInfo.httpsPort) || 3443}</strong> with <strong>Hold Steady / Zoom cues</strong> &amp; <strong>Director Talkback audio</strong> right on the phone screen.`
        : `<strong>Zero-Cert Mode (Video Only):</strong> Streams via VDO.Ninja with zero certificate prompt, but <strong>cannot show Director Cues</strong> or play <strong>Director Talkback audio</strong>.`;
    }

    document.querySelectorAll('.wcam-slot-pill[data-wcam-slot]').forEach(pill => {
      pill.classList.toggle('active', pill.dataset.wcamSlot === slot);
    });
    document.querySelectorAll('.wcam-slot-pill[data-wcam-lens]').forEach(pill => {
      pill.classList.toggle('active', pill.dataset.wcamLens === (state.wcamFacing || 'environment'));
    });

    const btnActivate = document.getElementById('btn-wcam-activate-slot');
    if (btnActivate) {
      btnActivate.style.display = isOffline ? 'none' : 'inline-flex';
      const activeAlready = (state.activeVdoCamSlots || []).includes(slot);
      btnActivate.textContent = activeAlready ? `✓ Cam ${slot} Active in Grid` : `+ Activate Cam ${slot} in Grid`;
    }

    const urlInput = document.getElementById('wcam-url-input');
    if (urlInput) urlInput.value = url;

    const offlineBox = document.getElementById('wcam-offline-box');
    if (offlineBox) offlineBox.style.display = isOffline ? 'flex' : 'none';
    if (isOffline && typeof window.__refreshWcamFirewallNote === 'function') {
      window.__refreshWcamFirewallNote();
    }

    const qrBox = document.getElementById('wcam-qr-box');
    const qrCap = document.getElementById('wcam-qr-caption');
    if (qrCap) qrCap.textContent = isOffline ? `Cam ${slot} (Offline HTTPS)` : `Cam ${slot} (Zero-Cert)`;
    if (qrBox && window.zionApi && window.zionApi.generateQrDataUrl && qrBox.dataset.lastQrUrl !== url) {
      try {
        const res = await window.zionApi.generateQrDataUrl(url);
        if (res && res.success && res.dataUrl) {
          qrBox.dataset.lastQrUrl = url;
          qrBox.innerHTML = `<img src="${res.dataUrl}" alt="Scan with phone">`;
        }
      } catch (_) {}
    }
  }

  async function refreshWcamSetupDrawer(preferredIp = null) {
    const drawer = document.getElementById('wcam-setup-drawer');
    if (!drawer) return;
    const seq = ++wcamDrawerRefreshSeq;
    // Render synchronously from cached info first so opening/switching pills never shows blank fields
    if (!preferredIp && state.wcamServerInfo) {
      applyWcamSetupDrawerDOM(state.wcamServerInfo);
    }
    const freshInfo = await fetchWcamServerInfo(preferredIp);
    if (seq !== wcamDrawerRefreshSeq) return;
    await applyWcamSetupDrawerDOM(freshInfo || state.wcamServerInfo);
  }

  function initWirelessCameraEngine() {
    getOrCreateVdoRoomId();
    loadSavedVdoCamSlots();
    fetchWcamServerInfo().then(() => {
      ensureControlOfflineWcamSse();
    });

    const btnToggle = document.getElementById('btn-wcam-toggle');
    const drawer = document.getElementById('wcam-setup-drawer');
    if (btnToggle && drawer) {
      btnToggle.addEventListener('click', async () => {
        state.wcamDrawerOpen = !state.wcamDrawerOpen;
        drawer.style.display = state.wcamDrawerOpen ? 'flex' : 'none';
        btnToggle.classList.toggle('active', state.wcamDrawerOpen);
        if (state.wcamDrawerOpen && state.cameraWatermarkDrawerOpen) {
          state.cameraWatermarkDrawerOpen = false;
          const wmDrawer = document.getElementById('cam-watermark-drawer');
          const wmBtn = document.getElementById('btn-cam-watermark-toggle');
          if (wmDrawer) wmDrawer.style.display = 'none';
          if (wmBtn) wmBtn.classList.remove('active');
        }
        if (state.wcamDrawerOpen) {
          ensureControlOfflineWcamSse();
          await refreshWcamSetupDrawer(null);
          startWcamDrawerPoll();
        } else if (wcamDrawerPollTimer) {
          clearInterval(wcamDrawerPollTimer);
          wcamDrawerPollTimer = null;
        }
      });
    }

    const wcamIpSelect = document.getElementById('wcam-ip-select');
    if (wcamIpSelect) {
      wcamIpSelect.addEventListener('change', async () => {
        const chosen = wcamIpSelect.value || null;
        await refreshWcamSetupDrawer(chosen);
        if (chosen) showToast(`📱 Phone Camera QR switched to ${chosen}`);
      });
    }

    const btnWcamRefreshIp = document.getElementById('btn-wcam-refresh-ip');
    if (btnWcamRefreshIp) {
      btnWcamRefreshIp.addEventListener('click', async () => {
        await refreshWcamSetupDrawer('auto');
        showToast('🔄 Refreshed Wi-Fi / Hotspot IP for Phone Camera QR!');
      });
    }

    const btnModeVdo = document.getElementById('btn-wcam-mode-vdo');
    const btnModeOff = document.getElementById('btn-wcam-mode-offline');
    if (btnModeVdo) {
      btnModeVdo.addEventListener('click', () => {
        state.wcamSetupMode = 'vdo';
        refreshWcamSetupDrawer();
      });
    }
    if (btnModeOff) {
      btnModeOff.addEventListener('click', () => {
        state.wcamSetupMode = 'offline';
        ensureControlOfflineWcamSse();
        refreshWcamSetupDrawer();
      });
    }

    document.querySelectorAll('.wcam-slot-pill[data-wcam-slot]').forEach(pill => {
      pill.addEventListener('click', () => {
        state.wcamSelectedSlot = pill.dataset.wcamSlot || '1';
        refreshWcamSetupDrawer();
      });
    });

    document.querySelectorAll('.wcam-slot-pill[data-wcam-lens]').forEach(pill => {
      pill.addEventListener('click', () => {
        state.wcamFacing = pill.dataset.wcamLens || 'environment';
        refreshWcamSetupDrawer();
      });
    });

    const btnActivate = document.getElementById('btn-wcam-activate-slot');
    if (btnActivate) {
      btnActivate.addEventListener('click', () => {
        const slot = state.wcamSelectedSlot || '1';
        if (!(state.activeVdoCamSlots || []).includes(slot)) {
          state.activeVdoCamSlots.push(slot);
          saveVdoCamSlots();
        }
        renderSidebarCameraList();
        renderCameraDisplaySection();
        refreshWcamSetupDrawer();
        showToast(`📱 Wi-Fi Phone Cam ${slot} added to studio grid — scan the QR on your phone!`);
      });
    }

    const btnCopyUrl = document.getElementById('btn-wcam-copy-url');
    if (btnCopyUrl) {
      btnCopyUrl.addEventListener('click', () => {
        const urlInput = document.getElementById('wcam-url-input');
        const val = urlInput ? urlInput.value : '';
        if (!val) return;
        navigator.clipboard.writeText(val).then(() => showToast('📋 Phone camera link copied!'));
      });
    }

    const btnOpenTab = document.getElementById('btn-wcam-open-tab');
    if (btnOpenTab) {
      btnOpenTab.addEventListener('click', () => {
        const urlInput = document.getElementById('wcam-url-input');
        const val = urlInput ? urlInput.value : '';
        if (!val) return;
        if (window.zionApi && window.zionApi.openExternalUrl) window.zionApi.openExternalUrl(val);
        else window.open(val, '_blank');
      });
    }

    const getCertUrl = () => {
      const info = state.wcamServerInfo;
      return (info && info.caCertUrl)
        ? info.caCertUrl
        : `http://${(info && info.ip) ? info.ip : '127.0.0.1'}:${(info && info.port) ? info.port : 3000}/zioncast-ca.crt`;
    };

    const btnCopyCert = document.getElementById('btn-wcam-copy-cert');
    if (btnCopyCert) {
      btnCopyCert.addEventListener('click', () => {
        navigator.clipboard.writeText(getCertUrl()).then(() => showToast('📄 Certificate download link copied!'));
      });
    }

    const btnOpenCert = document.getElementById('btn-wcam-open-cert');
    if (btnOpenCert) {
      btnOpenCert.addEventListener('click', () => {
        const url = getCertUrl();
        if (window.zionApi && window.zionApi.openExternalUrl) window.zionApi.openExternalUrl(url);
        else window.open(url, '_blank');
      });
    }

    const btnWcamFirewall = document.getElementById('btn-wcam-fix-firewall');
    const wcamFirewallNote = document.getElementById('wcam-firewall-note');
    window.__refreshWcamFirewallNote = async function() {
      if (!window.zionApi || !window.zionApi.checkFirewallStatus) return;
      try {
        const res = await window.zionApi.checkFirewallStatus();
        if (res && res.camOk && res.allowed) {
          if (btnWcamFirewall) btnWcamFirewall.style.display = 'none';
          if (wcamFirewallNote) {
            wcamFirewallNote.innerHTML = '✅ <strong>Port 3443 Unlocked.</strong> On iPhone Safari: if <em>"Not Private"</em> shows, tap <em>Show Details → visit this website</em> (or install the 1-time cert).';
          }
        } else {
          if (btnWcamFirewall) btnWcamFirewall.style.display = 'inline-flex';
          if (wcamFirewallNote) {
            wcamFirewallNote.innerHTML = '⚠️ <strong>Windows Firewall is blocking phone camera port 3443!</strong> Click <em>Unblock Cam Port 3443</em> once before scanning.';
          }
        }
      } catch (_) {}
    };

    if (btnWcamFirewall) {
      btnWcamFirewall.addEventListener('click', async () => {
        if (!window.zionApi || !window.zionApi.fixWindowsFirewall) return;
        const prev = btnWcamFirewall.textContent;
        btnWcamFirewall.textContent = '⏳ Unblocking...';
        try {
          const res = await window.zionApi.fixWindowsFirewall();
          await window.__refreshWcamFirewallNote();
          if (res && res.allowed) {
            showToast('🛡️ Unlocked Windows Firewall for ports 3000 & 3443 — scan QR on iPhone now!');
          } else {
            showToast('🛡️ Click Yes on the Windows prompt to unblock port 3443 for iPhone cameras.', 'warning');
          }
        } catch (_) {}
        btnWcamFirewall.textContent = prev;
      });
    }
    window.__refreshWcamFirewallNote();
  }

  const WATERMARK_POSITIONS = ['top-left', 'top-center', 'top-right', 'bottom-left', 'bottom-center', 'bottom-right', 'custom'];
  const WATERMARK_POS_LABELS = {
    'top-left': 'Top Left',
    'top-center': 'Top Center',
    'top-right': 'Top Right',
    'bottom-left': 'Bottom Left',
    'bottom-center': 'Bottom Center',
    'bottom-right': 'Bottom Right',
    'custom': 'Custom Drag'
  };
  const WATERMARK_STYLES = ['glass', 'clean', 'light', 'solid', 'gold'];
  const WATERMARK_LAYOUTS = ['row', 'row-reverse', 'column'];
  const WATERMARK_SHAPES = ['square', 'rounded', 'circle'];
  const WATERMARK_WEIGHTS = [300, 400, 500, 700];

  function normalizeCameraWatermarkConfig(src) {
    const s = src || {};
    const pos = WATERMARK_POSITIONS.includes(s.cameraWatermarkPosition) ? s.cameraWatermarkPosition : 'bottom-right';
    const styleVariant = WATERMARK_STYLES.includes(s.cameraWatermarkStyle) ? s.cameraWatermarkStyle : 'glass';
    const layoutVariant = WATERMARK_LAYOUTS.includes(s.cameraWatermarkLayout) ? s.cameraWatermarkLayout : 'row';
    const shapeVariant = WATERMARK_SHAPES.includes(s.cameraWatermarkLogoShape) ? s.cameraWatermarkLogoShape : 'rounded';
    const weight = WATERMARK_WEIGHTS.includes(Number(s.cameraWatermarkWeight)) ? Number(s.cameraWatermarkWeight) : 400;
    const scale = Math.max(0.6, Math.min(1.8, Number(s.cameraWatermarkScale ?? 1.0) || 1.0));
    const margin = Math.max(8, Math.min(120, Number(s.cameraWatermarkMargin ?? 30) || 30));
    const customX = Math.max(4, Math.min(96, Number(s.cameraWatermarkCustomX ?? 88)));
    const customY = Math.max(4, Math.min(96, Number(s.cameraWatermarkCustomY ?? 88)));
    const opacity = Math.max(0.15, Math.min(1, Number(s.cameraWatermarkOpacity ?? 0.88)));
    return {
      enabled: s.cameraWatermarkEnabled !== false,
      mode: s.cameraWatermarkMode === 'custom' ? 'custom' : 'default',
      text: typeof s.cameraWatermarkText === 'string' ? s.cameraWatermarkText : '',
      subtext: typeof s.cameraWatermarkSubtext === 'string' ? s.cameraWatermarkSubtext : '',
      image: typeof s.cameraWatermarkImage === 'string' ? s.cameraWatermarkImage : '',
      logoShape: shapeVariant,
      layout: layoutVariant,
      style: styleVariant,
      position: pos,
      customX,
      customY,
      scale,
      margin,
      font: String(s.cameraWatermarkFont || 'Inter').trim() || 'Inter',
      weight,
      color: String(s.cameraWatermarkColor || '#f8fafc').trim() || '#f8fafc',
      opacity,
      scope: s.cameraWatermarkScope === 'always' ? 'always' : 'cameras'
    };
  }

  function getCameraWatermarkPayload() {
    const c = normalizeCameraWatermarkConfig(state);
    return {
      cameraWatermarkEnabled: c.enabled,
      cameraWatermarkMode: c.mode,
      cameraWatermarkText: c.text,
      cameraWatermarkSubtext: c.subtext,
      cameraWatermarkImage: c.image,
      cameraWatermarkLogoShape: c.logoShape,
      cameraWatermarkLayout: c.layout,
      cameraWatermarkStyle: c.style,
      cameraWatermarkPosition: c.position,
      cameraWatermarkCustomX: c.customX,
      cameraWatermarkCustomY: c.customY,
      cameraWatermarkScale: c.scale,
      cameraWatermarkMargin: c.margin,
      cameraWatermarkFont: c.font,
      cameraWatermarkWeight: c.weight,
      cameraWatermarkColor: c.color,
      cameraWatermarkOpacity: c.opacity,
      cameraWatermarkSize: 'medium',
      cameraWatermarkScope: c.scope
    };
  }

  function applyCameraWatermarkToEl(el, cfg, isVisible) {
    if (!el) return;
    const isCustom = cfg.mode === 'custom';
    const rawImg = isCustom ? String(cfg.image || '').trim() : 'assets/icon.png';
    const logoSrc = isCustom ? (rawImg ? formatLocalMediaUrl(rawImg) : '') : rawImg;
    const textVal = isCustom ? String(cfg.text || '').trim() : 'ZionCast';
    const subVal = isCustom ? String(cfg.subtext || '').trim() : '';
    const hasContent = !!(logoSrc || textVal || subVal);

    const logoEl = el.querySelector('.watermark-logo');
    const textEl = el.querySelector('.watermark-text');
    const subEl = el.querySelector('.watermark-subtext');
    const textCol = el.querySelector('.watermark-text-col');

    if (logoEl) {
      if (logoSrc) {
        if (logoEl.dataset.loadedSrc !== logoSrc) {
          logoEl.dataset.loadedSrc = logoSrc;
          logoEl.onerror = () => { logoEl.style.display = 'none'; };
          logoEl.src = logoSrc;
        }
        logoEl.style.display = 'block';
      } else {
        logoEl.dataset.loadedSrc = '';
        logoEl.style.display = 'none';
      }
    }

    if (textEl) {
      textEl.textContent = textVal;
      textEl.style.display = textVal ? 'inline-block' : 'none';
    }
    if (subEl) {
      subEl.textContent = subVal;
      subEl.style.display = subVal ? 'inline-block' : 'none';
    }
    if (textCol) {
      textCol.style.display = (textVal || subVal) ? 'flex' : 'none';
    }

    const show = !!(isVisible && cfg.enabled && hasContent);
    const classes = [
      'monitor-camera-watermark',
      'pos-' + cfg.position,
      'style-' + cfg.style,
      'layout-' + cfg.layout,
      'shape-' + cfg.logoShape
    ];
    if (logoSrc && !textVal && !subVal) classes.push('image-only');
    if (show) classes.push('visible');
    el.className = classes.join(' ');

    const monMargin = Math.max(4, Math.round(cfg.margin * 0.25));
    const resolvedColor = (cfg.style === 'light' && cfg.color.toLowerCase() === '#f8fafc') ? '#0f172a' : cfg.color;
    el.style.setProperty('--wm-scale', String(cfg.scale));
    el.style.setProperty('--wm-margin-x', monMargin + 'px');
    el.style.setProperty('--wm-margin-y', monMargin + 'px');
    el.style.setProperty('--wm-font', `'${cfg.font}', 'Inter', 'Outfit', 'Segoe UI', system-ui, sans-serif`);
    el.style.setProperty('--wm-weight', String(cfg.weight));
    el.style.setProperty('--wm-color', resolvedColor);

    if (cfg.position === 'custom') {
      el.style.left = cfg.customX + '%';
      el.style.top = cfg.customY + '%';
      el.style.right = 'auto';
      el.style.bottom = 'auto';
      el.style.transform = `translate(-${cfg.customX}%, -${cfg.customY}%)`;
    } else {
      el.style.left = '';
      el.style.top = '';
      el.style.right = '';
      el.style.bottom = '';
      el.style.transform = '';
    }
    el.style.opacity = show ? String(cfg.opacity) : '0';
  }

  function syncCameraWatermarkUI() {
    const cfg = normalizeCameraWatermarkConfig(state);
    const isCustom = cfg.mode === 'custom';
    const hasActiveContent = isCustom ? !!(cfg.text.trim() || cfg.subtext.trim() || cfg.image.trim()) : true;
    const effectiveOn = cfg.enabled && hasActiveContent;

    const tbBadge = document.getElementById('cam-wmark-tb-badge');
    if (tbBadge) {
      tbBadge.textContent = effectiveOn ? 'ON' : 'OFF';
      tbBadge.classList.toggle('off', !effectiveOn);
    }

    const statusPill = document.getElementById('wmark-status-pill');
    if (statusPill) {
      const posLabel = cfg.position === 'custom'
        ? `${Math.round(cfg.customX)}%, ${Math.round(cfg.customY)}%`
        : (WATERMARK_POS_LABELS[cfg.position] || 'Bottom Right');
      if (!cfg.enabled) {
        statusPill.textContent = 'Cleared (Hidden on TV)';
        statusPill.classList.remove('active');
      } else if (!hasActiveContent) {
        statusPill.textContent = 'Custom Empty — Enter Text or Upload Image';
        statusPill.classList.remove('active');
      } else {
        statusPill.textContent = `${isCustom ? 'Custom' : 'ZionCast Default'} • ${posLabel}`;
        statusPill.classList.add('active');
      }
    }

    document.querySelectorAll('[data-wmark-tab]').forEach(btn => {
      const active = btn.dataset.wmarkTab === (state.cameraWatermarkTab || 'content');
      btn.classList.toggle('active', active);
    });
    ['content', 'position', 'style'].forEach(tabKey => {
      const panel = document.getElementById('wmark-panel-' + tabKey);
      if (panel) panel.style.display = (state.cameraWatermarkTab || 'content') === tabKey ? 'flex' : 'none';
    });

    document.querySelectorAll('[data-wmark-mode]').forEach(btn => {
      const m = btn.dataset.wmarkMode;
      const active = !cfg.enabled ? m === 'off' : m === cfg.mode;
      btn.classList.toggle('active', active);
    });
    document.querySelectorAll('[data-wmark-pos]').forEach(btn => btn.classList.toggle('active', btn.dataset.wmarkPos === cfg.position));
    document.querySelectorAll('[data-wmark-shape]').forEach(btn => btn.classList.toggle('active', btn.dataset.wmarkShape === cfg.logoShape));
    document.querySelectorAll('[data-wmark-layout]').forEach(btn => btn.classList.toggle('active', btn.dataset.wmarkLayout === cfg.layout));
    document.querySelectorAll('[data-wmark-scope]').forEach(btn => btn.classList.toggle('active', btn.dataset.wmarkScope === cfg.scope));
    document.querySelectorAll('[data-wmark-style]').forEach(btn => btn.classList.toggle('active', btn.dataset.wmarkStyle === cfg.style));
    document.querySelectorAll('[data-wmark-weight]').forEach(btn => btn.classList.toggle('active', Number(btn.dataset.wmarkWeight) === cfg.weight));

    const xyPill = document.getElementById('wmark-custom-xy-pill');
    if (xyPill) {
      xyPill.textContent = `Drag: ${Math.round(cfg.customX)}%, ${Math.round(cfg.customY)}%`;
      xyPill.classList.toggle('active', cfg.position === 'custom');
    }

    const textInput = document.getElementById('wmark-input-text');
    if (textInput && document.activeElement !== textInput) textInput.value = cfg.text || '';
    const subInput = document.getElementById('wmark-input-sub');
    if (subInput && document.activeElement !== subInput) subInput.value = cfg.subtext || '';

    const btnClearLogo = document.getElementById('btn-wmark-clear-logo');
    const logoLabel = document.getElementById('wmark-logo-label');
    if (btnClearLogo) btnClearLogo.style.display = cfg.image ? 'inline-flex' : 'none';
    if (logoLabel) {
      if (cfg.image) {
        const base = String(cfg.image).split(/[\\/]/).pop() || 'Custom Image';
        logoLabel.textContent = base;
        logoLabel.title = cfg.image;
      } else {
        logoLabel.textContent = isCustom ? 'No Image Uploaded' : 'Default ZionCast Logo';
        logoLabel.title = '';
      }
    }

    const scaleSlider = document.getElementById('wmark-scale-slider');
    const scaleVal = document.getElementById('wmark-scale-val');
    const scalePct = Math.round(cfg.scale * 100);
    if (scaleSlider && document.activeElement !== scaleSlider) scaleSlider.value = String(scalePct);
    if (scaleVal) scaleVal.textContent = `${scalePct}%`;

    const marginSlider = document.getElementById('wmark-margin-slider');
    const marginVal = document.getElementById('wmark-margin-val');
    if (marginSlider && document.activeElement !== marginSlider) marginSlider.value = String(cfg.margin);
    if (marginVal) marginVal.textContent = `${cfg.margin}px`;

    const opSlider = document.getElementById('wmark-opacity-slider');
    const opVal = document.getElementById('wmark-opacity-val');
    const opPct = Math.round(cfg.opacity * 100);
    if (opSlider && document.activeElement !== opSlider) opSlider.value = String(opPct);
    if (opVal) opVal.textContent = `${opPct}%`;

    const fontSelect = document.getElementById('wmark-font-select');
    if (fontSelect && document.activeElement !== fontSelect) fontSelect.value = cfg.font;
    const colorInput = document.getElementById('wmark-color-input');
    if (colorInput && document.activeElement !== colorInput) colorInput.value = cfg.color;

    applyCameraWatermarkToEl(document.getElementById('drawer-camera-watermark'), cfg, true);
    const liveShouldShow = (cfg.scope === 'always' || !!(state.cameraEnabled && state.cameraMode !== 'none')) && !state.blackout;
    applyCameraWatermarkToEl(document.getElementById('live-camera-watermark'), cfg, liveShouldShow);
    syncOperatorPreviewCameraOverlay();
  }

  function updateCameraWatermarkAndBroadcast(saveNow = true) {
    syncCameraWatermarkUI();
    broadcastDisplayState();
    if (saveNow) triggerAutoSave();
  }

  function initCameraWatermarkControls() {
    const btnToggle = document.getElementById('btn-cam-watermark-toggle');
    const drawer = document.getElementById('cam-watermark-drawer');
    if (btnToggle && drawer) {
      btnToggle.addEventListener('click', () => {
        state.cameraWatermarkDrawerOpen = !state.cameraWatermarkDrawerOpen;
        drawer.style.display = state.cameraWatermarkDrawerOpen ? 'flex' : 'none';
        btnToggle.classList.toggle('active', state.cameraWatermarkDrawerOpen);
        if (state.cameraWatermarkDrawerOpen && state.wcamDrawerOpen) {
          state.wcamDrawerOpen = false;
          const wcamDrawer = document.getElementById('wcam-setup-drawer');
          const wcamBtn = document.getElementById('btn-wcam-toggle');
          if (wcamDrawer) wcamDrawer.style.display = 'none';
          if (wcamBtn) wcamBtn.classList.remove('active');
          if (wcamDrawerPollTimer) {
            clearInterval(wcamDrawerPollTimer);
            wcamDrawerPollTimer = null;
          }
        }
        syncCameraWatermarkUI();
      });
    }

    document.querySelectorAll('[data-wmark-tab]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.cameraWatermarkTab = btn.dataset.wmarkTab || 'content';
        syncCameraWatermarkUI();
      });
    });

    document.querySelectorAll('[data-wmark-mode]').forEach(btn => {
      btn.addEventListener('click', () => {
        const m = btn.dataset.wmarkMode;
        if (m === 'off') {
          state.cameraWatermarkEnabled = false;
        } else {
          state.cameraWatermarkEnabled = true;
          state.cameraWatermarkMode = m === 'custom' ? 'custom' : 'default';
        }
        updateCameraWatermarkAndBroadcast(true);
      });
    });

    const textInput = document.getElementById('wmark-input-text');
    if (textInput) {
      textInput.addEventListener('input', (e) => {
        state.cameraWatermarkText = e.target.value;
        state.cameraWatermarkMode = 'custom';
        state.cameraWatermarkEnabled = true;
        updateCameraWatermarkAndBroadcast(true);
      });
    }

    const subInput = document.getElementById('wmark-input-sub');
    if (subInput) {
      subInput.addEventListener('input', (e) => {
        state.cameraWatermarkSubtext = e.target.value;
        state.cameraWatermarkMode = 'custom';
        state.cameraWatermarkEnabled = true;
        updateCameraWatermarkAndBroadcast(true);
      });
    }

    const btnUploadLogo = document.getElementById('btn-wmark-upload-logo');
    if (btnUploadLogo) {
      btnUploadLogo.addEventListener('click', async () => {
        if (!window.zionApi || !window.zionApi.openFileDialog) return;
        const res = await window.zionApi.openFileDialog({
          title: 'Select Church / Ministry Watermark Image',
          filters: [
            { name: 'Image Files (PNG, SVG, JPG, WEBP)', extensions: ['png', 'svg', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'avif'] },
            { name: 'All Files (*.*)', extensions: ['*'] }
          ]
        });
        if (res && !res.canceled && res.filePaths && res.filePaths.length > 0) {
          state.cameraWatermarkImage = res.filePaths[0];
          state.cameraWatermarkMode = 'custom';
          state.cameraWatermarkEnabled = true;
          updateCameraWatermarkAndBroadcast(true);
          showToast('🖼️ Custom watermark image applied');
        }
      });
    }

    const btnClearLogo = document.getElementById('btn-wmark-clear-logo');
    if (btnClearLogo) {
      btnClearLogo.addEventListener('click', () => {
        state.cameraWatermarkImage = '';
        updateCameraWatermarkAndBroadcast(true);
      });
    }

    const bindPillGroup = (selector, attr, prop, transform = v => v) => {
      document.querySelectorAll(selector).forEach(btn => {
        btn.addEventListener('click', () => {
          state[prop] = transform(btn.dataset[attr]);
          updateCameraWatermarkAndBroadcast(true);
        });
      });
    };
    bindPillGroup('[data-wmark-pos]', 'wmarkPos', 'cameraWatermarkPosition');
    bindPillGroup('[data-wmark-shape]', 'wmarkShape', 'cameraWatermarkLogoShape');
    bindPillGroup('[data-wmark-layout]', 'wmarkLayout', 'cameraWatermarkLayout');
    bindPillGroup('[data-wmark-scope]', 'wmarkScope', 'cameraWatermarkScope');
    bindPillGroup('[data-wmark-style]', 'wmarkStyle', 'cameraWatermarkStyle');
    bindPillGroup('[data-wmark-weight]', 'wmarkWeight', 'cameraWatermarkWeight', v => Number(v) || 400);

    const scaleSlider = document.getElementById('wmark-scale-slider');
    if (scaleSlider) {
      scaleSlider.addEventListener('input', (e) => {
        state.cameraWatermarkScale = Math.max(0.6, Math.min(1.8, (Number(e.target.value) || 100) / 100));
        updateCameraWatermarkAndBroadcast(true);
      });
    }

    const marginSlider = document.getElementById('wmark-margin-slider');
    if (marginSlider) {
      marginSlider.addEventListener('input', (e) => {
        state.cameraWatermarkMargin = Math.max(8, Math.min(120, Number(e.target.value) || 30));
        updateCameraWatermarkAndBroadcast(true);
      });
    }

    const opSlider = document.getElementById('wmark-opacity-slider');
    if (opSlider) {
      opSlider.addEventListener('input', (e) => {
        state.cameraWatermarkOpacity = Math.max(0.15, Math.min(1, (Number(e.target.value) || 88) / 100));
        updateCameraWatermarkAndBroadcast(true);
      });
    }

    const fontSelect = document.getElementById('wmark-font-select');
    if (fontSelect) {
      fontSelect.addEventListener('change', (e) => {
        state.cameraWatermarkFont = e.target.value || 'Inter';
        updateCameraWatermarkAndBroadcast(true);
      });
    }

    const colorInput = document.getElementById('wmark-color-input');
    if (colorInput) {
      colorInput.addEventListener('input', (e) => {
        state.cameraWatermarkColor = e.target.value || '#f8fafc';
        updateCameraWatermarkAndBroadcast(true);
      });
    }

    document.querySelectorAll('[data-wmark-color]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.cameraWatermarkColor = btn.dataset.wmarkColor || '#f8fafc';
        updateCameraWatermarkAndBroadcast(true);
      });
    });

    // Interactive Drag-to-Position directly on the preview stage
    const stage = document.getElementById('wmark-preview-stage');
    if (stage) {
      let isDragging = false;
      const moveFromEvent = (ev, persistNow) => {
        const rect = stage.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const pctX = Math.max(8, Math.min(92, ((ev.clientX - rect.left) / rect.width) * 100));
        const pctY = Math.max(10, Math.min(90, ((ev.clientY - rect.top) / rect.height) * 100));
        state.cameraWatermarkPosition = 'custom';
        state.cameraWatermarkCustomX = Math.round(pctX * 10) / 10;
        state.cameraWatermarkCustomY = Math.round(pctY * 10) / 10;
        updateCameraWatermarkAndBroadcast(persistNow);
      };
      stage.addEventListener('mousedown', (ev) => {
        isDragging = true;
        stage.classList.add('dragging');
        moveFromEvent(ev, false);
      });
      window.addEventListener('mousemove', (ev) => {
        if (!isDragging) return;
        moveFromEvent(ev, false);
      });
      window.addEventListener('mouseup', (ev) => {
        if (!isDragging) return;
        isDragging = false;
        stage.classList.remove('dragging');
        moveFromEvent(ev, true);
      });
    }

    const btnClear = document.getElementById('btn-wmark-clear');
    if (btnClear) {
      btnClear.addEventListener('click', () => {
        state.cameraWatermarkEnabled = false;
        updateCameraWatermarkAndBroadcast(true);
        showToast('Watermark cleared from camera output');
      });
    }

    const btnReset = document.getElementById('btn-wmark-reset');
    if (btnReset) {
      btnReset.addEventListener('click', () => {
        state.cameraWatermarkEnabled = true;
        state.cameraWatermarkMode = 'default';
        state.cameraWatermarkLogoShape = 'rounded';
        state.cameraWatermarkLayout = 'row';
        state.cameraWatermarkStyle = 'glass';
        state.cameraWatermarkPosition = 'bottom-right';
        state.cameraWatermarkCustomX = 88;
        state.cameraWatermarkCustomY = 88;
        state.cameraWatermarkScale = 1.0;
        state.cameraWatermarkMargin = 30;
        state.cameraWatermarkFont = 'Inter';
        state.cameraWatermarkWeight = 400;
        state.cameraWatermarkColor = '#f8fafc';
        state.cameraWatermarkOpacity = 0.88;
        state.cameraWatermarkScope = 'cameras';
        updateCameraWatermarkAndBroadcast(true);
        showToast('Restored default ZionCast watermark');
      });
    }
  }

  function syncCameraStabilizerUI() {
    const lvl = normalizeStabilizationLevel(state.cameraStabilization);
    state.cameraStabilization = lvl;
    const group = document.getElementById('cam-stabilizer-group');
    const ind = document.getElementById('cam-stab-indicator');
    if (group) group.classList.toggle('active', lvl !== 'off');
    if (ind) ind.classList.toggle('active', lvl !== 'off');
    document.querySelectorAll('[data-cam-stab]').forEach(btn => {
      const btnLvl = normalizeStabilizationLevel(btn.dataset.camStab);
      btn.classList.toggle('active', btnLvl === lvl);
    });
  }

  function initCameraStabilizerControls() {
    const labels = {
      off: 'Off (Full frame)',
      light: 'Light (8% crop)',
      medium: 'Medium (14% crop)',
      strong: 'Strong (22% crop)'
    };
    document.querySelectorAll('[data-cam-stab]').forEach(btn => {
      btn.addEventListener('click', () => {
        const next = normalizeStabilizationLevel(btn.dataset.camStab);
        if (state.cameraStabilization === next) return;
        state.cameraStabilization = next;
        syncCameraStabilizerUI();
        syncAllMonitorStabilizers();
        broadcastDisplayState();
        triggerAutoSave();
        showToast(`Anti-Shake: ${labels[next] || next}`);
      });
    });
  }

  function parseCameraDeviceInfo(device, index) {
    const devId = device && device.deviceId ? String(device.deviceId) : '';
    if (devId.startsWith('wcam-vdo:')) {
      const slot = devId.split(':')[1] || '1';
      return {
        deviceId: devId,
        rawLabel: device.label || `Wi-Fi Phone Cam ${slot} (Zero-Cert)`,
        cleanName: `Wi-Fi Phone Cam ${slot} (Zero-Cert)`,
        typeBadge: 'Zero-Cert Wi-Fi',
        camNumber: parseInt(slot, 10) || (index + 1),
        isIriun: false
      };
    }
    if (devId.startsWith('wcam-offline:')) {
      const slot = devId.split(':')[1] || '1';
      return {
        deviceId: devId,
        rawLabel: device.label || `Wi-Fi Phone Cam ${slot} (Offline)`,
        cleanName: device.label || `Wi-Fi Phone Cam ${slot} (Offline)`,
        typeBadge: 'Offline Wi-Fi HTTPS',
        camNumber: parseInt(slot, 10) || (index + 1),
        isIriun: false
      };
    }
    const rawLabel = (device && device.label ? device.label : '').trim();
    const low = rawLabel.toLowerCase();
    let cleanName = rawLabel || ('Camera ' + (index + 1));
    let typeBadge = 'USB Camera';
    let camNumber = index + 1;
    let isIriun = false;

    if (low.includes('iriun') || low.includes('irium')) {
      isIriun = true;
      typeBadge = 'Iriun Wireless Cam';
      const numMatch = rawLabel.match(/#\s*(\d+)|(?:cam(?:era)?\s*)(\d+)|\((\d+)\)/i);
      if (numMatch) {
        camNumber = parseInt(numMatch[1] || numMatch[2] || numMatch[3], 10);
      } else {
        camNumber = 1;
      }
      cleanName = 'Iriun Webcam (Cam ' + camNumber + ')';
    } else if (low.includes('droidcam') || low.includes('droid')) {
      typeBadge = 'DroidCam Wireless';
      const numMatch = rawLabel.match(/#\s*(\d+)|(?:source\s*)(\d+)|\((\d+)\)/i);
      camNumber = numMatch ? parseInt(numMatch[1] || numMatch[2] || numMatch[3], 10) : (index + 1);
      cleanName = 'DroidCam Video (Cam ' + camNumber + ')';
    } else if (low.includes('camo')) {
      typeBadge = 'Camo Studio';
      cleanName = 'Camo Studio Cam';
    } else if (low.includes('obs')) {
      typeBadge = 'OBS Studio';
      cleanName = 'OBS Virtual Camera';
    } else if (low.includes('capture') || low.includes('elgato') || low.includes('cam link') || low.includes('atem') || low.includes('hdmi')) {
      typeBadge = 'HDMI Capture';
      cleanName = 'HDMI Video Capture';
    }

    return {
      deviceId: device ? device.deviceId : '',
      rawLabel: rawLabel,
      cleanName: cleanName,
      typeBadge: typeBadge,
      camNumber: camNumber,
      isIriun: isIriun
    };
  }

  let cameraCardStreams = new Map(); // deviceId -> MediaStream (shared across card, preview, and live monitors)
  let cameraFrameStats = new Map();  // deviceId -> { isDarkPhone: boolean, res: string }
  let cameraWatchdogTimer = null;

  function stopAllCameraCardStreams(keepActiveTvStream = true) {
    cameraCardStreams.forEach((stream, devId) => {
      if (keepActiveTvStream && state.cameraEnabled && devId === state.cameraDeviceId) {
        return;
      }
      if (stream && stream.getTracks) {
        stream.getTracks().forEach(t => t.stop());
      }
      cameraCardStreams.delete(devId);
    });
  }

  async function acquireSharedCameraStream(deviceId) {
    if (!deviceId) return null;
    const existing = cameraCardStreams.get(deviceId);
    if (existing && existing.getVideoTracks().some(t => t.readyState === 'live')) {
      return existing;
    }
    let stream = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { deviceId: { exact: deviceId }, width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 30 } },
        audio: false
      });
    } catch (_) {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { deviceId: { exact: deviceId }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false
      });
    }
    cameraCardStreams.set(deviceId, stream);
    const vTrack = stream && stream.getVideoTracks ? stream.getVideoTracks()[0] : null;
    if (vTrack) {
      vTrack.onended = () => {
        if (cameraCardStreams.get(deviceId) === stream) {
          cameraCardStreams.delete(deviceId);
        }
        if (state.cameraEnabled && state.cameraDeviceId === deviceId && !String(deviceId).startsWith('wcam-')) {
          setTimeout(async () => {
            if (!(state.cameraEnabled && state.cameraDeviceId === deviceId)) return;
            try {
              const recovered = await acquireSharedCameraStream(deviceId);
              if (recovered) {
                setMonitorVideoStream(liveVideoStream, recovered);
                if (selectedViewfinderDeviceId === deviceId) setMonitorVideoStream(previewVideoStream, recovered);
                if (wcamRelayChan) wcamRelayChan.postMessage({ type: 'relay-renegotiate', deviceId });
              }
            } catch (_) {}
          }, 900);
        }
      };
    }
    return stream;
  }

  // Analyze a 64x48 frame from a video element to distinguish real connected cameras from idle splash screens
  function analyzeVideoFrame(ctx, v, f1, f2, label = '', appStatus = null) {
    const totalPixels = 64 * 48;
    let blackPixels = 0;
    let outerBlackPixels = 0;
    let outerTotal = 0;
    let centerTotal = 0;
    let totalBrightness = 0;
    let outerBrightness = 0;
    let centerBrightness = 0;
    let orangeCatPixels = 0;
    let diffPixels2 = 0;
    const colorBuckets = new Set();
    const outerColorBuckets = new Set();

    for (let y = 0; y < 48; y++) {
      for (let x = 0; x < 64; x++) {
        const i = (y * 64 + x) * 4;
        const r = f2[i], g = f2[i + 1], b = f2[i + 2];
        const isOuter = (x < 16 || x >= 48 || y < 12 || y >= 36);
        const isBlack = (r < 16 && g < 16 && b < 16);
        const br = (r + g + b) / 3;
        const bucket = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);

        colorBuckets.add(bucket);
        if (isBlack) blackPixels++;
        totalBrightness += br;

        if (isOuter) {
          outerTotal++;
          if (isBlack) outerBlackPixels++;
          outerBrightness += br;
          outerColorBuckets.add(bucket);
        } else {
          centerTotal++;
          centerBrightness += br;
          // Iriun orange cat signature in center: orange fur pixels (R > 120, G > 45, B < 60, R - B > 70)
          if (r > 120 && g > 45 && b < 60 && (r - b) > 70) {
            orangeCatPixels++;
          }
        }

        if (f1) {
          const d = Math.abs(f1[i] - r) + Math.abs(f1[i + 1] - g) + Math.abs(f1[i + 2] - b);
          if (d > 2) diffPixels2++;
        }
      }
    }

    const blackRatio = blackPixels / totalPixels;
    const avgBr = totalBrightness / totalPixels;
    const outerBr = outerBrightness / outerTotal;
    const centerBr = centerBrightness / centerTotal;
    const uniqueColors = colorBuckets.size;
    const outerUniqueColors = outerColorBuckets.size;
    const fluct2 = f1 ? (diffPixels2 / totalPixels) : 0;
    const lowLabel = (label || '').toLowerCase();

    // 1. Iriun Disconnected Splash ("Looking for the phone..." with orange cat on black backdrop):
    const isIriunDevice = lowLabel.includes('iriun') || lowLabel.includes('irium');
    const hasIriunCatSplash = (outerBr < 3.0 && outerUniqueColors <= 2) && (orangeCatPixels >= 1 || centerBr >= 1.5);
    if (isIriunDevice && hasIriunCatSplash) {
      return { isLive: false, isDarkPhone: false };
    }

    // 2. Centered placeholder icon/text on flat 1-color background (HP closed shutter icon, Camo grey spinner, DroidCam start screen):
    const hasCenteredPlaceholderLogo = (outerUniqueColors <= 2) && (Math.abs(centerBr - outerBr) >= 3.0 || (uniqueColors <= 4 && avgBr > 40));
    if (hasCenteredPlaceholderLogo) {
      return { isLive: false, isDarkPhone: false };
    }

    // 3. Virtual splitter static wallpaper (SplitCam, ManyCam, XSplit, OBS static):
    if (/splitcam|manycam|xsplit|vcam|obs/i.test(lowLabel) && fluct2 < 0.005) {
      return { isLive: false, isDarkPhone: false };
    }

    // 4. Completely uniform pure-black frame (blackRatio > 0.96, uniqueColors <= 2):
    if (blackRatio > 0.96 && uniqueColors <= 2) {
      // On Iriun, disconnected slots ALWAYS display the Orange Cat (caught in step 1).
      // The ONLY time an Iriun slot has zero orange cat pixels and pure black is when a phone IS connected to that slot and resting on a dark surface!
      if (isIriunDevice && !hasIriunCatSplash && (!appStatus || appStatus.iriunRunning)) {
        return { isLive: true, isDarkPhone: true };
      }
      return { isLive: false, isDarkPhone: false };
    }

    return { isLive: true, isDarkPhone: avgBr < 4.0 };
  }

  const cameraSignalCache = new Map(); // deviceId -> { isLive: boolean, time: number }
  let isEnumeratingCameras = false;
  let currentEnumPromise = null;
  let pendingForceRescan = false;

  async function probeCameraSignal(deviceId, label = '', forceRefresh = false, appStatus = null) {
    if (!forceRefresh) {
      const cached = cameraSignalCache.get(deviceId);
      if (cached && (Date.now() - cached.time < 8000)) {
        return cached.isLive;
      }
    }

    let stream = null;
    let wasExistingStream = false;
    try {
      const existing = cameraCardStreams.get(deviceId);
      if (existing && existing.getVideoTracks().some(t => t.readyState === 'live')) {
        // NEVER risk killing or falsely dropping a live on-air hardware camera during background watchdog scans
        if (state.cameraEnabled && state.cameraDeviceId === deviceId) {
          cameraSignalCache.set(deviceId, { isLive: true, time: Date.now() });
          return true;
        }
        stream = existing;
        wasExistingStream = true;
      } else {
        // Open at unified 1920x1080 Full HD so Chromium VideoCaptureService shares one crisp 1080p session across all monitors!
        stream = await Promise.race([
          navigator.mediaDevices.getUserMedia({
            video: { deviceId: { exact: deviceId }, width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 30 } },
            audio: false
          }),
          new Promise((_, reject) => setTimeout(() => reject(new Error('Camera open timeout')), 3500))
        ]);
      }

      const v = document.createElement('video');
      v.muted = true;
      v.playsInline = true;
      v.srcObject = stream;
      await Promise.race([
        v.play(),
        new Promise((_, reject) => setTimeout(() => reject(new Error('Video play timeout')), 2000))
      ]);

      const c = document.createElement('canvas');
      c.width = 64;
      c.height = 48;
      const ctx = c.getContext('2d', { willReadFrequently: true });

      // Wait up to 450ms for the camera hardware / DirectShow graph to deliver its first decoded frame
      let f1 = null;
      const maxAttempts = wasExistingStream ? 1 : 5;
      for (let attempt = 0; attempt < maxAttempts; attempt++) {
        await new Promise(r => setTimeout(r, wasExistingStream ? 40 : 90));
        ctx.drawImage(v, 0, 0, 64, 48);
        f1 = ctx.getImageData(0, 0, 64, 48).data;
        let nonZero = 0;
        for (let i = 0; i < f1.length; i += 4) {
          if (f1[i] > 10 || f1[i + 1] > 10 || f1[i + 2] > 10) nonZero++;
        }
        if (nonZero > 4) break;
      }

      await new Promise(r => setTimeout(r, 120));
      ctx.drawImage(v, 0, 0, 64, 48);
      const f2 = ctx.getImageData(0, 0, 64, 48).data;

      const analysis = analyzeVideoFrame(ctx, v, f1, f2, label, appStatus);
      const isLive = analysis.isLive;
      const resStr = (v.videoWidth || 1280) + '×' + (v.videoHeight || 720) + ' HD';

      v.srcObject = null;

      if (isLive) {
        // KEEP stream open in cameraCardStreams so cards and monitors bind in 0ms without reopening DirectShow!
        cameraCardStreams.set(deviceId, stream);
        cameraFrameStats.set(deviceId, { isDarkPhone: analysis.isDarkPhone, res: resStr });
      } else {
        if (!(state.cameraEnabled && state.cameraDeviceId === deviceId)) {
          stream.getTracks().forEach(t => t.stop());
          cameraCardStreams.delete(deviceId);
        }
        cameraFrameStats.delete(deviceId);
      }

      cameraSignalCache.set(deviceId, { isLive, time: Date.now() });
      return isLive;
    } catch (e) {
      if (stream && !wasExistingStream) {
        try { stream.getTracks().forEach(t => t.stop()); } catch (_) {}
      }
      cameraSignalCache.set(deviceId, { isLive: false, time: Date.now() });
      return false;
    }
  }

  let lastAppStatusJson = '';

  function updateCameraStatusBadges(count) {
    if (cameraStatusBadge) {
      cameraStatusBadge.className = 'camera-status-pill';
      if (count > 0) {
        cameraStatusBadge.textContent = count + (count === 1 ? ' Connected' : ' Connected');
        cameraStatusBadge.style.color = '#34d399';
        cameraStatusBadge.style.background = 'rgba(16, 185, 129, 0.15)';
      } else {
        cameraStatusBadge.textContent = 'None Connected';
        cameraStatusBadge.classList.add('offline');
      }
    }

    if (labelCameraStatus) {
      if (state.cameraEnabled) {
        labelCameraStatus.textContent = `Camera: ${state.cameraMode.toUpperCase()} LIVE ON TV`;
      } else {
        labelCameraStatus.textContent = count > 0 ? ('Cameras: ' + count + ' Connected') : 'Cameras: None';
      }
    }
  }

  async function enumerateVideoDevices(forceRefresh = false) {
    if (isEnumeratingCameras && currentEnumPromise) {
      if (forceRefresh) pendingForceRescan = true;
      return currentEnumPromise;
    }
    isEnumeratingCameras = true;

    if (forceRefresh) {
      cameraSignalCache.clear();
    }

    currentEnumPromise = (async () => {
      try {
        const appStatus = (window.zionApi && window.zionApi.getCameraAppStatus)
          ? await window.zionApi.getCameraAppStatus()
          : null;
        if (appStatus) {
          lastAppStatusJson = JSON.stringify(appStatus);
        }

        let devices = await navigator.mediaDevices.enumerateDevices();
        let videoInputs = devices.filter(d => d.kind === 'videoinput');

        // Prime permission once if Chromium hasn't unlocked deviceIds/labels yet
        if (videoInputs.length > 0 && videoInputs.every(d => !d.deviceId && !d.label)) {
          try {
            const tempStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
            tempStream.getTracks().forEach(t => t.stop());
            devices = await navigator.mediaDevices.enumerateDevices();
            videoInputs = devices.filter(d => d.kind === 'videoinput');
          } catch (permErr) {
            console.warn('Camera permission prime skipped:', permErr);
          }
        }

        // Probe all video inputs in parallel AND progressively render live cameras as soon as they respond!
        const discoveredLive = [];
        await Promise.all(videoInputs.map(async (d) => {
          const isLive = await probeCameraSignal(d.deviceId, d.label || '', forceRefresh, appStatus);
          d.isLiveDevice = isLive;
          if (isLive) {
            discoveredLive.push(d);
            state.videoDevices = videoInputs.filter(v => v.isLiveDevice);
            if (!state.cameraDeviceId) {
              state.cameraDeviceId = d.deviceId;
              state.cameraDeviceLabel = d.label || '';
            }
            const totalCams = getAllCameraSources().length;
            updateCameraStatusBadges(totalCams);
            renderSidebarCameraList();
            if (state.cameraDisplaySectionOpen) {
              renderCameraDisplaySection();
            }
          }
        }));

        // CRITICAL: SHOW ONLY CAMERAS THAT ARE ACTUALLY CONNECTED & AVAILABLE!
        const availableOnly = videoInputs.filter(d => d.isLiveDevice);
        state.videoDevices = availableOnly;
        state.allRawDevices = videoInputs;

        // STRICT SAFETY: If active camera was set to an offline/disconnected device (hardware OR wireless), shut it down!
        const allAvailableNow = getAllCameraSources();
        const activeIsStillAvailable = state.cameraDeviceId && allAvailableNow.some(s => s.id === state.cameraDeviceId);
        if (!activeIsStillAvailable) {
          if (state.cameraEnabled) {
            state.cameraEnabled = false;
            state.cameraMode = 'none';
            state.wirelessCamViewUrl = '';
            setMonitorWcamIframe(liveWcamIframe, '');
            setMonitorVideoStream(liveVideoStream, null);
            if (!state.cameraDisplaySectionOpen || !selectedViewfinderDeviceId) {
              setMonitorWcamIframe(previewWcamIframe, '');
              setMonitorVideoStream(previewVideoStream, null);
            }
            broadcastDisplayState();
          }
          state.cameraDeviceId = allAvailableNow.length > 0 ? allAvailableNow[0].id : null;
          state.cameraDeviceLabel = allAvailableNow.length > 0 ? (allAvailableNow[0].cleanName || '') : '';
        }

        // Update hidden fallback select for backward compatibility
        if (cameraDeviceSelect) {
          cameraDeviceSelect.innerHTML = '';
          allAvailableNow.forEach(src => {
            const opt = document.createElement('option');
            opt.value = src.id;
            opt.textContent = src.cleanName || src.id;
            cameraDeviceSelect.appendChild(opt);
          });
          if (state.cameraDeviceId) {
            cameraDeviceSelect.value = state.cameraDeviceId;
          }
        }

        renderSidebarCameraList();

        if (state.cameraDisplaySectionOpen) {
          renderCameraDisplaySection();
        }

        updateCameraStatusBadges(allAvailableNow.length);
      } catch (err) {
        console.warn('Could not enumerate video hardware:', err);
      } finally {
        isEnumeratingCameras = false;
        currentEnumPromise = null;
        if (pendingForceRescan) {
          pendingForceRescan = false;
          enumerateVideoDevices(true);
        }
      }
    })();

    return currentEnumPromise;
  }

  function renderSidebarCameraList() {
    const list = document.getElementById('sidebar-camera-list');
    if (!list) return;

    const available = getAllCameraSources();
    list.innerHTML = '';

    if (available.length === 0) {
      list.innerHTML = `
        <div class="sidebar-cam-empty">
          <div style="font-size: 1.6rem; margin-bottom: 6px;">📱</div>
          <div style="font-size: 0.82rem; font-weight: 800; color: #fff;">No Camera Connected</div>
          <div style="font-size: 0.72rem; color: #94a3b8; line-height: 1.45; margin: 4px 0 12px 0;">
            Connect a phone directly over Wi-Fi (Zero-Cert or Offline), open <strong>Iriun / Camo</strong>, or plug in USB.
          </div>
          <button id="btn-sidebar-wifi-cam" class="btn-fast" style="padding: 6px 14px; font-size: 0.75rem; background: #0284c7; color: #fff; border-color: #38bdf8; font-weight: 800; margin-bottom: 6px;">
            📱 Connect Wi-Fi Phone Cam
          </button>
          <button id="btn-sidebar-rescan" class="btn-fast" style="padding: 6px 14px; font-size: 0.75rem; background: #10b981; color: #fff; border-color: #059669; font-weight: 800;">
            🔄 Scan for Cameras
          </button>
        </div>
      `;
      const btnWifi = document.getElementById('btn-sidebar-wifi-cam');
      if (btnWifi) btnWifi.addEventListener('click', () => {
        openCameraDisplaySection();
        const drawer = document.getElementById('wcam-setup-drawer');
        const btnToggle = document.getElementById('btn-wcam-toggle');
        state.wcamDrawerOpen = true;
        if (drawer) drawer.style.display = 'flex';
        if (btnToggle) btnToggle.classList.add('active');
        refreshWcamSetupDrawer();
      });
      const btnScan = document.getElementById('btn-sidebar-rescan');
      if (btnScan) btnScan.addEventListener('click', () => enumerateVideoDevices(true));
      return;
    }

    available.forEach((src) => {
      const isLiveOnTv = state.cameraEnabled && (state.cameraDeviceId === src.id || (src.rawLabel && state.cameraDeviceLabel === src.rawLabel));
      const isPreviewing = selectedViewfinderDeviceId === src.id;

      const card = document.createElement('div');
      card.className = 'sidebar-cam-card';
      if (isLiveOnTv) card.classList.add('live-on-tv');
      if (isPreviewing) card.classList.add('selected-source');

      card.innerHTML = `
        <div class="sidebar-cam-info">
          <div class="sidebar-cam-name" title="${escapeHtml(src.rawLabel || src.cleanName)}">
            <span>${src.icon}</span>
            <span>${escapeHtml(src.cleanName)}</span>
          </div>
          <span class="sidebar-cam-badge ${isLiveOnTv ? 'live' : 'ready'}">
            ${isLiveOnTv ? (state.cameraMode === 'preacher' ? '🔴 ON TV' : '🎵 WORSHIP') : '🟢 READY'}
          </span>
        </div>
        <div class="sidebar-cam-actions">
          <button class="btn-sidebar-cam-preview">👁️ Preview</button>
          <button class="btn-sidebar-cam-live">
            ${isLiveOnTv ? '⏹️ Remove from TV' : '📺 Add to TV'}
          </button>
        </div>
      `;

      const btnPreview = card.querySelector('.btn-sidebar-cam-preview');
      if (btnPreview) {
        btnPreview.addEventListener('click', (e) => {
          e.stopPropagation();
          openCameraDisplaySection();
          setViewfinderCamera(src.id, src.rawLabel || src.cleanName);
        });
      }

      const btnLive = card.querySelector('.btn-sidebar-cam-live');
      if (btnLive) {
        btnLive.addEventListener('click', (e) => {
          e.stopPropagation();
          if (isLiveOnTv) {
            updateCameraMode('none');
          } else {
            switchCameraSource(src.id, src.rawLabel || src.cleanName, 'preacher');
          }
          renderSidebarCameraList();
          if (state.cameraDisplaySectionOpen) renderCameraDisplaySection();
        });
      }

      card.addEventListener('click', () => {
        openCameraDisplaySection();
        setViewfinderCamera(src.id, src.rawLabel || src.cleanName);
      });

      list.appendChild(card);
    });
  }

  async function updateCameraMode(mode) {
    state.cameraMode = mode;
    state.cameraEnabled = mode !== 'none';

    camModeButtons.forEach(btn => {
      btn.classList.toggle('active', btn.dataset.mode === mode);
    });

    const btnRemoveTvToolbar = document.getElementById('btn-vf-remove-tv');
    if (btnRemoveTvToolbar) {
      btnRemoveTvToolbar.style.display = state.cameraEnabled ? 'inline-flex' : 'none';
    }

    if (state.cameraEnabled) {
      if (state.backgroundType === 'youtube' || state.youtubeActive) {
        state.youtubeActive = false;
        state.youtubeVideoId = '';
        state.backgroundType = 'procedural';
        const prevYtOverlay = document.getElementById('preview-youtube-overlay');
        if (prevYtOverlay) prevYtOverlay.classList.remove('active');
        const liveYtOverlay = document.getElementById('live-youtube-overlay');
        if (liveYtOverlay) liveYtOverlay.classList.remove('active');
        if (activeYoutubeBar) activeYoutubeBar.style.display = 'none';
      }

      state.blackout = false;
      if (btnFastBlackout) btnFastBlackout.classList.remove('active-blackout');

      const allSources = getAllCameraSources();
      const matchedSrc = allSources.find(s => s.id === state.cameraDeviceId) || allSources[0];
      if (matchedSrc) {
        if (!state.cameraDeviceId) state.cameraDeviceId = matchedSrc.id;
        if (!state.cameraDeviceLabel) state.cameraDeviceLabel = matchedSrc.cleanName;
      }

      if (state.cameraDeviceId) {
        activeControlCameraId = state.cameraDeviceId;
        state.wirelessCamViewUrl = await bindSourceToMonitor(state.cameraDeviceId, 'both');
      } else {
        state.wirelessCamViewUrl = '';
      }

      if (labelCameraStatus) labelCameraStatus.textContent = `Camera: ${mode.toUpperCase()} LIVE ON TV`;
      const statusCamInfo = document.getElementById('status-camera-info');
      if (statusCamInfo) statusCamInfo.style.display = 'inline-flex';
    } else {
      activeControlCameraId = null;
      state.wirelessCamViewUrl = '';
      setMonitorWcamIframe(liveWcamIframe, '');
      setMonitorVideoStream(liveVideoStream, null);
      if (!state.cameraDisplaySectionOpen || !selectedViewfinderDeviceId) {
        setMonitorWcamIframe(previewWcamIframe, '');
        setMonitorVideoStream(previewVideoStream, null);
      }
      if (labelCameraStatus) {
        const count = getAllCameraSources().length;
        labelCameraStatus.textContent = count > 0 ? ('Cameras: ' + count + ' Connected') : 'Cameras: None';
      }
      const statusCamInfo = document.getElementById('status-camera-info');
      if (statusCamInfo) statusCamInfo.style.display = 'none';
    }

    renderSidebarCameraList();
    if (state.cameraDisplaySectionOpen) {
      renderCameraDisplaySection();
    }
    if (typeof syncOperatorPreviewCameraOverlay === 'function') {
      syncOperatorPreviewCameraOverlay();
    }
    broadcastDisplayState();
    triggerAutoSave();
  }

  // =========================================================================
  // 6. REAL-TIME BROADCAST SYNCHRONIZER
  // =========================================================================
  function broadcastDisplayState() {
    syncControlWcamPeersForLiveState();
    let activeSlide = null;
    if (state.activeItem && state.activeItem.slides && state.activeItem.slides[state.activeSlideIndex]) {
      const s = state.activeItem.slides[state.activeSlideIndex];
      activeSlide = {
        label: s.label || '',
        body: s.body || '',
        isDualComparison: !!s.isDualComparison,
        dualPrimary: s.dualPrimary || null,
        dualSecondary: s.dualSecondary || null,
        index: state.activeSlideIndex + 1,
        total: state.activeItem.slides.length
      };
    }

    const payload = {
      activeSlide,
      activeItem: state.activeItem ? {
        title: state.activeItem.title,
        type: state.activeItem.type || state.activeItemSource || ''
      } : null,
      presentationMode: state.presentationMode,
      lyricsAnimation: state.lyricsAnimation,
      blackout: state.blackout,
      clearText: state.clearText,
      themeOnly: state.themeOnly,
      fontSize: state.fontSize,
      fontFamily: state.fontFamily,
      fontColor: state.fontColor,
      strokeWidth: state.strokeWidth,
      strokeColor: state.strokeColor,
      dropShadow: state.dropShadow,
      textAlign: state.textAlign,
      backgroundType: state.backgroundType,
      backgroundId: state.backgroundId,
      customBgUrl: state.customBgUrl,
      videoMuted: !!state.videoMuted,
      videoPaused: !!state.videoPaused,
      videoLoop: state.videoLoop !== false,
      videoVolume: typeof state.videoVolume === 'number' ? state.videoVolume : 1.0,
      videoRestartSeq: state.videoRestartSeq || 0,
      videoPlaybackRate: Math.max(0.25, Math.min(2.0, Number(state.videoPlaybackRate) || 1.0)),
      videoBgScrimOpacity: typeof state.videoBgScrimOpacity === 'number' ? Math.max(0, Math.min(0.85, state.videoBgScrimOpacity)) : 0.42,
      videoAudioSinkId: state.videoAudioSinkId || '',
      cameraEnabled: state.cameraEnabled,
      cameraMode: state.cameraMode,
      cameraDeviceId: state.cameraDeviceId,
      cameraDeviceLabel: state.cameraDeviceLabel || '',
      cameraFade: state.cameraFade !== false,
      wirelessCamViewUrl: state.wirelessCamViewUrl || '',
      prewarmCamDeviceId: (() => {
        if (!state.cameraDisplaySectionOpen) return '';
        const candId = selectedViewfinderDeviceId || (getAllCameraSources().find(s => s.kind !== 'hardware') || {}).id || '';
        return (String(candId).startsWith('wcam-vdo:') || String(candId).startsWith('wcam-offline:')) ? candId : '';
      })(),
      prewarmWcamUrl: (() => {
        if (!state.cameraDisplaySectionOpen) return '';
        const candId = selectedViewfinderDeviceId || (getAllCameraSources().find(s => s.kind === 'vdo') || {}).id || '';
        if (String(candId).startsWith('wcam-vdo:')) {
          return getVdoViewUrl(String(candId).split(':')[1] || '1');
        }
        return '';
      })(),
      cameraOpacity: state.cameraOpacity,
      cameraStabilization: normalizeStabilizationLevel(state.cameraStabilization),
      ...getCameraWatermarkPayload(),
      bannerText: state.bannerText,
      bannerActive: state.bannerActive,
      bannerStyle: state.bannerStyle || 'urgent-red',
      bannerLayout: state.bannerLayout || 'bar',
      bannerAutoDismiss: state.bannerAutoDismiss || 0,
      brightness: typeof state.brightness === 'number' ? state.brightness : 100,
      youtubeVideoId: state.youtubeVideoId || '',
      youtubeUrl: state.youtubeUrl || '',
      youtubeTitle: state.youtubeTitle || '',
      youtubeMuted: !!state.youtubeMuted,
      youtubeActive: !!state.youtubeActive,
      showClockOnTv: !!state.showClockOnTv,
      countdownActive: !!countdownProjected,
      countdownRunning: !!countdownRunning,
      countdownRemaining: Math.floor(countdownRemainingSec),
      countdownTotal: Math.floor(countdownTotalSec),
      countdownTitle: countdownTitleText || 'Service Begins In',
      countdownPosition: countdownPosition || 'top-right',
      countdownSize: countdownSize || 'compact',
      countdownSub: countdownSubText || 'Welcome to Worship'
    };

    // 1. Electron IPC Send (primary zero-overhead channel; only use BroadcastChannel fallback when IPC is absent)
    if (window.zionApi && window.zionApi.sendToDisplay) {
      window.zionApi.sendToDisplay(payload);
    } else if (syncChannel) {
      syncChannel.postMessage(payload);
    }

    // Update Local Live Monitor Mirror
    updateLiveMonitorMirror(payload);

    // Synchronize Connected Mobile Wi-Fi Remotes
    syncRemoteStatus();
  }

  function updateLiveMonitorMirror(payload) {
    if (payload.blackout) {
      liveBlackoutOverlay.classList.add('active');
    } else {
      liveBlackoutOverlay.classList.remove('active');
    }

    const bVal = typeof payload.brightness === 'number' ? Math.max(0, Math.min(200, payload.brightness)) : 100;
    const liveScrim = document.querySelector('#live-screen-box .monitor-dark-scrim');

    if (bVal <= 100) {
      if (liveDimmerOverlay) {
        liveDimmerOverlay.style.opacity = (100 - bVal) / 100;
      }
      if (liveCanvas) liveCanvas.style.filter = 'none';
      if (liveVideoStream) liveVideoStream.style.filter = 'none';
      if (liveWcamIframe) liveWcamIframe.style.filter = 'none';
      if (liveScrim) liveScrim.style.opacity = '1';
    } else {
      if (liveDimmerOverlay) {
        liveDimmerOverlay.style.opacity = '0';
      }
      const boostFactor = bVal / 100;
      const boostFilter = `brightness(${boostFactor}) contrast(${1 + (boostFactor - 1) * 0.15}) saturate(${1 + (boostFactor - 1) * 0.1})`;
      if (liveCanvas) liveCanvas.style.filter = boostFilter;
      if (liveVideoStream) liveVideoStream.style.filter = boostFilter;
      if (liveWcamIframe) liveWcamIframe.style.filter = boostFilter;
      if (liveScrim) {
        const extraRatio = (bVal - 100) / 100;
        liveScrim.style.opacity = Math.max(0.15, 1 - extraRatio * 0.75);
      }
    }

    if (payload.clearText || payload.themeOnly || payload.blackout || !payload.activeSlide) {
      liveTextTitle.style.opacity = '0';
      liveTextBody.style.opacity = '0';
    } else {
      liveTextTitle.style.opacity = '1';
      liveTextBody.style.opacity = '1';
      const pTitle = payload.activeItem ? (payload.activeItem.title || '').trim() : '';
      const pLabel = payload.activeSlide ? (payload.activeSlide.label || '').trim() : '';
      if (pTitle && pLabel) {
        liveTextTitle.textContent = (pTitle.toLowerCase() === pLabel.toLowerCase()) ? pTitle : `${pTitle} • ${pLabel}`;
      } else {
        liveTextTitle.textContent = pTitle || pLabel;
      }
      const liveTextSub = document.getElementById('live-text-subtitle');
      if (liveTextSub) {
        const sub = (payload.activeSlide && payload.activeSlide.subtitle) || (payload.activeItem && payload.activeItem.subtitle) || '';
        if (sub && !payload.clearText && !payload.themeOnly && !payload.blackout) {
          liveTextSub.textContent = sub;
          liveTextSub.classList.add('active');
          liveTextSub.style.display = 'block';
        } else {
          liveTextSub.textContent = '';
          liveTextSub.classList.remove('active');
          liveTextSub.style.display = 'none';
        }
      }
      liveTextBody.textContent = payload.activeSlide.body;
      liveTextBody.style.fontFamily = payload.fontFamily;
      liveTextBody.style.color = payload.fontColor;
      liveTextBody.style.textAlign = payload.textAlign;
    }

    // Update status bar active reference
    if (payload.activeSlide) {
      labelActiveSlideRef.textContent = `${state.activeItem.title} (${payload.activeSlide.label})`;
    } else {
      labelActiveSlideRef.textContent = payload.blackout ? 'BLACKOUT' : (payload.clearText ? 'CLEARED' : 'None');
    }

    // Mirror Nursery / Congregation Alert Banner on Live Monitor
    const liveBanner = document.getElementById('live-banner-overlay');
    if (liveBanner) {
      if (payload.bannerActive && payload.bannerText) {
        const style = payload.bannerStyle || 'urgent-red';
        let icon = '📢';
        if (style === 'urgent-red') icon = '🚨';
        else if (style === 'amber-warning') icon = '⚠️';
        else if (style === 'royal-blue') icon = '📢';
        else if (style === 'celebration-green') icon = '🕊️';
        else if (style === 'obsidian-glass') icon = '✨';
        liveBanner.textContent = `${icon} ${payload.bannerText}`;
        liveBanner.className = `monitor-banner-overlay active ${style}`;
      } else {
        liveBanner.className = 'monitor-banner-overlay';
      }
    }

    // Mirror YouTube Live overlay & stream control bar
    const liveYtOverlay = document.getElementById('live-youtube-overlay');
    const liveYtThumb = document.getElementById('live-youtube-thumb');
    const activeYtBar = document.getElementById('active-youtube-bar');
    const labelActiveYtTitle = document.getElementById('label-active-youtube-title');

    if (payload.youtubeActive && payload.youtubeVideoId && !payload.blackout) {
      if (liveYtOverlay) {
        liveYtOverlay.classList.add('active');
        if (liveYtThumb) {
          liveYtThumb.src = `https://img.youtube.com/vi/${payload.youtubeVideoId}/hqdefault.jpg`;
        }
      }
      if (activeYtBar) {
        activeYtBar.style.display = 'flex';
        if (labelActiveYtTitle) {
          labelActiveYtTitle.textContent = payload.youtubeTitle || 'YouTube Live Stream';
        }
      }
    } else {
      if (liveYtOverlay) {
        liveYtOverlay.classList.remove('active');
      }
      if (activeYtBar && (!payload.youtubeActive || !payload.youtubeVideoId)) {
        activeYtBar.style.display = 'none';
      }
    }

    // Mirror Local Media Video Control Bar & Worship Loop Controls
    const activeVideoBar = document.getElementById('active-video-bar');
    const labelActiveVideoTitle = document.getElementById('label-active-video-title');
    const btnToggleVideoPlay = document.getElementById('btn-toggle-video-play');
    const btnToggleVideoMute = document.getElementById('btn-toggle-video-mute');
    const btnToggleVideoLoop = document.getElementById('btn-toggle-video-loop');
    const videoVolumeSlider = document.getElementById('video-volume-slider');
    const badgeVideoVolume = document.getElementById('badge-video-volume');
    const videoSpeedSelect = document.getElementById('video-speed-select');
    const videoScrimSlider = document.getElementById('video-scrim-slider');
    const badgeVideoScrim = document.getElementById('badge-video-scrim');
    const btnVideoLyricsMode = document.getElementById('btn-video-lyrics-mode');
    const liveMediaVideo = document.getElementById('live-media-video');

    const isVideoActive = payload.backgroundType === 'video' && !!payload.customBgUrl && !(payload.cameraEnabled && payload.cameraMode !== 'none');

    if (liveScrim && !(payload.cameraEnabled && payload.cameraMode !== 'none')) {
      if (isVideoActive) {
        const showLyricsLive = !(payload.clearText || payload.themeOnly || payload.blackout || !payload.activeSlide || !(payload.activeSlide.body || '').trim());
        const scrimAlpha = typeof payload.videoBgScrimOpacity === 'number' ? Math.max(0, Math.min(0.85, payload.videoBgScrimOpacity)) : 0.42;
        liveScrim.style.background = `rgba(0, 0, 0, ${scrimAlpha})`;
        liveScrim.style.opacity = showLyricsLive ? '1' : '0';
      } else {
        liveScrim.style.background = '';
      }
    }

    if (activeVideoBar) {
      if (isVideoActive) {
        activeVideoBar.style.display = 'flex';
        if (labelActiveVideoTitle) {
          const fallbackName = String(payload.customBgUrl).split(/[\\/]/).pop() || 'Media Video';
          labelActiveVideoTitle.textContent = state.videoTitle || (payload.activeItem && payload.activeItem.title) || fallbackName;
        }
        if (btnToggleVideoPlay) {
          btnToggleVideoPlay.textContent = payload.videoPaused ? '▶️ Play' : '⏸️ Pause';
        }
        if (btnToggleVideoMute) {
          if (payload.videoMuted) {
            btnToggleVideoMute.textContent = '🔇 Muted';
            btnToggleVideoMute.style.background = 'rgba(239, 68, 68, 0.16)';
            btnToggleVideoMute.style.borderColor = 'rgba(239, 68, 68, 0.45)';
            btnToggleVideoMute.style.color = '#f87171';
          } else {
            btnToggleVideoMute.textContent = '🔊 Audio On';
            btnToggleVideoMute.style.background = 'rgba(16, 185, 129, 0.18)';
            btnToggleVideoMute.style.borderColor = 'rgba(16, 185, 129, 0.45)';
            btnToggleVideoMute.style.color = '#34d399';
          }
        }
        if (btnToggleVideoLoop) {
          btnToggleVideoLoop.textContent = payload.videoLoop !== false ? '🔁 Loop: ON' : '➡️ Loop: OFF';
        }
        if (videoSpeedSelect && document.activeElement !== videoSpeedSelect) {
          videoSpeedSelect.value = String(payload.videoPlaybackRate || 1);
        }
        const scrimPct = Math.round((typeof payload.videoBgScrimOpacity === 'number' ? payload.videoBgScrimOpacity : 0.42) * 100);
        if (videoScrimSlider && document.activeElement !== videoScrimSlider) {
          videoScrimSlider.value = String(scrimPct);
        }
        if (badgeVideoScrim) {
          badgeVideoScrim.textContent = `${scrimPct}%`;
        }
        if (btnVideoLyricsMode) {
          const isFullscreenStandalone = !!(payload.clearText || payload.themeOnly);
          btnVideoLyricsMode.textContent = isFullscreenStandalone ? '📺 Fullscreen' : '🎵 Under Lyrics';
          btnVideoLyricsMode.style.background = isFullscreenStandalone ? 'rgba(56, 189, 248, 0.16)' : 'rgba(16, 185, 129, 0.16)';
          btnVideoLyricsMode.style.borderColor = isFullscreenStandalone ? 'rgba(56, 189, 248, 0.45)' : 'rgba(16, 185, 129, 0.45)';
          btnVideoLyricsMode.style.color = isFullscreenStandalone ? '#38bdf8' : '#34d399';
        }
        const volPct = Math.round((typeof payload.videoVolume === 'number' ? payload.videoVolume : 1) * 100);
        if (videoVolumeSlider && document.activeElement !== videoVolumeSlider) {
          videoVolumeSlider.value = String(volPct);
        }
        if (badgeVideoVolume) {
          badgeVideoVolume.textContent = `${volPct}%`;
        }
      } else {
        activeVideoBar.style.display = 'none';
      }
    }

    // Mirror worship/media video smoothly inside Control Desk Live Monitor (always muted when TV Display is open to prevent echo; pauses >2048px 4K duplicate decode)
    if (liveMediaVideo) {
      const isUltraHd4k = (liveMediaVideo.videoWidth || 0) > 2048;
      if (isVideoActive && (!state.displayOpen || !isUltraHd4k)) {
        const rawKey = String(payload.customBgUrl);
        const formatted = formatLocalMediaUrl(rawKey);
        liveMediaVideo.style.display = 'block';
        liveMediaVideo.loop = payload.videoLoop !== false;
        liveMediaVideo.playbackRate = Math.max(0.25, Math.min(2.0, Number(payload.videoPlaybackRate) || 1.0));
        liveMediaVideo.volume = typeof payload.videoVolume === 'number' ? Math.max(0, Math.min(1, payload.videoVolume)) : 1.0;
        liveMediaVideo.muted = state.displayOpen ? true : !!(payload.blackout || payload.videoMuted);
        if (liveMediaVideo.dataset.loadedRawUrl !== rawKey) {
          liveMediaVideo.dataset.loadedRawUrl = rawKey;
          liveMediaVideo.src = formatted;
          try { liveMediaVideo.currentTime = 0; } catch (_) {}
        } else if (payload.videoRestartSeq && liveMediaVideo.dataset.lastRestartSeq !== String(payload.videoRestartSeq)) {
          liveMediaVideo.dataset.lastRestartSeq = String(payload.videoRestartSeq);
          try { liveMediaVideo.currentTime = 0; } catch (_) {}
        }
        if (payload.videoPaused || payload.blackout) {
          if (!liveMediaVideo.paused) {
            try { liveMediaVideo.pause(); } catch (_) {}
          }
        } else if (liveMediaVideo.paused) {
          liveMediaVideo.play().catch(() => {});
        }
      } else {
        if (!liveMediaVideo.paused) {
          try { liveMediaVideo.pause(); } catch (_) {}
        }
        liveMediaVideo.muted = true;
        liveMediaVideo.style.display = 'none';
      }
    }

    // Mirror Camera Broadcast Watermark on Live TV Output Monitor
    const liveWatermarkEl = document.getElementById('live-camera-watermark');
    if (liveWatermarkEl) {
      const liveCfg = normalizeCameraWatermarkConfig(payload);
      const liveShow = (liveCfg.scope === 'always' || !!(payload.cameraEnabled && payload.cameraMode !== 'none')) && !payload.blackout;
      applyCameraWatermarkToEl(liveWatermarkEl, liveCfg, liveShow);
    }
  }

  // =========================================================================
  // 7. MONITOR CANVAS RENDERERS (Dual Previews)
  // =========================================================================
  function setupMonitorCanvases() {
    const ctxPrev = previewCanvas.getContext('2d');
    const ctxLive = liveCanvas.getContext('2d');
    let t = 0;
    let prevW = 0, prevH = 0, liveW = 0, liveH = 0;

    function resizeCanvases() {
      const p1 = previewCanvas.parentElement;
      const p2 = liveCanvas.parentElement;
      if (p1) {
        const nw = p1.clientWidth || 320;
        const nh = p1.clientHeight || 180;
        if (nw !== prevW || nh !== prevH) {
          prevW = previewCanvas.width = nw;
          prevH = previewCanvas.height = nh;
        }
      }
      if (p2) {
        const nw = p2.clientWidth || 320;
        const nh = p2.clientHeight || 180;
        if (nw !== liveW || nh !== liveH) {
          liveW = liveCanvas.width = nw;
          liveH = liveCanvas.height = nh;
        }
      }
    }

    window.addEventListener('resize', resizeCanvases);
    resizeCanvases();

    const monitorParticles = (window.ZionWorshipMotion && window.ZionWorshipMotion.createParticlePool)
      ? window.ZionWorshipMotion.createParticlePool(45, 320, 180)
      : [];
    let lastDrawMs = 0;
    function drawMonitors(now = 0) {
      // If the window is minimized or hidden, skip drawing to save 100% of CPU and GPU!
      if (!document.hidden) {
        const liveMediaVid = document.getElementById('live-media-video');
        const liveMirrorImg = document.getElementById('live-wcam-mirror-img');
        const prevMirrorImg = document.getElementById('preview-wcam-mirror-img');
        const prevCovered = !!(
          (previewVideoStream && previewVideoStream.style.display === 'block' && previewVideoStream.srcObject) ||
          (prevMirrorImg && prevMirrorImg.style.display === 'block') ||
          (previewWcamIframe && previewWcamIframe.style.display === 'block' && previewWcamIframe.dataset.loadedUrl)
        );
        const liveCovered = !!(
          (liveVideoStream && liveVideoStream.style.display === 'block' && liveVideoStream.srcObject) ||
          (liveMirrorImg && liveMirrorImg.style.display === 'block') ||
          (liveWcamIframe && liveWcamIframe.style.display === 'block' && liveWcamIframe.dataset.loadedUrl) ||
          (liveMediaVid && liveMediaVid.style.display === 'block')
        );

        if (!prevCovered || !liveCovered) {
          const isStaticOrVideo = state.backgroundType === 'video' || state.backgroundType === 'image' || state.backgroundType === 'youtube';
          const minInterval = isStaticOrVideo ? 250 : 32;
          if (now - lastDrawMs >= minInterval) {
            lastDrawMs = now;
            t += 0.025;
            if (prevW === 0 || liveW === 0) resizeCanvases();

            if (!prevCovered) renderMonitorBg(ctxPrev, prevW, prevH, t, state.backgroundId, monitorParticles);
            if (!liveCovered) renderMonitorBg(ctxLive, liveW, liveH, t, state.backgroundId, monitorParticles);
          }
        }
      }

      requestAnimationFrame(drawMonitors);
    }

    requestAnimationFrame(drawMonitors);
  }

  const monitorImgCache = new Map();
  const monitorVideoFrameCache = new Map();

  function getOrCaptureVideoFrame(rawUrl) {
    if (!rawUrl) return null;
    if (monitorVideoFrameCache.has(rawUrl)) {
      return monitorVideoFrameCache.get(rawUrl);
    }
    const entry = { ready: false, canvas: null };
    monitorVideoFrameCache.set(rawUrl, entry);

    try {
      const tempVid = document.createElement('video');
      tempVid.muted = true;
      tempVid.playsInline = true;
      tempVid.preload = 'metadata';
      tempVid.src = formatLocalMediaUrl(rawUrl);

      const cleanup = () => {
        try {
          tempVid.pause();
          tempVid.removeAttribute('src');
          tempVid.load();
        } catch (_) {}
      };

      tempVid.addEventListener('loadeddata', () => {
        try {
          tempVid.currentTime = Math.min(0.5, (tempVid.duration || 1) * 0.1);
        } catch (_) {
          captureNow();
        }
      }, { once: true });

      const captureNow = () => {
        try {
          if (tempVid.videoWidth > 0 && tempVid.videoHeight > 0) {
            const c = document.createElement('canvas');
            c.width = 480;
            c.height = 270;
            const cctx = c.getContext('2d');
            cctx.drawImage(tempVid, 0, 0, c.width, c.height);
            entry.canvas = c;
            entry.ready = true;
          }
        } catch (_) {}
        cleanup();
      };

      tempVid.addEventListener('seeked', captureNow, { once: true });
      tempVid.addEventListener('error', cleanup, { once: true });
    } catch (_) {}

    return entry;
  }

  function renderMonitorBg(ctx, w, h, t, bgId, particlePool) {
    if (state.backgroundType === 'video' && state.customBgUrl) {
      const frameEntry = getOrCaptureVideoFrame(state.customBgUrl);
      if (frameEntry && frameEntry.ready && frameEntry.canvas) {
        ctx.drawImage(frameEntry.canvas, 0, 0, w, h);
        return;
      }
    }
    if (state.backgroundType === 'image' && state.customBgUrl) {
      let img = monitorImgCache.get(state.customBgUrl);
      if (!img) {
        img = new Image();
        img.src = formatLocalMediaUrl(state.customBgUrl);
        monitorImgCache.set(state.customBgUrl, img);
      }
      if (img.complete && img.naturalWidth > 0 && img.naturalHeight > 0) {
        const imgRatio = img.naturalWidth / img.naturalHeight;
        const canvasRatio = w / h;
        const mismatch = Math.abs(imgRatio - canvasRatio) / canvasRatio;

        if (mismatch > 0.12) {
          // Non-16:9 flyer/portrait image: broadcast soft-blur stretched side-fill behind sharp centered flyer
          const padX = w * 0.015;
          const padY = h * 0.015;
          ctx.save();
          ctx.filter = 'blur(3.5px) brightness(0.95) saturate(1.08)';
          ctx.drawImage(img, -padX, -padY, w + padX * 2, h + padY * 2);
          ctx.restore();

          const containScale = Math.min(w / img.naturalWidth, h / img.naturalHeight);
          const fgW = img.naturalWidth * containScale;
          const fgH = img.naturalHeight * containScale;
          ctx.save();
          ctx.shadowColor = 'rgba(0, 0, 0, 0.58)';
          ctx.shadowBlur = 14;
          ctx.drawImage(img, (w - fgW) / 2, (h - fgH) / 2, fgW, fgH);
          ctx.restore();
        } else {
          // Native widescreen image: clean cover fill
          const coverScale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
          const drawW = img.naturalWidth * coverScale;
          const drawH = img.naturalHeight * coverScale;
          ctx.drawImage(img, (w - drawW) / 2, (h - drawH) / 2, drawW, drawH);
        }
        return;
      }
    }

    if (window.ZionWorshipMotion && typeof window.ZionWorshipMotion.renderFrame === 'function') {
      window.ZionWorshipMotion.renderFrame(ctx, w, h, t, bgId, particlePool);
    } else {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, w, h);
    }
  }

  // =========================================================================
  // 8. PRESENTATION TILES & SELECTION LOGIC
  // =========================================================================
  function loadPresentationItem(item, type, pushDirectlyToLive = false) {
    if (type === 'youtube' || (item && item.type === 'youtube')) {
      const vid = item.videoId || extractYouTubeId(item.url);
      state.backgroundType = 'youtube';
      state.youtubeVideoId = vid;
      state.youtubeUrl = item.url || (vid ? `https://www.youtube.com/watch?v=${vid}` : '');
      state.youtubeTitle = item.title || 'YouTube Live Stream';
      state.youtubeActive = true;
      state.youtubeMuted = false;
      state.customBgUrl = '';
      state.clearText = true;
      if (!item.slides) {
        item = {
          ...item,
          slides: [{ label: item.title, body: '' }]
        };
      }
    } else if (type === 'media') {
      const isVideo = isVideoFile(item.url || item.title || item.type) || item.type === 'video';
      state.youtubeActive = false;
      state.youtubeVideoId = '';
      if (activeYoutubeBar) activeYoutubeBar.style.display = 'none';
      state.backgroundType = isVideo ? 'video' : 'image';
      state.customBgUrl = item.url;
      if (isVideo) {
        state.videoMuted = false;
        state.videoPaused = false;
        state.videoIsStandalone = true;
        state.videoTitle = item.title || 'Media Video';
        if (typeof state.videoVolume !== 'number') state.videoVolume = 1.0;
      }
      state.clearText = true;
      if (!item.slides) {
        item = {
          ...item,
          slides: [{ label: item.title, body: '' }]
        };
      }
    } else if (type === 'custom') {
      if (item.theme) {
        state.backgroundType = 'procedural';
        state.backgroundId = item.theme;
        state.customBgUrl = '';
        state.videoIsStandalone = false;
      }
      state.clearText = false;
      state.themeOnly = false;
      state.blackout = false;
    } else {
      // Switching to Song or Scripture: if a standalone Media Video (with sound) was playing, return to worship background
      if (state.backgroundType === 'video' && state.videoIsStandalone) {
        state.backgroundType = 'procedural';
        state.customBgUrl = '';
        state.videoIsStandalone = false;
      }
    }

    state.activeItem = item;
    state.activeItemSource = type;
    state.activeSlideIndex = 0;

    activeItemTitle.textContent = item.title;
    activeItemMeta.textContent = `${item.slides ? item.slides.length : 1} slide tiles available`;

    renderSlideTiles();

    if (pushDirectlyToLive) {
      updateOperatorPreview(0);
      goLiveSlide(0);
    } else {
      updateOperatorPreview(0);
    }
  }

  function renderSlideTiles() {
    slideTilesGrid.innerHTML = '';
    if (!state.activeItem || !state.activeItem.slides) return;

    state.activeItem.slides.forEach((slide, idx) => {
      const card = document.createElement('div');
      card.className = 'slide-tile-card';
      if (idx === state.activeSlideIndex) {
        card.classList.add('live-active');
      }
      if (idx === state.previewSlideIndex) {
        card.classList.add('preview-active');
      }

      card.innerHTML = `
        <div class="tile-top-bar">
          <span class="tile-label">${slide.label || `Slide ${idx + 1}`}</span>
          <div class="tile-top-badges">
            <span class="tile-live-badge">ON AIR</span>
            <span class="tile-index-badge">${idx + 1}/${state.activeItem.slides.length}</span>
          </div>
        </div>
        <div class="tile-lyrics-preview">${escapeHtml(slide.body)}</div>
      `;

      // Single-click: Preview in Operator Monitor (does not change live screen)
      card.addEventListener('click', () => {
        updateOperatorPreview(idx);
      });

      // Double-click: Send directly LIVE to Live TV Output & TV Projector!
      card.addEventListener('dblclick', () => {
        goLiveSlide(idx);
      });

      slideTilesGrid.appendChild(card);
    });
  }

  function updateOperatorPreview(index) {
    if (!state.activeItem || !state.activeItem.slides[index]) return;
    state.previewSlideIndex = index;
    const slide = state.activeItem.slides[index];

    const itemT = (state.activeItem.title || '').trim();
    const slideL = (slide.label || '').trim();
    previewTextTitle.textContent = (itemT.toLowerCase() === slideL.toLowerCase()) ? itemT : `${itemT} • ${slideL}`;
    const previewTextSub = document.getElementById('preview-text-subtitle');
    if (previewTextSub) {
      const sub = slide.subtitle || state.activeItem.subtitle || '';
      if (sub) {
        previewTextSub.textContent = sub;
        previewTextSub.classList.add('active');
        previewTextSub.style.display = 'block';
      } else {
        previewTextSub.textContent = '';
        previewTextSub.classList.remove('active');
        previewTextSub.style.display = 'none';
      }
    }
    previewTextBody.textContent = slide.body;

    // Highlight preview tile
    const cards = slideTilesGrid.querySelectorAll('.slide-tile-card');
    cards.forEach((c, i) => {
      c.classList.toggle('preview-active', i === index);
    });

    // YouTube preview overlay
    const prevYtOverlay = document.getElementById('preview-youtube-overlay');
    const prevYtThumb = document.getElementById('preview-youtube-thumb');
    if (prevYtOverlay) {
      if ((state.backgroundType === 'youtube' || (state.activeItem && state.activeItem.type === 'youtube')) && state.youtubeVideoId) {
        prevYtOverlay.classList.add('active');
        if (prevYtThumb) {
          prevYtThumb.src = `https://img.youtube.com/vi/${state.youtubeVideoId}/hqdefault.jpg`;
        }
      } else {
        prevYtOverlay.classList.remove('active');
      }
    }
  }

  function goLiveSlide(index) {
    if (!state.activeItem || !state.activeItem.slides[index]) return;
    state.activeSlideIndex = index;
    state.previewSlideIndex = index;

    const slide = state.activeItem.slides[index];
    const hasBody = !!(slide && slide.body && slide.body.trim().length > 0);
    const itemType = state.activeItem.type || state.activeItemSource || '';

    state.blackout = false;
    btnFastBlackout.classList.remove('active-blackout');

    if (itemType === 'youtube') {
      const vid = state.activeItem.videoId || extractYouTubeId(state.activeItem.url);
      if (vid) {
        state.backgroundType = 'youtube';
        state.youtubeVideoId = vid;
        state.youtubeActive = true;
      }
      state.clearText = true;
      state.themeOnly = true;
      btnFastClear.classList.add('active-clear');
      btnFastTheme.classList.add('active-theme');
    } else if (!hasBody) {
      // Pure image/video media slide: keep text hidden so title badge doesn't cover media
      state.clearText = true;
      state.themeOnly = true;
      btnFastClear.classList.add('active-clear');
      btnFastTheme.classList.add('active-theme');
    } else {
      // Song, Scripture, or Custom Announcement with text: ensure text is visible on TV!
      state.clearText = false;
      state.themeOnly = false;
      btnFastClear.classList.remove('active-clear');
      btnFastTheme.classList.remove('active-theme');
      // If unmuted Fullscreen YouTube Live was previously playing, switch back to worship background
      if (state.backgroundType === 'youtube' && !state.youtubeMuted) {
        state.youtubeActive = false;
        state.youtubeVideoId = '';
        state.backgroundType = 'procedural';
        if (activeYoutubeBar) activeYoutubeBar.style.display = 'none';
      }
      if (state.backgroundType === 'video' && state.videoIsStandalone) {
        state.backgroundType = 'procedural';
        state.customBgUrl = '';
        state.videoIsStandalone = false;
      }
    }

    // Update active glowing border on slide cards
    const cards = slideTilesGrid.querySelectorAll('.slide-tile-card');
    cards.forEach((c, i) => {
      c.classList.toggle('live-active', i === index);
      c.classList.toggle('preview-active', i === index);
    });

    updateOperatorPreview(index);

    // Auto-launch Projector Output on the TV when going live (Just like OpenLP!)
    if (window.zionApi && !state.displayOpen) {
      const targetScreenId = selectTargetScreen ? selectTargetScreen.value : null;
      window.zionApi.launchDisplay(targetScreenId).then(() => {
        updateTvStatusUI(true);
        setTimeout(() => broadcastDisplayState(), 200);
      });
    }

    broadcastDisplayState();
    triggerAutoSave();
  }

  function nextSlide() {
    if (!state.activeItem || !state.activeItem.slides) return;
    if (state.activeSlideIndex < state.activeItem.slides.length - 1) {
      goLiveSlide(state.activeSlideIndex + 1);
    }
  }

  function prevSlide() {
    if (!state.activeItem || !state.activeItem.slides) return;
    if (state.activeSlideIndex > 0) {
      goLiveSlide(state.activeSlideIndex - 1);
    }
  }

  // =========================================================================
  // 9. LIBRARY RENDERING & CRUD (Songs, Scriptures, Custom)
  // =========================================================================
  function buildSongFromOnlineLyrics(title, artist, rawLyrics) {
    const cleanText = String(rawLyrics || '')
      .replace(/\r\n/g, '\n')
      .replace(/\[\d{1,2}:\d{2}(?:\.\d{1,3})?\]\s*/g, '')
      .trim();

    // Check if lyrics already contain section headers like [Verse 1], Chorus:, etc.
    const hasSectionHeaders = /^(?:\[?\s*(?:verse|chorus|pre-?chorus|bridge|tag|outro|intro|refrain|stanza|vamp|ending)\b[^\n]*\]?:?)$/im.test(cleanText);
    if (hasSectionHeaders) {
      const parsed = parseOpenLPLyrics(cleanText);
      parsed.title = title || parsed.title || 'Untitled Worship Song';
      parsed.author = artist || parsed.author || '';
      return parsed;
    }

    // Split by blank lines into stanzas, and chunk long stanzas (>6 lines) into 4-line readable TV slides
    const rawBlocks = cleanText.split(/\n\s*\n+/).map(b => b.trim()).filter(Boolean);
    const slides = [];
    let slideNum = 1;
    rawBlocks.forEach((block) => {
      const lines = block.split('\n').map(l => l.trim()).filter(Boolean);
      if (lines.length <= 6) {
        slides.push({ label: `Verse ${slideNum++}`, body: lines.join('\n') });
      } else {
        for (let i = 0; i < lines.length; i += 4) {
          slides.push({ label: `Slide ${slideNum++}`, body: lines.slice(i, i + 4).join('\n') });
        }
      }
    });

    if (slides.length === 0) {
      slides.push({ label: 'Verse 1', body: cleanText });
    }

    return {
      id: `song-online-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: title || 'Untitled Worship Song',
      author: artist || '',
      ccli: '',
      slides
    };
  }

  function renderOnlineSongSearchMessage(message, isError = false) {
    songsListContainer.innerHTML = '';
    const card = document.createElement('div');
    card.className = 'lib-item-card';
    card.style.cursor = 'default';
    card.textContent = message;
    if (isError) card.style.color = 'var(--accent-red)';
    songsListContainer.appendChild(card);
  }

  function renderOnlineSongSearchResults(query, results) {
    songsListContainer.innerHTML = '';
    const header = document.createElement('div');
    header.className = 'lib-item-card';
    header.style.cursor = 'default';
    header.style.borderColor = 'rgba(56, 189, 248, 0.35)';
    header.style.background = 'rgba(56, 189, 248, 0.08)';
    header.innerHTML = `
      <div class="lib-item-header">
        <span class="lib-item-title" style="color: #38bdf8;">🌐 Online Song Results</span>
        <button class="btn-mini btn-back-song-lib" type="button">← Library</button>
      </div>
      <div class="lib-item-preview">Query: "${escapeHtml(query)}" • ${results.length} match${results.length === 1 ? '' : 'es'}</div>
      <div class="lib-item-actions" style="margin-top: 4px;">
        <button class="btn-mini btn-google-lyrics-fallback" type="button" style="color: #fbbf24; border-color: rgba(245,158,11,0.4);">🔎 Google Lyrics &amp; Paste</button>
      </div>
    `;
    header.querySelector('.btn-back-song-lib')?.addEventListener('click', () => {
      renderSongsList(songsSearchInput ? songsSearchInput.value : '');
    });
    header.querySelector('.btn-google-lyrics-fallback')?.addEventListener('click', () => {
      const gUrl = `https://www.google.com/search?q=${encodeURIComponent(query + ' gospel song lyrics')}`;
      if (window.zionApi && window.zionApi.openExternalUrl) window.zionApi.openExternalUrl(gUrl);
      const titleInput = document.getElementById('import-song-title');
      const authorInput = document.getElementById('import-song-author');
      const lyricsInput = document.getElementById('import-raw-text');
      if (titleInput) titleInput.value = query;
      if (authorInput) authorInput.value = '';
      if (lyricsInput) lyricsInput.value = '';
      if (modalImport) modalImport.classList.add('open');
      focusInputSafely(lyricsInput);
    });
    songsListContainer.appendChild(header);

    if (results.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'lib-item-card';
      empty.style.cursor = 'default';
      empty.innerHTML = `<div style="font-size: 0.78rem; color: var(--text-muted); line-height: 1.45;">No direct lyrics found for "<strong>${escapeHtml(query)}</strong>".<br>Try adding the artist name (e.g. <em>"Way Maker Sinach"</em>), or click <strong>Google Lyrics &amp; Paste</strong> above.</div>`;
      songsListContainer.appendChild(empty);
      return;
    }

    results.forEach((result) => {
      const card = document.createElement('div');
      card.className = 'lib-item-card online-song-result-card';
      card.style.cursor = 'default';

      if (result.type === 'lyrics' && result.lyrics) {
        const songObj = buildSongFromOnlineLyrics(result.title, result.artist, result.lyrics);
        const firstLines = result.lyrics.split('\n').map(l => l.trim()).filter(Boolean).slice(0, 2).join(' / ');

        card.innerHTML = `
          <div class="lib-item-header">
            <span class="lib-item-title" style="color: var(--accent-gold);">${escapeHtml(result.title)}</span>
            <span class="lib-item-badge" style="background: rgba(16, 185, 129, 0.18); color: #34d399;">${songObj.slides.length} slides</span>
          </div>
          <div class="lib-item-preview" style="color: #93c5fd; font-weight: 600;">${escapeHtml(result.artist || 'Unknown Artist')}${result.album ? ` • ${escapeHtml(result.album)}` : ''}</div>
          <div class="lib-item-preview" style="margin-top: 2px; opacity: 0.85;">${escapeHtml(firstLines)}</div>
          <div class="online-lyrics-full-preview" style="display: none; margin-top: 6px; padding: 8px; border-radius: 6px; background: rgba(0,0,0,0.35); border: 1px solid rgba(255,255,255,0.08); font-size: 0.73rem; line-height: 1.45; white-space: pre-wrap; max-height: 170px; overflow-y: auto; color: var(--text-main);"></div>
          <div class="lib-item-actions" style="margin-top: 6px;">
            <button type="button" class="btn-mini btn-online-add-live" style="color: #34d399; border-color: rgba(16,185,129,0.45); font-weight: 700;">⚡ Add &amp; Go Live</button>
            <button type="button" class="btn-mini btn-online-add-lib" style="color: var(--accent-gold); border-color: rgba(245,158,11,0.4);">+ Library</button>
            <button type="button" class="btn-mini btn-online-preview" style="color: #38bdf8;">👁️ Preview</button>
          </div>
        `;

        const previewBox = card.querySelector('.online-lyrics-full-preview');
        if (previewBox) previewBox.textContent = result.lyrics;

        const saveOnlineSong = (goLive) => {
          const existing = songsLibrary.find(s =>
            s.title.toLowerCase() === songObj.title.toLowerCase() &&
            (s.author || '').toLowerCase() === (songObj.author || '').toLowerCase()
          );
          const targetSong = existing || songObj;
          if (!existing) {
            songsLibrary.unshift(songObj);
            saveStoredLibrary();
          }
          if (songsSearchInput) songsSearchInput.value = '';
          renderSongsList('');
          loadPresentationItem(targetSong, 'song', goLive);
          showToast(
            goLive
              ? `⚡ Added "${targetSong.title}" (${targetSong.slides.length} slides) & projected LIVE`
              : `✅ Added "${targetSong.title}" (${targetSong.slides.length} slides) to Song Library`,
            'success'
          );
        };

        card.querySelector('.btn-online-add-live')?.addEventListener('click', () => saveOnlineSong(true));
        card.querySelector('.btn-online-add-lib')?.addEventListener('click', () => saveOnlineSong(false));
        card.querySelector('.btn-online-preview')?.addEventListener('click', (ev) => {
          if (!previewBox) return;
          const isOpen = previewBox.style.display !== 'none';
          previewBox.style.display = isOpen ? 'none' : 'block';
          ev.currentTarget.textContent = isOpen ? '👁️ Preview' : '▲ Hide';
        });
      } else {
        const title = document.createElement('span');
        title.className = 'lib-item-title';
        title.textContent = result.title;
        const source = document.createElement('div');
        source.className = 'lib-item-preview';
        source.textContent = result.source;
        const actions = document.createElement('div');
        actions.className = 'lib-item-actions';
        const openButton = document.createElement('button');
        openButton.className = 'btn-mini';
        openButton.type = 'button';
        openButton.textContent = 'Open Source';
        openButton.addEventListener('click', async () => {
          try {
            const opened = await window.zionApi.openExternalUrl(result.url);
            if (!opened) throw new Error('Could not open this search result.');
          } catch (error) {
            console.error('Could not open song search result:', error);
            showToast(error.message || 'Could not open this search result.', 'error');
          }
        });
        card.append(title, source, actions);
        actions.appendChild(openButton);
      }

      songsListContainer.appendChild(card);
    });
  }

  function renderSongsList(filter = '') {
    songsListContainer.innerHTML = '';
    const q = filter.trim().toLowerCase();
    const filtered = songsLibrary.filter(s =>
      s.title.toLowerCase().includes(q) ||
      (s.author && s.author.toLowerCase().includes(q)) ||
      s.slides.some(v => v.body.toLowerCase().includes(q))
    );

    filtered.forEach(song => {
      const card = document.createElement('div');
      card.className = 'lib-item-card';
      if (state.activeItem && state.activeItem.id === song.id) card.classList.add('selected');

      const previewText = song.slides[0] ? song.slides[0].body.split('\n')[0] : '';

      card.innerHTML = `
        <div class="lib-item-header">
          <span class="lib-item-title">${escapeHtml(song.title)}</span>
          <span class="lib-item-badge">${song.slides.length} slides</span>
        </div>
        <div class="lib-item-preview">${escapeHtml(song.author ? `${song.author} • ` : '')}${escapeHtml(previewText)}</div>
        <div class="lib-item-actions">
          <button class="btn-mini add-service" title="Add to Order of Service">+ Service</button>
          <button class="btn-mini edit-song" title="Edit Lyrics">Edit</button>
          <button class="btn-mini delete-song" style="color: var(--accent-red);" title="Delete Song">&times;</button>
        </div>
      `;

      // Double-click immediately loads song to live!
      card.addEventListener('dblclick', () => {
        loadPresentationItem(song, 'song', true);
      });

      card.addEventListener('click', (e) => {
        if (e.target.closest('.add-service')) {
          addToServiceOrder('song', song.title, song);
          return;
        }
        if (e.target.closest('.edit-song')) {
          openSongEditor(song);
          return;
        }
        if (e.target.closest('.delete-song')) {
          askConfirm(`Delete song "${song.title}" from library?`, 'Delete Song', 'Delete').then((yes) => {
            if (yes) {
              songsLibrary = songsLibrary.filter(s => s.id !== song.id);
              saveStoredLibrary();
              renderSongsList(songsSearchInput ? songsSearchInput.value : '');
              showToast(`Deleted "${song.title}"`, 'info');
            }
          });
          return;
        }
        loadPresentationItem(song, 'song', false);
      });

      songsListContainer.appendChild(card);
    });
  }

  function renderCustomSlidesList(filter = '') {
    if (!customSlidesList) {
      renderMediaGallery(mediaSearchInput ? mediaSearchInput.value : '');
      return;
    }
    customSlidesList.innerHTML = '';
    const q = filter.trim().toLowerCase();
    const filtered = customSlidesLibrary.filter(c =>
      c.title.toLowerCase().includes(q) ||
      (c.subtitle && c.subtitle.toLowerCase().includes(q))
    );

    filtered.forEach(custom => {
      const card = document.createElement('div');
      card.className = 'lib-item-card';

      card.innerHTML = `
        <div class="lib-item-header">
          <span class="lib-item-title">${escapeHtml(custom.title)}</span>
          <span class="lib-item-badge">${custom.slides.length} slides</span>
        </div>
        <div class="lib-item-preview">${escapeHtml(custom.subtitle || '')}</div>
        <div class="lib-item-actions">
          <button class="btn-mini add-service" title="Add to Order of Service">+ Service</button>
          <button class="btn-mini delete-custom" style="color: var(--accent-red);" title="Delete Slide">&times;</button>
        </div>
      `;

      card.addEventListener('dblclick', () => {
        loadPresentationItem(custom, 'custom', true);
      });

      card.addEventListener('click', (e) => {
        if (e.target.closest('.add-service')) {
          addToServiceOrder('custom', custom.title, custom);
          return;
        }
        if (e.target.closest('.delete-custom')) {
          askConfirm(`Delete slide "${custom.title}"?`, 'Delete Slide', 'Delete').then((yes) => {
            if (yes) {
              customSlidesLibrary = customSlidesLibrary.filter(c => c.id !== custom.id);
              saveStoredLibrary();
              renderCustomSlidesList(customSearchInput ? customSearchInput.value : '');
              showToast(`Deleted "${custom.title}"`, 'info');
            }
          });
          return;
        }
        loadPresentationItem(custom, 'custom', false);
      });

      customSlidesList.appendChild(card);
    });
  }

  // =========================================================================
  // 10. OFFLINE SCRIPTURE LOOKUP (Bibles: KJV, RSV, GNT)
  // =========================================================================
  async function loadBibleData(version = 'kjv') {
    const safeVer = ['kjv', 'rsv', 'gnt'].includes(String(version).toLowerCase())
      ? String(version).toLowerCase()
      : 'kjv';

    currentBibleVersion = safeVer;
    if (bibleVersionSelect && bibleVersionSelect.value !== safeVer) {
      bibleVersionSelect.value = safeVer;
    }
    if (bibleVersionBadge) {
      bibleVersionBadge.textContent = safeVer.toUpperCase();
    }

    // Check fast in-memory cache
    if (bibleVersionsCache[safeVer]) {
      bibleDatabase = bibleVersionsCache[safeVer];
      populateBibleDropdowns(true);
      doBibleLookup();
      return;
    }

    let data = null;
    if (window.zionApi && window.zionApi.getBibleData) {
      data = await window.zionApi.getBibleData(safeVer);
    }
    if (!data) {
      try {
        const res = await fetch(`assets/bibles/${safeVer}.json`);
        data = await res.json();
      } catch (e) {
        console.warn(`Could not load ${safeVer.toUpperCase()} Bible JSON:`, e);
      }
    }

    if (data && data.books) {
      bibleVersionsCache[safeVer] = data;
      bibleDatabase = data;
      populateBibleDropdowns(true);
      doBibleLookup();
    }
  }

  function resolveBibleBookName(db, bookName) {
    if (!db || !db.books || !bookName) return null;
    if (window.ZionBibleSearch && typeof window.ZionBibleSearch.resolveBookInBible === 'function') {
      return window.ZionBibleSearch.resolveBookInBible(db, bookName);
    }
    return db.books[bookName] ? bookName : null;
  }

  function populateBibleDropdowns(preserveSelection = false) {
    if (!bibleDatabase || !bibleDatabase.books || !bibleBookSelect) return;
    const books = Object.keys(bibleDatabase.books);

    const savedBook = bibleBookSelect.value;
    bibleBookSelect.innerHTML = '';
    books.forEach(book => {
      const opt = document.createElement('option');
      opt.value = book;
      opt.textContent = book;
      bibleBookSelect.appendChild(opt);
    });

    const resolvedSaved = preserveSelection ? resolveBibleBookName(bibleDatabase, savedBook) : null;
    if (resolvedSaved) {
      bibleBookSelect.value = resolvedSaved;
    } else if (bibleDatabase.books['John']) {
      bibleBookSelect.value = 'John';
    } else {
      bibleBookSelect.value = books[0];
    }

    updateChapterDropdown(preserveSelection);
  }

  function updateChapterDropdown(preserveSelection = false) {
    if (!bibleBookSelect || !bibleChapterSelect) return;
    const book = bibleBookSelect.value;
    if (!bibleDatabase || !bibleDatabase.books || !bibleDatabase.books[book]) return;
    const chapters = Object.keys(bibleDatabase.books[book]);

    const savedChapter = bibleChapterSelect.value;
    bibleChapterSelect.innerHTML = '';
    chapters.forEach(ch => {
      const opt = document.createElement('option');
      opt.value = ch;
      opt.textContent = `Ch ${ch}`;
      bibleChapterSelect.appendChild(opt);
    });

    if (preserveSelection && savedChapter && chapters.includes(savedChapter)) {
      bibleChapterSelect.value = savedChapter;
    } else if (chapters.includes('3')) {
      bibleChapterSelect.value = '3';
    } else {
      bibleChapterSelect.value = chapters[0];
    }

    updateVerseDropdown(preserveSelection);
  }

  function updateVerseDropdown(preserveSelection = false) {
    if (!bibleBookSelect || !bibleChapterSelect || !bibleVerseSelect) return;
    const book = bibleBookSelect.value;
    const ch = bibleChapterSelect.value;
    if (!bibleDatabase || !bibleDatabase.books || !bibleDatabase.books[book] || !bibleDatabase.books[book][ch]) return;
    const verses = Object.keys(bibleDatabase.books[book][ch]);

    const savedVerse = bibleVerseSelect.value;
    bibleVerseSelect.innerHTML = '<option value="all">All Verses</option>';
    verses.forEach(v => {
      const opt = document.createElement('option');
      opt.value = v;
      opt.textContent = `v. ${v}`;
      bibleVerseSelect.appendChild(opt);
    });

    if (preserveSelection && savedVerse && (savedVerse === 'all' || verses.includes(savedVerse))) {
      bibleVerseSelect.value = savedVerse;
    } else if (verses.includes('16')) {
      bibleVerseSelect.value = '16';
    }
  }

  async function runBibleTopicResearch(rawQuery = '', opts = {}) {
    if (!bibleDatabase || !bibleDatabase.books || !bibleVersesList) return;
    let query = String(rawQuery || (bibleTopicSearch ? bibleTopicSearch.value : '')).trim();
    if (query.length < 2) {
      bibleResearchActiveQuery = '';
      if (btnBibleTopicClear) btnBibleTopicClear.style.display = 'none';
      document.querySelectorAll('.bible-topic-chip').forEach(c => c.classList.remove('active'));
      doBibleLookup('');
      return;
    }

    // Optional inline version suffix e.g. "light of the world rsv"
    const verMatch = query.match(/\b(kjv|rsv|gnt)\b/i);
    if (verMatch) {
      const reqVer = verMatch[1].toLowerCase();
      query = query.replace(/\b(kjv|rsv|gnt)\b/gi, '').trim();
      if (reqVer !== currentBibleVersion) {
        await loadBibleData(reqVer);
      }
    }
    if (query.length < 2) return;

    bibleResearchActiveQuery = query;
    bibleResearchLimit = opts.limit || 50;
    if (btnBibleTopicClear) btnBibleTopicClear.style.display = 'inline-flex';
    document.querySelectorAll('.bible-topic-chip').forEach(c => {
      c.classList.toggle('active', (c.dataset.bibleTopic || '').toLowerCase() === query.toLowerCase());
    });

    const versionAbbrSearch = bibleDatabase.abbreviation || currentBibleVersion.toUpperCase();
    const searchResult = (window.ZionBibleSearch && typeof window.ZionBibleSearch.search === 'function')
      ? window.ZionBibleSearch.search(bibleDatabase, query, { testament: bibleResearchTestament, limit: bibleResearchLimit })
      : { query, normalizedTerms: [query], relatedTopics: [], totalFound: 0, results: [] };

    const hits = searchResult.results || [];
    bibleVersesList.innerHTML = '';

    // Summary header bar
    const summaryEl = document.createElement('div');
    summaryEl.className = 'bible-search-summary';
    const topicBadgeHtml = (searchResult.relatedTopics && searchResult.relatedTopics.length > 0)
      ? `<div style="font-size: 0.68rem; color: #fcd34d;">Themes: ${escapeHtml(searchResult.relatedTopics.slice(0, 3).join(' • '))}</div>`
      : '';
    const testLabel = bibleResearchTestament === 'all' ? 'All Books' : (bibleResearchTestament === 'OT' ? 'Old Testament' : 'New Testament');
    summaryEl.innerHTML = `
      <div class="bible-search-summary-top">
        <span>Found <strong>${searchResult.totalFound}</strong> related scripture${searchResult.totalFound === 1 ? '' : 's'} for "<strong>${escapeHtml(query)}</strong>" <span style="color: var(--text-dim);">(${escapeHtml(versionAbbrSearch)} • ${testLabel})</span></span>
        <button type="button" class="btn-mini btn-bible-reset-chapter" style="color: var(--text-muted);" title="Back to chapter view">✕ Close</button>
      </div>
      ${topicBadgeHtml}
      ${hits.length > 0 ? `<div style="display:flex; gap:6px; flex-wrap:wrap; margin-top:2px;"><button type="button" class="btn-mini btn-bible-add-top5" style="color: var(--accent-gold); border-color: rgba(245,158,11,0.4);">+ Add Top ${Math.min(5, hits.length)} to Service</button></div>` : ''}
    `;
    summaryEl.querySelector('.btn-bible-reset-chapter')?.addEventListener('click', () => {
      if (bibleTopicSearch) bibleTopicSearch.value = '';
      bibleResearchActiveQuery = '';
      if (btnBibleTopicClear) btnBibleTopicClear.style.display = 'none';
      document.querySelectorAll('.bible-topic-chip').forEach(c => c.classList.remove('active'));
      doBibleLookup('');
    });
    bibleVersesList.appendChild(summaryEl);

    if (hits.length === 0) {
      const emptyEl = document.createElement('div');
      emptyEl.style.cssText = 'padding: 14px 12px; color: var(--text-muted); font-size: 0.78rem; line-height: 1.45;';
      emptyEl.innerHTML = `No scriptures found for "<strong>${escapeHtml(query)}</strong>" in ${escapeHtml(versionAbbrSearch)} (${testLabel}).<br>Try another phrase, switch testament to <strong>All</strong>, or try a topic chip above.`;
      bibleVersesList.appendChild(emptyEl);
      return;
    }

    const matchLabels = {
      exact: 'Exact Match',
      related: 'Related',
      'all-words': 'All Words',
      topic: 'Theme',
      keyword: 'Keyword'
    };

    const hitSlides = hits.map((h) => {
      let secText = '';
      let secAbbr = '';
      if (isDualBibleCompare && secondaryBibleDatabase && secondaryBibleDatabase.books) {
        const secBook = resolveBibleBookName(secondaryBibleDatabase, h.book);
        const secCh = secBook ? secondaryBibleDatabase.books[secBook][h.chapter] : null;
        secText = secCh ? (secCh[h.verse] || '') : '';
        secAbbr = secondaryBibleDatabase.abbreviation || secondaryBibleVersion.toUpperCase();
      }
      if (isDualBibleCompare && secText) {
        return {
          label: `${h.book} ${h.chapter}:${h.verse} (${versionAbbrSearch} / ${secAbbr})`,
          body: `[${versionAbbrSearch}] "${h.text}"\n\n[${secAbbr}] "${secText}"`,
          isDualComparison: true,
          dualPrimary: { label: `${h.book} ${h.chapter}:${h.verse} (${versionAbbrSearch})`, text: h.text },
          dualSecondary: { label: `${h.book} ${h.chapter}:${h.verse} (${secAbbr})`, text: secText }
        };
      }
      return {
        label: `${h.book} ${h.chapter}:${h.verse} (${versionAbbrSearch})`,
        body: `"${h.text}"\n\n— ${h.book} ${h.chapter}:${h.verse} (${versionAbbrSearch})`
      };
    });

    const searchPres = {
      id: `bible-research-${Date.now()}`,
      title: `Scriptures: "${query}" (${versionAbbrSearch})`,
      slides: hitSlides
    };

    const addTop5Btn = summaryEl.querySelector('.btn-bible-add-top5');
    if (addTop5Btn) {
      addTop5Btn.addEventListener('click', () => {
        const topCount = Math.min(5, hits.length);
        const topPres = {
          id: `bible-topic-${Date.now()}`,
          title: `Topic: ${query} (${topCount} Verses • ${versionAbbrSearch})`,
          slides: hitSlides.slice(0, topCount)
        };
        addToServiceOrder('bible', topPres.title, topPres);
      });
    }

    hits.forEach((h, idx) => {
      const card = document.createElement('div');
      card.className = 'lib-item-card bible-research-card';
      card.dataset.ref = h.ref;
      card.dataset.matchType = h.matchType || 'keyword';

      const highlightedHtml = (window.ZionBibleSearch && typeof window.ZionBibleSearch.highlightText === 'function')
        ? window.ZionBibleSearch.highlightText(h.text, query, h.matchedTerms, escapeHtml)
        : escapeHtml(h.text);

      let secPreviewHtml = '';
      if (isDualBibleCompare && secondaryBibleDatabase && secondaryBibleDatabase.books) {
        const secBook = resolveBibleBookName(secondaryBibleDatabase, h.book);
        const secCh = secBook ? secondaryBibleDatabase.books[secBook][h.chapter] : null;
        const secTxt = secCh ? (secCh[h.verse] || '') : '';
        const secAbbr = secondaryBibleDatabase.abbreviation || secondaryBibleVersion.toUpperCase();
        if (secTxt) {
          secPreviewHtml = `<div style="font-size: 0.72rem; color: #7dd3fc; line-height: 1.3; margin-top: 4px; padding-top: 4px; border-top: 1px dashed rgba(56, 189, 248, 0.25);"><strong style="opacity:0.85;">${escapeHtml(secAbbr)}:</strong> ${escapeHtml(secTxt)}</div>`;
        }
      }

      const matchCls = h.matchType || 'keyword';
      const matchText = matchLabels[matchCls] || 'Related';

      card.innerHTML = `
        <div class="lib-item-header">
          <span class="lib-item-title" style="color: var(--accent-gold);">${escapeHtml(h.book)} ${h.chapter}:${h.verse}</span>
          <div style="display:flex; align-items:center; gap:4px;">
            <span class="bible-match-pill ${matchCls}">${matchText}</span>
            <span class="lib-item-badge">${h.testament} • ${escapeHtml(versionAbbrSearch)}</span>
          </div>
        </div>
        <div class="bible-verse-snippet" style="font-size: 0.78rem; color: var(--text-main); line-height: 1.38;">${highlightedHtml}</div>
        ${secPreviewHtml}
        <div class="lib-item-actions">
          <button type="button" class="btn-mini btn-verse-live" style="color: #34d399; border-color: rgba(16,185,129,0.4);" title="Project this verse live to TV">⚡ Live</button>
          <button type="button" class="btn-mini btn-verse-chapter" style="color: #38bdf8;" title="Open full chapter in context">📖 Chapter</button>
          <button type="button" class="btn-mini add-service" title="Add Verse to Order of Service">+ Service</button>
        </div>
      `;

      const singlePres = {
        id: `bible-${h.book}-${h.chapter}-${h.verse}-${currentBibleVersion}`,
        title: `${h.book} ${h.chapter}:${h.verse} (${versionAbbrSearch})`,
        slides: [hitSlides[idx]]
      };

      card.addEventListener('dblclick', () => loadPresentationItem(singlePres, 'bible', true));
      card.addEventListener('click', (ev) => {
        if (ev.target.closest('.btn-verse-live')) {
          loadPresentationItem(singlePres, 'bible', true);
          return;
        }
        if (ev.target.closest('.btn-verse-chapter')) {
          bibleResearchActiveQuery = '';
          if (btnBibleTopicClear) btnBibleTopicClear.style.display = 'none';
          if (bibleQuickSearch) bibleQuickSearch.value = `${h.book} ${h.chapter}:${h.verse}`;
          doBibleLookup(`${h.book} ${h.chapter}`);
          return;
        }
        if (ev.target.closest('.add-service')) {
          addToServiceOrder('bible', singlePres.title, singlePres);
          return;
        }
        loadPresentationItem(searchPres, 'bible', false);
        updateOperatorPreview(idx);
      });

      bibleVersesList.appendChild(card);
    });

    if (searchResult.totalFound > hits.length && bibleResearchLimit < 150) {
      const moreBtn = document.createElement('button');
      moreBtn.type = 'button';
      moreBtn.className = 'btn-secondary';
      moreBtn.style.cssText = 'width: 100%; margin: 6px 0; padding: 7px; font-size: 0.76rem; color: #38bdf8; border-color: rgba(56,189,248,0.35);';
      moreBtn.textContent = `Show More Related Scriptures (${hits.length} of ${searchResult.totalFound} shown)`;
      moreBtn.addEventListener('click', () => {
        runBibleTopicResearch(query, { limit: Math.min(150, bibleResearchLimit + 50), silentPreview: true });
      });
      bibleVersesList.appendChild(moreBtn);
    }

    if (!opts.silentPreview) {
      loadPresentationItem(searchPres, 'bible', false);
    }
  }

  async function doBibleLookup(quickQuery = '') {
    if (!bibleDatabase || !bibleDatabase.books) return;
    let targetBook = bibleBookSelect ? bibleBookSelect.value : 'John';
    let targetChapter = bibleChapterSelect ? bibleChapterSelect.value : '3';
    let targetVerse = bibleVerseSelect ? bibleVerseSelect.value : '16';

    const query = (quickQuery || (bibleQuickSearch ? bibleQuickSearch.value : '')).trim();
    if (query) {
      // Check if quick search has version code: kjv, rsv, gnt
      const verMatch = query.match(/\b(kjv|rsv|gnt)\b/i);
      let queryClean = query;
      if (verMatch) {
        const reqVer = verMatch[1].toLowerCase();
        queryClean = query.replace(/\b(kjv|rsv|gnt)\b/gi, '').trim();
        if (reqVer !== currentBibleVersion) {
          await loadBibleData(reqVer);
        }
      }

      const BOOK_ALIASES = {
        gn: 'Genesis', dt: 'Deuteronomy', jsh: 'Joshua', jdg: 'Judges', sm: '1 Samuel',
        ps: 'Psalms', psalm: 'Psalms', prv: 'Proverbs', sg: 'Song of Solomon', song: 'Song of Solomon',
        mt: 'Matthew', mk: 'Mark', mrk: 'Mark', lk: 'Luke', luk: 'Luke', jn: 'John', jhn: 'John',
        rm: 'Romans', php: 'Philippians', col: 'Colossians', heb: 'Hebrews', jas: 'James',
        jm: 'James', jud: 'Jude', rv: 'Revelation'
      };
      // Parse reference query e.g. "John 3:16", "John 3:16-18", "1 Cor 13:4", "Psalm 23", or full-text keyword search
      const match = queryClean.match(/^([1-3]?\s*[a-zA-Z][a-zA-Z\s]*?)\s*(\d+)(?:\s*:\s*(\d+)(?:\s*-\s*(\d+))?)?$/i)
        || queryClean.match(/^([1-3]?\s*[a-zA-Z]+)$/i);
      let matchedRef = false;
      var rangeEndVerse = null;
      if (match) {
        const rawBook = match[1].trim().toLowerCase().replace(/\./g, '');
        const aliasTarget = BOOK_ALIASES[rawBook];
        const foundBook = resolveBibleBookName(bibleDatabase, aliasTarget || rawBook)
          || Object.keys(bibleDatabase.books).find(b => {
            const bl = b.toLowerCase();
            return bl === rawBook || bl.startsWith(rawBook);
          });
        if (foundBook && (match[2] || rawBook.length >= 3)) {
          matchedRef = true;
          targetBook = foundBook;
          targetChapter = match[2] || '1';
          targetVerse = match[3] || 'all';
          if (match[3] && match[4]) {
            rangeEndVerse = parseInt(match[4], 10);
          }
          if (bibleBookSelect) bibleBookSelect.value = targetBook;
          updateChapterDropdown(false);
          if (bibleChapterSelect) bibleChapterSelect.value = targetChapter;
          updateVerseDropdown(false);
          if (bibleVerseSelect) bibleVerseSelect.value = (targetVerse === 'all' || rangeEndVerse) ? 'all' : targetVerse;
        }
      }

      // If query was not a book/chapter reference, perform smart related-scripture research!
      if (!matchedRef && queryClean.length >= 2 && bibleVersesList) {
        if (bibleTopicSearch && bibleTopicSearch.value.trim() !== queryClean) {
          bibleTopicSearch.value = queryClean;
        }
        await runBibleTopicResearch(queryClean, { limit: 50 });
        return;
      }
    }

    // Standard Book/Chapter/Verse lookup clears any active topic research state
    bibleResearchActiveQuery = '';
    if (btnBibleTopicClear) btnBibleTopicClear.style.display = 'none';
    document.querySelectorAll('.bible-topic-chip').forEach(c => c.classList.remove('active'));

    const versionAbbr = bibleDatabase.abbreviation || currentBibleVersion.toUpperCase();
    const chObj = bibleDatabase.books[targetBook] ? bibleDatabase.books[targetBook][targetChapter] : null;
    if (!bibleVersesList) return;
    bibleVersesList.innerHTML = '';

    if (!chObj) {
      bibleVersesList.innerHTML = `<div style="padding: 10px; color: var(--text-muted); font-size: 0.8rem;">No verses found for ${escapeHtml(targetBook)} ${escapeHtml(targetChapter)} (${versionAbbr}).</div>`;
      return;
    }

    const versesToDisplay = (targetVerse && targetVerse !== 'all')
      ? (typeof rangeEndVerse === 'number' && rangeEndVerse >= parseInt(targetVerse, 10)
          ? Object.keys(chObj).filter(v => {
              const vn = parseInt(v, 10);
              return vn >= parseInt(targetVerse, 10) && vn <= rangeEndVerse;
            })
          : (chObj[targetVerse] ? [targetVerse] : Object.keys(chObj)))
      : Object.keys(chObj);

    // Build presentation slides for this scripture
    const scriptureSlides = [];
    versesToDisplay.forEach(vNum => {
      const text = chObj[vNum];
      if (text) {
        let itemTitle = `${targetBook} ${targetChapter}:${vNum} (${versionAbbr})`;
        let slideBody = `"${text}"\n\n— ${targetBook} ${targetChapter}:${vNum} (${versionAbbr})`;
        let isDual = false;
        let dualPrimaryObj = null;
        let dualSecondaryObj = null;
        let secText = '';
        let secAbbr = '';

        if (isDualBibleCompare && secondaryBibleDatabase && secondaryBibleDatabase.books) {
          const secBook = resolveBibleBookName(secondaryBibleDatabase, targetBook);
          const secCh = secBook ? secondaryBibleDatabase.books[secBook][targetChapter] : null;
          secText = secCh ? (secCh[vNum] || '') : '';
          secAbbr = secondaryBibleDatabase.abbreviation || secondaryBibleVersion.toUpperCase();

          if (secText) {
            isDual = true;
            itemTitle = `${targetBook} ${targetChapter}:${vNum} (${versionAbbr} vs ${secAbbr})`;
            slideBody = `✦ ${versionAbbr}:\n"${text}"\n\n✦ ${secAbbr}:\n"${secText}"\n\n— ${targetBook} ${targetChapter}:${vNum}`;
            dualPrimaryObj = { label: versionAbbr, text: text };
            dualSecondaryObj = { label: secAbbr, text: secText };
          }
        }

        scriptureSlides.push({
          label: itemTitle,
          body: slideBody,
          isDualComparison: isDual,
          dualPrimary: dualPrimaryObj,
          dualSecondary: dualSecondaryObj
        });

        // Add card to library pane
        const vCard = document.createElement('div');
        vCard.className = 'lib-item-card';
        vCard.innerHTML = `
          <div class="lib-item-header">
            <span class="lib-item-title">${escapeHtml(targetBook)} ${targetChapter}:${vNum}</span>
            <span class="lib-item-badge" style="background: rgba(245, 158, 11, 0.2); color: var(--accent-gold);">${versionAbbr}</span>
            ${isDual ? `<span class="lib-item-badge" style="background: rgba(56, 189, 248, 0.2); color: #38bdf8;">${secAbbr}</span>` : ''}
          </div>
          <div class="lib-item-preview">
            ${isDual ? `
              <div style="margin-bottom: 4px;"><strong style="color: var(--accent-gold);">${versionAbbr}:</strong> ${escapeHtml(text)}</div>
              <div><strong style="color: #38bdf8;">${secAbbr}:</strong> ${escapeHtml(secText)}</div>
            ` : escapeHtml(text)}
          </div>
          <div class="lib-item-actions">
            <button class="btn-mini add-service">+ Service</button>
            <button class="btn-mini send-live" style="color: var(--accent-gold);">Send Live</button>
          </div>
        `;



        const singleItem = {
          id: `scripture-${isDual ? 'dual-' : ''}${versionAbbr}-${targetBook}-${targetChapter}-${vNum}`,
          title: itemTitle,
          slides: [{
            label: itemTitle,
            body: slideBody,
            isDualComparison: isDual,
            dualPrimary: dualPrimaryObj,
            dualSecondary: dualSecondaryObj
          }]
        };

        vCard.addEventListener('dblclick', () => {
          loadPresentationItem(singleItem, 'scripture', true);
        });

        vCard.addEventListener('click', (e) => {
          if (e.target.closest('.add-service')) {
            addToServiceOrder('scripture', singleItem.title, singleItem);
            return;
          }
          if (e.target.closest('.send-live')) {
            loadPresentationItem(singleItem, 'scripture', true);
            return;
          }
          loadPresentationItem(singleItem, 'scripture', false);
        });

        bibleVersesList.appendChild(vCard);
      }
    });

    // If multiple verses, add a bulk "All Verses" presentation item at top
    if (scriptureSlides.length > 1) {
      const bulkItem = {
        id: `scripture-${versionAbbr}-${targetBook}-${targetChapter}-all`,
        title: `${targetBook} ${targetChapter}:${versesToDisplay[0]}-${versesToDisplay[versesToDisplay.length - 1]} (${versionAbbr})`,
        slides: scriptureSlides
      };
      const bulkBtn = document.createElement('button');
      bulkBtn.className = 'btn-primary';
      bulkBtn.style.margin = '4px 0 8px 0';
      bulkBtn.style.fontSize = '0.78rem';
      bulkBtn.textContent = `Send Entire Passage Live (${scriptureSlides.length} Verses - ${versionAbbr})`;
      bulkBtn.onclick = () => loadPresentationItem(bulkItem, 'scripture', true);
      bibleVersesList.insertBefore(bulkBtn, bibleVersesList.firstChild);
    }
  }

  // =========================================================================
  // 11. THEMES & BACKGROUND PRESETS
  // =========================================================================
  async function loadBackgroundPresets() {
    let presetsData = null;
    if (window.zionApi && window.zionApi.getBackgroundPresets) {
      presetsData = await window.zionApi.getBackgroundPresets();
    }
    if (!presetsData) {
      try {
        const res = await fetch('assets/backgrounds/presets.json');
        presetsData = await res.json();
      } catch (e) {
        console.warn('Could not load presets:', e);
      }
    }

    if (presetsData && presetsData.presets) {
      backgroundPresets = presetsData.presets;
      if (themeFormPreset) {
        themeFormPreset.innerHTML = '';
        backgroundPresets.forEach(p => {
          const opt = document.createElement('option');
          opt.value = p.id;
          opt.textContent = p.category === 'Praise Energy' ? `⚡ ${p.name}` : (p.category === 'SundayScreens Style' ? `✨ ${p.name}` : p.name);
          themeFormPreset.appendChild(opt);
        });
      }
      renderThemeCards();
    }
  }

  function renderThemesPresetGrid() {
    if (!themesPresetContainer) return;
    themesPresetContainer.innerHTML = '';

    const activeFilter = state.themeFilterCategory || 'all';
    document.querySelectorAll('[data-theme-filter]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.themeFilter === activeFilter);
    });

    // 1. Built-in Procedural Motion Presets (Praise & SundayScreens Style first when viewing All)
    const sortedPresets = [
      ...backgroundPresets.filter(p => p.category === 'Praise Energy'),
      ...backgroundPresets.filter(p => p.category === 'SundayScreens Style'),
      ...backgroundPresets.filter(p => p.category !== 'SundayScreens Style' && p.category !== 'Praise Energy')
    ];

    sortedPresets.forEach(preset => {
      const isSS = preset.category === 'SundayScreens Style';
      const isPraise = preset.category === 'Praise Energy';
      if (activeFilter === 'videos' || activeFilter === 'custom') return;
      if (activeFilter === 'praise' && !isPraise) return;
      if (activeFilter === 'sundayscreens' && !isSS) return;
      if (activeFilter === 'classic' && (isSS || isPraise)) return;

      const card = document.createElement('div');
      card.className = 'theme-card-preview' + ((isSS || isPraise) ? ' ss-style-card' : '');
      card.dataset.presetId = preset.id;
      card.dataset.category = preset.category || 'Built-in';
      card.title = preset.description || preset.name;
      if (state.backgroundType === 'procedural' && state.backgroundId === preset.id && !state.customBgUrl) {
        card.classList.add('active');
      }

      const isCrossPreset = preset.id.includes('cross');
      card.style.background = `radial-gradient(circle at 72% 28%, ${preset.accentColor}44 0%, transparent 55%), linear-gradient(135deg, ${preset.primaryColor} 0%, ${preset.secondaryColor} 58%, ${preset.accentColor} 100%)`;
      card.style.flexDirection = 'column';
      card.style.alignItems = 'flex-start';
      card.style.justifyContent = 'flex-end';
      card.style.gap = '2px';
      const catColor = isPraise ? '#f472b6' : (isSS ? '#67e8f9' : '#fde68a');
      card.innerHTML = `
        ${isCrossPreset ? '<span style="position: absolute; top: 4px; right: 8px; font-size: 1.45rem; line-height: 1; color: #fde68a; opacity: 0.85; text-shadow: 0 0 12px rgba(251, 191, 36, 0.9); pointer-events: none;">✝</span>' : ''}
        <span style="font-weight: 700; line-height: 1.15; z-index: 2;">${escapeHtml(preset.name)}</span>
        <span style="font-size: 0.58rem; opacity: 0.9; text-transform: uppercase; letter-spacing: 0.04em; color: ${catColor}; z-index: 2;">${escapeHtml(preset.category || 'Built-in')}</span>
      `;

      card.addEventListener('click', () => {
        if (state.cameraEnabled || state.cameraMode !== 'none') {
          state.cameraEnabled = false;
          state.cameraMode = 'none';
          state.wirelessCamViewUrl = '';
          if (typeof syncOperatorPreviewCameraOverlay === 'function') syncOperatorPreviewCameraOverlay();
        }
        state.backgroundType = 'procedural';
        state.backgroundId = preset.id;
        state.customBgUrl = '';
        state.youtubeActive = false;
        state.youtubeVideoId = '';
        if (activeYoutubeBar) activeYoutubeBar.style.display = 'none';
        document.querySelectorAll('.theme-card-preview').forEach(c => c.classList.remove('active'));
        card.classList.add('active');
        broadcastDisplayState();
        triggerAutoSave();
      });

      themesPresetContainer.appendChild(card);
    });

    // 2. Imported Worship Video Loops (.mp4/.webm/.mov from Media Library)
    if (activeFilter === 'all' || activeFilter === 'videos') {
      const videoLoops = mediaLibrary.filter(m => m.type !== 'youtube' && !m.videoId && (m.type === 'video' || isVideoFile(m.url || m.title || '')));
      videoLoops.forEach(item => {
        const card = document.createElement('div');
        card.className = 'theme-card-preview';
        card.dataset.mediaId = item.id;
        card.title = `Worship Video Loop: ${item.title}`;
        card.style.flexDirection = 'column';
        card.style.alignItems = 'flex-start';
        card.style.justifyContent = 'flex-end';
        card.style.gap = '2px';
        card.style.background = '#090d16';
        if (state.backgroundType === 'video' && state.customBgUrl === item.url) {
          card.classList.add('active');
        }
        const vidUrl = formatLocalMediaUrl(item.url);
        card.innerHTML = `
          <video class="theme-card-video-el" src="${vidUrl}#t=0.5" muted playsinline preload="metadata"></video>
          <span class="theme-card-video-badge">VIDEO LOOP</span>
          <span style="font-weight: 700; line-height: 1.15; z-index: 2; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${escapeHtml(item.title)}</span>
          <span style="font-size: 0.56rem; color: #34d399; z-index: 2;">Click for Worship BG</span>
        `;
        card.addEventListener('click', () => {
          setMediaAsBackground(item);
          document.querySelectorAll('.theme-card-preview').forEach(c => c.classList.remove('active'));
          card.classList.add('active');
        });
        themesPresetContainer.appendChild(card);
      });

      if (activeFilter === 'videos' && videoLoops.length === 0) {
        const empty = document.createElement('div');
        empty.style.cssText = 'grid-column: 1 / -1; padding: 18px 12px; text-align: center; color: var(--text-dim); font-size: 0.76rem; border: 1px dashed rgba(255,255,255,0.12); border-radius: 10px;';
        empty.innerHTML = `No local <code>.mp4</code> worship loops imported yet.<br>Click <strong style="color:#22d3ee;">+ Video Loops</strong> or drag &amp; drop downloaded loops from <strong style="color:#fbbf24;">SundayScreens.com</strong> here.`;
        themesPresetContainer.appendChild(empty);
      }
    }

    // 3. Custom User Themes
    if (activeFilter === 'all' || activeFilter === 'custom') {
      customThemes.forEach((theme, index) => {
      const card = document.createElement('div');
      card.className = 'theme-card-preview';
      if (state.customBgUrl === theme.customBgUrl && state.backgroundId === theme.bgId) {
        card.classList.add('active');
      }

      if (theme.bgType === 'procedural') {
        const matchingPreset = backgroundPresets.find(p => p.id === theme.bgId) || backgroundPresets[0];
        if (matchingPreset) {
          card.style.background = `linear-gradient(135deg, ${matchingPreset.primaryColor} 0%, ${matchingPreset.secondaryColor} 50%, ${matchingPreset.accentColor} 100%)`;
        } else {
          card.style.background = 'linear-gradient(135deg, #3b0764 0%, #0f172a 100%)';
        }
      } else if (theme.customBgUrl) {
        const fileUrl = theme.customBgUrl.startsWith('http') || theme.customBgUrl.startsWith('file:') || theme.customBgUrl.startsWith('data:')
          ? theme.customBgUrl
          : 'file:///' + theme.customBgUrl.replace(/\\/g, '/');
        card.style.backgroundImage = `linear-gradient(rgba(0,0,0,0.4), rgba(0,0,0,0.6)), url("${fileUrl}")`;
        card.style.backgroundSize = 'cover';
        card.style.backgroundPosition = 'center';
      } else {
        card.style.background = 'linear-gradient(135deg, #1e1b4b 0%, #090d16 100%)';
      }

      card.innerHTML = `
        <div style="display: flex; justify-content: space-between; align-items: flex-start; width: 100%;">
          <span style="font-weight: 700; color: #fff;">${escapeHtml(theme.name)}</span>
          <button class="btn-mini btn-del-theme" style="color: var(--accent-red); padding: 1px 4px; font-size: 0.75rem;" title="Delete Theme">&times;</button>
        </div>
        <span style="font-size: 0.65rem; color: var(--accent-gold); text-transform: uppercase;">
          ${escapeHtml(theme.fontFamily || 'Outfit')} • ${theme.fontSize || 44}px
        </span>
      `;

      card.addEventListener('click', (e) => {
        if (e.target.closest('.btn-del-theme')) {
          askConfirm(`Delete custom theme "${theme.name}"?`, 'Delete Theme', 'Delete').then((yes) => {
            if (yes) {
              customThemes.splice(index, 1);
              saveStoredLibrary();
              renderThemesPresetGrid();
              showToast(`Deleted theme "${theme.name}"`, 'info');
            }
          });
          return;
        }

        applyTheme(theme);
        document.querySelectorAll('.theme-card-preview').forEach(c => c.classList.remove('active'));
        card.classList.add('active');
      });

      themesPresetContainer.appendChild(card);
    });
    }
  }

  const renderThemeCards = renderThemesPresetGrid;

  function applyTheme(theme) {
    state.backgroundType = theme.bgType || 'procedural';
    state.backgroundId = theme.bgId || 'celestial-clouds';
    state.customBgUrl = theme.customBgUrl || '';

    if (theme.fontFamily) {
      state.fontFamily = theme.fontFamily;
      if (toolbarFontFamily) toolbarFontFamily.value = theme.fontFamily;
    }
    if (theme.fontSize) {
      state.fontSize = parseInt(theme.fontSize, 10);
      if (toolbarFontSize) toolbarFontSize.value = state.fontSize;
      if (badgeFontSize) badgeFontSize.textContent = `${state.fontSize}px`;
    }
    if (theme.fontColor) {
      state.fontColor = theme.fontColor;
      if (toolbarFontColor) toolbarFontColor.value = theme.fontColor;
    }
    if (theme.strokeWidth !== undefined) {
      state.strokeWidth = parseInt(theme.strokeWidth, 10);
      if (toolbarStrokeWidth) toolbarStrokeWidth.value = state.strokeWidth;
      if (badgeStrokeWidth) badgeStrokeWidth.textContent = `${state.strokeWidth}px`;
    }

    broadcastDisplayState();
    triggerAutoSave();
  }

  // =========================================================================
  // 11b. CHURCH MEDIA GALLERY (Images, Videos, Presentations)
  // =========================================================================
  function renderMediaGallery(filter = '') {
    if (!mediaGalleryGrid) return;
    mediaGalleryGrid.innerHTML = '';
    const q = (filter || '').trim().toLowerCase();

    const filteredCustom = customSlidesLibrary.filter(c =>
      c.title.toLowerCase().includes(q) ||
      (c.subtitle && c.subtitle.toLowerCase().includes(q)) ||
      (c.slides && c.slides.some(s => s.body && s.body.toLowerCase().includes(q)))
    );

    const filteredMedia = mediaLibrary.filter(m =>
      m.title.toLowerCase().includes(q) ||
      m.type.toLowerCase().includes(q)
    );

    if (filteredCustom.length === 0 && filteredMedia.length === 0) {
      mediaGalleryGrid.innerHTML = `
        <div style="grid-column: 1 / -1; padding: 24px 12px; text-align: center; color: var(--text-dim); font-size: 0.78rem;">
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" style="margin: 0 auto 8px; display: block; opacity: 0.5;">
            <rect x="3" y="3" width="18" height="18" rx="2"></rect><circle cx="8.5" cy="8.5" r="1.5"></circle><polyline points="21 15 16 10 5 21"></polyline>
          </svg>
          No media files or announcement slides found.<br>Click <strong>+ Announcement Slide</strong>, <strong>+ Upload Image</strong>, or <strong>+ Upload Video</strong> above to add content.
        </div>
      `;
      return;
    }

    // 1. Render Announcements & Sermon Slides
    if (filteredCustom.length > 0) {
      const headerCustom = document.createElement('div');
      headerCustom.className = 'media-section-header';
      headerCustom.style.color = 'var(--accent-gold)';
      headerCustom.innerHTML = `
        <span style="display: flex; align-items: center; gap: 5px;">
          📢 Announcements & Sermon Points
        </span>
        <span class="lib-item-badge" style="background: rgba(245, 158, 11, 0.2); color: var(--accent-gold);">${filteredCustom.length}</span>
      `;
      mediaGalleryGrid.appendChild(headerCustom);

      filteredCustom.forEach(custom => {
        const card = document.createElement('div');
        card.className = 'media-row-card announcement-row';

        card.innerHTML = `
          <div class="media-row-icon-badge" title="Announcement Slide">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>
            </svg>
          </div>
          <div class="media-row-content">
            <span class="media-row-title" title="${escapeHtml(custom.title)}">${escapeHtml(custom.title)}</span>
            <div class="media-row-meta">
              <span class="media-row-tag tag-announcement">${custom.slides.length} slide${custom.slides.length > 1 ? 's' : ''}</span>
              <span style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${escapeHtml(custom.subtitle || (custom.slides[0]?.body ? custom.slides[0].body.split('\n')[0] : ''))}</span>
            </div>
          </div>
          <div class="media-row-actions">
            <button class="btn-mini btn-proj-live" style="color: var(--accent-gold); font-weight: 700;" title="Project Live to TV">⚡ Live</button>
            <button class="btn-mini btn-add-service" title="Add to Sunday Order of Service">+ Service</button>
            <button class="btn-mini btn-del-custom" style="color: var(--accent-red);" title="Delete Announcement">&times;</button>
          </div>
        `;

        card.addEventListener('dblclick', () => {
          loadPresentationItem(custom, 'custom', true);
        });

        card.addEventListener('click', (e) => {
          if (e.target.closest('.btn-proj-live')) {
            loadPresentationItem(custom, 'custom', true);
            return;
          }
          if (e.target.closest('.btn-add-service')) {
            addToServiceOrder('custom', custom.title, custom);
            return;
          }
          if (e.target.closest('.btn-del-custom')) {
            askConfirm(`Delete announcement slide "${custom.title}"?`, 'Delete Announcement', 'Delete').then((yes) => {
              if (yes) {
                customSlidesLibrary = customSlidesLibrary.filter(c => c.id !== custom.id);
                saveStoredLibrary();
                renderMediaGallery(mediaSearchInput ? mediaSearchInput.value : '');
                showToast(`Deleted "${custom.title}"`, 'info');
              }
            });
            return;
          }

          loadPresentationItem(custom, 'custom', false);
        });

        mediaGalleryGrid.appendChild(card);
      });
    }

    // 2. Render Uploaded Media Files (Images, Videos)
    if (filteredMedia.length > 0) {
      const headerMedia = document.createElement('div');
      headerMedia.className = 'media-section-header';
      headerMedia.style.color = 'var(--accent-cyan)';
      headerMedia.innerHTML = `
        <span style="display: flex; align-items: center; gap: 5px;">
          🎬 Church Media & Video Backgrounds
        </span>
        <span class="lib-item-badge">${filteredMedia.length}</span>
      `;
      mediaGalleryGrid.appendChild(headerMedia);

      filteredMedia.forEach(item => {
        const card = document.createElement('div');
        card.className = 'media-row-card';

        const isYouTube = item.type === 'youtube' || !!item.videoId;
        const isVideo = !isYouTube && (isVideoFile(item.url || item.title || item.type) || item.type === 'video');
        const ytId = isYouTube ? (item.videoId || extractYouTubeId(item.url)) : '';
        const thumbUrl = isYouTube
          ? `https://img.youtube.com/vi/${ytId}/hqdefault.jpg`
          : formatLocalMediaUrl(item.url);

        let thumbMarkup = '';
        if (isYouTube) {
          thumbMarkup = `<img class="media-row-thumb-img" src="${thumbUrl}" alt="${escapeHtml(item.title)}" onerror="this.src='assets/icon.png'"><div style="position: absolute; color: #ef4444; font-size: 0.95rem; pointer-events: none; text-shadow: 0 1px 3px rgba(0,0,0,0.9);">▶</div>`;
        } else if (isVideo) {
          thumbMarkup = `<video class="media-row-thumb-video" src="${thumbUrl}#t=0.5" muted playsinline preload="metadata"></video><div style="position: absolute; color: #fff; font-size: 0.9rem; pointer-events: none; text-shadow: 0 1px 3px rgba(0,0,0,0.9);">▶</div>`;
        } else {
          thumbMarkup = `<img class="media-row-thumb-img" src="${thumbUrl}" alt="${escapeHtml(item.title)}" onerror="this.src='assets/icon.png'">`;
        }

        const typeLabel = isYouTube ? 'YOUTUBE' : (isVideo ? 'VIDEO' : 'IMAGE');
        const tagClass = isYouTube ? 'tag-youtube' : (isVideo ? 'tag-video' : 'tag-image');
        const descLabel = isYouTube ? 'Online Live Stream' : (isVideo ? 'Motion Video Loop' : 'Background Graphic');

        card.innerHTML = `
          <div class="media-row-thumb-box">
            ${thumbMarkup}
          </div>
          <div class="media-row-content">
            <span class="media-row-title" title="${escapeHtml(item.title)}">${escapeHtml(item.title)}</span>
            <div class="media-row-meta">
              <span class="media-row-tag ${tagClass}">${typeLabel}</span>
              <span style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${descLabel}</span>
            </div>
          </div>
          <div class="media-row-actions">
            <button class="btn-mini btn-proj-live" style="color: var(--accent-gold); font-weight: 700;" title="Project Fullscreen Live to TV">⚡ Project</button>
            <button class="btn-mini btn-set-bg" style="color: var(--accent-cyan);" title="Set as Background Under Lyrics">🎵 Bg</button>
            <button class="btn-mini btn-add-service" title="Add to Sunday Order of Service">+ Service</button>
            <button class="btn-mini btn-del-media" style="color: var(--accent-red);" title="Delete Media">&times;</button>
          </div>
        `;

        card.addEventListener('dblclick', () => {
          if (isYouTube) {
            projectYouTubeLive(item);
          } else {
            projectMediaLive(item);
          }
        });

        card.addEventListener('click', (e) => {
          if (e.target.closest('.btn-proj-live')) {
            if (isYouTube) {
              projectYouTubeLive(item);
            } else {
              projectMediaLive(item);
            }
            return;
          }
          if (e.target.closest('.btn-set-bg')) {
            if (isYouTube) {
              setYouTubeAsBackground(item, true);
            } else {
              setMediaAsBackground(item);
            }
            return;
          }
          if (e.target.closest('.btn-add-service')) {
            addToServiceOrder(isYouTube ? 'youtube' : 'media', item.title, item);
            return;
          }
          if (e.target.closest('.btn-del-media')) {
            askConfirm(`Remove "${item.title}" from Media Library?`, 'Remove Media', 'Remove').then((yes) => {
              if (yes) {
                mediaLibrary = mediaLibrary.filter(m => m.id !== item.id);
                saveStoredLibrary();
                renderMediaGallery(mediaSearchInput ? mediaSearchInput.value : '');
                renderThemesPresetGrid();
                showToast(`Removed "${item.title}"`, 'info');
              }
            });
            return;
          }

          // Single click: update preview
          if (isYouTube) {
            state.backgroundType = 'youtube';
            state.youtubeVideoId = ytId;
            state.youtubeUrl = item.url;
            state.youtubeTitle = item.title;
            state.activeItem = {
              id: item.id,
              title: item.title,
              type: 'youtube',
              videoId: ytId,
              url: item.url,
              slides: [{ label: item.title, body: '' }]
            };
            previewTextTitle.textContent = item.title;
            previewTextBody.textContent = '[YouTube Live Stream Ready]';
            updateOperatorPreview(0);
          } else {
            state.backgroundType = isVideo ? 'video' : 'image';
            state.customBgUrl = item.url;
            if (isVideo) {
              state.videoMuted = false;
              state.videoPaused = false;
              state.videoIsStandalone = true;
              state.videoTitle = item.title || 'Media Video';
            }
            state.activeItem = {
              id: item.id,
              title: item.title,
              type: isVideo ? 'video' : 'image',
              url: item.url,
              slides: [{ label: item.title, body: '' }]
            };
            state.activeItemSource = 'media';
            state.activeSlideIndex = 0;
            activeItemTitle.textContent = item.title;
            activeItemMeta.textContent = isVideo ? 'Media Video (Audio Ready)' : 'Media Graphic (Image)';
            renderSlideTiles();
            previewTextTitle.textContent = item.title;
            previewTextBody.textContent = isVideo ? '[Video Ready • Click GO LIVE to Play with Sound]' : '[Image Graphic Ready]';
            const prevYtOverlay = document.getElementById('preview-youtube-overlay');
            if (prevYtOverlay) prevYtOverlay.classList.remove('active');
          }
        });

        mediaGalleryGrid.appendChild(card);
      });
    }
  }

  function extractYouTubeId(urlOrId) {
    if (!urlOrId) return '';
    const clean = String(urlOrId).trim();
    if (/^[a-zA-Z0-9_-]{11}$/.test(clean)) return clean;
    const regex = /(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|e(?:mbed)?|live|shorts)\/|.*[?&]v=)|youtu\.be\/)([^"&?\/\s]{11})/i;
    const match = clean.match(regex);
    return match ? match[1] : '';
  }

  function projectYouTubeLive(item, muted = false) {
    const videoId = item.videoId || extractYouTubeId(item.url);
    if (!videoId) {
      showToast('Could not determine a valid YouTube video ID from the provided link.', 'warning');
      return;
    }

    if (state.cameraEnabled || state.cameraMode !== 'none') {
      state.cameraMode = 'none';
      state.cameraEnabled = false;
      state.wirelessCamViewUrl = '';
      if (previewVideoStream && previewVideoStream.srcObject) {
        previewVideoStream.srcObject.getTracks().forEach(t => t.stop());
        previewVideoStream.srcObject = null;
      }
      if (liveVideoStream) liveVideoStream.srcObject = null;
      if (previewVideoStream) previewVideoStream.style.display = 'none';
      if (liveVideoStream) liveVideoStream.style.display = 'none';
      setMonitorWcamIframe(previewWcamIframe, '');
      setMonitorWcamIframe(liveWcamIframe, '');
      activeControlCameraId = null;
      if (labelCameraStatus) labelCameraStatus.textContent = 'Camera: Standby';
      const statusCamInfo = document.getElementById('status-camera-info');
      if (statusCamInfo) statusCamInfo.style.display = 'none';
    }

    state.backgroundType = 'youtube';
    state.youtubeVideoId = videoId;
    state.youtubeUrl = item.url || `https://www.youtube.com/watch?v=${videoId}`;
    state.youtubeTitle = item.title || 'YouTube Live Stream';
    state.youtubeMuted = muted;
    state.youtubeActive = true;
    state.customBgUrl = '';
    state.clearText = true;
    state.themeOnly = true;
    state.blackout = false;

    btnFastClear.classList.add('active-clear');
    btnFastTheme.classList.add('active-theme');
    btnFastBlackout.classList.remove('active-blackout');

    state.activeItem = {
      id: item.id || `yt-${Date.now()}`,
      title: state.youtubeTitle,
      type: 'youtube',
      videoId: videoId,
      url: state.youtubeUrl,
      slides: [{ label: state.youtubeTitle, body: '' }]
    };
    state.activeSlideIndex = 0;
    activeItemTitle.textContent = state.youtubeTitle;
    activeItemMeta.textContent = `YouTube Stream (Live TV)`;
    renderSlideTiles();

    // Auto-launch TV output if closed
    if (window.zionApi && !state.displayOpen) {
      const targetScreenId = selectTargetScreen ? selectTargetScreen.value : null;
      window.zionApi.launchDisplay(targetScreenId).then(() => {
        updateTvStatusUI(true);
        setTimeout(() => broadcastDisplayState(), 200);
      });
    }

    broadcastDisplayState();
    triggerAutoSave();
  }

  function setYouTubeAsBackground(item, muted = true) {
    const videoId = item.videoId || extractYouTubeId(item.url);
    if (!videoId) {
      showToast('Could not determine a valid YouTube video ID.', 'warning');
      return;
    }

    state.backgroundType = 'youtube';
    state.youtubeVideoId = videoId;
    state.youtubeUrl = item.url || `https://www.youtube.com/watch?v=${videoId}`;
    state.youtubeTitle = item.title || 'YouTube Background';
    state.youtubeMuted = muted;
    state.youtubeActive = true;
    state.customBgUrl = '';

    broadcastDisplayState();
    triggerAutoSave();
  }

  function stopYouTubeStream() {
    state.youtubeActive = false;
    state.youtubeVideoId = '';
    state.youtubeUrl = '';
    state.youtubeTitle = '';
    if (state.backgroundType === 'youtube') {
      state.backgroundType = 'procedural';
    }
    const prevYtOverlay = document.getElementById('preview-youtube-overlay');
    if (prevYtOverlay) prevYtOverlay.classList.remove('active');
    const liveYtOverlay = document.getElementById('live-youtube-overlay');
    if (liveYtOverlay) liveYtOverlay.classList.remove('active');
    if (activeYoutubeBar) activeYoutubeBar.style.display = 'none';

    broadcastDisplayState();
    triggerAutoSave();
  }

  function projectMediaLive(item) {
    const isVideo = isVideoFile(item.url || item.title || item.type) || item.type === 'video';

    if (state.cameraEnabled || state.cameraMode !== 'none') {
      state.cameraMode = 'none';
      state.cameraEnabled = false;
      state.wirelessCamViewUrl = '';
      if (previewVideoStream && previewVideoStream.srcObject) {
        previewVideoStream.srcObject.getTracks().forEach(t => t.stop());
        previewVideoStream.srcObject = null;
      }
      if (liveVideoStream) liveVideoStream.srcObject = null;
      if (previewVideoStream) previewVideoStream.style.display = 'none';
      if (liveVideoStream) liveVideoStream.style.display = 'none';
      setMonitorWcamIframe(previewWcamIframe, '');
      setMonitorWcamIframe(liveWcamIframe, '');
      activeControlCameraId = null;
      if (labelCameraStatus) labelCameraStatus.textContent = 'Camera: Standby';
    }

    state.youtubeActive = false;
    state.youtubeVideoId = '';
    if (activeYoutubeBar) activeYoutubeBar.style.display = 'none';

    state.backgroundType = isVideo ? 'video' : 'image';
    state.customBgUrl = item.url;
    if (isVideo) {
      state.videoMuted = false;
      state.videoPaused = false;
      state.videoIsStandalone = true;
      state.videoTitle = item.title || 'Media Video';
      if (typeof state.videoVolume !== 'number') state.videoVolume = 1.0;
    } else {
      state.videoIsStandalone = false;
    }
    state.clearText = true;
    state.themeOnly = true;
    state.blackout = false;
    btnFastClear.classList.add('active-clear');
    btnFastTheme.classList.add('active-theme');
    btnFastBlackout.classList.remove('active-blackout');

    state.activeItem = {
      id: item.id,
      title: item.title,
      type: isVideo ? 'video' : 'image',
      url: item.url,
      slides: [{ label: item.title, body: '' }]
    };
    state.activeItemSource = 'media';
    state.activeSlideIndex = 0;
    activeItemTitle.textContent = item.title;
    activeItemMeta.textContent = isVideo ? 'Media Video (Playing with Audio)' : 'Media Graphic (IMAGE)';
    renderSlideTiles();

    // Auto-launch TV output if closed
    if (window.zionApi && !state.displayOpen) {
      const targetScreenId = selectTargetScreen ? selectTargetScreen.value : null;
      window.zionApi.launchDisplay(targetScreenId).then(() => {
        updateTvStatusUI(true);
        setTimeout(() => broadcastDisplayState(), 200);
      });
    }

    broadcastDisplayState();
    triggerAutoSave();
  }

  function setMediaAsBackground(item) {
    if (!item || !item.url) return;
    const isVideo = isVideoFile(item.url || item.title || item.type) || item.type === 'video';
    if (state.cameraEnabled || state.cameraMode !== 'none') {
      state.cameraMode = 'none';
      state.cameraEnabled = false;
      state.wirelessCamViewUrl = '';
      setMonitorWcamIframe(liveWcamIframe, '');
      setMonitorVideoStream(liveVideoStream, null);
      if (labelCameraStatus) labelCameraStatus.textContent = 'Camera: Standby';
      if (typeof syncOperatorPreviewCameraOverlay === 'function') syncOperatorPreviewCameraOverlay();
    }
    state.youtubeActive = false;
    state.youtubeVideoId = '';
    if (activeYoutubeBar) activeYoutubeBar.style.display = 'none';
    state.backgroundType = isVideo ? 'video' : 'image';
    state.customBgUrl = item.url;
    state.clearText = false;
    state.themeOnly = false;
    if (btnFastClear) btnFastClear.classList.remove('active-clear');
    if (btnFastTheme) btnFastTheme.classList.remove('active-theme');

    if (isVideo) {
      state.videoLoop = true;
      state.videoMuted = true;
      state.videoPaused = false;
      state.videoIsStandalone = false;
      state.videoTitle = item.title || 'Worship Video Loop';
      if (typeof state.videoVolume !== 'number') state.videoVolume = 1.0;
      if (typeof state.videoPlaybackRate !== 'number') state.videoPlaybackRate = 1.0;
      if (typeof state.videoBgScrimOpacity !== 'number') state.videoBgScrimOpacity = 0.42;
    }
    broadcastDisplayState();
    triggerAutoSave();
    if (isVideo) {
      renderThemesPresetGrid();
      showToast(`🎬 Worship Video BG: "${item.title || 'Video Loop'}" (Muted Loop)`, 'success');
    }
  }

  function stopLocalVideoMedia() {
    state.videoPaused = true;
    state.videoIsStandalone = false;
    if (state.backgroundType === 'video') {
      state.backgroundType = 'procedural';
      state.customBgUrl = '';
    }
    const activeVideoBar = document.getElementById('active-video-bar');
    if (activeVideoBar) activeVideoBar.style.display = 'none';
    renderThemesPresetGrid();
    broadcastDisplayState();
    triggerAutoSave();
  }

  // =========================================================================
  // 11c. THEME BUILDER & DROIDCAM INITIALIZATION
  // =========================================================================
  function initThemeBuilderModal() {
    if (!btnOpenThemeBuilder) return;

    btnOpenThemeBuilder.addEventListener('click', () => {
      if (modalThemeBuilder) modalThemeBuilder.classList.add('open');
      updateThemePreview();
      focusInputSafely(themeFormName);
    });

    if (themeFormBgType) {
      themeFormBgType.addEventListener('change', () => {
        const val = themeFormBgType.value;
        if (themeCustomFileRow) {
          themeCustomFileRow.style.display = (val === 'image' || val === 'video') ? 'block' : 'none';
        }
        updateThemePreview();
      });
    }

    if (btnBrowseThemeFile) {
      btnBrowseThemeFile.addEventListener('click', async () => {
        if (window.zionApi && window.zionApi.openFileDialog) {
          const res = await window.zionApi.openFileDialog({
            title: 'Choose Background Image or Video for Theme',
            filters: [
              { name: 'All Media Files (Images & Videos)', extensions: [...ALL_IMAGE_EXTS, ...ALL_VIDEO_EXTS] },
              { name: 'All Images', extensions: [...ALL_IMAGE_EXTS] },
              { name: 'All Videos', extensions: [...ALL_VIDEO_EXTS] },
              { name: 'All Files (*.*)', extensions: ['*'] }
            ]
          });
          if (res && !res.canceled && res.filePaths.length > 0) {
            themeFormFilePath.value = res.filePaths[0];
            if (themeFormBgType) {
              themeFormBgType.value = isVideoFile(res.filePaths[0]) ? 'video' : 'image';
            }
            updateThemePreview();
          }
        }
      });
    }

    [themeFormFontFamily, themeFormFontColor, themeFormFontSize, themeFormPreset, themeFormScrim].forEach(el => {
      if (el) el.addEventListener('input', updateThemePreview);
    });

    if (themeFormScrim && badgeThemeScrim) {
      themeFormScrim.addEventListener('input', () => {
        badgeThemeScrim.textContent = `${Math.round(themeFormScrim.value * 100)}%`;
      });
    }

    if (btnSaveCustomTheme) {
      btnSaveCustomTheme.addEventListener('click', () => {
        const name = (themeFormName ? themeFormName.value : '').trim();
        if (!name) {
          showToast('Please enter a name for your custom theme.', 'warning');
          flashInvalidInput(themeFormName);
          return;
        }

        const newTheme = {
          id: `theme-${Date.now()}`,
          name: name,
          bgType: themeFormBgType ? themeFormBgType.value : 'procedural',
          bgId: themeFormPreset ? themeFormPreset.value : 'celestial-clouds',
          customBgUrl: themeFormFilePath ? themeFormFilePath.value : '',
          fontFamily: themeFormFontFamily ? themeFormFontFamily.value : 'Outfit',
          fontColor: themeFormFontColor ? themeFormFontColor.value : '#ffffff',
          fontSize: themeFormFontSize ? parseInt(themeFormFontSize.value, 10) : 48,
          strokeWidth: 0,
          scrimOpacity: themeFormScrim ? parseFloat(themeFormScrim.value) : 0.45
        };

        customThemes.push(newTheme);
        saveStoredLibrary();
        renderThemesPresetGrid();
        applyTheme(newTheme);
        if (modalThemeBuilder) modalThemeBuilder.classList.remove('open');
      });
    }
  }

  function updateThemePreview() {
    if (!themePreviewBox) return;
    const fontFamily = themeFormFontFamily ? themeFormFontFamily.value : 'Outfit';
    const fontColor = themeFormFontColor ? themeFormFontColor.value : '#ffffff';
    const scrimVal = themeFormScrim ? themeFormScrim.value : 0.45;
    const bgType = themeFormBgType ? themeFormBgType.value : 'procedural';
    const preset = themeFormPreset ? themeFormPreset.value : 'celestial-clouds';
    const filePath = themeFormFilePath ? themeFormFilePath.value : '';

    if (themePreviewText) {
      themePreviewText.style.fontFamily = fontFamily;
      themePreviewText.style.color = fontColor;
    }
    if (themePreviewScrim) {
      themePreviewScrim.style.background = `rgba(0, 0, 0, ${scrimVal})`;
    }

    if (bgType === 'image' && filePath) {
      const formatted = filePath.startsWith('http') || filePath.startsWith('file:') || filePath.startsWith('data:') 
        ? filePath 
        : 'file:///' + filePath.replace(/\\/g, '/');
      themePreviewBox.style.backgroundImage = `url("${formatted}")`;
      themePreviewBox.style.backgroundSize = 'cover';
    } else {
      themePreviewBox.style.backgroundImage = 'none';
      const matchedPreset = backgroundPresets.find(p => p.id === preset);
      if (matchedPreset) {
        themePreviewBox.style.background = `linear-gradient(135deg, ${matchedPreset.primaryColor} 0%, ${matchedPreset.secondaryColor} 55%, ${matchedPreset.accentColor} 100%)`;
      } else if (preset === 'celestial-clouds') {
        themePreviewBox.style.background = 'radial-gradient(circle at 50% 40%, #581c87 0%, #090d16 100%)';
      } else {
        themePreviewBox.style.background = '#0d111a';
      }
    }
  }

  function initUploadMediaModal() {
    if (btnUploadImage) {
      btnUploadImage.addEventListener('click', () => {
        openMediaUploadModal('image');
      });
    }
    if (btnUploadVideo) {
      btnUploadVideo.addEventListener('click', () => {
        openMediaUploadModal('video');
      });
    }

    if (btnBrowseUploadFile) {
      btnBrowseUploadFile.addEventListener('click', async () => {
        if (!window.zionApi || !window.zionApi.openFileDialog) return;
        const currentType = uploadFormType ? uploadFormType.value : 'image';
        const isVideo = currentType === 'video';
        const filters = [
          { name: 'All Media Files (Images & Videos)', extensions: [...ALL_IMAGE_EXTS, ...ALL_VIDEO_EXTS] },
          { name: 'All Images (*.jpg, *.png, *.webp, *.gif, *.svg, etc.)', extensions: [...ALL_IMAGE_EXTS] },
          { name: 'All Videos (*.mp4, *.webm, *.mov, *.mkv, *.avi, etc.)', extensions: [...ALL_VIDEO_EXTS] },
          { name: 'All Files (*.*)', extensions: ['*'] }
        ];

        const res = await window.zionApi.openFileDialog({
          title: `Select Church ${isVideo ? 'Video' : 'Image'}`,
          filters
        });

        if (res && !res.canceled && res.filePaths.length > 0) {
          const selectedPath = res.filePaths[0];
          if (uploadFormFilePath) uploadFormFilePath.value = selectedPath;
          if (uploadFormType) {
            uploadFormType.value = isVideoFile(selectedPath) ? 'video' : 'image';
          }
          if (uploadFormTitle && !uploadFormTitle.value.trim()) {
            const parts = selectedPath.split(/[\\/]/);
            const fileName = parts[parts.length - 1];
            uploadFormTitle.value = fileName.replace(/\.[^/.]+$/, '').replace(/[_-]/g, ' ');
          }
        }
      });
    }

    if (btnConfirmUploadMedia) {
      btnConfirmUploadMedia.addEventListener('click', () => {
        const title = (uploadFormTitle ? uploadFormTitle.value : '').trim();
        const filePath = (uploadFormFilePath ? uploadFormFilePath.value : '').trim();
        const chosenType = uploadFormType ? uploadFormType.value : 'image';
        const actualType = isVideoFile(filePath) ? 'video' : (isImageFile(filePath) ? 'image' : chosenType);

        if (!title) {
          showToast('Please enter a title for this media.', 'warning');
          flashInvalidInput(uploadFormTitle);
          return;
        }
        if (!filePath) {
          showToast('Please browse and select a media file from your computer.', 'warning');
          return;
        }

        const newItem = {
          id: `media-${Date.now()}`,
          title: title,
          type: actualType,
          url: filePath
        };

        mediaLibrary.unshift(newItem);
        saveStoredLibrary();
        renderMediaGallery(mediaSearchInput ? mediaSearchInput.value : '');

        if (modalUploadMedia) modalUploadMedia.classList.remove('open');
      });
    }

    if (mediaSearchInput) {
      mediaSearchInput.addEventListener('input', (e) => {
        renderMediaGallery(e.target.value);
      });
    }
  }

  function openMediaUploadModal(type = 'image') {
    if (uploadMediaTitle) {
      uploadMediaTitle.textContent = type === 'video' ? 'Upload Church Video Loop' : 'Upload Church Image / Flyer';
    }
    if (uploadFormType) uploadFormType.value = type;
    if (uploadFormTitle) uploadFormTitle.value = '';
    if (uploadFormFilePath) uploadFormFilePath.value = '';
    if (modalUploadMedia) modalUploadMedia.classList.add('open');
    focusInputSafely(uploadFormTitle);
  }

  function getActiveCameraDevice() {
    if (cameraDeviceSelect && cameraDeviceSelect.value) {
      const match = state.videoDevices.find(d => d.deviceId === cameraDeviceSelect.value);
      if (match) return match;
    }
    const camo = state.videoDevices.find(d => (d.label || '').toLowerCase().includes('camo'));
    if (camo) return camo;
    const droid = state.videoDevices.find(d => {
      const lbl = (d.label || '').toLowerCase();
      return lbl.includes('droidcam') || lbl.includes('droid');
    });
    if (droid) return droid;
    const obs = state.videoDevices.find(d => (d.label || '').toLowerCase().includes('obs'));
    if (obs) return obs;
    return state.videoDevices[0] || null;
  }

  function initDroidCamStudio() {
    if (btnProjectPreacher) {
      btnProjectPreacher.addEventListener('click', async () => {
        if (!state.videoDevices || state.videoDevices.length === 0) {
          await enumerateVideoDevices();
        }
        const targetDevice = getActiveCameraDevice();

        if (!targetDevice) {
          showToast('No camera detected. Connect Camo, DroidCam, OBS Virtual Cam, or USB/HDMI capture, then click Refresh ↺.', 'warning');
          return;
        }

        state.cameraDeviceId = targetDevice.deviceId;
        state.cameraDeviceLabel = targetDevice.label || '';
        if (cameraDeviceSelect) cameraDeviceSelect.value = targetDevice.deviceId;

        state.clearText = true;
        btnFastClear.classList.add('active-clear');

        if (window.zionApi && !state.displayOpen) {
          const targetScreenId = selectTargetScreen ? selectTargetScreen.value : null;
          await window.zionApi.launchDisplay(targetScreenId);
          updateTvStatusUI(true);
        }

        await updateCameraMode('preacher');
      });
    }

    if (btnProjectWorshipBg) {
      btnProjectWorshipBg.addEventListener('click', async () => {
        if (!state.videoDevices || state.videoDevices.length === 0) {
          await enumerateVideoDevices();
        }
        const targetDevice = getActiveCameraDevice();

        if (!targetDevice) {
          showToast('No camera detected. Connect Camo, DroidCam, OBS Virtual Cam, or USB/HDMI capture, then click Refresh ↺.', 'warning');
          return;
        }

        state.cameraDeviceId = targetDevice.deviceId;
        state.cameraDeviceLabel = targetDevice.label || '';
        if (cameraDeviceSelect) cameraDeviceSelect.value = targetDevice.deviceId;

        state.clearText = false;
        state.themeOnly = false;
        btnFastClear.classList.remove('active-clear');
        btnFastTheme.classList.remove('active-theme');

        if (window.zionApi && !state.displayOpen) {
          const targetScreenId = selectTargetScreen ? selectTargetScreen.value : null;
          await window.zionApi.launchDisplay(targetScreenId);
          updateTvStatusUI(true);
        }

        await updateCameraMode('background');
      });
    }

    if (btnCameraOff) {
      btnCameraOff.addEventListener('click', async () => {
        await updateCameraMode('none');
      });
    }
  }

  function initYouTubeModal() {
    if (btnOpenYoutubeModal) {
      btnOpenYoutubeModal.addEventListener('click', () => {
        if (modalYoutube) modalYoutube.classList.add('open');
        if (youtubeUrlInput) {
          youtubeUrlInput.value = '';
          youtubeUrlInput.focus();
        }
        if (youtubeTitleInput) youtubeTitleInput.value = '';
        if (youtubePreviewImg) {
          youtubePreviewImg.style.display = 'none';
          youtubePreviewImg.src = '';
        }
        if (youtubePreviewPlaceholder) youtubePreviewPlaceholder.style.display = 'block';
        if (youtubePreviewBadge) youtubePreviewBadge.style.display = 'none';
        if (youtubeMuteToggle) youtubeMuteToggle.checked = false;
      });
    }

    // Live URL input listener for thumbnail preview
    if (youtubeUrlInput) {
      youtubeUrlInput.addEventListener('input', () => {
        const raw = youtubeUrlInput.value.trim();
        const vid = extractYouTubeId(raw);
        if (vid) {
          if (youtubePreviewImg) {
            youtubePreviewImg.src = `https://img.youtube.com/vi/${vid}/hqdefault.jpg`;
            youtubePreviewImg.style.display = 'block';
          }
          if (youtubePreviewPlaceholder) youtubePreviewPlaceholder.style.display = 'none';
          if (youtubePreviewBadge) youtubePreviewBadge.style.display = 'flex';
          if (youtubeTitleInput && !youtubeTitleInput.value.trim()) {
            youtubeTitleInput.value = `YouTube Live (${vid})`;
          }
        } else {
          if (youtubePreviewImg) {
            youtubePreviewImg.style.display = 'none';
            youtubePreviewImg.src = '';
          }
          if (youtubePreviewPlaceholder) youtubePreviewPlaceholder.style.display = 'block';
          if (youtubePreviewBadge) youtubePreviewBadge.style.display = 'none';
        }
      });
    }

    // Save to Media Library
    if (btnSaveYoutubeLibrary) {
      btnSaveYoutubeLibrary.addEventListener('click', () => {
        const raw = (youtubeUrlInput ? youtubeUrlInput.value : '').trim();
        const vid = extractYouTubeId(raw);
        if (!vid) {
          showToast('Please enter a valid YouTube video or live stream link.', 'warning');
          flashInvalidInput(youtubeUrlInput);
          return;
        }
        const title = (youtubeTitleInput && youtubeTitleInput.value.trim()) || `YouTube Stream (${vid})`;
        const item = {
          id: `yt-${Date.now()}`,
          title: title,
          type: 'youtube',
          videoId: vid,
          url: raw.startsWith('http') ? raw : `https://www.youtube.com/watch?v=${vid}`
        };
        mediaLibrary.unshift(item);
        saveStoredLibrary();
        renderMediaGallery(mediaSearchInput ? mediaSearchInput.value : '');
        if (modalYoutube) modalYoutube.classList.remove('open');
      });
    }

    // Project Live TV
    if (btnProjectYoutubeLive) {
      btnProjectYoutubeLive.addEventListener('click', () => {
        const raw = (youtubeUrlInput ? youtubeUrlInput.value : '').trim();
        const vid = extractYouTubeId(raw);
        if (!vid) {
          showToast('Please enter a valid YouTube video or live stream link.', 'warning');
          flashInvalidInput(youtubeUrlInput);
          return;
        }
        const title = (youtubeTitleInput && youtubeTitleInput.value.trim()) || `YouTube Live (${vid})`;
        const muted = youtubeMuteToggle ? youtubeMuteToggle.checked : false;
        const item = {
          id: `yt-${Date.now()}`,
          title: title,
          type: 'youtube',
          videoId: vid,
          url: raw.startsWith('http') ? raw : `https://www.youtube.com/watch?v=${vid}`
        };
        if (!mediaLibrary.some(m => m.videoId === vid)) {
          mediaLibrary.unshift(item);
          saveStoredLibrary();
          renderMediaGallery(mediaSearchInput ? mediaSearchInput.value : '');
        }
        projectYouTubeLive(item, muted);
        if (modalYoutube) modalYoutube.classList.remove('open');
      });
    }

    // Worship Background Mode
    if (btnProjectYoutubeWorship) {
      btnProjectYoutubeWorship.addEventListener('click', () => {
        const raw = (youtubeUrlInput ? youtubeUrlInput.value : '').trim();
        const vid = extractYouTubeId(raw);
        if (!vid) {
          showToast('Please enter a valid YouTube video link.', 'warning');
          flashInvalidInput(youtubeUrlInput);
          return;
        }
        const title = (youtubeTitleInput && youtubeTitleInput.value.trim()) || `YouTube Background (${vid})`;
        const item = {
          id: `yt-${Date.now()}`,
          title: title,
          type: 'youtube',
          videoId: vid,
          url: raw.startsWith('http') ? raw : `https://www.youtube.com/watch?v=${vid}`
        };
        if (!mediaLibrary.some(m => m.videoId === vid)) {
          mediaLibrary.unshift(item);
          saveStoredLibrary();
          renderMediaGallery(mediaSearchInput ? mediaSearchInput.value : '');
        }
        setYouTubeAsBackground(item, true);
        if (modalYoutube) modalYoutube.classList.remove('open');
      });
    }

    // Active Stream Bar Controls
    if (btnToggleYoutubeMute) {
      btnToggleYoutubeMute.addEventListener('click', () => {
        state.youtubeMuted = !state.youtubeMuted;
        btnToggleYoutubeMute.textContent = state.youtubeMuted ? '🔇 Audio Muted' : '🔊 Audio On';
        broadcastDisplayState();
      });
    }

    if (btnStopYoutube) {
      btnStopYoutube.addEventListener('click', () => {
        stopYouTubeStream();
      });
    }

    // Active Local Media Video Bar Controls
    const btnToggleVideoPlay = document.getElementById('btn-toggle-video-play');
    const btnRestartVideo = document.getElementById('btn-restart-video');
    const btnToggleVideoMute = document.getElementById('btn-toggle-video-mute');
    const videoVolumeSlider = document.getElementById('video-volume-slider');
    const badgeVideoVolume = document.getElementById('badge-video-volume');
    const btnToggleVideoLoop = document.getElementById('btn-toggle-video-loop');
    const btnStopVideo = document.getElementById('btn-stop-video');

    if (btnToggleVideoPlay) {
      btnToggleVideoPlay.addEventListener('click', () => {
        state.videoPaused = !state.videoPaused;
        broadcastDisplayState();
      });
    }

    if (btnRestartVideo) {
      btnRestartVideo.addEventListener('click', () => {
        state.videoPaused = false;
        state.videoRestartSeq = (state.videoRestartSeq || 0) + 1;
        broadcastDisplayState();
        showToast('⏮️ Restarted video from beginning');
      });
    }

    if (btnToggleVideoMute) {
      btnToggleVideoMute.addEventListener('click', () => {
        state.videoMuted = !state.videoMuted;
        if (!state.videoMuted && (!state.videoVolume || state.videoVolume <= 0)) {
          state.videoVolume = 1.0;
        }
        broadcastDisplayState();
        showToast(state.videoMuted ? '🔇 Video audio muted' : '🔊 Video audio enabled');
      });
    }

    if (videoVolumeSlider) {
      videoVolumeSlider.addEventListener('input', (e) => {
        const pct = Math.max(0, Math.min(100, parseInt(e.target.value, 10) || 0));
        state.videoVolume = pct / 100;
        state.videoMuted = pct === 0;
        if (badgeVideoVolume) badgeVideoVolume.textContent = `${pct}%`;
        broadcastDisplayState();
      });
    }

    if (btnToggleVideoLoop) {
      btnToggleVideoLoop.addEventListener('click', () => {
        state.videoLoop = state.videoLoop === false ? true : false;
        broadcastDisplayState();
      });
    }

    if (btnStopVideo) {
      btnStopVideo.addEventListener('click', () => {
        stopLocalVideoMedia();
      });
    }

    const videoSpeedSelect = document.getElementById('video-speed-select');
    if (videoSpeedSelect) {
      videoSpeedSelect.addEventListener('change', (e) => {
        state.videoPlaybackRate = Math.max(0.25, Math.min(2.0, parseFloat(e.target.value) || 1.0));
        broadcastDisplayState();
        triggerAutoSave();
      });
    }

    const videoScrimSlider = document.getElementById('video-scrim-slider');
    const badgeVideoScrim = document.getElementById('badge-video-scrim');
    if (videoScrimSlider) {
      videoScrimSlider.addEventListener('input', (e) => {
        const pct = Math.max(0, Math.min(85, parseInt(e.target.value, 10) || 0));
        state.videoBgScrimOpacity = pct / 100;
        if (badgeVideoScrim) badgeVideoScrim.textContent = `${pct}%`;
        broadcastDisplayState();
        triggerAutoSave();
      });
    }

    const btnVideoLyricsMode = document.getElementById('btn-video-lyrics-mode');
    if (btnVideoLyricsMode) {
      btnVideoLyricsMode.addEventListener('click', () => {
        const currentlyCleared = !!(state.clearText || state.themeOnly);
        state.clearText = !currentlyCleared;
        state.themeOnly = !currentlyCleared;
        if (btnFastClear) btnFastClear.classList.toggle('active-clear', state.clearText);
        if (btnFastTheme) btnFastTheme.classList.toggle('active-theme', state.themeOnly);
        broadcastDisplayState();
      });
    }

    function importMediaPathsToLibrary(filePaths, autoUseFirstVideoAsBg = false) {
      if (!Array.isArray(filePaths) || filePaths.length === 0) return 0;
      let addedCount = 0;
      let firstVideoItem = null;
      filePaths.forEach((selectedPath) => {
        if (!selectedPath) return;
        const isVid = isVideoFile(selectedPath);
        const isImg = isImageFile(selectedPath);
        if (!isVid && !isImg) return;
        const cleanTitle = (selectedPath.split(/[\\/]/).pop() || 'Media').replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim();
        let existing = mediaLibrary.find(m => m.url === selectedPath);
        if (!existing) {
          existing = {
            id: `media-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            title: cleanTitle || (isVid ? 'Worship Loop' : 'Church Image'),
            type: isVid ? 'video' : 'image',
            url: selectedPath
          };
          mediaLibrary.unshift(existing);
          addedCount++;
        }
        if (isVid && !firstVideoItem) firstVideoItem = existing;
      });
      if (addedCount > 0 || firstVideoItem) {
        saveStoredLibrary();
        renderMediaGallery(mediaSearchInput ? mediaSearchInput.value : '');
        renderThemesPresetGrid();
      }
      if (autoUseFirstVideoAsBg && firstVideoItem) {
        setMediaAsBackground(firstVideoItem);
      } else if (addedCount > 0) {
        showToast(`Imported ${addedCount} media file${addedCount > 1 ? 's' : ''} into ZionCast`, 'success');
      }
      return addedCount;
    }

    async function promptBatchWorshipVideoImport(autoUseFirstAsBg = false) {
      if (!window.zionApi || !window.zionApi.openFileDialog) return;
      const res = await window.zionApi.openFileDialog({
        title: 'Select Worship Background Video Loops (MP4, MOV, WebM)',
        properties: ['openFile', 'multiSelections'],
        filters: [
          { name: 'Worship Video Loops (*.mp4, *.mov, *.webm, *.mkv)', extensions: [...ALL_VIDEO_EXTS] },
          { name: 'All Files (*.*)', extensions: ['*'] }
        ]
      });
      if (res && !res.canceled && Array.isArray(res.filePaths) && res.filePaths.length > 0) {
        importMediaPathsToLibrary(res.filePaths, autoUseFirstAsBg);
      }
    }

    const btnBatchImportVideos = document.getElementById('btn-batch-import-videos');
    if (btnBatchImportVideos) {
      btnBatchImportVideos.addEventListener('click', () => promptBatchWorshipVideoImport(false));
    }
    const btnThemesImportVideos = document.getElementById('btn-themes-import-videos');
    if (btnThemesImportVideos) {
      btnThemesImportVideos.addEventListener('click', () => promptBatchWorshipVideoImport(true));
    }

    const openSundayScreensFree = () => {
      const url = 'https://sundayscreens.com/free-worship-backgrounds';
      if (window.zionApi && window.zionApi.openExternalUrl) {
        window.zionApi.openExternalUrl(url);
      } else {
        window.open(url, '_blank');
      }
      showToast('Opened SundayScreens.com — download any .mp4 loop then click "+ Loop Pack" or drop it into ZionCast', 'info');
    };
    const btnSundayScreensFree = document.getElementById('btn-sundayscreens-free');
    if (btnSundayScreensFree) btnSundayScreensFree.addEventListener('click', openSundayScreensFree);
    const btnThemesSundayScreens = document.getElementById('btn-themes-sundayscreens');
    if (btnThemesSundayScreens) btnThemesSundayScreens.addEventListener('click', openSundayScreensFree);

    document.querySelectorAll('[data-theme-filter]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.themeFilterCategory = btn.dataset.themeFilter || 'all';
        renderThemesPresetGrid();
      });
    });

    ['tab-media', 'tab-themes'].forEach(tabId => {
      const pane = document.getElementById(tabId);
      if (!pane) return;
      pane.addEventListener('dragover', (e) => {
        e.preventDefault();
        pane.classList.add('media-drop-active');
      });
      pane.addEventListener('dragleave', (e) => {
        if (!pane.contains(e.relatedTarget)) pane.classList.remove('media-drop-active');
      });
      pane.addEventListener('drop', (e) => {
        e.preventDefault();
        pane.classList.remove('media-drop-active');
        const files = Array.from((e.dataTransfer && e.dataTransfer.files) || []);
        const paths = files.map(f => f.path).filter(Boolean);
        if (paths.length > 0) {
          importMediaPathsToLibrary(paths, tabId === 'tab-themes');
        }
      });
    });
  }

  // =========================================================================

  // =========================================================================
  // DEDICATED CAMERA DISPLAY SECTION & MULTI-CAM VIDEO SWITCHER
  // =========================================================================
  state.cameraDisplaySectionOpen = false;

  if (navigator.mediaDevices && navigator.mediaDevices.addEventListener) {
    navigator.mediaDevices.addEventListener('devicechange', () => {
      enumerateVideoDevices(true);
    });
  }

  function startCameraWatchdog() {
    if (cameraWatchdogTimer) clearInterval(cameraWatchdogTimer);
    cameraWatchdogTimer = setInterval(async () => {
      if (!state.cameraDisplaySectionOpen || isEnumeratingCameras) return;

      // 1. Check if any currently active stream stopped or disconnected
      let streamEnded = false;
      cameraCardStreams.forEach((stream) => {
        if (!stream || !stream.getVideoTracks().some(t => t.readyState === 'live')) {
          streamEnded = true;
        }
      });

      // 2. Check lightweight OS companion app / phone connection status (50ms, never locks DirectShow!)
      let appStatusChanged = false;
      if (window.zionApi && window.zionApi.getCameraAppStatus) {
        try {
          const st = await window.zionApi.getCameraAppStatus();
          const stJson = JSON.stringify(st);
          if (stJson !== lastAppStatusJson) {
            lastAppStatusJson = stJson;
            appStatusChanged = true;
          }
        } catch (_) {}
      }

      if (streamEnded || appStatusChanged) {
        enumerateVideoDevices(true);
      }
    }, 3000);
  }

  function stopCameraWatchdog() {
    if (cameraWatchdogTimer) {
      clearInterval(cameraWatchdogTimer);
      cameraWatchdogTimer = null;
    }
  }

  function openCameraDisplaySection() {
    state.cameraDisplaySectionOpen = true;
    document.body.classList.add('studio-mode');

    const camSection = document.getElementById('camera-display-section');
    const tilesSection = document.querySelector('.center-tiles-section');
    const dualMonitors = document.querySelector('.dual-monitors-row');
    if (camSection) camSection.style.display = 'flex';
    if (tilesSection) tilesSection.style.display = 'none';
    if (dualMonitors) dualMonitors.style.display = 'grid';

    const btnModePres = document.getElementById('mode-switch-presentation');
    const btnModeStudio = document.getElementById('mode-switch-studio');
    if (btnModePres) btnModePres.classList.remove('active');
    if (btnModeStudio) btnModeStudio.classList.add('active');

    renderCameraDisplaySection();
    startCameraWatchdog();
    if (state.displayOpen) broadcastDisplayState();
  }

  function syncOperatorPreviewCameraOverlay() {
    const previewScrim = document.querySelector('#preview-screen-box .monitor-dark-scrim');
    const previewTextWrap = document.querySelector('#preview-screen-box .monitor-slide-text-wrap');
    const btnPushLive = document.getElementById('btn-push-live');
    const hasAnyCam = getAllCameraSources().length > 0;
    const isShowingCleanCamInPreview = (
      (state.cameraDisplaySectionOpen && hasAnyCam && state.cameraMode !== 'background') ||
      (state.cameraEnabled && state.cameraMode === 'preacher')
    );
    if (previewScrim) {
      previewScrim.style.display = isShowingCleanCamInPreview ? 'none' : '';
    }
    if (previewTextWrap) {
      previewTextWrap.style.display = isShowingCleanCamInPreview ? 'none' : '';
    }
    if (btnPushLive) {
      btnPushLive.style.display = isShowingCleanCamInPreview ? 'none' : '';
    }
    const prevWatermarkEl = document.getElementById('preview-camera-watermark');
    if (prevWatermarkEl) {
      const cfg = normalizeCameraWatermarkConfig(state);
      const showPrevWatermark = !!(cfg.scope === 'always' || isShowingCleanCamInPreview || (state.cameraEnabled && state.cameraMode !== 'none'));
      applyCameraWatermarkToEl(prevWatermarkEl, cfg, showPrevWatermark);
    }
  }

  function closeCameraDisplaySection() {
    state.cameraDisplaySectionOpen = false;
    stopCameraWatchdog();
    document.body.classList.remove('studio-mode');

    const camSection = document.getElementById('camera-display-section');
    const tilesSection = document.querySelector('.center-tiles-section');
    const dualMonitors = document.querySelector('.dual-monitors-row');
    if (camSection) camSection.style.display = 'none';
    if (tilesSection) tilesSection.style.display = 'flex';
    if (dualMonitors) dualMonitors.style.display = 'grid';

    const btnModePres = document.getElementById('mode-switch-presentation');
    const btnModeStudio = document.getElementById('mode-switch-studio');
    if (btnModePres) btnModePres.classList.add('active');
    if (btnModeStudio) btnModeStudio.classList.remove('active');

    // If camera is not live on TV, clear laptop Operator Preview video/iframe so slides are visible
    if (!state.cameraEnabled) {
      setMonitorWcamIframe(previewWcamIframe, '');
      setMonitorVideoStream(previewVideoStream, null);
    }
    syncOperatorPreviewCameraOverlay();
    stopAllCameraCardStreams(true);
    if (state.displayOpen) broadcastDisplayState();
  }

  async function switchCameraSource(deviceId, deviceLabel, mode = 'preacher') {
    state.cameraDeviceId = deviceId;
    state.cameraDeviceLabel = deviceLabel || '';
    selectedViewfinderDeviceId = deviceId;
    if (cameraDeviceSelect) cameraDeviceSelect.value = deviceId;

    if (mode === 'preacher') {
      state.clearText = true;
      if (btnFastClear) btnFastClear.classList.add('active-clear');
    } else if (mode === 'background') {
      state.clearText = false;
      state.themeOnly = false;
      if (btnFastClear) btnFastClear.classList.remove('active-clear');
      if (btnFastTheme) btnFastTheme.classList.remove('active-theme');
    }

    if (window.zionApi && !state.displayOpen && mode !== 'none') {
      const targetScreenId = selectTargetScreen ? selectTargetScreen.value : null;
      await window.zionApi.launchDisplay(targetScreenId);
      updateTvStatusUI(true);
    }

    await updateCameraMode(mode);
    const info = parseCameraDeviceInfo({ label: deviceLabel, deviceId }, 0);
    showToast('📺 Projecting ' + info.cleanName + ' on TV (' + (mode === 'preacher' ? 'Full Screen' : 'Worship BG') + ')');
  }

  let viewfinderStream = null;
  let selectedViewfinderDeviceId = null;

  // Previews the selected camera ONLY inside the top-left Operator Preview monitor on the laptop (never on TV!)
  async function setViewfinderCamera(deviceId, deviceLabel = '') {
    selectedViewfinderDeviceId = deviceId;
    const allSources = getAllCameraSources();
    const matchedSrc = allSources.find(s => s.id === deviceId) || allSources[0];
    if (!matchedSrc) return;

    selectedViewfinderDeviceId = matchedSrc.id;
    await bindSourceToMonitor(matchedSrc.id, 'preview');
    syncOperatorPreviewCameraOverlay();

    document.querySelectorAll('.camera-card').forEach(card => {
      card.classList.toggle('selected-source', card.dataset.deviceId === matchedSrc.id);
    });
    renderSidebarCameraList();
    if (state.displayOpen && (String(matchedSrc.id).startsWith('wcam-vdo:') || String(matchedSrc.id).startsWith('wcam-offline:'))) {
      broadcastDisplayState();
    }
  }

  async function renderCameraDisplaySection() {
    const camSection = document.getElementById('camera-display-section');
    if (!camSection || camSection.style.display === 'none') return;

    ensureControlOfflineWcamSse();

    const metaLabel = document.getElementById('camera-display-meta');
    const btnRemoveTvToolbar = document.getElementById('btn-vf-remove-tv');
    const grid = document.getElementById('camera-multiview-grid');

    const sources = getAllCameraSources();

    if (metaLabel) {
      metaLabel.textContent = sources.length + (sources.length === 1 ? ' Camera Ready' : ' Cameras Ready');
      metaLabel.style.background = sources.length > 0 ? 'rgba(16, 185, 129, 0.18)' : 'rgba(255, 255, 255, 0.08)';
      metaLabel.style.color = sources.length > 0 ? '#34d399' : '#94a3b8';
    }
    if (btnRemoveTvToolbar) {
      btnRemoveTvToolbar.style.display = state.cameraEnabled ? 'inline-flex' : 'none';
    }

    // Default-preview the active/selected source on Operator Preview monitor
    if (sources.length > 0) {
      const preferredId = (state.cameraEnabled && state.cameraDeviceId)
        ? state.cameraDeviceId
        : (sources.some(s => s.id === selectedViewfinderDeviceId) ? selectedViewfinderDeviceId : sources[0].id);
      if (preferredId) {
        selectedViewfinderDeviceId = preferredId;
        bindSourceToMonitor(preferredId, 'preview').then(() => {
          syncOperatorPreviewCameraOverlay();
        }).catch(() => {});
      }
    } else if (!state.cameraEnabled) {
      setMonitorWcamIframe(previewWcamIframe, '');
      setMonitorVideoStream(previewVideoStream, null);
    }
    syncOperatorPreviewCameraOverlay();

    if (!grid) return;

    if (sources.length === 0) {
      grid.innerHTML = `
        <div class="camera-empty-state-card">
          <div class="cam-empty-icon-ring">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
              <path d="M23 7l-7 5 7 5V7z"></path>
              <rect x="1" y="5" width="15" height="14" rx="2" ry="2"></rect>
            </svg>
          </div>
          <div style="font-size: 0.94rem; font-weight: 800; color: #f8fafc; letter-spacing: -0.01em;">No Connected Cameras</div>
          <p style="font-size: 0.76rem; color: #94a3b8; max-width: 460px; margin: 0 auto; line-height: 1.5;">
            Scan the QR code from any iPhone or Android on the same Wi-Fi, or connect via USB, Iriun, or Camo Studio.
          </p>
          <div style="display: flex; gap: 8px; flex-wrap: wrap; justify-content: center; margin-top: 4px;">
            <button id="btn-empty-wifi-cam" class="btn-fast cam-empty-cta-primary">
              Connect Phone Cam
            </button>
            <button id="btn-empty-scan" class="btn-fast cam-empty-cta-secondary">
              Scan Hardware / USB
            </button>
          </div>
        </div>
      `;
      const btnEmptyWifi = document.getElementById('btn-empty-wifi-cam');
      if (btnEmptyWifi) btnEmptyWifi.addEventListener('click', () => {
        const drawer = document.getElementById('wcam-setup-drawer');
        const btnToggle = document.getElementById('btn-wcam-toggle');
        state.wcamDrawerOpen = true;
        if (drawer) drawer.style.display = 'flex';
        if (btnToggle) btnToggle.classList.add('active');
        refreshWcamSetupDrawer();
      });
      const btnEmptyScan = document.getElementById('btn-empty-scan');
      if (btnEmptyScan) btnEmptyScan.addEventListener('click', () => enumerateVideoDevices(true));
      return;
    }

    // Reconcile camera cards IN-PLACE so adding/removing Cam 2/3/4 never tears down Cam 1's live <video> element
    const emptyEl = grid.querySelector('.camera-empty-state-card');
    if (emptyEl) emptyEl.remove();
    const activeIds = new Set(sources.map(s => s.id));
    grid.querySelectorAll('.camera-card').forEach(existingCard => {
      if (!activeIds.has(existingCard.dataset.deviceId)) {
        existingCard.remove();
      }
    });

    sources.forEach((src) => {
      const isLiveOnTv = state.cameraEnabled && (state.cameraDeviceId === src.id || (src.rawLabel && state.cameraDeviceLabel === src.rawLabel));
      const isPreacherMode = isLiveOnTv && state.cameraMode === 'preacher';
      const isWorshipMode = isLiveOnTv && state.cameraMode === 'background';
      const isSelectedInVf = selectedViewfinderDeviceId === src.id;
      const frameStat = src.kind === 'hardware'
        ? (cameraFrameStats.get(src.id) || { isDarkPhone: false, res: '1280×720 HD' })
        : { isDarkPhone: false, res: src.kind === 'vdo' ? 'Wi-Fi Zero-Cert' : (offlineControlWcamStats.get(src.slot) || 'Offline HTTPS') };

      const existingCard = Array.from(grid.children).find(el => el.classList && el.classList.contains('camera-card') && el.dataset.deviceId === src.id);
      if (existingCard) {
        existingCard.className = 'camera-card'
          + (isSelectedInVf ? ' selected-source' : '')
          + (isLiveOnTv ? (isPreacherMode ? ' live-on-tv' : ' live-worship-bg') : '');
        const resEl = existingCard.querySelector('.camera-type-badge, .camera-card-res-pill');
        if (resEl) resEl.textContent = frameStat.res;
        const statusEl = existingCard.querySelector('.camera-card-status-pill');
        if (statusEl) {
          statusEl.className = 'camera-card-status-pill ' + (isPreacherMode ? 'live' : (isWorshipMode ? 'worship' : (isSelectedInVf ? 'previewing' : 'ready')));
          statusEl.textContent = isPreacherMode ? '🔴 LIVE ON TV' : (isWorshipMode ? '🎵 WORSHIP BG' : (isSelectedInVf ? '👁️ PREVIEWING' : (src.kind === 'vdo' ? '📡 READY / WAITING' : '🟢 CONNECTED')));
        }
        const btnPrev = existingCard.querySelector('.btn-cam-card-action.preview');
        if (btnPrev) btnPrev.className = 'btn-cam-card-action preview' + (isSelectedInVf && !isLiveOnTv ? ' active' : '');
        const btnTv = existingCard.querySelector('.btn-cam-card-action.preacher');
        if (btnTv) {
          btnTv.className = 'btn-cam-card-action preacher' + (isPreacherMode ? ' active' : '');
          btnTv.innerHTML = isPreacherMode ? '⏹️ Remove from TV' : '📺 Add to TV';
          btnTv.onclick = (e) => {
            e.stopPropagation();
            if (isPreacherMode) updateCameraMode('none');
            else switchCameraSource(src.id, src.rawLabel || src.cleanName, 'preacher');
          };
        }
        const btnBg = existingCard.querySelector('.btn-cam-card-action.worship');
        if (btnBg) {
          btnBg.className = 'btn-cam-card-action worship' + (isWorshipMode ? ' active' : '');
          btnBg.innerHTML = isWorshipMode ? '⏹️ Stop Worship BG' : '🎵 Worship BG';
          btnBg.onclick = (e) => {
            e.stopPropagation();
            if (isWorshipMode) updateCameraMode('none');
            else switchCameraSource(src.id, src.rawLabel || src.cleanName, 'background');
          };
        }
        if (src.kind === 'offline') {
          const vEl = existingCard.querySelector('video.wcam-offline-video');
          const cachedStream = offlineControlWcamStreams.get(src.slot);
          const hasLiveTrack = !!(cachedStream && cachedStream.getVideoTracks().some(t => t.readyState === 'live'));
          if (vEl && hasLiveTrack) {
            if (vEl.srcObject !== cachedStream) vEl.srcObject = cachedStream;
            if (vEl.paused) vEl.play().catch(() => {});
          } else if (!hasLiveTrack) {
            startControlOfflineWcamPeer(src.slot, false).catch(() => {});
          }
        }
        return;
      }

      const card = document.createElement('div');
      card.className = 'camera-card';
      card.dataset.deviceId = src.id;
      if (isSelectedInVf) card.classList.add('selected-source');
      if (isLiveOnTv) card.classList.add(isPreacherMode ? 'live-on-tv' : 'live-worship-bg');

      // 1. Card Header
      const topRow = document.createElement('div');
      topRow.className = 'camera-card-top-bar';

      const nameWrap = document.createElement('div');
      nameWrap.className = 'camera-card-title-group';
      const badgeClass = src.kind === 'vdo' ? 'camera-type-badge vdo' : (src.kind === 'offline' ? 'camera-type-badge offline' : 'camera-card-res-pill');
      nameWrap.innerHTML = `
        <span class="camera-card-icon">${src.icon}</span>
        <span class="camera-card-name">${escapeHtml(src.cleanName)}</span>
        <span class="${badgeClass}">${escapeHtml(frameStat.res)}</span>
      `;

      const badge = document.createElement('span');
      badge.className = 'camera-card-status-pill';
      if (isPreacherMode) {
        badge.classList.add('live');
        badge.textContent = '🔴 LIVE ON TV';
      } else if (isWorshipMode) {
        badge.classList.add('worship');
        badge.textContent = '🎵 WORSHIP BG';
      } else if (isSelectedInVf) {
        badge.classList.add('previewing');
        badge.textContent = '👁️ PREVIEWING';
      } else {
        badge.classList.add('ready');
        badge.textContent = src.kind === 'vdo' ? '📡 READY / WAITING' : '🟢 CONNECTED';
      }

      topRow.appendChild(nameWrap);
      topRow.appendChild(badge);
      card.appendChild(topRow);

      // 2. Live 16:9 Video Feed Window
      const videoWrap = document.createElement('div');
      videoWrap.className = 'camera-card-body-preview';

      if (src.kind === 'vdo') {
        const cardIframe = document.createElement('iframe');
        cardIframe.className = 'camera-card-iframe';
        cardIframe.src = getVdoViewUrl(src.slot, 1200);
        cardIframe.allow = 'camera; microphone; autoplay; fullscreen';
        cardIframe.style.pointerEvents = 'none';
        videoWrap.appendChild(cardIframe);
      } else {
        const cardVideo = document.createElement('video');
        cardVideo.autoplay = true;
        cardVideo.playsInline = true;
        cardVideo.muted = true;
        cardVideo.className = 'camera-card-video-thumb' + (src.kind === 'offline' ? ' wcam-offline-video' : '');
        if (src.kind === 'offline') cardVideo.dataset.wcamSlot = src.slot;
        videoWrap.appendChild(cardVideo);

        if (src.kind === 'hardware' && frameStat.isDarkPhone) {
          const darkHint = document.createElement('div');
          darkHint.className = 'camera-card-dark-hint';
          darkHint.innerHTML = '📱 <strong>Phone Connected</strong> • Unlock phone or lift camera from desk to see live picture';
          videoWrap.appendChild(darkHint);
        }

        if (src.kind === 'hardware') {
          acquireSharedCameraStream(src.id).then(stream => {
            if (stream) {
              cardVideo.srcObject = stream;
              cardVideo.play().catch(() => {});
            }
          }).catch(err => {
            console.warn('Card stream attach error:', err);
          });
        } else if (src.kind === 'offline') {
          const cachedStream = offlineControlWcamStreams.get(src.slot);
          const hasLiveTrack = !!(cachedStream && cachedStream.getVideoTracks().some(t => t.readyState === 'live'));
          if (hasLiveTrack) {
            cardVideo.srcObject = cachedStream;
            cardVideo.play().catch(() => {});
          } else {
            startControlOfflineWcamPeer(src.slot, false).catch(() => {});
          }
        }
      }

      // 3. Action Buttons Footer
      const footer = document.createElement('div');
      footer.className = 'camera-card-actions-row';

      const btnPreview = document.createElement('button');
      btnPreview.className = 'btn-cam-card-action preview' + (isSelectedInVf && !isLiveOnTv ? ' active' : '');
      btnPreview.innerHTML = '👁️ Preview';
      btnPreview.title = 'Preview this camera in the top-left Operator Preview monitor (does not show on TV)';
      btnPreview.onclick = (e) => {
        e.stopPropagation();
        setViewfinderCamera(src.id, src.rawLabel || src.cleanName);
        renderCameraDisplaySection();
      };

      const btnAddTv = document.createElement('button');
      btnAddTv.className = 'btn-cam-card-action preacher' + (isPreacherMode ? ' active' : '');
      btnAddTv.innerHTML = isPreacherMode ? '⏹️ Remove from TV' : '📺 Add to TV';
      btnAddTv.title = isPreacherMode ? 'Take this camera off the TV' : 'Project this camera full-screen onto the Church TV';
      btnAddTv.onclick = (e) => {
        e.stopPropagation();
        if (isPreacherMode) {
          updateCameraMode('none');
        } else {
          switchCameraSource(src.id, src.rawLabel || src.cleanName, 'preacher');
        }
      };

      const btnWorshipBg = document.createElement('button');
      btnWorshipBg.className = 'btn-cam-card-action worship' + (isWorshipMode ? ' active' : '');
      btnWorshipBg.innerHTML = isWorshipMode ? '⏹️ Stop Worship BG' : '🎵 Worship BG';
      btnWorshipBg.title = 'Project this camera behind worship lyrics on the Church TV';
      btnWorshipBg.onclick = (e) => {
        e.stopPropagation();
        if (isWorshipMode) {
          updateCameraMode('none');
        } else {
          switchCameraSource(src.id, src.rawLabel || src.cleanName, 'background');
        }
      };

      footer.appendChild(btnPreview);
      footer.appendChild(btnAddTv);
      footer.appendChild(btnWorshipBg);

      if (src.kind === 'vdo') {
        const btnRemoveSlot = document.createElement('button');
        btnRemoveSlot.className = 'btn-cam-card-action remove';
        btnRemoveSlot.textContent = '✕';
        btnRemoveSlot.title = `Remove Cam ${src.slot} slot from studio grid`;
        btnRemoveSlot.onclick = (e) => {
          e.stopPropagation();
          if (state.cameraEnabled && state.cameraDeviceId === src.id) {
            updateCameraMode('none');
          }
          state.activeVdoCamSlots = (state.activeVdoCamSlots || []).filter(s => s !== src.slot);
          saveVdoCamSlots();
          renderSidebarCameraList();
          renderCameraDisplaySection();
          refreshWcamSetupDrawer();
        };
        footer.appendChild(btnRemoveSlot);
      }

      card.appendChild(videoWrap);
      card.appendChild(footer);

      card.addEventListener('click', () => {
        setViewfinderCamera(src.id, src.rawLabel || src.cleanName);
        renderCameraDisplaySection();
      });

      grid.appendChild(card);
    });
  }

  // 11d. MOBILE WI-FI REMOTE CONTROL SYNCHRONIZATION
  // =========================================================================
  function syncRemoteStatus(includeLibrary = false) {
    if (!window.zionApi || !window.zionApi.updateRemoteStatus) return;

    let slidesList = [];
    let currentSlideLabel = 'Ready';
    let currentSlideBody = 'Ready for service';
    let nextSlideLabel = 'End of Item';
    let nextSlideBody = 'No upcoming slide';

    if (state.activeItem && Array.isArray(state.activeItem.slides) && state.activeItem.slides.length > 0) {
      slidesList = state.activeItem.slides.map((s, idx) => ({
        index: idx,
        label: s.label || `Slide ${idx + 1}`,
        body: (s.body || '').substring(0, 150)
      }));

      const curSlide = state.activeItem.slides[state.activeSlideIndex];
      if (curSlide) {
        currentSlideLabel = curSlide.label || `Slide ${state.activeSlideIndex + 1}`;
        currentSlideBody = curSlide.body || '';
      }

      const nextSlide = state.activeItem.slides[state.activeSlideIndex + 1];
      if (nextSlide) {
        nextSlideLabel = nextSlide.label || `Slide ${state.activeSlideIndex + 2}`;
        nextSlideBody = nextSlide.body || '';
      } else {
        nextSlideLabel = 'End of Item';
        nextSlideBody = 'Next item in Order of Service';
      }
    }

    let liveSvcIndex = -1;
    if (state.activeItem) {
      if (selectedServiceIndex >= 0 && selectedServiceIndex < serviceOrder.length) {
        const sel = serviceOrder[selectedServiceIndex];
        if ((sel.data && sel.data.id && sel.data.id === state.activeItem.id) || sel.title === state.activeItem.title || sel.data?.title === state.activeItem.title) {
          liveSvcIndex = selectedServiceIndex;
        }
      }
      if (liveSvcIndex === -1) {
        liveSvcIndex = serviceOrder.findIndex(it =>
          (it.data && it.data.id && state.activeItem.id === it.data.id) ||
          it.title === state.activeItem.title
        );
      }
    }

    const mappedServiceOrder = serviceOrder.map((item, idx) => {
      const dataSlides = item.data && Array.isArray(item.data.slides) ? item.data.slides.length : 1;
      const isLive = idx === liveSvcIndex;
      return {
        index: idx,
        id: item.id,
        type: item.type || 'item',
        title: item.title,
        slideCount: dataSlides,
        isLive
      };
    });

    const mappedCameras = getAllCameraSources().map((src, idx) => ({
      id: src.id,
      name: src.cleanName,
      rawLabel: src.rawLabel || src.cleanName,
      type: src.typeBadge,
      camNumber: src.camNumber || (idx + 1),
      isLive: !!(state.cameraEnabled && state.cameraDeviceId === src.id)
    }));

    let wcamLiveSlot = '';
    if (state.cameraEnabled && state.cameraDeviceId && (String(state.cameraDeviceId).startsWith('wcam-offline:') || String(state.cameraDeviceId).startsWith('wcam-vdo:'))) {
      wcamLiveSlot = String(state.cameraDeviceId).split(':')[1] || '';
    }

    const statusPayload = {
      activeItemTitle: state.activeItem ? state.activeItem.title : 'ZionCast Broadcast',
      currentSlideIndex: state.activeSlideIndex || 0,
      totalSlides: state.activeItem && state.activeItem.slides ? state.activeItem.slides.length : 1,
      currentSlideLabel,
      currentSlideBody,
      nextSlideLabel,
      nextSlideBody,
      slidesList,
      blackout: !!state.blackout,
      clearText: !!state.clearText,
      themeOnly: !!state.themeOnly,
      showClockOnTv: !!state.showClockOnTv,
      bannerActive: !!state.bannerActive,
      bannerText: state.bannerText || '',
      cameraActive: !!state.cameraEnabled,
      cameraMode: state.cameraMode || 'none',
      cameraDeviceId: state.cameraDeviceId || '',
      cameraDeviceLabel: state.cameraDeviceLabel || '',
      availableCameras: mappedCameras,
      meetUrl: state.meetUrl || '',
      meetCode: state.meetCode || '',
      meetCueText: state.meetCueText || '',
      meetCueTime: state.meetCueTime || 0,
      wcamLiveSlot,
      talkbackActive: !!state.talkbackActive,
      stageMessage: stageAlertMessageText || '',
      stageMessageActive: !!stageAlertMessageActive,
      countdownActive: !!countdownProjected,
      countdownProjected: !!countdownProjected,
      countdownRunning: !!countdownRunning,
      countdownRemaining: Math.floor(countdownRemainingSec),
      countdownTotal: Math.floor(countdownTotalSec),
      countdownTitle: countdownTitleText || 'Service Begins In',
      countdownPosition: countdownPosition || 'top-right',
      countdownSize: countdownSize || 'compact',
      serviceTitle: serviceTitleInput ? (serviceTitleInput.value || 'Sunday Worship Service') : 'Sunday Worship Service',
      serviceOrder: mappedServiceOrder,
      libraryVersion: remoteLibraryVersion,
      displayOpen: !!state.displayOpen,
      tvRecordingActive: !!window.__zcTvRecordingActive,
      tvRecordingPaused: !!window.__zcTvRecordingPaused,
      liveCameraZoom: wcamLiveSlot ? (offlineControlWcamZoom.get(wcamLiveSlot) || 1) : 1,
      cameraWatermarkEnabled: !!state.cameraWatermarkEnabled,
      fontSize: state.fontSize || 44,
      textAlign: state.textAlign || 'center',
      backgroundId: state.backgroundId || 'celestial-clouds',
      presentationMode: state.presentationMode,
      lyricsAnimation: state.lyricsAnimation
    };

    if (includeLibrary) {
      statusPayload.libraryCatalog = {
        songs: songsLibrary.map(s => ({
          id: s.id,
          title: s.title,
          subtitle: (s.author ? `${s.author} • ` : '') + `${s.slides ? s.slides.length : 1} slides`
        })),
        media: mediaLibrary.map(m => ({
          id: m.id,
          title: m.title,
          subtitle: (m.type === 'youtube' || m.videoId)
            ? 'YouTube Stream'
            : (isVideoFile(m.url || m.title || m.type) ? 'Motion Video' : 'Church Flyer / Image')
        })),
        custom: customSlidesLibrary.map(c => ({
          id: c.id,
          title: c.title,
          subtitle: c.subtitle || (c.slides && c.slides[0] && c.slides[0].body ? c.slides[0].body.split('\n')[0] : 'Notice')
        }))
      };
    }

    window.zionApi.updateRemoteStatus(statusPayload);
  }

  function toggleBlackout() {
    state.blackout = !state.blackout;
    if (btnFastBlackout) btnFastBlackout.classList.toggle('active-blackout', state.blackout);
    broadcastDisplayState();
  }

  function toggleClearText() {
    state.clearText = !state.clearText;
    if (btnFastClear) btnFastClear.classList.toggle('active-clear', state.clearText);
    broadcastDisplayState();
  }

  function toggleThemeOnly() {
    state.themeOnly = !state.themeOnly;
    if (btnFastTheme) btnFastTheme.classList.toggle('active-theme', state.themeOnly);
    broadcastDisplayState();
  }

  function initRemoteModal() {
    const btnOpenRemoteModalBottom = document.getElementById('btn-open-remote-modal-bottom');
    if (btnOpenRemoteModalBottom && btnOpenRemoteModal) {
      btnOpenRemoteModalBottom.addEventListener('click', () => {
        btnOpenRemoteModal.click();
      });
    }

    const btnOpenCountdownBottom = document.getElementById('btn-open-countdown-bottom');
    const btnOpenCountdownModal = document.getElementById('btn-open-countdown-modal');
    if (btnOpenCountdownBottom && btnOpenCountdownModal) {
      btnOpenCountdownBottom.addEventListener('click', () => {
        btnOpenCountdownModal.click();
      });
    }

    const btnOpenPadsBottom = document.getElementById('btn-open-pads-bottom');
    const btnOpenPadsModal = document.getElementById('btn-open-pads-modal');
    if (btnOpenPadsBottom && btnOpenPadsModal) {
      btnOpenPadsBottom.addEventListener('click', () => {
        btnOpenPadsModal.click();
      });
    }

    const btnToggleTvClock = document.getElementById('btn-toggle-tv-clock');
    if (btnToggleTvClock) {
      btnToggleTvClock.addEventListener('click', () => {
        state.showClockOnTv = !state.showClockOnTv;
        if (state.showClockOnTv) {
          btnToggleTvClock.innerHTML = '<span>🕒 Clock: ON</span>';
          btnToggleTvClock.style.color = '#34d399';
          btnToggleTvClock.style.borderColor = 'rgba(16, 185, 129, 0.45)';
          btnToggleTvClock.style.background = 'rgba(16, 185, 129, 0.14)';
        } else {
          btnToggleTvClock.innerHTML = '<span>🕒 Clock: OFF</span>';
          btnToggleTvClock.style.color = '#cbd5e1';
          btnToggleTvClock.style.borderColor = 'rgba(255, 255, 255, 0.09)';
          btnToggleTvClock.style.background = '#121826';
        }
        broadcastDisplayState();
        triggerAutoSave();
      });
    }

    const remoteIpSelect = document.getElementById('remote-ip-select');
    const btnRefreshRemoteIp = document.getElementById('btn-refresh-remote-ip');
    const remoteSsidBadge = document.getElementById('remote-ssid-badge');
    const btnFixRemoteFirewall = document.getElementById('btn-fix-remote-firewall');
    const remoteFirewallTitle = document.getElementById('remote-firewall-title');
    const remoteFirewallDesc = document.getElementById('remote-firewall-desc');
    let remoteModalPollTimer = null;

    async function updateFirewallBadgeUI() {
      if (!window.zionApi || !window.zionApi.checkFirewallStatus) return;
      try {
        const res = await window.zionApi.checkFirewallStatus();
        if (res && res.allowed) {
          if (remoteFirewallTitle) {
            remoteFirewallTitle.textContent = '✅ Firewall Unlocked for All Wi-Fi Networks';
            remoteFirewallTitle.style.color = '#34d399';
          }
          if (remoteFirewallDesc) {
            remoteFirewallDesc.textContent = 'Public, Private & Hotspot Wi-Fi connections are allowed on ports 3000–3020 & HTTPS Cam 3443–3453.';
          }
          if (btnFixRemoteFirewall) {
            btnFixRemoteFirewall.textContent = '🛡️ Re-Verify Firewall';
            btnFixRemoteFirewall.style.color = '#34d399';
            btnFixRemoteFirewall.style.borderColor = 'rgba(16, 185, 129, 0.45)';
            btnFixRemoteFirewall.style.background = 'rgba(16, 185, 129, 0.14)';
          }
        } else {
          if (remoteFirewallTitle) {
            remoteFirewallTitle.textContent = '⚠️ Switched to Another Wi-Fi? Unblock Firewall';
            remoteFirewallTitle.style.color = '#fbbf24';
          }
          if (remoteFirewallDesc) {
            remoteFirewallDesc.textContent = 'Windows blocks new ("Public") Wi-Fi networks by default. Click once to allow all Wi-Fi.';
          }
          if (btnFixRemoteFirewall) {
            btnFixRemoteFirewall.textContent = '🛡️ Unblock New Wi-Fi';
            btnFixRemoteFirewall.style.color = '#fbbf24';
            btnFixRemoteFirewall.style.borderColor = 'rgba(245, 158, 11, 0.5)';
            btnFixRemoteFirewall.style.background = 'rgba(245, 158, 11, 0.16)';
          }
        }
      } catch (e) {}
    }

    async function refreshRemoteModalUI(preferredIp = null) {
      if (!window.zionApi || !window.zionApi.getRemoteInfo) return;
      try {
        const info = await window.zionApi.getRemoteInfo(preferredIp);
        if (!info) return;

        if (remoteQrImg && info.qrCodeDataUrl) {
          remoteQrImg.src = info.qrCodeDataUrl;
        }
        if (remoteUrlDisplay && info.primaryUrl) {
          remoteUrlDisplay.value = info.primaryUrl;
        }
        if (remoteSsidBadge) {
          remoteSsidBadge.textContent = info.wifiSsid
            ? `📶 Wi-Fi: "${info.wifiSsid}"`
            : (info.selectedIp && info.selectedIp !== '127.0.0.1' ? `📶 Active IP: ${info.selectedIp}` : '⚠️ Check Wi-Fi / Hotspot');
        }
        if (remoteIpSelect && Array.isArray(info.networkCandidates)) {
          const prevVal = preferredIp || info.selectedIp || '';
          remoteIpSelect.innerHTML = '';
          if (info.networkCandidates.length === 0) {
            const opt = document.createElement('option');
            opt.value = '127.0.0.1';
            opt.textContent = 'No Wi-Fi / Hotspot detected (127.0.0.1)';
            remoteIpSelect.appendChild(opt);
          } else {
            info.networkCandidates.forEach((cand) => {
              const opt = document.createElement('option');
              opt.value = cand.ip;
              opt.textContent = cand.label;
              if (cand.ip === prevVal || cand.ip === info.selectedIp) {
                opt.selected = true;
              }
              remoteIpSelect.appendChild(opt);
            });
          }
        }
        if (remoteModalStatusText) {
          const count = info.connectedCount || 0;
          const activeIpLabel = info.selectedIp || (info.localIps && info.localIps[0]) || 'Local';
          const ssidSuffix = info.wifiSsid ? ` on "${info.wifiSsid}"` : '';
          remoteModalStatusText.textContent = count > 0
            ? `Active • ${count} Mobile Device${count > 1 ? 's' : ''} Connected (${activeIpLabel})`
            : `Server Ready${ssidSuffix} • ${activeIpLabel}:${info.port || 3000}`;
        }
      } catch (err) {
        console.warn('Failed to refresh remote info:', err);
      }
    }

    if (btnOpenRemoteModal) {
      btnOpenRemoteModal.addEventListener('click', async () => {
        if (modalRemote) modalRemote.classList.add('open');
        await refreshRemoteModalUI(null);
        await updateFirewallBadgeUI();
        if (remoteModalPollTimer) clearInterval(remoteModalPollTimer);
        remoteModalPollTimer = setInterval(() => {
          if (!modalRemote || !modalRemote.classList.contains('open')) {
            clearInterval(remoteModalPollTimer);
            remoteModalPollTimer = null;
            return;
          }
          const chosenIp = remoteIpSelect ? remoteIpSelect.value : null;
          refreshRemoteModalUI(chosenIp || null);
        }, 2500);
      });
    }

    if (remoteIpSelect) {
      remoteIpSelect.addEventListener('change', () => {
        const chosenIp = remoteIpSelect.value || null;
        refreshRemoteModalUI(chosenIp);
        if (chosenIp) {
          showToast(`📱 Switched Remote QR Code to ${chosenIp}`);
        }
      });
    }

    if (btnRefreshRemoteIp) {
      btnRefreshRemoteIp.addEventListener('click', async () => {
        if (remoteIpSelect) remoteIpSelect.value = '';
        await refreshRemoteModalUI('auto');
        await updateFirewallBadgeUI();
        showToast('🔄 Re-detected active Wi-Fi network & updated QR code!');
      });
    }

    if (btnFixRemoteFirewall) {
      btnFixRemoteFirewall.addEventListener('click', async () => {
        if (!window.zionApi || !window.zionApi.fixWindowsFirewall) return;
        const origText = btnFixRemoteFirewall.textContent;
        btnFixRemoteFirewall.textContent = '⏳ Unlocking...';
        try {
          const res = await window.zionApi.fixWindowsFirewall();
          await updateFirewallBadgeUI();
          if (res && res.allowed) {
            showToast('🛡️ Windows Firewall unlocked for all Wi-Fi & Hotspot networks!');
          } else {
            showToast('🛡️ Firewall rule command sent — click Yes on the Windows prompt if shown.');
          }
        } catch (e) {
          btnFixRemoteFirewall.textContent = origText;
        }
      });
    }

    if (btnCopyRemoteUrl && remoteUrlDisplay) {
      btnCopyRemoteUrl.addEventListener('click', () => {
        navigator.clipboard.writeText(remoteUrlDisplay.value).then(() => {
          const prev = btnCopyRemoteUrl.textContent;
          btnCopyRemoteUrl.textContent = 'Copied!';
          setTimeout(() => { btnCopyRemoteUrl.textContent = prev; }, 2000);
        });
      });
    }

    if (btnOpenRemoteBrowser && remoteUrlDisplay) {
      btnOpenRemoteBrowser.addEventListener('click', () => {
        if (window.zionApi && window.zionApi.openExternalUrl) {
          window.zionApi.openExternalUrl(remoteUrlDisplay.value);
        } else {
          window.open(remoteUrlDisplay.value, '_blank');
        }
      });
    }
  }

  async function projectRemoteScripture(data, pushLive = true) {
    const versionAbbr = (data.versionAbbr || data.version || currentBibleVersion || 'KJV').toUpperCase();
    const vNum = data.verse || '1';
    const wantDual = !!(data.dualCompare && data.secondaryVersion && String(data.secondaryVersion).toLowerCase() !== String(data.version || currentBibleVersion || 'kjv').toLowerCase());
    let secDb = null;
    let secAbbr = '';
    if (wantDual) {
      secDb = await loadSecondaryBibleData(data.secondaryVersion);
      secAbbr = (secDb && secDb.abbreviation) ? secDb.abbreviation : String(data.secondaryVersion).toUpperCase();
    }

    const lookupSecondaryText = (bookName, chNum, verseNum) => {
      if (!secDb || !secDb.books || !bookName) return '';
      const secBook = secDb.books[bookName]
        ? bookName
        : Object.keys(secDb.books).find(k => k.toLowerCase() === String(bookName).toLowerCase());
      const secCh = secBook && secDb.books[secBook] ? secDb.books[secBook][String(chNum)] : null;
      return secCh ? (secCh[String(verseNum)] || '') : '';
    };

    const buildSlideForVerse = (bk, ch, vn, txt) => {
      const pLbl = `${bk} ${ch}:${vn} (${versionAbbr})`;
      if (wantDual) {
        const sTxt = lookupSecondaryText(bk, ch, vn);
        if (sTxt) {
          const sLbl = `${bk} ${ch}:${vn} (${secAbbr})`;
          return {
            label: `${bk} ${ch}:${vn} (${versionAbbr} vs ${secAbbr})`,
            body: `[${versionAbbr}] "${txt}"\n\n[${secAbbr}] "${sTxt}"`,
            isDualComparison: true,
            dualPrimary: { label: pLbl, text: txt },
            dualSecondary: { label: sLbl, text: sTxt }
          };
        }
      }
      return {
        label: pLbl,
        body: `"${txt || ''}"\n\n— ${pLbl}`
      };
    };

    const baseTitle = data.customTitle
      ? String(data.customTitle)
      : `${data.book} ${data.chapter}:${vNum} (${versionAbbr})`;
    const itemTitle = (wantDual && secAbbr && !baseTitle.includes(secAbbr))
      ? `${baseTitle.replace(/\([^)]+\)$/, '').trim()} (${versionAbbr} vs ${secAbbr})`
      : baseTitle;

    let slides = [];
    if (Array.isArray(data.versesList) && data.versesList.length > 0) {
      slides = data.versesList.map(v => buildSlideForVerse(v.book || data.book, v.chapter || data.chapter, v.verse || vNum, v.text || ''));
    } else if (Array.isArray(data.slides) && data.slides.length > 0) {
      slides = data.slides.map(s => {
        if (wantDual && s.book && s.chapter && s.verse && s.rawText !== undefined) {
          return buildSlideForVerse(s.book, s.chapter, s.verse, s.rawText);
        }
        if (wantDual && data.book && data.chapter) {
          const m = String(s.label || '').match(/:(\d+)/);
          const sv = m ? m[1] : vNum;
          const rawBody = String(s.body || '').replace(/^"/, '').split('"\n\n—')[0];
          return buildSlideForVerse(data.book, data.chapter, sv, rawBody);
        }
        return s;
      });
    } else {
      slides = [buildSlideForVerse(data.book, data.chapter, vNum, data.text || '')];
    }

    let targetSvcIdx = serviceOrder.findIndex(s => s.title === itemTitle);
    let scriptureItem = targetSvcIdx !== -1 && serviceOrder[targetSvcIdx].data
      ? serviceOrder[targetSvcIdx].data
      : {
          id: `bible-${Date.now()}`,
          title: itemTitle,
          type: 'scripture',
          slides
        };
    if (targetSvcIdx !== -1) {
      scriptureItem.slides = slides;
    }

    if (targetSvcIdx === -1) {
      addToServiceOrder('scripture', itemTitle, scriptureItem);
      targetSvcIdx = serviceOrder.length - 1;
    }

    if (pushLive) {
      selectedServiceIndex = targetSvcIdx;
      renderServiceOrderList();
      loadPresentationItem(scriptureItem, 'scripture', true);
      showToast(`📖 Projected ${itemTitle} Live!`);
    } else {
      syncRemoteStatus();
      showToast(`📖 Added ${itemTitle} to Order of Service`);
    }
  }

  function initRemoteActionListener() {
    if (!window.zionApi || !window.zionApi.onRemoteAction) return;

    window.zionApi.onRemoteAction(({ action, data }) => {
      console.log('[Remote Action Received from Mobile]', action, data);
      if (action === 'next') {
        nextSlide();
      } else if (action === 'prev') {
        prevSlide();
      } else if (action === 'goto') {
        if (data && typeof data.index === 'number') {
          goLiveSlide(data.index);
        }
      } else if (action === 'blackout') {
        toggleBlackout();
      } else if (action === 'clear') {
        toggleClearText();
      } else if (action === 'theme') {
        toggleThemeOnly();
      } else if (action === 'toggle-clock') {
        const btnToggleTvClock = document.getElementById('btn-toggle-tv-clock');
        if (btnToggleTvClock) btnToggleTvClock.click();
      } else if (action === 'alert') {
        if (data && data.text) {
          state.bannerText = data.text;
          state.bannerActive = true;
          broadcastDisplayState();
          triggerAutoSave();
          showToast(`📢 TV Alert: "${data.text}"`);
        }
      } else if (action === 'switch-camera') {
        if (data && data.deviceId) {
          state.cameraDeviceId = data.deviceId;
          if (data.label) state.cameraDeviceLabel = data.label;
          const targetMode = data.mode || (state.cameraEnabled && state.cameraMode !== 'none' ? state.cameraMode : 'preacher');
          updateCameraMode(targetMode);
          if (cameraDeviceSelect) cameraDeviceSelect.value = state.cameraDeviceId;
          if (state.cameraDisplaySectionOpen) renderCameraDisplaySection();
          showToast('📹 Switched to ' + (data.label || 'Camera') + ' from Mobile');
        } else if (data && data.mode) {
          updateCameraMode(data.mode);
          if (state.cameraDisplaySectionOpen) renderCameraDisplaySection();
        }
      } else if (action === 'clear-alert') {
        state.bannerActive = false;
        broadcastDisplayState();
        triggerAutoSave();
        showToast('TV Alert Cleared');
      } else if (action === 'project-scripture') {
        if (data && data.book && data.chapter) {
          projectRemoteScripture(data, true);
        }
      } else if (action === 'add-scripture-service') {
        if (data && data.book && data.chapter) {
          projectRemoteScripture(data, false);
        }
      } else if (action === 'service-launch') {
        const idx = data && typeof data.index === 'number' ? data.index : -1;
        if (idx >= 0 && idx < serviceOrder.length) {
          const svcItem = serviceOrder[idx];
          selectedServiceIndex = idx;
          renderServiceOrderList();
          loadPresentationItem(svcItem.data, svcItem.type, true);
          showToast(`▶ Launched "${svcItem.title}" from Mobile`);
        }
      } else if (action === 'service-move') {
        const idx = data && typeof data.index === 'number' ? data.index : -1;
        const dir = data && typeof data.direction === 'number' ? data.direction : 0;
        const targetIdx = idx + dir;
        if (idx >= 0 && idx < serviceOrder.length && targetIdx >= 0 && targetIdx < serviceOrder.length) {
          const tmp = serviceOrder[idx];
          serviceOrder[idx] = serviceOrder[targetIdx];
          serviceOrder[targetIdx] = tmp;
          if (selectedServiceIndex === idx) selectedServiceIndex = targetIdx;
          else if (selectedServiceIndex === targetIdx) selectedServiceIndex = idx;
          saveStoredLibrary();
          renderServiceOrderList();
        }
      } else if (action === 'service-remove') {
        const idx = data && typeof data.index === 'number' ? data.index : -1;
        if (idx >= 0 && idx < serviceOrder.length) {
          const removed = serviceOrder.splice(idx, 1)[0];
          if (selectedServiceIndex >= serviceOrder.length) {
            selectedServiceIndex = serviceOrder.length - 1;
          }
          saveStoredLibrary();
          renderServiceOrderList();
          if (removed) showToast(`Removed "${removed.title}" from Order of Service`);
        }
      } else if (action === 'service-add-library-item') {
        if (!data || !data.category || !data.id) return;
        let found = null;
        let svcType = 'song';
        if (data.category === 'songs') {
          found = songsLibrary.find(s => s.id === data.id);
          svcType = 'song';
        } else if (data.category === 'media') {
          found = mediaLibrary.find(m => m.id === data.id);
          svcType = (found && (found.type === 'youtube' || found.videoId)) ? 'youtube' : 'media';
        } else if (data.category === 'custom') {
          found = customSlidesLibrary.find(c => c.id === data.id);
          svcType = 'custom';
        }
        if (found) {
          addToServiceOrder(svcType, found.title, found);
          if (data.goLive) {
            selectedServiceIndex = serviceOrder.length - 1;
            renderServiceOrderList();
            loadPresentationItem(found, svcType, true);
            showToast(`⚡ Projected "${found.title}" Live!`);
          } else {
            showToast(`➕ Added "${found.title}" to Order of Service`);
          }
        }
      } else if (action === 'service-add-custom-note') {
        if (!data) return;
        const title = String(data.title || 'Sanctuary Notice').trim();
        const bodyRaw = String(data.body || title).trim();
        const chunks = bodyRaw.split(/\n\s*\n/).filter(c => c.trim().length > 0);
        const slides = chunks.length > 0
          ? chunks.map((chunk, i) => ({
              label: chunks.length > 1 ? `Slide ${i + 1}` : 'Notice',
              body: chunk.trim() === title ? title : `${title}\n\n${chunk.trim()}`
            }))
          : [{ label: 'Notice', body: title }];
        const newCustom = {
          id: `custom-${Date.now()}`,
          title,
          subtitle: 'Mobile Remote Slide',
          theme: 'celestial-clouds',
          slides
        };
        customSlidesLibrary.unshift(newCustom);
        renderCustomSlidesList(customSearchInput ? customSearchInput.value : '');
        renderMediaGallery(mediaSearchInput ? mediaSearchInput.value : '');
        addToServiceOrder('custom', title, newCustom);
        if (data.goLive) {
          selectedServiceIndex = serviceOrder.length - 1;
          renderServiceOrderList();
          loadPresentationItem(newCustom, 'custom', true);
          showToast(`⚡ Projected "${title}" Live!`);
        } else {
          showToast(`➕ Added "${title}" to Order of Service`);
        }
      } else if (action === 'countdown-control') {
        if (typeof remoteControlCountdown === 'function' && data) {
          remoteControlCountdown(data);
        }
      } else if (action === 'stage-message') {
        if (data && data.text) {
          stageAlertMessageText = data.text;
          stageAlertMessageActive = true;
          syncRemoteStatus();
          showToast(`🤫 Secret note sent to Preacher Stage Display: "${data.text}"`);
        }
      } else if (action === 'clear-stage-message') {
        stageAlertMessageText = '';
        stageAlertMessageActive = false;
        syncRemoteStatus();
        showToast('Stage screen note cleared');
      } else if (action === 'cue-ack') {
        const who = (data && data.slot) ? `Cam ${data.slot}` : 'Videographer';
        showToast(`✅ ${who} acknowledged cue: ${(data && data.text) || ''}`);
      } else if (action === 'wcam-offline-changed') {
        state.offlineWirelessCams = Array.isArray(data) ? data : (data && Array.isArray(data.cams) ? data.cams : []);
        ensureControlOfflineWcamSse();
        renderSidebarCameraList();
        if (state.cameraDisplaySectionOpen) renderCameraDisplaySection();
        syncRemoteStatus();
      } else if (action === 'toggle-tv-output') {
        toggleTvOutput();
      } else if (action === 'tv-rec-control' && data && data.cmd) {
        const btnMap = {
          start: document.getElementById('btn-tv-rec-start'),
          pause: document.getElementById('btn-tv-rec-pause'),
          stop: document.getElementById('btn-tv-rec-stop')
        };
        const targetBtn = btnMap[data.cmd];
        if (targetBtn && !targetBtn.disabled) {
          targetBtn.click();
          setTimeout(() => syncRemoteStatus(), 300);
        }
      } else if (action === 'camera-zoom' && data && typeof data.zoom === 'number') {
        const liveSlot = getLiveOfflineWcamSlotOnTv() || ((state.offlineWirelessCams && state.offlineWirelessCams[0]) ? String(state.offlineWirelessCams[0].slot) : '1');
        applyOfflineZoomToSlotTargets(liveSlot, data.zoom);
        syncRemoteStatus();
        showToast(`🔍 Camera ${liveSlot} Zoom: ${Number(data.zoom).toFixed(1)}×`);
      } else if (action === 'toggle-watermark') {
        state.cameraWatermarkEnabled = !state.cameraWatermarkEnabled;
        const wmChk = document.getElementById('cam-wm-enabled');
        if (wmChk) wmChk.checked = state.cameraWatermarkEnabled;
        broadcastDisplayState();
        syncRemoteStatus();
        triggerAutoSave();
        showToast(`🏷️ Church Watermark: ${state.cameraWatermarkEnabled ? 'ON' : 'OFF'}`);
      } else if (action === 'font-size-step' && data && typeof data.delta === 'number') {
        const nextSize = Math.max(20, Math.min(96, (parseInt(state.fontSize, 10) || 44) + data.delta));
        state.fontSize = nextSize;
        if (toolbarFontSize) toolbarFontSize.value = nextSize;
        if (badgeFontSize) badgeFontSize.textContent = `${nextSize}px`;
        broadcastDisplayState();
        syncRemoteStatus();
        triggerAutoSave();
      } else if (action === 'set-text-align' && data && data.align) {
        if (['left', 'center', 'right'].includes(data.align)) {
          state.textAlign = data.align;
          broadcastDisplayState();
          syncRemoteStatus();
          triggerAutoSave();
        }
      } else if (action === 'set-background' && data && data.backgroundId) {
        state.backgroundType = 'procedural';
        state.backgroundId = String(data.backgroundId);
        state.customBgUrl = '';
        broadcastDisplayState();
        syncRemoteStatus();
        triggerAutoSave();
        showToast(`🎨 TV Background changed from Mobile`);
      } else if (action === 'send-director-cue' && data && data.text) {
        state.meetCueText = String(data.text).trim();
        state.meetCueTime = Date.now();
        syncRemoteStatus();
        showToast(`🎬 Director Cue sent: ${state.meetCueText}`);
      } else if (action === 'clear-director-cue') {
        state.meetCueText = '';
        state.meetCueTime = 0;
        syncRemoteStatus();
        showToast('🎬 Director Cue Cleared');
      }
    });
  }

  // =========================================================================
  // 11e. PREACHER & CHOIR STAGE DISPLAY / CONFIDENCE MONITOR
  // =========================================================================
  function getCurrentLyricsText() {
    const slide = state.activeItem && Array.isArray(state.activeItem.slides)
      ? state.activeItem.slides[state.activeSlideIndex]
      : null;
    if (!slide) return 'Select a song or slide to preview animated lyrics.';
    if (slide.isDualComparison && slide.dualPrimary && slide.dualSecondary) {
      return `${slide.dualPrimary.label || 'PRIMARY'}\n${slide.dualPrimary.text || ''}\n\n${slide.dualSecondary.label || 'SECONDARY'}\n${slide.dualSecondary.text || ''}`;
    }
    return String(slide.body || '');
  }

  function initLyricsStudio() {
    const modal = document.getElementById('modal-lyrics-studio');
    const preview = document.getElementById('lyrics-preview-overlay');
    const previewText = document.getElementById('lyrics-preview-text');
    const presetSelect = document.getElementById('lyrics-preset-select');
    const presetName = document.getElementById('lyrics-preset-name');
    const modeButton = document.getElementById('btn-lyrics-display-mode');
    if (!modal || !preview || !previewText || !presetSelect) return;

    const controlIds = [
      'lyrics-font-family', 'lyrics-font-size', 'lyrics-font-color',
      'lyrics-text-align', 'lyrics-letter-spacing', 'lyrics-line-spacing',
      'lyrics-bold', 'lyrics-italic', 'lyrics-shadow', 'lyrics-outline-width',
      'lyrics-outline-color', 'lyrics-background-box', 'lyrics-background-color',
      'lyrics-background-opacity', 'lyrics-position', 'lyrics-horizontal',
      'lyrics-vertical', 'lyrics-animation', 'lyrics-speed', 'lyrics-duration'
    ];

    const setRangeOutput = (id, value) => {
      const output = document.getElementById(`${id}-value`);
      if (!output) return;
      const labels = {
        'lyrics-font-size': `${value} px`,
        'lyrics-letter-spacing': `${value} px`,
        'lyrics-line-spacing': Number(value).toFixed(1),
        'lyrics-outline-width': `${value} px`,
        'lyrics-background-opacity': `${value}%`,
        'lyrics-horizontal': `${value}%`,
        'lyrics-vertical': `${value}%`,
        'lyrics-speed': String(value),
        'lyrics-duration': `${Number(value).toFixed(2)} s`
      };
      output.textContent = labels[id] || String(value);
    };

    const readConfig = () => window.ZionLyricsAnimation.normalize({
      fontFamily: document.getElementById('lyrics-font-family').value,
      fontSize: Number(document.getElementById('lyrics-font-size').value),
      fontColor: document.getElementById('lyrics-font-color').value,
      textAlign: document.getElementById('lyrics-text-align').value,
      letterSpacing: Number(document.getElementById('lyrics-letter-spacing').value),
      lineSpacing: Number(document.getElementById('lyrics-line-spacing').value),
      bold: document.getElementById('lyrics-bold').checked,
      italic: document.getElementById('lyrics-italic').checked,
      shadow: document.getElementById('lyrics-shadow').checked,
      outlineWidth: Number(document.getElementById('lyrics-outline-width').value),
      outlineColor: document.getElementById('lyrics-outline-color').value,
      backgroundBox: document.getElementById('lyrics-background-box').checked,
      backgroundColor: document.getElementById('lyrics-background-color').value,
      backgroundOpacity: Number(document.getElementById('lyrics-background-opacity').value) / 100,
      position: document.getElementById('lyrics-position').value,
      horizontal: Number(document.getElementById('lyrics-horizontal').value),
      vertical: Number(document.getElementById('lyrics-vertical').value),
      animation: document.getElementById('lyrics-animation').value,
      speed: Number(document.getElementById('lyrics-speed').value),
      duration: Number(document.getElementById('lyrics-duration').value)
    });

    const fillControls = (config) => {
      const normalized = window.ZionLyricsAnimation.normalize(config);
      document.getElementById('lyrics-font-family').value = normalized.fontFamily;
      document.getElementById('lyrics-font-size').value = normalized.fontSize;
      document.getElementById('lyrics-font-color').value = normalized.fontColor;
      document.getElementById('lyrics-text-align').value = normalized.textAlign;
      document.getElementById('lyrics-letter-spacing').value = normalized.letterSpacing;
      document.getElementById('lyrics-line-spacing').value = normalized.lineSpacing;
      document.getElementById('lyrics-bold').checked = normalized.bold;
      document.getElementById('lyrics-italic').checked = normalized.italic;
      document.getElementById('lyrics-shadow').checked = normalized.shadow;
      document.getElementById('lyrics-outline-width').value = normalized.outlineWidth;
      document.getElementById('lyrics-outline-color').value = normalized.outlineColor;
      document.getElementById('lyrics-background-box').checked = normalized.backgroundBox;
      document.getElementById('lyrics-background-color').value = normalized.backgroundColor;
      document.getElementById('lyrics-background-opacity').value = Math.round(normalized.backgroundOpacity * 100);
      document.getElementById('lyrics-position').value = normalized.position;
      document.getElementById('lyrics-horizontal').value = normalized.horizontal;
      document.getElementById('lyrics-vertical').value = normalized.vertical;
      document.getElementById('lyrics-animation').value = normalized.animation;
      document.getElementById('lyrics-speed').value = normalized.speed;
      document.getElementById('lyrics-duration').value = normalized.duration;
      controlIds.forEach((id) => {
        const element = document.getElementById(id);
        if (element && element.type === 'range') setRangeOutput(id, element.value);
      });
      const customPosition = normalized.position === 'custom';
      document.getElementById('lyrics-horizontal').disabled = !customPosition;
      document.getElementById('lyrics-vertical').disabled = !customPosition;
    };

    const refreshPresetList = () => {
      presetSelect.innerHTML = '';
      const currentOption = document.createElement('option');
      currentOption.value = 'current';
      currentOption.textContent = 'Current Settings';
      presetSelect.appendChild(currentOption);
      window.ZionLyricsAnimation.presets().forEach((preset) => {
        const option = document.createElement('option');
        option.value = `default:${preset.id}`;
        option.textContent = preset.name;
        presetSelect.appendChild(option);
      });
      state.savedLyricsPresets.forEach((preset) => {
        const option = document.createElement('option');
        option.value = `custom:${preset.id}`;
        option.textContent = `${preset.name} (Custom)`;
        presetSelect.appendChild(option);
      });
    };

    const updatePreview = (text = getCurrentLyricsText()) => {
      window.ZionLyricsAnimation.render(preview, text, readConfig());
    };

    const openStudio = () => {
      fillControls(state.lyricsAnimation);
      refreshPresetList();
      presetSelect.value = 'current';
      const activeDefault = window.ZionLyricsAnimation.presets()
        .find((preset) => JSON.stringify(preset.config) === JSON.stringify(state.lyricsAnimation));
      const activeCustom = state.savedLyricsPresets.find((preset) =>
        JSON.stringify(window.ZionLyricsAnimation.normalize(preset.config)) === JSON.stringify(state.lyricsAnimation));
      if (activeDefault) presetSelect.value = `default:${activeDefault.id}`;
      else if (activeCustom) presetSelect.value = `custom:${activeCustom.id}`;
      modal.classList.add('open');
      updatePreview();
    };

    const updateModeButton = () => {
      if (modeButton) {
        modeButton.textContent = state.presentationMode === 'animated' ? 'Lyrics: Animated' : 'Lyrics: Normal';
        modeButton.classList.toggle('is-animated', state.presentationMode === 'animated');
        modeButton.title = state.presentationMode === 'animated'
          ? 'Animated Lyrics Display is active; click to return to Normal Display'
          : 'Normal Display is active; click to enable Animated Lyrics Display';
      }
    };

    const setPresentationMode = (mode) => {
      state.presentationMode = mode === 'animated' ? 'animated' : 'normal';
      updateModeButton();
      broadcastDisplayState();
      triggerAutoSave();
    };

    refreshPresetList();
    fillControls(state.lyricsAnimation);
    if (modeButton) {
      modeButton.addEventListener('click', () => {
        setPresentationMode(state.presentationMode === 'animated' ? 'normal' : 'animated');
      });
    }
    const openButton = document.getElementById('btn-open-lyrics-studio');
    if (openButton) openButton.addEventListener('click', openStudio);

    controlIds.forEach((id) => {
      const element = document.getElementById(id);
      if (!element) return;
      const onChange = () => {
        const config = readConfig();
        if (element.type === 'range') setRangeOutput(id, element.value);
        const customPosition = config.position === 'custom';
        document.getElementById('lyrics-horizontal').disabled = !customPosition;
        document.getElementById('lyrics-vertical').disabled = !customPosition;
        presetSelect.value = 'current';
        updatePreview();
      };
      element.addEventListener('input', onChange);
      element.addEventListener('change', onChange);
    });

    presetSelect.addEventListener('change', () => {
      const [type, id] = presetSelect.value.split(':');
      const preset = type === 'default'
        ? window.ZionLyricsAnimation.presets().find((item) => item.id === id)
        : state.savedLyricsPresets.find((item) => item.id === id);
      if (!preset) return;
      fillControls(preset.config);
      updatePreview();
    });

    const previewButton = document.getElementById('btn-preview-lyrics');
    if (previewButton) {
      previewButton.addEventListener('click', () => {
        updatePreview(getCurrentLyricsText());
      });
    }
    const resetButton = document.getElementById('btn-reset-lyrics');
    if (resetButton) {
      resetButton.addEventListener('click', () => {
        fillControls(window.ZionLyricsAnimation.defaults());
        presetSelect.value = 'current';
        updatePreview();
      });
    }
    const saveButton = document.getElementById('btn-save-lyrics-preset');
    if (saveButton && presetName) {
      saveButton.addEventListener('click', () => {
        const name = presetName.value.trim().slice(0, 40);
        if (!name) {
          showToast('Enter a name for this lyrics preset.', 'warning');
          presetName.focus();
          return;
        }
        const config = readConfig();
        const existing = state.savedLyricsPresets.find((preset) => preset.name.toLowerCase() === name.toLowerCase());
        if (existing) {
          existing.config = config;
        } else {
          state.savedLyricsPresets.push({
            id: `custom-${Date.now()}`,
            name,
            config
          });
        }
        refreshPresetList();
        const saved = state.savedLyricsPresets.find((preset) => preset.name.toLowerCase() === name.toLowerCase());
        if (saved) presetSelect.value = `custom:${saved.id}`;
        triggerAutoSave();
        showToast(`Saved lyrics preset "${name}".`, 'success');
      });
    }

    const applyButton = document.getElementById('btn-apply-animated-lyrics');
    if (applyButton) {
      applyButton.addEventListener('click', () => {
        state.lyricsAnimation = readConfig();
        setPresentationMode('animated');
        modal.classList.remove('open');
      });
    }
    const normalButton = document.getElementById('btn-use-normal-lyrics');
    if (normalButton) {
      normalButton.addEventListener('click', () => {
        setPresentationMode('normal');
        modal.classList.remove('open');
      });
    }

    updateModeButton();
  }

  function initStageModal() {
    const btnOpenStageModal = document.getElementById('btn-open-stage-modal');
    const modalStage = document.getElementById('modal-stage');
    const btnLaunchStageWin = document.getElementById('btn-launch-stage-win');
    const stageUrlDisplay = document.getElementById('stage-url-display');
    const btnCopyStageUrl = document.getElementById('btn-copy-stage-url');
    const btnOpenStageBrowser = document.getElementById('btn-open-stage-browser');
    const obsUrlDisplay = document.getElementById('obs-url-display');
    const btnCopyObsUrl = document.getElementById('btn-copy-obs-url');
    const techStageMsgInput = document.getElementById('tech-stage-msg-input');
    const btnSendStageMsg = document.getElementById('btn-send-stage-msg');
    const btnClearStageMsg = document.getElementById('btn-clear-stage-msg');

    if (btnOpenStageModal) {
      btnOpenStageModal.addEventListener('click', async () => {
        if (modalStage) modalStage.classList.add('open');
        if (window.zionApi && window.zionApi.getRemoteInfo) {
          const info = await window.zionApi.getRemoteInfo();
          if (info) {
            if (stageUrlDisplay && info.stageUrl) stageUrlDisplay.value = info.stageUrl;
            if (obsUrlDisplay && info.lowerThirdsUrl) obsUrlDisplay.value = info.lowerThirdsUrl;
          }
        }
      });
    }

    if (btnLaunchStageWin) {
      btnLaunchStageWin.addEventListener('click', async () => {
        if (window.zionApi && window.zionApi.launchStageDisplay) {
          await window.zionApi.launchStageDisplay();
        }
      });
    }

    if (btnCopyStageUrl && stageUrlDisplay) {
      btnCopyStageUrl.addEventListener('click', () => {
        navigator.clipboard.writeText(stageUrlDisplay.value).then(() => {
          const prev = btnCopyStageUrl.textContent;
          btnCopyStageUrl.textContent = 'Copied!';
          setTimeout(() => { btnCopyStageUrl.textContent = prev; }, 2000);
        });
      });
    }

    if (btnOpenStageBrowser && stageUrlDisplay) {
      btnOpenStageBrowser.addEventListener('click', () => {
        if (window.zionApi && window.zionApi.openExternalUrl) {
          window.zionApi.openExternalUrl(stageUrlDisplay.value);
        } else {
          window.open(stageUrlDisplay.value, '_blank');
        }
      });
    }

    if (btnCopyObsUrl && obsUrlDisplay) {
      btnCopyObsUrl.addEventListener('click', () => {
        navigator.clipboard.writeText(obsUrlDisplay.value).then(() => {
          const prev = btnCopyObsUrl.textContent;
          btnCopyObsUrl.textContent = 'Copied!';
          setTimeout(() => { btnCopyObsUrl.textContent = prev; }, 2000);
        });
      });
    }

    // Private Tech Booth to Preacher Message
    if (btnSendStageMsg && techStageMsgInput) {
      btnSendStageMsg.addEventListener('click', () => {
        const text = techStageMsgInput.value.trim();
        if (text) {
          stageAlertMessageText = text;
          stageAlertMessageActive = true;
          syncRemoteStatus();
          btnSendStageMsg.textContent = 'Sent!';
          setTimeout(() => { btnSendStageMsg.textContent = 'Send Alert'; }, 1500);
        }
      });
    }

    if (btnClearStageMsg) {
      btnClearStageMsg.addEventListener('click', () => {
        stageAlertMessageText = '';
        stageAlertMessageActive = false;
        if (techStageMsgInput) techStageMsgInput.value = '';
        syncRemoteStatus();
      });
    }

    // Preset buttons
    document.querySelectorAll('.btn-stage-preset').forEach(btn => {
      btn.addEventListener('click', () => {
        const msg = btn.dataset.msg;
        if (msg) {
          if (techStageMsgInput) techStageMsgInput.value = msg;
          stageAlertMessageText = msg;
          stageAlertMessageActive = true;
          syncRemoteStatus();
        }
      });
    });
  }

  // =========================================================================
  // 11f. PRE-SERVICE COUNTDOWN TIMER CONTROLLER (SLEEK BROADCAST HUD)
  // =========================================================================
  function initCountdownTimer() {
    const btnOpenCountdownModal = document.getElementById('btn-open-countdown-modal');
    const modalCountdown = document.getElementById('modal-countdown');
    const digitsDisplay = document.getElementById('countdown-ctrl-digits');
    const titlePreview = document.getElementById('countdown-ctrl-title-preview');
    const statusText = document.getElementById('countdown-ctrl-status');
    const inputTitle = document.getElementById('countdown-input-title');
    const inputMinutes = document.getElementById('countdown-input-minutes');
    const selectPosition = document.getElementById('countdown-select-position');
    const selectSize = document.getElementById('countdown-select-size');
    const btnStart = document.getElementById('btn-countdown-start');
    const btnPause = document.getElementById('btn-countdown-pause');
    const btnReset = document.getElementById('btn-countdown-reset');
    const btnProjectToggle = document.getElementById('btn-countdown-project-toggle');

    function formatTime(sec) {
      const s = Math.max(0, Math.floor(sec));
      const m = Math.floor(s / 60);
      const rem = s % 60;
      return String(m).padStart(2, '0') + ':' + String(rem).padStart(2, '0');
    }

    function setCountdownProjectedUI(projected) {
      countdownProjected = !!projected;
      if (btnProjectToggle) {
        if (countdownProjected) {
          btnProjectToggle.textContent = '🟢 Showing on TV (Click to Hide)';
          btnProjectToggle.style.background = '#10b981';
          btnProjectToggle.style.borderColor = '#34d399';
        } else {
          btnProjectToggle.textContent = '🔴 Send to Projector';
          btnProjectToggle.style.background = '#dc2626';
          btnProjectToggle.style.borderColor = '#ef4444';
        }
      }
    }

    function updateTimerUI() {
      if (digitsDisplay) digitsDisplay.textContent = formatTime(countdownRemainingSec);
      if (titlePreview && inputTitle) titlePreview.textContent = inputTitle.value.trim() || 'SERVICE BEGINS IN';
      if (selectPosition && selectPosition.value !== countdownPosition) selectPosition.value = countdownPosition;
      if (selectSize && selectSize.value !== countdownSize) selectSize.value = countdownSize;
      if (statusText) {
        if (countdownRunning) {
          statusText.textContent = countdownProjected ? 'STATUS: LIVE ON TV' : 'STATUS: RUNNING (HIDDEN)';
          statusText.style.color = '#f59e0b';
        } else if (countdownRemainingSec <= 0) {
          statusText.textContent = 'STATUS: FINISHED';
          statusText.style.color = '#10b981';
        } else {
          statusText.textContent = countdownProjected ? 'STATUS: PAUSED ON TV' : 'STATUS: READY';
          statusText.style.color = '#10b981';
        }
      }
      if (btnStart) {
        btnStart.textContent = countdownRunning ? '▶ Running...' : '▶ Start Timer';
      }
    }

    function syncCountdown() {
      countdownTitleText = (inputTitle ? inputTitle.value.trim() : '') || 'Service Begins In';
      broadcastDisplayState();
    }

    function startTimer() {
      if (countdownRunning) return;
      if (countdownRemainingSec <= 0) {
        const mins = parseInt(inputMinutes ? inputMinutes.value : '5', 10) || 5;
        countdownTotalSec = mins * 60;
        countdownRemainingSec = countdownTotalSec;
      }
      countdownRunning = true;
      // Automatically show on TV when operator starts countdown!
      setCountdownProjectedUI(true);

      // Auto-launch TV output if not yet open
      if (window.zionApi && !state.displayOpen) {
        const targetScreenId = selectTargetScreen ? selectTargetScreen.value : null;
        window.zionApi.launchDisplay(targetScreenId).then(() => {
          updateTvStatusUI(true);
          setTimeout(() => broadcastDisplayState(), 200);
        });
      }

      updateTimerUI();
      syncCountdown();

      if (countdownTimerId) clearInterval(countdownTimerId);
      countdownTimerId = setInterval(() => {
        countdownRemainingSec--;
        if (countdownRemainingSec <= 0) {
          countdownRemainingSec = 0;
          pauseTimer();
        }
        updateTimerUI();
        syncCountdown();
      }, 1000);
    }

    function pauseTimer() {
      if (countdownTimerId) {
        clearInterval(countdownTimerId);
        countdownTimerId = null;
      }
      countdownRunning = false;
      updateTimerUI();
      syncCountdown();
    }

    function resetTimer() {
      pauseTimer();
      const mins = parseInt(inputMinutes ? inputMinutes.value : '5', 10) || 5;
      countdownTotalSec = mins * 60;
      countdownRemainingSec = countdownTotalSec;
      updateTimerUI();
      syncCountdown();
    }

    // Expose remote control hook for smartphones
    remoteControlCountdown = (payload) => {
      if (!payload || !payload.cmd) return;
      if (payload.cmd === 'start') {
        startTimer();
      } else if (payload.cmd === 'pause') {
        pauseTimer();
      } else if (payload.cmd === 'reset') {
        resetTimer();
      } else if (payload.cmd === 'toggle-project') {
        setCountdownProjectedUI(!countdownProjected);
        updateTimerUI();
        syncCountdown();
      } else if (payload.cmd === 'set-minutes') {
        const mins = Math.max(1, parseInt(payload.minutes, 10) || 5);
        if (inputMinutes) inputMinutes.value = mins;
        pauseTimer();
        countdownTotalSec = mins * 60;
        countdownRemainingSec = countdownTotalSec;
        updateTimerUI();
        syncCountdown();
      } else if (payload.cmd === 'set-style') {
        if (payload.position) countdownPosition = payload.position;
        if (payload.size) countdownSize = payload.size;
        updateTimerUI();
        syncCountdown();
        triggerAutoSave();
      }
    };

    if (btnOpenCountdownModal) {
      btnOpenCountdownModal.addEventListener('click', () => {
        if (modalCountdown) modalCountdown.classList.add('open');
        updateTimerUI();
      });
    }

    if (btnStart) btnStart.addEventListener('click', startTimer);
    if (btnPause) btnPause.addEventListener('click', pauseTimer);
    if (btnReset) btnReset.addEventListener('click', resetTimer);

    if (selectPosition) {
      selectPosition.addEventListener('change', () => {
        countdownPosition = selectPosition.value || 'top-right';
        syncCountdown();
        triggerAutoSave();
      });
    }

    if (selectSize) {
      selectSize.addEventListener('change', () => {
        countdownSize = selectSize.value || 'compact';
        syncCountdown();
        triggerAutoSave();
      });
    }

    if (inputMinutes) {
      inputMinutes.addEventListener('change', () => {
        if (!countdownRunning) {
          const mins = Math.max(1, parseInt(inputMinutes.value, 10) || 5);
          countdownTotalSec = mins * 60;
          countdownRemainingSec = countdownTotalSec;
          updateTimerUI();
          syncCountdown();
        }
      });
    }

    if (inputTitle) {
      inputTitle.addEventListener('input', () => {
        if (titlePreview) titlePreview.textContent = inputTitle.value.trim() || 'SERVICE BEGINS IN';
        syncCountdown();
      });
    }

    // Preset buttons (5, 10, 15, 20 mins)
    document.querySelectorAll('.btn-countdown-preset').forEach(btn => {
      btn.addEventListener('click', () => {
        const mins = parseInt(btn.dataset.min, 10) || 5;
        if (inputMinutes) inputMinutes.value = mins;
        pauseTimer();
        countdownTotalSec = mins * 60;
        countdownRemainingSec = countdownTotalSec;
        updateTimerUI();
        syncCountdown();
      });
    });

    // Toggle live projector output
    if (btnProjectToggle) {
      btnProjectToggle.addEventListener('click', () => {
        setCountdownProjectedUI(!countdownProjected);
        updateTimerUI();
        syncCountdown();
      });
    }
  }

  // =========================================================================
  // 11g. AMBIENT WORSHIP PAD PLAYER (Continuous Sanctuary Synth Drone)
  // =========================================================================
  class AmbientPadSynth {
    constructor() {
      this.ctx = null;
      this.activeKey = null;
      this.activeGain = null;
      this.activeOscillators = [];
      this.activeLFO = null;
      this.tone = 'naija-worship';
      this.octave = 'normal';
      this.volume = 0.75;
      this.fadeDuration = 2.4;

      this.frequencies = {
        'C': 130.81, 'C#': 138.59, 'D': 146.83, 'D#': 155.56,
        'E': 164.81, 'F': 174.61, 'F#': 185.00, 'G': 196.00,
        'G#': 207.65, 'A': 220.00, 'A#': 233.08, 'B': 246.94
      };
    }

    ensureContext() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume();
      }
    }

    playKey(key) {
      this.ensureContext();
      const baseFreq = this.frequencies[key];
      if (!baseFreq) return;

      // Smooth crossfade out old oscillators
      if (this.activeGain) {
        const oldGain = this.activeGain;
        const oldOscs = this.activeOscillators;
        const oldLfo = this.activeLFO;
        const now = this.ctx.currentTime;
        oldGain.gain.setValueAtTime(oldGain.gain.value, now);
        oldGain.gain.exponentialRampToValueAtTime(0.0001, now + this.fadeDuration);
        setTimeout(() => {
          oldOscs.forEach(o => {
            try { o.stop(); o.disconnect(); } catch (e) {}
          });
          if (oldLfo) {
            try { oldLfo.stop(); oldLfo.disconnect(); } catch (e) {}
          }
        }, this.fadeDuration * 1000 + 100);
      }

      this.activeKey = key;
      this.activeOscillators = [];
      this.activeLFO = null;

      // Master Pad Gain node with smooth swell
      const newGain = this.ctx.createGain();
      const targetGain = Math.max(0.0001, this.volume * 0.38);
      newGain.gain.setValueAtTime(0.0001, this.ctx.currentTime);
      newGain.gain.exponentialRampToValueAtTime(targetGain, this.ctx.currentTime + 2.0);
      newGain.connect(this.ctx.destination);
      this.activeGain = newGain;

      // Primary Warm Lowpass Filter
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      let cutoff = 520;
      if (this.tone === 'pentecostal-anointing') cutoff = 360;
      if (this.tone === 'shekinah-choir') cutoff = 680;
      if (this.tone === 'celestial-shimmer') cutoff = 780;
      if (this.tone === 'cathedral-organ') cutoff = 400;
      if (this.tone === 'deep-atmosphere') cutoff = 310;
      filter.frequency.setValueAtTime(cutoff, this.ctx.currentTime);
      filter.Q.setValueAtTime(2.2, this.ctx.currentTime);
      filter.connect(newGain);

      // Slow Breathing LFO (Low-Frequency Oscillator) for Living Congregation Swell
      // Modulates filter frequency gently at ~0.085Hz (11.7s breathing cycle)
      try {
        const lfo = this.ctx.createOscillator();
        const lfoGain = this.ctx.createGain();
        lfo.frequency.setValueAtTime(0.085, this.ctx.currentTime);
        lfoGain.gain.setValueAtTime(55, this.ctx.currentTime);
        lfo.connect(lfoGain);
        lfoGain.connect(filter.frequency);
        lfo.start();
        this.activeLFO = lfo;
      } catch (_) {}

      let octMult = 1.0;
      if (this.octave === 'sub') octMult = 0.5;
      if (this.octave === 'high') octMult = 2.0;

      const root = baseFreq * octMult;
      const sub = root * 0.5;
      const fifth = root * 1.498307;
      const octave = root * 2.0;
      const ninth = root * 2.244924; // Major 9th / Sus2 (Soul of Nigerian Worship)
      const tenth = root * 2.519842; // Major 3rd upper octave
      const highShimmer = root * 4.0;

      // Authentic Nigerian Church Worship Voices (Warm Chord Suspension, Zero Percussion)
      let voices = [];

      if (this.tone === 'naija-worship') {
        voices = [
          { freq: sub, detune: 0, type: 'sine', gain: 0.38 },
          { freq: root, detune: -4, type: 'sawtooth', gain: 0.20 },
          { freq: root, detune: 4, type: 'triangle', gain: 0.32 },
          { freq: fifth, detune: -2, type: 'sawtooth', gain: 0.18 },
          { freq: fifth, detune: 3, type: 'sine', gain: 0.25 },
          { freq: ninth, detune: 0, type: 'triangle', gain: 0.22 },
          { freq: tenth, detune: -3, type: 'sine', gain: 0.16 },
          { freq: octave, detune: 2, type: 'sine', gain: 0.20 },
          { freq: highShimmer, detune: 0, type: 'sine', gain: 0.10 }
        ];
      } else if (this.tone === 'pentecostal-anointing') {
        voices = [
          { freq: sub, detune: -2, type: 'sine', gain: 0.45 },
          { freq: root, detune: 0, type: 'sine', gain: 0.40 },
          { freq: fifth, detune: -3, type: 'triangle', gain: 0.25 },
          { freq: octave, detune: 3, type: 'sine', gain: 0.22 }
        ];
      } else if (this.tone === 'shekinah-choir') {
        voices = [
          { freq: sub, detune: 0, type: 'sine', gain: 0.30 },
          { freq: root, detune: -5, type: 'sawtooth', gain: 0.22 },
          { freq: root, detune: 5, type: 'sawtooth', gain: 0.22 },
          { freq: fifth, detune: -2, type: 'triangle', gain: 0.25 },
          { freq: ninth, detune: 2, type: 'sine', gain: 0.20 },
          { freq: octave, detune: 0, type: 'sine', gain: 0.25 },
          { freq: highShimmer, detune: 0, type: 'sine', gain: 0.14 }
        ];
      } else {
        voices = [
          { freq: root, detune: -4, type: 'sawtooth', gain: 0.28 },
          { freq: root, detune: 4, type: 'sawtooth', gain: 0.28 },
          { freq: root, detune: 0, type: 'sine', gain: 0.45 },
          { freq: fifth, detune: -3, type: 'sawtooth', gain: 0.22 },
          { freq: fifth, detune: 3, type: 'sine', gain: 0.30 },
          { freq: octave, detune: 0, type: 'sine', gain: 0.20 }
        ];
      }

      voices.forEach(v => {
        const osc = this.ctx.createOscillator();
        const vGain = this.ctx.createGain();
        osc.type = v.type;
        osc.frequency.setValueAtTime(v.freq, this.ctx.currentTime);
        osc.detune.setValueAtTime(v.detune, this.ctx.currentTime);
        vGain.gain.setValueAtTime(v.gain, this.ctx.currentTime);

        osc.connect(vGain);
        vGain.connect(filter);
        osc.start();
        this.activeOscillators.push(osc);
      });
    }

    stop() {
      if (!this.activeGain || !this.ctx) {
        this.activeKey = null;
        return;
      }
      const oldGain = this.activeGain;
      const oldOscs = this.activeOscillators;
      const now = this.ctx.currentTime;
      oldGain.gain.setValueAtTime(oldGain.gain.value, now);
      oldGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.8);
      this.activeKey = null;
      this.activeGain = null;
      this.activeOscillators = [];
      setTimeout(() => {
        oldOscs.forEach(o => {
          try { o.stop(); o.disconnect(); } catch (e) {}
        });
      }, 2000);
    }

    setVolume(vol) {
      this.volume = Math.max(0, Math.min(1, vol));
      if (this.activeGain && this.ctx) {
        this.activeGain.gain.setValueAtTime(Math.max(0.0001, this.volume * 0.35), this.ctx.currentTime);
      }
    }

    setTone(tone) {
      this.tone = tone;
      if (this.activeKey) this.playKey(this.activeKey);
    }

    setOctave(octave) {
      this.octave = octave;
      if (this.activeKey) this.playKey(this.activeKey);
    }
  }

  const padSynth = new AmbientPadSynth();

  // 13 Verified Studio-Grade Nigerian Soaking Worship Instrumentals (Pure Piano, Strings, Saxophone & Pads — Zero Karaoke, Zero Vocals)
  const NIGERIAN_WORSHIP_INSTRUMENTALS = [
    {
      id: 'dunsin-baba',
      ytId: 'o2wf-0xxIog',
      title: 'Baba (1Hr Soaking Piano & Strings)',
      style: 'Dunsin Oyekan • Deep Altar Piano & Strings',
      key: 'E',
      bpm: 64,
      chords: [
        { bass: 45, notes: [57, 61, 64, 68, 71] },
        { bass: 40, notes: [56, 59, 64, 66, 71] },
        { bass: 47, notes: [59, 63, 66, 68, 71] },
        { bass: 49, notes: [56, 61, 64, 68, 71] }
      ]
    },
    {
      id: 'dunsin-more-than-a-song',
      ytId: 'N0FrARQDmeY',
      title: 'More Than a Song (1Hr Soaking)',
      style: 'Dunsin Oyekan • Deep Worship Instrumental',
      key: 'G',
      bpm: 64,
      chords: [
        { bass: 40, notes: [55, 59, 62, 64, 67] },
        { bass: 36, notes: [52, 55, 59, 62, 67] },
        { bass: 43, notes: [55, 59, 62, 66, 69] },
        { bass: 38, notes: [50, 54, 57, 62, 66] }
      ]
    },
    {
      id: 'emperor-of-the-universe',
      ytId: '__wHn5MSN7U',
      title: 'Emperor of the Universe (Piano)',
      style: 'Dunsin Oyekan × Theophilus Sunday',
      key: 'F#',
      bpm: 63,
      chords: [
        { bass: 42, notes: [54, 58, 61, 63, 66] },
        { bass: 41, notes: [53, 56, 61, 65, 68] },
        { bass: 39, notes: [54, 58, 61, 63, 66] },
        { bass: 47, notes: [54, 59, 61, 63, 66] }
      ]
    },
    {
      id: 'speechless-soaking',
      ytId: 'Jz5hsLJXcR0',
      title: 'Speechless (Deep Soaking Piano)',
      style: 'His Shekinah • Awe & Presence Piano',
      key: 'C',
      bpm: 62,
      chords: [
        { bass: 36, notes: [52, 55, 60, 62, 67] },
        { bass: 41, notes: [53, 57, 60, 64, 67] },
        { bass: 45, notes: [52, 55, 57, 60, 64] },
        { bass: 43, notes: [50, 55, 59, 62, 67] }
      ]
    },
    {
      id: 'theophilus-medley',
      ytId: '1Jgo6fzFmgQ',
      title: 'Theophilus Sunday Piano Medley',
      style: 'Strings & Tongues • Deep Prayer Soaking',
      key: 'F',
      bpm: 64,
      chords: [
        { bass: 41, notes: [53, 57, 60, 62, 65] },
        { bass: 36, notes: [52, 55, 60, 64, 67] },
        { bass: 38, notes: [53, 57, 60, 62, 65] },
        { bass: 46, notes: [53, 58, 60, 62, 65] }
      ]
    },
    {
      id: 'theophilus-take-over',
      ytId: 'nQSFJIJCDVo',
      title: 'Take Over (Deep Soaking Worship)',
      style: 'Minister Theophilus Sunday • Alone With God',
      key: 'D',
      bpm: 62,
      chords: [
        { bass: 43, notes: [55, 59, 62, 66, 69] },
        { bass: 38, notes: [54, 57, 62, 64, 69] },
        { bass: 45, notes: [57, 61, 64, 66, 69] },
        { bass: 47, notes: [54, 59, 62, 66, 69] }
      ]
    },
    {
      id: 'nathaniel-iba-o-iba',
      ytId: 'lKi-yXRFbzg',
      title: 'Iba O Iba (5Hr Prophetic Soaking)',
      style: 'Nathaniel Bassey • Selaphonic Sounds',
      key: 'Eb',
      bpm: 64,
      chords: [
        { bass: 36, notes: [55, 58, 60, 63, 67] },
        { bass: 44, notes: [55, 58, 60, 63, 68] },
        { bass: 39, notes: [55, 58, 63, 65, 70] },
        { bass: 46, notes: [53, 58, 62, 65, 70] }
      ]
    },
    {
      id: 'koinonia-piano',
      ytId: 'NTWDE7uA4bE',
      title: 'Koinonia Piano Worship',
      style: 'Dunsin Oyekan × Nathaniel Bassey Piano',
      key: 'Ab',
      bpm: 62,
      chords: [
        { bass: 37, notes: [53, 56, 60, 63, 68] },
        { bass: 39, notes: [55, 58, 63, 65, 70] },
        { bass: 44, notes: [56, 60, 63, 65, 68] },
        { bass: 41, notes: [56, 60, 63, 65, 68] }
      ]
    },
    {
      id: 'prophetic-sax-yoruba',
      ytId: 'Qhk01gEOMp0',
      title: 'Prophetic Saxophone Worship (30m)',
      style: 'Daniel Aikhomu • Deep Yoruba Sax Soaking',
      key: 'G',
      bpm: 65,
      chords: [
        { bass: 43, notes: [55, 59, 62, 64, 67] },
        { bass: 36, notes: [52, 55, 60, 62, 67] },
        { bass: 40, notes: [55, 59, 62, 64, 67] },
        { bass: 38, notes: [54, 57, 62, 64, 69] }
      ]
    },
    {
      id: 'speak-lord-dappytkeys',
      ytId: 'mKUXO-RlTew',
      title: 'Speak Lord (3Hr Soaking Piano)',
      style: 'DappyTKeys • Grand Piano & Soft Strings',
      key: 'A',
      bpm: 63,
      chords: [
        { bass: 45, notes: [57, 61, 64, 66, 69] },
        { bass: 40, notes: [56, 59, 64, 66, 71] },
        { bass: 42, notes: [57, 61, 64, 66, 69] },
        { bass: 38, notes: [54, 57, 61, 64, 69] }
      ]
    },
    {
      id: 'minister-mike-iwo-loye',
      ytId: 'VLCJbTVF6vs',
      title: 'Iwo Loye (Prophetic Instrumental)',
      style: 'Minister Mike • Deep Soaking Prayer',
      key: 'F#',
      bpm: 64,
      chords: [
        { bass: 42, notes: [54, 58, 61, 63, 66] },
        { bass: 41, notes: [53, 56, 61, 65, 68] },
        { bass: 39, notes: [54, 58, 61, 63, 66] },
        { bass: 47, notes: [54, 59, 61, 63, 66] }
      ]
    },
    {
      id: 'minister-mike-ran-mi-lowo',
      ytId: '32eu0L_r-E0',
      title: 'Ran Mi Lowo (1Hr Instrumental)',
      style: 'Minister Mike • Spontaneous Worship',
      key: 'Eb',
      bpm: 63,
      chords: [
        { bass: 39, notes: [55, 58, 63, 65, 70] },
        { bass: 46, notes: [53, 58, 62, 65, 70] },
        { bass: 36, notes: [55, 58, 60, 63, 67] },
        { bass: 44, notes: [55, 58, 60, 63, 68] }
      ]
    },
    {
      id: 'minister-mike-toto-iba-re',
      ytId: 'mH-gOanWY1U',
      title: 'Toto Iba Re (Prayer Instrumental)',
      style: 'Minister Mike • Deep Worship Keys',
      key: 'C',
      bpm: 65,
      chords: [
        { bass: 36, notes: [52, 55, 60, 62, 67] },
        { bass: 41, notes: [53, 57, 60, 64, 67] },
        { bass: 45, notes: [52, 55, 57, 60, 64] },
        { bass: 43, notes: [50, 55, 59, 62, 67] }
      ]
    }
  ];

  // 5 Verified High-Energy African & Church Praise Audio Loops (Makossa, Highlife, Tungba, Drum & Percussion Grooves)
  const PRAISE_AUDIO_LOOPS = [
    {
      id: 'praise-makossa-1hr',
      ytId: 'bVbEfM2flMc',
      title: 'High Praise Makossa Beat Loop (1Hr)',
      style: 'African Gospel Makossa Groove • High-Energy Drums',
      key: 'F',
      bpm: 132,
      badge: '132 BPM • 1Hr',
      chords: [
        { bass: 41, notes: [53, 57, 60, 65, 69] },
        { bass: 46, notes: [53, 58, 62, 65, 70] },
        { bass: 48, notes: [55, 60, 64, 67, 72] },
        { bass: 46, notes: [53, 58, 62, 65, 70] }
      ]
    },
    {
      id: 'praise-highlife-perc',
      ytId: 'tC6Rh899KNE',
      title: 'Highlife Praise Loop with Percussions (1Hr)',
      style: 'Tim Godfrey Style • Afrobeat & Church Percussions',
      key: 'G',
      bpm: 124,
      badge: '124 BPM • 1Hr',
      chords: [
        { bass: 43, notes: [55, 59, 62, 67, 71] },
        { bass: 48, notes: [55, 60, 64, 67, 72] },
        { bass: 50, notes: [57, 62, 66, 69, 74] },
        { bass: 48, notes: [55, 60, 64, 67, 72] }
      ]
    },
    {
      id: 'praise-upbeat-130bpm',
      ytId: '-p3mwCCe8sM',
      title: '1 Hour Upbeat Church Praise Loop (130 BPM)',
      style: 'Ijay Skeyz • Continuous Live Praise Drum Loop',
      key: 'C',
      bpm: 130,
      badge: '130 BPM • 1Hr',
      chords: [
        { bass: 36, notes: [52, 55, 60, 64, 67] },
        { bass: 41, notes: [53, 57, 60, 65, 69] },
        { bass: 43, notes: [55, 59, 62, 67, 71] },
        { bass: 41, notes: [53, 57, 60, 65, 69] }
      ]
    },
    {
      id: 'praise-tungba-groove',
      ytId: 'eFADmSDssC4',
      title: 'Tungba Praise Instrumental Groove (20m)',
      style: 'Bezalel Records • Nigerian Tungba & Talking Drum',
      key: 'D',
      bpm: 128,
      badge: '128 BPM • 20m',
      chords: [
        { bass: 38, notes: [54, 57, 62, 66, 69] },
        { bass: 43, notes: [55, 59, 62, 67, 71] },
        { bass: 45, notes: [57, 61, 64, 69, 73] },
        { bass: 43, notes: [55, 59, 62, 67, 71] }
      ]
    },
    {
      id: 'praise-smj-church-loop',
      ytId: 'wmkBkSvJxcE',
      title: 'SMJ High Praise Church Loop (1Hr)',
      style: 'Logic Church High Praise • Live Band Groove',
      key: 'E',
      bpm: 126,
      badge: '126 BPM • 1Hr',
      chords: [
        { bass: 40, notes: [56, 59, 64, 68, 71] },
        { bass: 45, notes: [57, 61, 64, 69, 73] },
        { bass: 47, notes: [59, 63, 66, 71, 75] },
        { bass: 45, notes: [57, 61, 64, 69, 73] }
      ]
    }
  ];

  // 5 Verified Non-Stop Nigerian & Throne Room Gospel Worship Mixes
  const WORSHIP_MIX_TRACKS = [
    {
      id: 'wmix-throne-room-1hr',
      ytId: '-yWdxP2J9dg',
      title: '1Hr Throne Room Worship Mix',
      style: 'Sunmisola Agbebi • Dunsin Oyekan • Nathaniel Bassey',
      key: 'E',
      bpm: 64,
      badge: '59m Mix',
      chords: [
        { bass: 40, notes: [56, 59, 64, 66, 71] },
        { bass: 45, notes: [57, 61, 64, 68, 71] },
        { bass: 47, notes: [59, 63, 66, 68, 71] },
        { bass: 49, notes: [56, 61, 64, 68, 71] }
      ]
    },
    {
      id: 'wmix-deep-chants-2hr',
      ytId: 'U3Vokwa1uBA',
      title: '2 Hours Deep Worship & Chants Mix',
      style: 'BBO × Dunsin Oyekan • Prophetic Worship Session',
      key: 'G',
      bpm: 64,
      badge: '1h 56m Mix',
      chords: [
        { bass: 43, notes: [55, 59, 62, 66, 69] },
        { bass: 36, notes: [52, 55, 59, 62, 67] },
        { bass: 40, notes: [55, 59, 62, 64, 67] },
        { bass: 38, notes: [50, 54, 57, 62, 66] }
      ]
    },
    {
      id: 'wmix-worthy-nonstop',
      ytId: '-nbUNrctSE8',
      title: 'Worthy — Non-Stop Deep Worship Mix',
      style: 'Victor Thompson • Continuous Sanctuary Worship',
      key: 'C',
      bpm: 62,
      badge: '10Hr Mix',
      chords: [
        { bass: 36, notes: [52, 55, 60, 62, 67] },
        { bass: 41, notes: [53, 57, 60, 64, 67] },
        { bass: 45, notes: [52, 55, 57, 60, 64] },
        { bass: 43, notes: [50, 55, 59, 62, 67] }
      ]
    },
    {
      id: 'wmix-live-nigeria',
      ytId: 'RX421bWiPko',
      title: 'Best Nigerian Live Worship Mix',
      style: 'Minister GUC • Ebuka Songs • Mercy Chinwo',
      key: 'F',
      bpm: 65,
      badge: '1h 18m Mix',
      chords: [
        { bass: 41, notes: [53, 57, 60, 62, 65] },
        { bass: 36, notes: [52, 55, 60, 64, 67] },
        { bass: 38, notes: [53, 57, 60, 62, 65] },
        { bass: 46, notes: [53, 58, 60, 62, 65] }
      ]
    },
    {
      id: 'wmix-bethel-80m',
      ytId: 'E6iAoonw-lQ',
      title: '80 Mins Nigerian Gospel Worship Mix',
      style: 'Bethel Revival • Non-Stop Congregation Worship',
      key: 'D',
      bpm: 64,
      badge: '1h 20m Mix',
      chords: [
        { bass: 38, notes: [54, 57, 62, 64, 69] },
        { bass: 43, notes: [55, 59, 62, 66, 69] },
        { bass: 45, notes: [57, 61, 64, 66, 69] },
        { bass: 47, notes: [54, 59, 62, 66, 69] }
      ]
    }
  ];

  class WorshipInstrumentalPlayer {
    constructor() {
      this.ctx = null;
      this.masterGain = null;
      this.activeTrack = null;
      this.stepTimer = null;
      this.volume = 0.75;
      this.chordIdx = 0;
      this.beatIdx = 0;
      this.activeNodes = new Set();
    }

    midiToFreq(m) {
      return 440 * Math.pow(2, (m - 69) / 12);
    }

    initAudio() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') this.ctx.resume();
    }

    playRhodesNote(midi, startTime, duration, velocity = 0.22) {
      if (!this.ctx || !this.masterGain) return;
      const freq = this.midiToFreq(midi);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, startTime);
      g.gain.linearRampToValueAtTime(velocity, startTime + 0.018);
      g.gain.exponentialRampToValueAtTime(velocity * 0.42, startTime + 0.35);
      g.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

      // Warm fundamental + gentle Rhodes bell tine overtone
      const osc1 = this.ctx.createOscillator();
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(freq, startTime);

      const osc2 = this.ctx.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(freq * 2, startTime);
      const tineGain = this.ctx.createGain();
      tineGain.gain.setValueAtTime(velocity * 0.22, startTime);
      tineGain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.45);

      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(2100, startTime);
      lp.frequency.exponentialRampToValueAtTime(750, startTime + duration);

      osc1.connect(lp);
      osc2.connect(tineGain);
      tineGain.connect(lp);
      lp.connect(g);
      g.connect(this.masterGain);

      osc1.start(startTime);
      osc2.start(startTime);
      osc1.stop(startTime + duration + 0.05);
      osc2.stop(startTime + duration + 0.05);
      this.activeNodes.add(osc1);
      this.activeNodes.add(osc2);
      osc1.onended = () => { this.activeNodes.delete(osc1); try { osc1.disconnect(); g.disconnect(); lp.disconnect(); } catch (_) {} };
      osc2.onended = () => { this.activeNodes.delete(osc2); try { osc2.disconnect(); tineGain.disconnect(); } catch (_) {} };
    }

    playChordPadAndBass(chord, startTime, barDuration) {
      if (!this.ctx || !this.masterGain) return;
      // 1. Warm sub bass
      const bassOsc = this.ctx.createOscillator();
      const bassGain = this.ctx.createGain();
      bassOsc.type = 'sine';
      bassOsc.frequency.setValueAtTime(this.midiToFreq(chord.bass), startTime);
      bassGain.gain.setValueAtTime(0.0001, startTime);
      bassGain.gain.linearRampToValueAtTime(0.28, startTime + 0.25);
      bassGain.gain.setValueAtTime(0.24, startTime + barDuration * 0.8);
      bassGain.gain.exponentialRampToValueAtTime(0.0001, startTime + barDuration + 0.4);
      bassOsc.connect(bassGain);
      bassGain.connect(this.masterGain);
      bassOsc.start(startTime);
      bassOsc.stop(startTime + barDuration + 0.45);
      this.activeNodes.add(bassOsc);
      bassOsc.onended = () => { this.activeNodes.delete(bassOsc); try { bassOsc.disconnect(); bassGain.disconnect(); } catch (_) {} };

      // 2. Warm stereo-detuned worship pad
      const padFilter = this.ctx.createBiquadFilter();
      padFilter.type = 'lowpass';
      padFilter.frequency.setValueAtTime(580, startTime);
      padFilter.Q.setValueAtTime(1.4, startTime);
      const padGain = this.ctx.createGain();
      padGain.gain.setValueAtTime(0.0001, startTime);
      padGain.gain.linearRampToValueAtTime(0.14, startTime + 0.65);
      padGain.gain.setValueAtTime(0.12, startTime + barDuration * 0.82);
      padGain.gain.exponentialRampToValueAtTime(0.0001, startTime + barDuration + 0.7);
      padFilter.connect(padGain);
      padGain.connect(this.masterGain);

      chord.notes.slice(0, 4).forEach((midi, idx) => {
        [-4, 4].forEach(det => {
          const o = this.ctx.createOscillator();
          o.type = idx % 2 === 0 ? 'sawtooth' : 'triangle';
          o.frequency.setValueAtTime(this.midiToFreq(midi), startTime);
          o.detune.setValueAtTime(det, startTime);
          o.connect(padFilter);
          o.start(startTime);
          o.stop(startTime + barDuration + 0.75);
          this.activeNodes.add(o);
          o.onended = () => { this.activeNodes.delete(o); try { o.disconnect(); } catch (_) {} };
        });
      });
    }

    playDrumHit(type, time) {
      if (!this.ctx || !this.masterGain) return;
      try {
        if (type === 'kick') {
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(145, time);
          osc.frequency.exponentialRampToValueAtTime(42, time + 0.14);
          g.gain.setValueAtTime(0.45, time);
          g.gain.exponentialRampToValueAtTime(0.001, time + 0.18);
          osc.connect(g); g.connect(this.masterGain);
          osc.start(time); osc.stop(time + 0.2);
          this.activeNodes.add(osc);
          osc.onended = () => { this.activeNodes.delete(osc); try { osc.disconnect(); g.disconnect(); } catch (_) {} };
        } else if (type === 'snare' || type === 'hat' || type === 'shaker') {
          const dur = type === 'snare' ? 0.14 : (type === 'hat' ? 0.05 : 0.035);
          const bufLen = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
          const buf = this.ctx.createBuffer(1, bufLen, this.ctx.sampleRate);
          const data = buf.getChannelData(0);
          for (let i = 0; i < bufLen; i++) data[i] = (Math.random() * 2 - 1);
          const src = this.ctx.createBufferSource();
          src.buffer = buf;
          const flt = this.ctx.createBiquadFilter();
          flt.type = type === 'snare' ? 'bandpass' : 'highpass';
          flt.frequency.setValueAtTime(type === 'snare' ? 1800 : (type === 'hat' ? 6800 : 8500), time);
          const g = this.ctx.createGain();
          const peak = type === 'snare' ? 0.24 : (type === 'hat' ? 0.10 : 0.07);
          g.gain.setValueAtTime(peak, time);
          g.gain.exponentialRampToValueAtTime(0.001, time + dur);
          src.connect(flt); flt.connect(g); g.connect(this.masterGain);
          src.start(time); src.stop(time + dur + 0.01);
          this.activeNodes.add(src);
          src.onended = () => { this.activeNodes.delete(src); try { src.disconnect(); flt.disconnect(); g.disconnect(); } catch (_) {} };
        }
      } catch (_) {}
    }

    stopOfflineSynthOnly() {
      if (this.stepTimer) {
        clearInterval(this.stepTimer);
        this.stepTimer = null;
      }
      if (this.masterGain && this.ctx) {
        const oldGain = this.masterGain;
        const oldNodes = Array.from(this.activeNodes);
        this.masterGain = null;
        this.activeNodes.clear();
        const now = this.ctx.currentTime;
        try {
          oldGain.gain.cancelScheduledValues(now);
          oldGain.gain.setValueAtTime(Math.max(0.0001, oldGain.gain.value), now);
          oldGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);
        } catch (_) {}
        setTimeout(() => {
          oldNodes.forEach(n => { try { n.stop(); n.disconnect(); } catch (_) {} });
          try { oldGain.disconnect(); } catch (_) {}
        }, 420);
      }
    }

    startOfflineSynth(track) {
      if (!track || !this.activeTrack || this.activeTrack.id !== track.id) return;
      if (this.stepTimer) return; // already running
      this.initAudio();
      this.chordIdx = 0;
      this.beatIdx = 0;

      const mg = this.ctx.createGain();
      mg.gain.setValueAtTime(0.0001, this.ctx.currentTime);
      mg.gain.exponentialRampToValueAtTime(Math.max(0.0001, this.volume * 0.52), this.ctx.currentTime + 0.4);
      mg.connect(this.ctx.destination);
      this.masterGain = mg;

      const isPraise = (track.bpm || 66) >= 100;
      const beatSec = 60 / (track.bpm || 66);

      if (isPraise) {
        // High-energy African church praise groove (16th-note kick/snare/shaker + upbeat chords)
        const stepSec = beatSec / 2; // 8th-note steps
        const tickPraise = () => {
          if (!this.activeTrack || this.activeTrack.id !== track.id || !this.ctx) return;
          const now = this.ctx.currentTime + 0.02;
          const chord = track.chords[this.chordIdx % track.chords.length];
          const s = this.beatIdx % 8;
          // Afro-highlife / Makossa praise drum pattern
          if (s === 0 || s === 3 || s === 4 || s === 6) this.playDrumHit('kick', now);
          if (s === 2 || s === 6) this.playDrumHit('snare', now);
          this.playDrumHit(s % 2 === 0 ? 'hat' : 'shaker', now);
          if (s === 0 || s === 3 || s === 6) {
            chord.notes.slice(0, 3).forEach((n, idx) => {
              this.playRhodesNote(n, now + idx * 0.012, stepSec * 1.4, 0.13);
            });
          }
          if (s === 0 || s === 4) {
            const bOsc = this.ctx.createOscillator();
            const bG = this.ctx.createGain();
            bOsc.type = 'triangle';
            bOsc.frequency.setValueAtTime(this.midiToFreq(chord.bass), now);
            bG.gain.setValueAtTime(0.28, now);
            bG.gain.exponentialRampToValueAtTime(0.001, now + stepSec * 1.8);
            bOsc.connect(bG); bG.connect(this.masterGain);
            bOsc.start(now); bOsc.stop(now + stepSec * 1.9);
            this.activeNodes.add(bOsc);
            bOsc.onended = () => { this.activeNodes.delete(bOsc); try { bOsc.disconnect(); bG.disconnect(); } catch (_) {} };
          }
          this.beatIdx++;
          if (this.beatIdx % 8 === 0) {
            this.chordIdx = (this.chordIdx + 1) % track.chords.length;
          }
        };
        tickPraise();
        this.stepTimer = setInterval(tickPraise, Math.round(stepSec * 1000));
        return;
      }

      const barSec = beatSec * 4;
      const tick = () => {
        if (!this.activeTrack || this.activeTrack.id !== track.id || !this.ctx) return;
        const now = this.ctx.currentTime + 0.03;
        const chord = track.chords[this.chordIdx % track.chords.length];
        const b = this.beatIdx % 4;

        if (b === 0) {
          this.playChordPadAndBass(chord, now, barSec);
          chord.notes.forEach((n, idx) => {
            this.playRhodesNote(n, now + idx * 0.045, barSec * 0.92, 0.16 - idx * 0.015);
          });
        } else if (b === 1) {
          this.playRhodesNote(chord.notes[2], now, beatSec * 2.2, 0.12);
          this.playRhodesNote(chord.notes[4] || (chord.notes[0] + 12), now + beatSec * 0.5, beatSec * 2.0, 0.11);
        } else if (b === 2) {
          this.playRhodesNote(chord.notes[1], now, beatSec * 2.4, 0.13);
          this.playRhodesNote(chord.notes[3], now + 0.05, beatSec * 2.4, 0.12);
          this.playRhodesNote((chord.notes[4] || chord.notes[2]) + 12, now + beatSec * 0.5, beatSec * 1.8, 0.07);
        } else if (b === 3) {
          this.playRhodesNote(chord.notes[3], now, beatSec * 1.6, 0.11);
          this.playRhodesNote(chord.notes[2], now + beatSec * 0.5, beatSec * 1.4, 0.10);
        }

        this.beatIdx++;
        if (this.beatIdx % 4 === 0) {
          this.chordIdx = (this.chordIdx + 1) % track.chords.length;
        }
      };

      tick();
      this.stepTimer = setInterval(tick, Math.round(beatSec * 1000));
    }

    notifyYoutubePlaying() {
      if (this.ytStartWatchdog) {
        clearTimeout(this.ytStartWatchdog);
        this.ytStartWatchdog = null;
      }
      this.stopOfflineSynthOnly();
    }

    notifyYoutubeError() {
      if (this.ytStartWatchdog) {
        clearTimeout(this.ytStartWatchdog);
        this.ytStartWatchdog = null;
      }
      if (this.activeTrack) {
        this.isYoutubeMode = false;
        const ytFrame = document.getElementById('pad-yt-audio-frame');
        if (ytFrame) {
          try { ytFrame.contentWindow.postMessage({ type: 'yt-stop' }, '*'); } catch (_) {}
        }
        this.startOfflineSynth(this.activeTrack);
      }
    }

    playTrack(track) {
      if (!track) return;
      if (this.ytStartWatchdog) {
        clearTimeout(this.ytStartWatchdog);
        this.ytStartWatchdog = null;
      }
      this.stopOfflineSynthOnly();
      if (this.ytFadeTimer) {
        clearInterval(this.ytFadeTimer);
        this.ytFadeTimer = null;
      }
      this.activeTrack = track;

      // 1. Stream YouTube audio-first (vq=small = 10x smaller & 5x faster!) and reuse loaded iframe via yt-load
      const ytFrame = document.getElementById('pad-yt-audio-frame');
      if (ytFrame && track.ytId && navigator.onLine !== false) {
        this.isYoutubeMode = true;
        const port = (state.wcamServerInfo && state.wcamServerInfo.port) ? state.wcamServerInfo.port : 3000;
        const targetVol = Math.round(this.volume * 100);
        const alreadyLoadedProxy = this.ytProxyLoaded && ytFrame.src && ytFrame.src.includes(`127.0.0.1:${port}/embed`);
        if (alreadyLoadedProxy && ytFrame.contentWindow) {
          try {
            ytFrame.contentWindow.postMessage({ type: 'yt-load', vid: track.ytId, volume: targetVol }, '*');
          } catch (_) {
            ytFrame.src = `http://127.0.0.1:${port}/embed?v=${encodeURIComponent(track.ytId)}&autoplay=1&mute=0&loop=1&vq=small`;
          }
        } else {
          const embedUrl = `http://127.0.0.1:${port}/embed?v=${encodeURIComponent(track.ytId)}&autoplay=1&mute=0&loop=1&vq=small`;
          ytFrame.onload = () => {
            this.ytProxyLoaded = true;
            try { ytFrame.contentWindow.postMessage({ type: 'yt-volume', volume: targetVol }, '*'); } catch (_) {}
            setTimeout(() => {
              try { ytFrame.contentWindow.postMessage({ type: 'yt-volume', volume: targetVol }, '*'); } catch (_) {}
            }, 600);
          };
          ytFrame.src = embedUrl;
        }
        // Automatic 4.5s startup watchdog: if YouTube is slow or blocked on church Wi-Fi, kick in instant local groove!
        const expectedId = track.id;
        this.ytStartWatchdog = setTimeout(() => {
          this.ytStartWatchdog = null;
          if (this.activeTrack && this.activeTrack.id === expectedId && !this.isPaused) {
            this.startOfflineSynth(track);
          }
        }, 4500);
        return;
      }

      // 2. Instant 100%-offline built-in groove/worship synth if church has no internet
      this.isYoutubeMode = false;
      this.startOfflineSynth(track);
    }

    stop(immediate = false) {
      if (this.ytStartWatchdog) {
        clearTimeout(this.ytStartWatchdog);
        this.ytStartWatchdog = null;
      }
      if (this.stepTimer) {
        clearInterval(this.stepTimer);
        this.stepTimer = null;
      }
      if (this.ytFadeTimer) {
        clearInterval(this.ytFadeTimer);
        this.ytFadeTimer = null;
      }
      this.activeTrack = null;
      const ytFrame = document.getElementById('pad-yt-audio-frame');
      if (this.isYoutubeMode && ytFrame) {
        this.isYoutubeMode = false;
        if (immediate) {
          try { ytFrame.contentWindow.postMessage({ type: 'yt-stop' }, '*'); } catch (_) {}
        } else {
          let curVol = Math.round(this.volume * 100);
          this.ytFadeTimer = setInterval(() => {
            curVol = Math.max(0, curVol - 12);
            try { ytFrame.contentWindow.postMessage({ type: 'yt-volume', volume: curVol }, '*'); } catch (_) {}
            if (curVol <= 0) {
              clearInterval(this.ytFadeTimer);
              this.ytFadeTimer = null;
              try { ytFrame.contentWindow.postMessage({ type: 'yt-stop' }, '*'); } catch (_) {}
            }
          }, 120);
        }
      }
      if (this.masterGain && this.ctx) {
        const oldGain = this.masterGain;
        const oldNodes = Array.from(this.activeNodes);
        this.masterGain = null;
        this.activeNodes.clear();
        const now = this.ctx.currentTime;
        const fadeSec = immediate ? 0.25 : 1.5;
        try {
          oldGain.gain.cancelScheduledValues(now);
          oldGain.gain.setValueAtTime(Math.max(0.0001, oldGain.gain.value), now);
          oldGain.gain.exponentialRampToValueAtTime(0.0001, now + fadeSec);
        } catch (_) {}
        setTimeout(() => {
          oldNodes.forEach(n => { try { n.stop(); n.disconnect(); } catch (_) {} });
          try { oldGain.disconnect(); } catch (_) {}
        }, Math.round((fadeSec + 0.15) * 1000));
      }
    }

    setVolume(vol) {
      this.volume = Math.max(0, Math.min(1, vol));
      if (this.isYoutubeMode) {
        const ytFrame = document.getElementById('pad-yt-audio-frame');
        if (ytFrame && ytFrame.contentWindow) {
          try { ytFrame.contentWindow.postMessage({ type: 'yt-volume', volume: Math.round(this.volume * 100) }, '*'); } catch (_) {}
        }
      }
      if (this.masterGain && this.ctx) {
        this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.volume * 0.52), this.ctx.currentTime);
      }
    }

    seekTo(seconds) {
      if (!this.isYoutubeMode) return;
      const ytFrame = document.getElementById('pad-yt-audio-frame');
      if (ytFrame && ytFrame.contentWindow) {
        try { ytFrame.contentWindow.postMessage({ type: 'yt-seek', seconds: Math.max(0, Number(seconds) || 0) }, '*'); } catch (_) {}
      }
    }

    seekBy(deltaSeconds) {
      if (!this.isYoutubeMode) return;
      const ytFrame = document.getElementById('pad-yt-audio-frame');
      if (ytFrame && ytFrame.contentWindow) {
        try { ytFrame.contentWindow.postMessage({ type: 'yt-seek-delta', delta: Number(deltaSeconds) || 0 }, '*'); } catch (_) {}
      }
    }

    setPaused(paused) {
      this.isPaused = !!paused;
      if (this.isYoutubeMode) {
        const ytFrame = document.getElementById('pad-yt-audio-frame');
        if (ytFrame && ytFrame.contentWindow) {
          try { ytFrame.contentWindow.postMessage({ type: this.isPaused ? 'yt-pause' : 'yt-play' }, '*'); } catch (_) {}
        }
      } else if (this.ctx) {
        if (this.isPaused) this.ctx.suspend().catch(() => {});
        else this.ctx.resume().catch(() => {});
      }
    }
  }

  const worshipInstPlayer = new WorshipInstrumentalPlayer();

  function initTvServiceRecorder() {
    const btnOpenModal = document.getElementById('btn-open-record-modal');
    const headerLabel = document.getElementById('tv-rec-header-label');
    const modal = document.getElementById('modal-tv-record');
    const statusDeck = document.getElementById('tv-rec-status-deck');
    const stateLabel = document.getElementById('tv-rec-state-label');
    const fileLabel = document.getElementById('tv-rec-filename');
    const timerEl = document.getElementById('tv-rec-timer');
    const sizeEl = document.getElementById('tv-rec-size');
    const storageEl = document.getElementById('tv-rec-storage-status');
    const headerDiskAlert = document.getElementById('tv-rec-disk-alert');
    const finalizingBar = document.getElementById('tv-rec-finalizing-bar');
    const finalizingText = document.getElementById('tv-rec-finalizing-text');
    const btnSkipMp4 = document.getElementById('btn-tv-rec-skip-mp4');
    const selQuality = document.getElementById('tv-rec-quality');
    const selAudio = document.getElementById('tv-rec-audio-source');
    const btnStart = document.getElementById('btn-tv-rec-start');
    const btnPause = document.getElementById('btn-tv-rec-pause');
    const btnStop = document.getElementById('btn-tv-rec-stop');
    const btnOpenFolder = document.getElementById('btn-tv-rec-open-folder');
    const dirLabel = document.getElementById('tv-rec-dir-label');
    const recentList = document.getElementById('tv-rec-recent-list');

    if (!btnOpenModal || !modal) return;

    let recorder = null;
    let captureVideoStream = null;
    let captureAudioStream = null;
    let recAudioCtx = null;
    let recAudioCtxMonitor = null;
    let recAudioCtxToastShown = false;
    let recAudioDest = null;
    let recCompressor = null;
    let recMicGainNode = null;
    let recPhoneAudioBinding = { track: null, source: null };
    let recPhoneAudioAttachFailureTrack = null;
    let recPhoneAudioAttachFailureLogged = false;
    let recPhoneAudioRetryAt = 0;
    let recPhoneAudioRetryDelay = 500;
    let recPhoneSyncInterval = null;
    let isRecording = false;
    let isPaused = false;
    let isFinalizing = false;
    let elapsedMs = 0;
    let lastTickTs = 0;
    let timerInterval = null;
    let chunkWriteChain = Promise.resolve();
    let pendingChunkBytes = 0;
    let chunkWriteFailure = null;
    let stopPromise = null;
    let isStartingRecording = false;
    let mainFileStarted = false;
    let expectedBytesForTenHours = 0;
    let recordedBytesTotal = 0;
    let lastDiskWarningLevel = 'ok';
    let lastDiskToastAt = 0;
    let currentFileName = '';
    const maxPendingChunkBytes = 32 * 1024 * 1024;

    const fmtHms = (ms) => {
      const totalSec = Math.max(0, Math.floor(ms / 1000));
      const h = Math.floor(totalSec / 3600);
      const m = Math.floor((totalSec % 3600) / 60);
      const s = totalSec % 60;
      const p2 = n => String(n).padStart(2, '0');
      return `${p2(h)}:${p2(m)}:${p2(s)}`;
    };

    const fmtBytes = (b) => {
      const n = Number(b) || 0;
      if (n >= 1024 * 1024 * 1024) return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`;
      return `${(n / (1024 * 1024)).toFixed(1)} MB`;
    };

    function updateStorageStatus(availableBytes, opts = {}) {
      const helper = window.ZionCastRecordingHealth;
      const diskEval = helper && typeof helper.evaluateDiskSpace === 'function'
        ? helper.evaluateDiskSpace({
            availableBytes,
            expectedBytesForTenHours,
            currentRecordedBytes: recordedBytesTotal,
            isFinalizing: !!opts.isFinalizing
          })
        : { level: 'unavailable', low: false, critical: false, canFinalizeSafely: true };

      if (storageEl) {
        if (!Number.isFinite(availableBytes)) {
          storageEl.textContent = 'Free disk space unavailable';
          storageEl.style.color = '#94a3b8';
        } else {
          const estimate = expectedBytesForTenHours
            ? `; about ${fmtBytes(expectedBytesForTenHours)} estimated for 10 hours plus finalization`
            : '';
          const suffix = diskEval.critical
            ? ' — CRITICAL: free up space or stop soon'
            : (diskEval.low ? ' — low space for long recording/finalization' : '');
          storageEl.textContent = `${fmtBytes(availableBytes)} free on recording drive${estimate}${suffix}`;
          storageEl.style.color = diskEval.critical ? '#f87171' : (diskEval.low ? '#fcd34d' : '#94a3b8');
        }
      }

      const showHeaderBadge = (isRecording || isFinalizing) && (diskEval.low || diskEval.critical);
      if (headerDiskAlert) {
        headerDiskAlert.style.display = showHeaderBadge ? 'inline' : 'none';
        headerDiskAlert.textContent = diskEval.critical ? '⚠ DISK CRITICALLY LOW' : '⚠ LOW DISK';
        headerDiskAlert.style.color = diskEval.critical ? '#fca5a5' : '#fcd34d';
      }

      if (showHeaderBadge) {
        const now = Date.now();
        const escalated = (diskEval.level === 'critical' && lastDiskWarningLevel !== 'critical') ||
          (diskEval.level === 'low' && lastDiskWarningLevel === 'ok');
        const cooldownMs = diskEval.critical ? 60000 : 300000;
        if (escalated || (now - lastDiskToastAt >= cooldownMs)) {
          lastDiskToastAt = now;
          const freeText = Number.isFinite(availableBytes) ? fmtBytes(availableBytes) : 'low';
          showToast(diskEval.critical
            ? `⚠️ Recording drive critically low (${freeText} free). Stop soon to preserve space for MP4 finalization.`
            : `⚠️ Low disk space on recording drive (${freeText} free, including MP4 finalization space).`);
        }
      }
      lastDiskWarningLevel = diskEval.level;
    }

    async function refreshAudioInputs() {
      if (!selAudio || !navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) return;
      const prevVal = selAudio.value || 'stage-mic';
      try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const inputs = devices.filter(d => d.kind === 'audioinput');
        selAudio.innerHTML = '';
        const presets = [
          { value: 'stage-mic', label: '🎙️ Dedicated Stage Mic Phone ONLY (/mic) — Exclusive Audio!' },
          { value: 'stage-mic-and-mic', label: '🎙️ Stage Mic Phone + 💻 Laptop/Mixer (Mixed)' },
          { value: 'phone-auto', label: '📹 Phone Camera Mic (Auto-Follow Live Cam)' },
          { value: 'phone-and-mic', label: '📹 Phone Camera + 💻 Laptop/Mixer (Mixed)' },
          { value: 'default', label: '💻 Laptop Mic / USB Mixer Only' }
        ];
        presets.forEach(p => {
          const opt = document.createElement('option');
          opt.value = p.value;
          opt.textContent = p.label;
          selAudio.appendChild(opt);
        });
        inputs.forEach((dev, idx) => {
          if (!dev.deviceId || dev.deviceId === 'default' || dev.deviceId === 'communications') return;
          const opt = document.createElement('option');
          opt.value = dev.deviceId;
          opt.textContent = `🎙️ ${dev.label || `Audio Input ${idx + 1}`}`;
          selAudio.appendChild(opt);
        });
        const optNone = document.createElement('option');
        optNone.value = 'none';
        optNone.textContent = '🔇 No Audio (Video Only)';
        selAudio.appendChild(optNone);
        if (Array.from(selAudio.options).some(o => o.value === prevVal)) {
          selAudio.value = prevVal;
        }
      } catch (_) {}
    }

    async function refreshRecentRecordings() {
      if (!window.zionApi || !window.zionApi.tvRecList || !recentList) return;
      try {
        const res = await window.zionApi.tvRecList();
        if (res && res.recordingsDir && dirLabel) {
          dirLabel.textContent = res.recordingsDir;
          dirLabel.title = res.recordingsDir;
        }
        const files = (res && Array.isArray(res.files)) ? res.files : [];
        if (!files.length) {
          recentList.innerHTML = '<div style="font-size: 0.78rem; color: #64748b; padding: 12px; text-align: center;">No recordings saved yet. Click Start Recording above.</div>';
          return;
        }
        recentList.innerHTML = '';
        files.forEach((f, idx) => {
          const row = document.createElement('div');
          row.className = 'naija-inst-card';
          row.style.cursor = 'default';
          const dtStr = f.mtimeMs ? new Date(f.mtimeMs).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
          row.innerHTML = `
            <span class="naija-track-num">${String(idx + 1).padStart(2, '0')}</span>
            <span class="naija-track-main">
              <span class="naija-inst-title">${escapeHtml(f.fileName)}</span>
              <span class="naija-inst-meta">${fmtBytes(f.sizeBytes)}${dtStr ? ' • ' + escapeHtml(dtStr) : ''}</span>
            </span>
            <span class="naija-track-badges">
              <button type="button" class="tv-rec-btn-secondary btn-rec-show-file" style="padding: 4px 10px; font-size: 0.72rem;">Show File</button>
            </span>
          `;
          const btnShow = row.querySelector('.btn-rec-show-file');
          if (btnShow) {
            btnShow.addEventListener('click', () => {
              if (window.zionApi && window.zionApi.tvRecOpenFolder) {
                window.zionApi.tvRecOpenFolder(f.filePath);
              }
            });
          }
          recentList.appendChild(row);
        });
      } catch (_) {}
    }

    function syncRecUI() {
      if (btnOpenModal) btnOpenModal.classList.toggle('is-recording', isRecording);
      if (headerLabel) headerLabel.textContent = isRecording ? (isPaused ? `PAUSED ${fmtHms(elapsedMs)}` : `REC ${fmtHms(elapsedMs)}`) : 'Record';
      if (statusDeck) {
        statusDeck.classList.toggle('is-recording', isRecording && !isPaused);
        statusDeck.classList.toggle('is-paused', isRecording && isPaused);
      }
      if (stateLabel) {
        stateLabel.textContent = !isRecording ? 'READY TO RECORD' : (isPaused ? 'RECORDING PAUSED' : 'RECORDING LIVE TV OUTPUT');
        stateLabel.style.color = !isRecording ? '#94a3b8' : (isPaused ? '#fbbf24' : '#f87171');
      }
      if (timerEl) timerEl.textContent = fmtHms(elapsedMs);
      if (btnStart) btnStart.style.display = isRecording ? 'none' : 'inline-flex';
      if (btnPause) {
        btnPause.style.display = isRecording ? 'inline-flex' : 'none';
        btnPause.textContent = isPaused ? '▶ Resume' : '⏸ Pause';
      }
      if (btnStop) btnStop.style.display = isRecording ? 'inline-flex' : 'none';
      if (selQuality) selQuality.disabled = isRecording;
      if (selAudio) selAudio.disabled = isRecording;
      updateStageMicHealthUI(stageMicCurrentHealth);
    }

    let activeRecAudioChoice = 'stage-mic';

    function findLivePhoneCameraAudioTrack() {
      // Dedicated Stage Speaker Mic Phone mode: ONLY record the phone near the church speaker — 100% excludes camera operators!
      if (activeRecAudioChoice === 'stage-mic' || activeRecAudioChoice === 'stage-mic-and-mic') {
        const sTrack = stageMicRemoteAudio.stream &&
          stageMicRemoteAudio.stream.getAudioTracks().find(t => t.readyState === 'live');
        return sTrack || null;
      }
      // Never record a phone whose operator is currently pressing the private Crew Intercom Mic button!
      const isCrewTalking = (slot) => crewMicPcs.has(String(slot)) || crewIncomingAudioEls.has(String(slot));
      // 1. Prefer whichever wireless phone camera is currently LIVE on TV (unless its operator is talking on intercom)
      if (state.cameraEnabled && state.cameraDeviceId && String(state.cameraDeviceId).startsWith('wcam-offline:')) {
        const liveSlot = String(state.cameraDeviceId).split(':')[1] || '1';
        if (!isCrewTalking(liveSlot)) {
          const liveStream = offlineControlWcamStreams.get(liveSlot);
          const liveAudio = liveStream && liveStream.getAudioTracks().find(t => t.readyState === 'live');
          if (liveAudio) return liveAudio;
        }
      }
      // 2. Otherwise pick the first connected wireless phone camera with live audio that isn't on private intercom
      for (const [slot, stream] of offlineControlWcamStreams.entries()) {
        if (isCrewTalking(slot)) continue;
        const aTrack = stream && stream.getAudioTracks().find(t => t.readyState === 'live');
        if (aTrack) return aTrack;
      }
      return null;
    }

    function syncPhoneCameraAudioIntoMixer() {
      if (!recAudioCtx || !recAudioDest) return;
      if (recAudioCtxMonitor && isRecording) {
        recAudioCtxMonitor.check();
      }
      // STRICT INTERCOM ISOLATION:
      // 1. If Director Talkback Mic is active, mute Laptop/Mixer mic input so Director <-> Crew talk is NEVER recorded!
      if (recMicGainNode) {
        const targetMicGain = state.talkbackActive ? 0 : 1;
        if (recMicGainNode.gain.value !== targetMicGain) {
          try { recMicGainNode.gain.setTargetAtTime(targetMicGain, recAudioCtx.currentTime, 0.03); } catch (_) { recMicGainNode.gain.value = targetMicGain; }
        }
      }
      // 2. Auto-follow live phone camera service audio, skipping any phone whose operator is pressing private Crew Intercom Mic!
      const track = findLivePhoneCameraAudioTrack();
      const helper = window.ZionCastRecordingHealth;
      const previousTrack = recPhoneAudioBinding.track;
      const stageMicSourceRequired = activeRecAudioChoice === 'stage-mic' || activeRecAudioChoice === 'stage-mic-and-mic';
      if (previousTrack === track) {
        if (stageMicSourceRequired) {
          window.__zcStageMicAudioAttached = !!track && recPhoneAudioBinding.track === track;
        }
        return;
      }
      if (track !== recPhoneAudioAttachFailureTrack) {
        recPhoneAudioAttachFailureTrack = null;
        recPhoneAudioAttachFailureLogged = false;
        recPhoneAudioRetryAt = 0;
        recPhoneAudioRetryDelay = 500;
      } else if (Date.now() < recPhoneAudioRetryAt) {
        if (stageMicSourceRequired) window.__zcStageMicAudioAttached = false;
        return;
      }
      const recordingStageMic = window.__zcTvRecordingActive &&
        stageMicSourceRequired;
      let action = track ? (previousTrack ? 'replaced' : 'attached') : 'detached';
      let attachErrorName;
      try {
        if (!helper || typeof helper.syncAudioTrackBinding !== 'function') {
          throw new Error('Audio track binding helper is unavailable.');
        }
        const result = helper.syncAudioTrackBinding(
          recPhoneAudioBinding,
          track,
          nextTrack => recAudioCtx.createMediaStreamSource(new MediaStream([nextTrack])),
          recCompressor || recAudioDest
        );
        action = result.action;
      } catch (err) {
        action = 'attach-failed';
        attachErrorName = err && err.name ? err.name : 'Error';
        if (track) {
          recPhoneAudioAttachFailureTrack = track;
          recPhoneAudioRetryAt = Date.now() + recPhoneAudioRetryDelay;
          recPhoneAudioRetryDelay = Math.min(8000, recPhoneAudioRetryDelay * 2);
        }
        if (!recPhoneAudioAttachFailureLogged) {
          console.warn('[Recording Audio Source] Track attachment failed.');
          recPhoneAudioAttachFailureLogged = true;
        }
      }
      if (action === 'attached' || action === 'replaced') {
        recPhoneAudioAttachFailureTrack = null;
        recPhoneAudioAttachFailureLogged = false;
        recPhoneAudioRetryAt = 0;
        recPhoneAudioRetryDelay = 500;
      } else if (!track) {
        recPhoneAudioAttachFailureTrack = null;
        recPhoneAudioAttachFailureLogged = false;
        recPhoneAudioRetryAt = 0;
        recPhoneAudioRetryDelay = 500;
      }
      if (stageMicSourceRequired) {
        window.__zcStageMicAudioAttached = !!track && recPhoneAudioBinding.track === track;
      }
      if (recordingStageMic) {
        console.info('[TV Recorder][Stage Mic Diagnostic]', JSON.stringify({
          at: new Date().toISOString(),
          event: `recording-audio-track-${action}`,
          recordingActive: !!window.__zcTvRecordingActive,
          recorderState: recorder ? recorder.state : 'unavailable',
          previousTrackState: previousTrack ? previousTrack.readyState : 'unavailable',
          trackState: track ? track.readyState : 'unavailable',
          trackMuted: track ? !!track.muted : null,
          sourceAttached: !!track && recPhoneAudioBinding.track === track,
          ...(attachErrorName ? { errorName: attachErrorName } : {})
        }));
      }
    }

    function cleanupStreams() {
      if (timerInterval) { clearInterval(timerInterval); timerInterval = null; }
      if (recPhoneSyncInterval) { clearInterval(recPhoneSyncInterval); recPhoneSyncInterval = null; }
      if (recPhoneAudioBinding.source) {
        try { recPhoneAudioBinding.source.disconnect(); } catch (_) {}
      }
      recPhoneAudioBinding = { track: null, source: null };
      recPhoneAudioAttachFailureTrack = null;
      recPhoneAudioAttachFailureLogged = false;
      recPhoneAudioRetryAt = 0;
      recPhoneAudioRetryDelay = 500;
      window.__zcStageMicAudioAttached = false;
      window.__zcStageMicAudioRequired = false;
      window.__zcRecAudioCtxHealthy = true;
      recAudioCtxToastShown = false;
      if (recAudioCtxMonitor) {
        try { recAudioCtxMonitor.stop(); } catch (_) {}
        recAudioCtxMonitor = null;
      }
      recMicGainNode = null;
      recCompressor = null;
      if (recAudioCtx) {
        try { recAudioCtx.close(); } catch (_) {}
        recAudioCtx = null;
      }
      recAudioDest = null;
      if (captureVideoStream) {
        captureVideoStream.getTracks().forEach(t => { try { t.stop(); } catch (_) {} });
        captureVideoStream = null;
      }
      if (captureAudioStream) {
        captureAudioStream.getTracks().forEach(t => { try { t.stop(); } catch (_) {} });
        captureAudioStream = null;
      }
    }

    async function startRecording() {
      if (isRecording || isStartingRecording || !window.zionApi || !window.zionApi.tvRecGetSource) return;
      isStartingRecording = true;
      if (btnStart) btnStart.disabled = true;
      try {
        const src = await window.zionApi.tvRecGetSource({
          autoOpenDisplay: true,
          displayId: state.selectedDisplayId || null
        });
        if (!src || !src.ok || !src.sourceId) {
          showToast(`⚠️ ${src && src.error ? src.error : 'Open Live TV Output first to record.'}`);
          return;
        }
        state.displayOpen = true;
        if (typeof updateDisplayButtonUI === 'function') updateDisplayButtonUI();

        const is1080 = selQuality && selQuality.value === '1080p';
        const capW = is1080 ? 1920 : 1280;
        const capH = is1080 ? 1080 : 720;
        const videoBps = is1080 ? 6000000 : 3500000;
        expectedBytesForTenHours = Math.ceil(((videoBps + 128000) * 36000 / 8) * 2.15);

        const mediaSrcType = src.mediaSource || 'tab';
        const audioChoice = selAudio ? selAudio.value : 'phone-auto';
        window.__zcStageMicAudioRequired = audioChoice === 'stage-mic' || audioChoice === 'stage-mic-and-mic';
        window.__zcStageMicAudioAttached = false;
        // Capture Live TV video (and only capture Live TV tab audio when NOT in exclusive Stage Mic Phone mode)
        try {
          captureVideoStream = await navigator.mediaDevices.getUserMedia({
            audio: (mediaSrcType === 'tab' && audioChoice !== 'none' && audioChoice !== 'stage-mic') ? {
              mandatory: {
                chromeMediaSource: 'tab',
                chromeMediaSourceId: src.sourceId
              }
            } : false,
            video: {
              mandatory: {
                chromeMediaSource: mediaSrcType,
                chromeMediaSourceId: src.sourceId,
                maxWidth: capW,
                maxHeight: capH,
                maxFrameRate: 30
              }
            }
          });
        } catch (_) {
          // Safe fallback to video-only tab capture if audio capture isn't supported on this device
          captureVideoStream = await navigator.mediaDevices.getUserMedia({
            audio: false,
            video: {
              mandatory: {
                chromeMediaSource: mediaSrcType,
                chromeMediaSourceId: src.sourceId,
                maxWidth: capW,
                maxHeight: capH,
                maxFrameRate: 30
              }
            }
          });
        }

        const tracks = [...captureVideoStream.getVideoTracks()];
        const tvTabAudioTracks = captureVideoStream.getAudioTracks();
        let audioIncluded = false;
        let audioSummary = '';

        if (audioChoice !== 'none' || tvTabAudioTracks.length > 0) {
          try {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            recAudioCtx = new AudioCtx();
            if (recAudioCtx.state === 'suspended') await recAudioCtx.resume().catch(() => {});
            recAudioDest = recAudioCtx.createMediaStreamDestination();
            window.__zcRecAudioCtxHealthy = recAudioCtx.state === 'running';
            recAudioCtxToastShown = false;
            const healthHelper = window.ZionCastRecordingHealth;
            if (healthHelper && typeof healthHelper.createAudioContextMonitor === 'function') {
              recAudioCtxMonitor = healthHelper.createAudioContextMonitor({
                audioCtx: recAudioCtx,
                destination: recAudioDest,
                onStateChange: (info) => {
                  window.__zcRecAudioCtxHealthy = !!info.healthy;
                  if (isRecording) {
                    if (!info.healthy && info.status !== 'recovering') {
                      if (!recAudioCtxToastShown) {
                        recAudioCtxToastShown = true;
                        showToast('⚠️ Recording audio mixer was suspended by the system. Video continues; attempting audio recovery.');
                      }
                      updateStageMicHealthUI('audio-context-suspended');
                    } else if (info.healthy) {
                      recAudioCtxToastShown = false;
                      if (stageMicCurrentHealth === 'audio-context-suspended' && !window.__zcStageMicAudioRequired) {
                        updateStageMicHealthUI('receiving');
                      }
                    }
                  }
                }
              });
            }
            // Broadcast dynamics compressor keeps loud praise + pastor preaching + TV videos smooth and distortion-free
            recCompressor = recAudioCtx.createDynamicsCompressor();
            recCompressor.threshold.value = -16;
            recCompressor.knee.value = 18;
            recCompressor.ratio.value = 4;
            recCompressor.attack.value = 0.005;
            recCompressor.release.value = 0.15;
            recCompressor.connect(recAudioDest);

            // Silent clock oscillator keeps Opus audio stream continuous across camera switches
            const keepOsc = recAudioCtx.createOscillator();
            const keepGain = recAudioCtx.createGain();
            keepGain.gain.value = 0.00001;
            keepOsc.connect(keepGain);
            keepGain.connect(recCompressor);
            keepOsc.start();

            // 1. Mix in direct Live TV screen audio ONLY when NOT in exclusive Dedicated Stage Mic Phone mode!
            if (tvTabAudioTracks.length > 0 && audioChoice !== 'none' && audioChoice !== 'stage-mic') {
              try {
                const tvAudioStream = new MediaStream(tvTabAudioTracks);
                const tvNode = recAudioCtx.createMediaStreamSource(tvAudioStream);
                tvNode.connect(recCompressor);
              } catch (_) {}
            }

            // 2. Mix in Dedicated Stage Mic Phone (mutes camera crew!) OR Phone Camera Service Audio
            activeRecAudioChoice = audioChoice;
            if (audioChoice === 'stage-mic' || audioChoice === 'stage-mic-and-mic' || audioChoice === 'phone-auto' || audioChoice === 'phone-and-mic') {
              syncPhoneCameraAudioIntoMixer();
            }

            // 3. Mix in Laptop / Church USB Mixer Mic (auto-mutes whenever Director Talkback Mic is active!)
            if (audioChoice === 'phone-and-mic' || audioChoice === 'stage-mic-and-mic' || (audioChoice !== 'none' && audioChoice !== 'phone-auto' && audioChoice !== 'stage-mic')) {
              try {
                const audioConstraints = (audioChoice === 'default' || audioChoice === 'phone-and-mic' || audioChoice === 'stage-mic-and-mic')
                  ? { echoCancellation: false, noiseSuppression: false, autoGainControl: false }
                  : { deviceId: { exact: audioChoice }, echoCancellation: false, noiseSuppression: false, autoGainControl: false };
                captureAudioStream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraints, video: false });
                const micNode = recAudioCtx.createMediaStreamSource(captureAudioStream);
                recMicGainNode = recAudioCtx.createGain();
                recMicGainNode.gain.value = state.talkbackActive ? 0 : 1;
                micNode.connect(recMicGainNode);
                recMicGainNode.connect(recCompressor);
              } catch (_) {}
            }

            // Continuously enforce Director Talkback & Crew Mic intercom isolation every 250ms
            recPhoneSyncInterval = setInterval(syncPhoneCameraAudioIntoMixer, 250);

            const mixedAudioTracks = recAudioDest.stream.getAudioTracks();
            if (mixedAudioTracks.length && audioChoice !== 'none') {
              mixedAudioTracks.forEach(t => tracks.push(t));
              audioIncluded = true;
              audioSummary = audioChoice === 'stage-mic'
                ? ' + Dedicated Stage Mic Phone'
                : (audioChoice === 'stage-mic-and-mic'
                  ? ' + Stage Mic Phone & Mixer'
                  : (audioChoice === 'phone-and-mic'
                    ? ' + TV, Phone Cam & Mixer'
                    : (audioChoice === 'phone-auto' ? ' + TV & Phone Cam Audio' : ' + TV & Mic/Mixer')));
            }
          } catch (_) {
            showToast('ℹ️ Could not initialize audio mixer — recording video only.');
          }
        }

        const combinedStream = new MediaStream(tracks);
        // Prefer native MP4 with H.264 (avc1) + AAC (mp4a.40.2) for instant iOS Photos & mobile compatibility;
        // fall back to WebM (which main.js automatically transcodes to H.264/AAC/yuv420p .mp4 on stop!)
        const candidates = audioIncluded
          ? [
              'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
              'video/mp4;codecs=avc1.4d401f,mp4a.40.2',
              'video/mp4;codecs=avc1.640028,mp4a.40.2',
              'video/mp4;codecs=avc1,mp4a.40.2',
              'video/mp4',
              'video/webm;codecs=h264,opus',
              'video/webm;codecs=vp8,opus',
              'video/webm;codecs=vp9,opus',
              'video/webm'
            ]
          : [
              'video/mp4;codecs=avc1.42E01E',
              'video/mp4;codecs=avc1.4d401f',
              'video/mp4;codecs=avc1',
              'video/mp4',
              'video/webm;codecs=h264',
              'video/webm;codecs=vp8',
              'video/webm;codecs=vp9',
              'video/webm'
            ];
        const chosenMime = candidates.find(m => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m)) || '';
        const isNativeMp4 = /^video\/mp4/i.test(chosenMime);

        const svcTitle = (document.getElementById('service-title-input')?.value || 'ZionCast-Service').trim();
        const started = await window.zionApi.tvRecStart({
          prefix: svcTitle || 'ZionCast-Service',
          ext: isNativeMp4 ? 'mp4' : 'webm',
          mimeType: chosenMime,
          hasAudio: audioIncluded
        });
        if (!started || !started.ok) {
          cleanupStreams();
          showToast(`⚠️ Could not create recording file: ${started && started.error ? started.error : 'Disk error'}`);
          return;
        }
        mainFileStarted = true;
        recordedBytesTotal = 0;
        lastDiskWarningLevel = 'ok';
        lastDiskToastAt = 0;
        currentFileName = started.fileName || (isNativeMp4 ? 'ZionCast-Service.mp4' : 'ZionCast-Service.webm');
        if (fileLabel) fileLabel.textContent = currentFileName;
        if (sizeEl) sizeEl.textContent = '0.0 MB saved';
        updateStorageStatus(started.availableBytes);

        chunkWriteChain = Promise.resolve();
        pendingChunkBytes = 0;
        chunkWriteFailure = null;
        const recOpts = { videoBitsPerSecond: videoBps };
        if (chosenMime) recOpts.mimeType = chosenMime;
        if (audioIncluded) recOpts.audioBitsPerSecond = 128000;

        recorder = new MediaRecorder(combinedStream, recOpts);
        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) {
            const blob = ev.data;
            pendingChunkBytes += blob.size;
            chunkWriteChain = chunkWriteChain.then(async () => {
              if (chunkWriteFailure) return;
              const ab = await blob.arrayBuffer();
              const res = await window.zionApi.tvRecChunk(new Uint8Array(ab));
              if (!res || !res.ok) {
                throw new Error(res && res.error ? res.error : 'Recording chunk could not be written.');
              }
              if (res && typeof res.bytes === 'number') {
                recordedBytesTotal = res.bytes;
                if (sizeEl) sizeEl.textContent = `${fmtBytes(res.bytes)} saved`;
              }
              if (res && Object.prototype.hasOwnProperty.call(res, 'availableBytes')) {
                updateStorageStatus(res.availableBytes);
              }
            }).catch((err) => {
              chunkWriteFailure = err instanceof Error ? err : new Error(String(err));
              showToast(`⚠️ Recording storage/write failure: ${chunkWriteFailure.message}`);
              if (isRecording && !stopPromise) stopRecording();
            }).finally(() => {
              pendingChunkBytes = Math.max(0, pendingChunkBytes - blob.size);
            });
            if (pendingChunkBytes > maxPendingChunkBytes && isRecording && !stopPromise) {
              showToast('⚠️ Recording write backlog exceeded the safe memory limit; stopping to preserve the saved file.');
              stopRecording();
            }
          }
        };
        recorder.onerror = (ev) => {
          chunkWriteFailure = (ev && ev.error) || new Error('MediaRecorder reported an encoding error.');
          stopRecording();
        };

        // If TV window is closed mid-recording, save cleanly instead of losing the file
        const vTrack = captureVideoStream.getVideoTracks()[0];
        if (vTrack) {
          vTrack.onended = () => {
            if (isRecording) stopRecording();
          };
        }

        isRecording = true;
        window.__zcTvRecordingActive = true;
        window.__zcTvRecordingNeedsCamAudio = (audioChoice === 'phone-auto' || audioChoice === 'phone-and-mic');
        window.__zcTvRecordingPaused = false;
        syncControlWcamPeersForLiveState();
        isPaused = false;
        elapsedMs = 0;
        lastTickTs = Date.now();
        recorder.start(1000);

        timerInterval = setInterval(() => {
          if (!isRecording) return;
          const now = Date.now();
          if (!isPaused) elapsedMs += (now - lastTickTs);
          lastTickTs = now;
          if (timerEl) timerEl.textContent = fmtHms(elapsedMs);
          if (headerLabel) headerLabel.textContent = isPaused ? `PAUSED ${fmtHms(elapsedMs)}` : `REC ${fmtHms(elapsedMs)}`;
        }, 500);

        syncRecUI();
        syncRemoteStatus();
        showToast(`⏺ Recording Live TV Output (${is1080 ? '1080p' : '720p'}${audioSummary || (audioIncluded ? ' + Audio' : '')})`);
      } catch (err) {
        cleanupStreams();
        isRecording = false;
        window.__zcTvRecordingActive = false;
        window.__zcTvRecordingPaused = false;
        syncControlWcamPeersForLiveState();
        isPaused = false;
        syncRecUI();
        syncRemoteStatus();
        showToast(`⚠️ Recording failed: ${err && err.message ? err.message : err}`);
        if (mainFileStarted && window.zionApi && window.zionApi.tvRecStop) {
          try {
            const partial = await window.zionApi.tvRecStop();
            mainFileStarted = false;
            if (partial && partial.fileName) {
              showToast(`⚠️ Recording startup failed; partial file preserved: ${partial.fileName}`);
            }
          } catch (stopErr) {
            console.error('[Recording Startup Cleanup]', stopErr);
          }
        }
      } finally {
        isStartingRecording = false;
        if (btnStart) btnStart.disabled = false;
      }
    }

    async function stopRecording() {
      if (stopPromise) return stopPromise;
      if (!isRecording && !recorder) return;
      stopPromise = (async () => {
        isRecording = false;
        window.__zcTvRecordingActive = false;
        window.__zcTvRecordingPaused = false;
        syncControlWcamPeersForLiveState();
        isPaused = false;
        const activeRec = recorder;
        recorder = null;

        if (activeRec && activeRec.state !== 'inactive') {
          await new Promise((resolve) => {
            let timeout = null;
            const finish = () => {
              if (timeout) clearTimeout(timeout);
              resolve();
            };
            activeRec.addEventListener('stop', finish, { once: true });
            activeRec.addEventListener('error', finish, { once: true });
            timeout = setTimeout(() => {
              if (!chunkWriteFailure) chunkWriteFailure = new Error('Timed out waiting for the recorder to finalize its last chunk.');
              finish();
            }, 15000);
            try { activeRec.stop(); } catch (err) {
              if (!chunkWriteFailure) chunkWriteFailure = err;
              finish();
            }
          });
        }
        await chunkWriteChain;
        cleanupStreams();

        isFinalizing = true;
        if (fileLabel) fileLabel.textContent = 'Finalizing recording file…';
        if (finalizingBar) finalizingBar.style.display = 'flex';
        if (finalizingText) finalizingText.textContent = 'Finalizing recording file…';
        if (btnSkipMp4) btnSkipMp4.disabled = false;
        let saved = null;
        if (window.zionApi && window.zionApi.tvRecStop) {
          try {
            saved = await window.zionApi.tvRecStop();
            mainFileStarted = false;
          } catch (err) {
            saved = { ok: false, error: err && err.message ? err.message : String(err) };
          }
        }
        isFinalizing = false;
        if (finalizingBar) finalizingBar.style.display = 'none';
        if (headerDiskAlert) headerDiskAlert.style.display = 'none';
        elapsedMs = 0;
        if (fileLabel) {
          fileLabel.textContent = saved && saved.fileName
            ? (saved.ok
              ? `Saved: ${saved.fileName} (${fmtBytes(saved.bytes)})${chunkWriteFailure ? ` — warning: ${chunkWriteFailure.message}` : ''}`
              : `Partial recording preserved: ${saved.fileName} — ${saved.error || 'finalization failed'}`)
            : 'Recording could not be finalized; check the recording folder.';
        }
        syncRecUI();
        syncRemoteStatus();
        await refreshRecentRecordings();
        if (saved && saved.ok && saved.fileName) {
          const tag = saved.transcoded ? ' (Converted to MP4)' : (saved.remuxed ? ' (MP4 iOS-Ready)' : '');
          showToast(`✅ Service Recording Saved${tag}: ${saved.fileName} (${fmtBytes(saved.bytes)})`);
          if (saved.warning) {
            showToast(`⚠️ ${saved.warning}`);
          }
          if (chunkWriteFailure) {
            showToast(`⚠️ Recording stopped with a recorder/write warning: ${chunkWriteFailure.message}`);
          }
        } else {
          showToast(`⚠️ Recording was not finalized successfully: ${saved && saved.error ? saved.error : 'Check the preserved partial file.'}`);
        }
        return saved;
      })();
      try {
        return await stopPromise;
      } finally {
        stopPromise = null;
      }
    }

    if (window.zionApi && window.zionApi.onTvRecFinalizationProgress) {
      window.zionApi.onTvRecFinalizationProgress((progress) => {
        if (!progress || !progress.active) {
          if (finalizingBar) finalizingBar.style.display = 'none';
          return;
        }
        isFinalizing = true;
        if (finalizingBar) finalizingBar.style.display = 'flex';
        const pct = Number.isFinite(progress.percent) ? ` ${progress.percent}%` : '';
        const spd = progress.speed ? ` (${progress.speed})` : '';
        const msg = `${progress.label || 'Finalizing MP4…'}${pct}${spd}`;
        if (finalizingText) finalizingText.textContent = msg;
        if (fileLabel) fileLabel.textContent = msg;
        if (headerLabel && !isRecording) headerLabel.textContent = `SAVING${pct}`;
        if (Object.prototype.hasOwnProperty.call(progress, 'availableBytes')) {
          updateStorageStatus(progress.availableBytes, { isFinalizing: true });
        }
      });
    }
    if (btnSkipMp4) {
      btnSkipMp4.addEventListener('click', async () => {
        btnSkipMp4.disabled = true;
        if (finalizingText) finalizingText.textContent = 'Stopping MP4 conversion and preserving original file…';
        if (window.zionApi && window.zionApi.tvRecCancelFinalization) {
          try { await window.zionApi.tvRecCancelFinalization(); } catch (_) {}
        }
      });
    }

    if (window.zionApi && window.zionApi.onTvRecShutdown) {
      window.zionApi.onTvRecShutdown(async () => {
        try {
          const startupDeadline = Date.now() + 30000;
          while (isStartingRecording && Date.now() < startupDeadline) {
            await new Promise(resolve => setTimeout(resolve, 100));
          }
          if (isStartingRecording) {
            console.warn('[Recording Shutdown] Startup did not settle before the 30-second shutdown deadline.');
          }
          if (isRecording || recorder) await stopRecording();
          else if (mainFileStarted && window.zionApi.tvRecStop) {
            await window.zionApi.tvRecStop();
            mainFileStarted = false;
          }
        } catch (err) {
          console.error('[Recording Shutdown Finalization]', err);
        } finally {
          if (window.zionApi.tvRecShutdownReady) await window.zionApi.tvRecShutdownReady();
        }
      });
    }

    btnOpenModal.addEventListener('click', () => {
      modal.classList.add('open');
      ensureControlOfflineWcamSse();
      updateStageMicStatusUI();
      refreshAudioInputs();
      refreshRecentRecordings();
      syncRecUI();
    });
    const btnStageMicQr = document.getElementById('btn-tv-rec-stage-mic-qr');
    const stageMicQrBox = document.getElementById('tv-rec-stage-mic-qr-box');
    const stageMicQrImg = document.getElementById('tv-rec-stage-mic-qr-img');
    const stageMicUrlEl = document.getElementById('tv-rec-stage-mic-url');
    if (btnStageMicQr && stageMicQrBox) {
      btnStageMicQr.addEventListener('click', async () => {
        ensureControlOfflineWcamSse();
        const isOpen = stageMicQrBox.style.display === 'flex';
        if (isOpen) {
          stageMicQrBox.style.display = 'none';
          return;
        }
        stageMicQrBox.style.display = 'flex';
        try {
          const info = (window.zionApi && window.zionApi.getRemoteInfo) ? await window.zionApi.getRemoteInfo() : state.wcamServerInfo;
          const ip = (info && (info.selectedIp || (info.localIps && info.localIps[0]) || info.ip)) || '127.0.0.1';
          const httpsPort = (info && info.httpsPort) ? info.httpsPort : 3443;
          const micUrl = `https://${ip}:${httpsPort}/mic`;
          if (stageMicUrlEl) {
            stageMicUrlEl.textContent = micUrl;
            stageMicUrlEl.style.cursor = 'pointer';
            stageMicUrlEl.title = 'Click to copy Stage Mic URL';
            stageMicUrlEl.onclick = () => {
              try {
                navigator.clipboard.writeText(micUrl);
                showToast(`📋 Copied Stage Mic URL: ${micUrl}`);
              } catch (_) {}
            };
          }
          if (stageMicQrImg && window.zionApi && window.zionApi.generateQrDataUrl) {
            const qrRes = await window.zionApi.generateQrDataUrl(micUrl);
            const qrDataUrl = typeof qrRes === 'string' ? qrRes : (qrRes && qrRes.dataUrl);
            if (qrDataUrl) {
              stageMicQrImg.src = qrDataUrl;
            }
          }
        } catch (_) {}
      });
    }
    if (btnStart) btnStart.addEventListener('click', startRecording);
    if (btnStop) btnStop.addEventListener('click', stopRecording);
    if (btnPause) {
      btnPause.addEventListener('click', () => {
        if (!recorder || !isRecording) return;
        try {
          if (!isPaused && recorder.state === 'recording') {
            recorder.pause();
            isPaused = true;
          } else if (isPaused && recorder.state === 'paused') {
            recorder.resume();
            isPaused = false;
            lastTickTs = Date.now();
          }
          window.__zcTvRecordingPaused = isPaused;
          syncRecUI();
          syncRemoteStatus();
        } catch (_) {}
      });
    }
    if (btnOpenFolder) {
      btnOpenFolder.addEventListener('click', () => {
        if (window.zionApi && window.zionApi.tvRecOpenFolder) {
          window.zionApi.tvRecOpenFolder('');
        }
      });
    }
  }

  function initAmbientWorshipPads() {
    const btnOpenPadsModal = document.getElementById('btn-open-pads-modal');
    const modalPads = document.getElementById('modal-pads');
    const nowPlayingText = document.getElementById('pad-now-playing');
    const toneDescText = document.getElementById('pad-tone-desc');
    const selectTone = document.getElementById('pad-select-tone');
    const selectOctave = document.getElementById('pad-select-octave');
    const volumeSlider = document.getElementById('pad-volume-slider');
    const volumeLabel = document.getElementById('pad-volume-label');
    const btnStopPad = document.getElementById('btn-pad-stop');
    const keyButtons = document.querySelectorAll('.pad-key-btn');
    const btnTabKeys = document.getElementById('btn-pad-tab-keys');
    const btnTabNaija = document.getElementById('btn-pad-tab-naija');
    const btnTabPraise = document.getElementById('btn-pad-tab-praise');
    const btnTabWorshipMix = document.getElementById('btn-pad-tab-worship-mix');
    const panelKeys = document.getElementById('pad-panel-keys');
    const panelNaija = document.getElementById('pad-panel-naija');
    const panelPraise = document.getElementById('pad-panel-praise');
    const panelWorshipMix = document.getElementById('pad-panel-worship-mix');
    const naijaGrid = document.getElementById('naija-inst-grid');
    const praiseGrid = document.getElementById('praise-loops-grid');
    const worshipMixGrid = document.getElementById('worship-mix-grid');
    const naijaSeekSlider = document.getElementById('naija-seek-slider');
    const naijaTimeCur = document.getElementById('naija-time-cur');
    const naijaTimeDur = document.getElementById('naija-time-dur');
    const btnNaijaPrev = document.getElementById('btn-naija-prev');
    const btnNaijaBack = document.getElementById('btn-naija-back');
    const btnNaijaPlayPause = document.getElementById('btn-naija-playpause');
    const btnNaijaFwd = document.getElementById('btn-naija-fwd');
    const btnNaijaNext = document.getElementById('btn-naija-next');

    const AUDIO_PLAYLISTS = {
      naija: { tracks: NIGERIAN_WORSHIP_INSTRUMENTALS, grid: naijaGrid, label: 'Pure Instruments' },
      praise: { tracks: PRAISE_AUDIO_LOOPS, grid: praiseGrid, label: 'Praise Loop' },
      worshipMix: { tracks: WORSHIP_MIX_TRACKS, grid: worshipMixGrid, label: 'Worship Mix' }
    };

    let activePlaylistKey = 'naija';
    let currentNaijaIdx = -1;
    let lastKnownDuration = 0;
    let isScrubbingNaija = false;

    const fmtSec = (s) => {
      const n = Math.max(0, Math.floor(Number(s) || 0));
      const h = Math.floor(n / 3600);
      const m = Math.floor((n % 3600) / 60);
      const sec = n % 60;
      const pad2 = (v) => String(v).padStart(2, '0');
      return h > 0 ? `${h}:${pad2(m)}:${pad2(sec)}` : `${m}:${pad2(sec)}`;
    };

    const padHeroDeck = document.getElementById('pad-hero-deck');
    const naijaTransportBar = document.getElementById('naija-transport-bar');
    const ICON_PLAY_SVG = '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><polygon points="6 4 20 12 6 20 6 4"></polygon></svg>';
    const ICON_PAUSE_SVG = '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16" rx="1"></rect><rect x="14" y="4" width="4" height="16" rx="1"></rect></svg>';

    const clearAllTrackHighlights = () => {
      [naijaGrid, praiseGrid, worshipMixGrid].forEach(g => {
        if (g) g.querySelectorAll('.naija-inst-card').forEach(c => c.classList.remove('playing'));
      });
    };

    const startAudioTrack = (listKey, idx) => {
      const playlist = AUDIO_PLAYLISTS[listKey] || AUDIO_PLAYLISTS.naija;
      const tracks = playlist.tracks;
      if (!tracks || !tracks.length) return;
      const safeIdx = ((idx % tracks.length) + tracks.length) % tracks.length;
      const track = tracks[safeIdx];
      activePlaylistKey = listKey;
      currentNaijaIdx = safeIdx;
      lastKnownDuration = 0;
      padSynth.stop();
      keyButtons.forEach(b => b.classList.remove('pad-active'));
      clearAllTrackHighlights();
      if (playlist.grid) {
        playlist.grid.querySelectorAll('.naija-inst-card').forEach((c, i) => c.classList.toggle('playing', i === safeIdx));
      }
      worshipInstPlayer.isPaused = false;
      worshipInstPlayer.playTrack(track);
      if (padHeroDeck) padHeroDeck.classList.add('is-playing');
      if (naijaTransportBar) naijaTransportBar.style.display = 'flex';
      if (btnNaijaPlayPause) btnNaijaPlayPause.innerHTML = ICON_PAUSE_SVG;
      if (naijaSeekSlider) naijaSeekSlider.value = '0';
      if (naijaTimeCur) naijaTimeCur.textContent = '0:00';
      if (naijaTimeDur) naijaTimeDur.textContent = '0:00';
      if (nowPlayingText) {
        nowPlayingText.textContent = track.title;
        nowPlayingText.style.color = '#f8fafc';
      }
      if (toneDescText) {
        toneDescText.textContent = `${track.style} • ${track.badge || ('Key ' + track.key)} • ${playlist.label}`;
      }
      if (btnOpenPadsModal) {
        btnOpenPadsModal.style.color = '#34d399';
        btnOpenPadsModal.style.borderColor = '#10b981';
      }
    };

    const startNaijaTrackByIndex = (idx) => startAudioTrack(activePlaylistKey, idx);

    if (btnNaijaPrev) btnNaijaPrev.addEventListener('click', () => {
      const len = (AUDIO_PLAYLISTS[activePlaylistKey]?.tracks || []).length || 1;
      startAudioTrack(activePlaylistKey, currentNaijaIdx <= 0 ? len - 1 : currentNaijaIdx - 1);
    });
    if (btnNaijaNext) btnNaijaNext.addEventListener('click', () => startAudioTrack(activePlaylistKey, currentNaijaIdx < 0 ? 0 : currentNaijaIdx + 1));
    if (btnNaijaBack) btnNaijaBack.addEventListener('click', () => worshipInstPlayer.seekBy(-15));
    if (btnNaijaFwd) btnNaijaFwd.addEventListener('click', () => worshipInstPlayer.seekBy(15));
    if (btnNaijaPlayPause) {
      btnNaijaPlayPause.addEventListener('click', () => {
        if (!worshipInstPlayer.activeTrack) {
          startNaijaTrackByIndex(currentNaijaIdx >= 0 ? currentNaijaIdx : 0);
          return;
        }
        const nextPaused = !worshipInstPlayer.isPaused;
        worshipInstPlayer.setPaused(nextPaused);
        btnNaijaPlayPause.innerHTML = nextPaused ? ICON_PLAY_SVG : ICON_PAUSE_SVG;
        if (padHeroDeck) padHeroDeck.classList.toggle('is-playing', !nextPaused);
      });
    }
    if (naijaSeekSlider) {
      naijaSeekSlider.addEventListener('mousedown', () => { isScrubbingNaija = true; });
      naijaSeekSlider.addEventListener('touchstart', () => { isScrubbingNaija = true; }, { passive: true });
      naijaSeekSlider.addEventListener('input', () => {
        if (lastKnownDuration > 0 && naijaTimeCur) {
          naijaTimeCur.textContent = fmtSec((Number(naijaSeekSlider.value) / 1000) * lastKnownDuration);
        }
      });
      const commitSeek = () => {
        isScrubbingNaija = false;
        if (lastKnownDuration > 0) {
          worshipInstPlayer.seekTo((Number(naijaSeekSlider.value) / 1000) * lastKnownDuration);
        }
      };
      naijaSeekSlider.addEventListener('change', commitSeek);
      naijaSeekSlider.addEventListener('mouseup', () => { isScrubbingNaija = false; });
    }

    window.addEventListener('message', (ev) => {
      const d = ev && ev.data;
      if (!d) return;
      if (d.type === 'yt-playing') {
        worshipInstPlayer.notifyYoutubePlaying();
        return;
      }
      if (d.type === 'yt-error') {
        worshipInstPlayer.notifyYoutubeError();
        return;
      }
      if (d.type !== 'yt-progress' || !worshipInstPlayer.isYoutubeMode) return;
      if (d.playerState === 1) {
        worshipInstPlayer.notifyYoutubePlaying();
      }
      if (typeof d.duration === 'number' && d.duration > 0) {
        lastKnownDuration = d.duration;
        if (naijaTimeDur) naijaTimeDur.textContent = fmtSec(d.duration);
      }
      if (!isScrubbingNaija && typeof d.currentTime === 'number') {
        if (naijaTimeCur) naijaTimeCur.textContent = fmtSec(d.currentTime);
        if (naijaSeekSlider && lastKnownDuration > 0) {
          naijaSeekSlider.value = String(Math.round((d.currentTime / lastKnownDuration) * 1000));
        }
      }
    });

    if (btnOpenPadsModal) {
      btnOpenPadsModal.addEventListener('click', () => {
        if (modalPads) modalPads.classList.add('open');
      });
    }

    const padTabs = [
      { btn: btnTabKeys, panel: panelKeys },
      { btn: btnTabNaija, panel: panelNaija },
      { btn: btnTabPraise, panel: panelPraise },
      { btn: btnTabWorshipMix, panel: panelWorshipMix }
    ];
    const activatePadTab = (targetBtn) => {
      padTabs.forEach(({ btn, panel }) => {
        const isActive = btn && btn === targetBtn;
        if (btn) btn.classList.toggle('active', !!isActive);
        if (panel) panel.style.display = isActive ? 'flex' : 'none';
      });
    };
    padTabs.forEach(({ btn }) => {
      if (btn) btn.addEventListener('click', () => activatePadTab(btn));
    });

    const renderAudioTrackGrid = (listKey) => {
      const playlist = AUDIO_PLAYLISTS[listKey];
      if (!playlist || !playlist.grid) return;
      playlist.grid.innerHTML = '';
      playlist.tracks.forEach((track, idx) => {
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'naija-inst-card';
        card.dataset.trackId = track.id;
        card.dataset.playlistKey = listKey;
        const badgeText = track.badge ? track.badge : `Key ${track.key}`;
        card.innerHTML = `
          <span class="naija-track-num">${String(idx + 1).padStart(2, '0')}</span>
          <span class="naija-track-main">
            <span class="naija-inst-title">${escapeHtml(track.title)}</span>
            <span class="naija-inst-meta">${escapeHtml(track.style)}</span>
          </span>
          <span class="naija-track-badges">
            <span class="naija-key-pill">${escapeHtml(badgeText)}</span>
          </span>
        `;
        card.addEventListener('click', () => {
          startAudioTrack(listKey, idx);
        });
        playlist.grid.appendChild(card);
      });
    };

    renderAudioTrackGrid('naija');
    renderAudioTrackGrid('praise');
    renderAudioTrackGrid('worshipMix');

    keyButtons.forEach(btn => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.key;
        if (!key) return;

        worshipInstPlayer.stop(true);
        clearAllTrackHighlights();
        keyButtons.forEach(b => b.classList.remove('pad-active'));
        btn.classList.add('pad-active');

        padSynth.playKey(key);
        if (padHeroDeck) padHeroDeck.classList.add('is-playing');
        if (naijaTransportBar) naijaTransportBar.style.display = 'none';
        if (nowPlayingText) {
          nowPlayingText.textContent = `Key of ${key} — Ambient Pad`;
          nowPlayingText.style.color = '#f8fafc';
        }
        if (toneDescText && selectTone) {
          toneDescText.textContent = selectTone.options[selectTone.selectedIndex].text;
        }
        if (btnOpenPadsModal) {
          btnOpenPadsModal.style.color = '#34d399';
          btnOpenPadsModal.style.borderColor = '#10b981';
        }
      });
    });

    if (btnStopPad) {
      btnStopPad.addEventListener('click', () => {
        padSynth.stop();
        worshipInstPlayer.stop(false);
        if (padHeroDeck) padHeroDeck.classList.remove('is-playing');
        if (naijaTransportBar) naijaTransportBar.style.display = 'none';
        keyButtons.forEach(b => b.classList.remove('pad-active'));
        clearAllTrackHighlights();
        if (nowPlayingText) {
          nowPlayingText.textContent = 'Silent — Select a Key, Loop, or Mix';
          nowPlayingText.style.color = '#94a3b8';
        }
        if (btnOpenPadsModal) {
          btnOpenPadsModal.style.color = '#a855f7';
          btnOpenPadsModal.style.borderColor = 'rgba(168, 85, 247, 0.35)';
        }
      });
    }

    if (selectTone) {
      selectTone.addEventListener('change', () => {
        padSynth.setTone(selectTone.value);
        if (toneDescText) {
          toneDescText.textContent = selectTone.options[selectTone.selectedIndex].text;
        }
      });
    }

    if (selectOctave) {
      selectOctave.addEventListener('change', () => {
        padSynth.setOctave(selectOctave.value);
      });
    }

    if (volumeSlider) {
      volumeSlider.addEventListener('input', () => {
        const val = parseInt(volumeSlider.value, 10);
        if (volumeLabel) volumeLabel.textContent = `${val}%`;
        padSynth.setVolume(val / 100);
        worshipInstPlayer.setVolume(val / 100);
      });
    }
  }

  // =========================================================================
  // 11h. PARALLEL DUAL-BIBLE SCRIPTURE COMPARISON CONTROLLER
  // =========================================================================
  async function loadSecondaryBibleData(version = 'rsv') {
    const safeVer = ['kjv', 'rsv', 'gnt'].includes(String(version).toLowerCase())
      ? String(version).toLowerCase()
      : 'rsv';

    secondaryBibleVersion = safeVer;

    if (bibleVersionsCache[safeVer]) {
      secondaryBibleDatabase = bibleVersionsCache[safeVer];
      return secondaryBibleDatabase;
    }

    let data = null;
    if (window.zionApi && window.zionApi.getBibleData) {
      data = await window.zionApi.getBibleData(safeVer);
    }
    if (!data) {
      try {
        const res = await fetch(`assets/bibles/${safeVer}.json`);
        data = await res.json();
      } catch (e) {
        console.warn(`Could not load secondary ${safeVer.toUpperCase()} Bible JSON:`, e);
      }
    }

    if (data && data.books) {
      bibleVersionsCache[safeVer] = data;
      secondaryBibleDatabase = data;
    }
    return secondaryBibleDatabase;
  }

  function initDualBibleComparison() {
    const compareToggle = document.getElementById('bible-compare-toggle');
    const secondaryWrap = document.getElementById('bible-compare-secondary-wrap');
    const secondarySelect = document.getElementById('bible-version-secondary');

    if (compareToggle) {
      compareToggle.addEventListener('change', async () => {
        isDualBibleCompare = compareToggle.checked;
        if (secondaryWrap) secondaryWrap.style.display = isDualBibleCompare ? 'flex' : 'none';
        if (isDualBibleCompare) {
          await loadSecondaryBibleData(secondarySelect ? secondarySelect.value : 'rsv');
        }
        doBibleLookup();
      });
    }

    if (secondarySelect) {
      secondarySelect.addEventListener('change', async () => {
        await loadSecondaryBibleData(secondarySelect.value);
        if (isDualBibleCompare) doBibleLookup();
      });
    }
  }

  // =========================================================================
  // 12. SERVICE ORDER TIMELINE (Right Panel)
  // =========================================================================
  let selectedServiceIndex = -1;

  function renderServiceOrderList() {
    serviceOrderList.innerHTML = '';
    serviceOrder.forEach((item, index) => {
      const row = document.createElement('div');
      row.className = 'service-timeline-item';
      if (index === selectedServiceIndex) row.classList.add('active');

      row.innerHTML = `
        <div class="timeline-index-num">${index + 1}</div>
        <div class="timeline-info">
          <span class="timeline-title">${escapeHtml(item.title)}</span>
          <span class="timeline-type-pill">${item.type}</span>
        </div>
      `;

      // Single-click: Load into Center Panel & Operator Preview
      row.addEventListener('click', () => {
        selectedServiceIndex = index;
        document.querySelectorAll('.service-timeline-item').forEach((r, i) => {
          r.classList.toggle('active', i === index);
        });
        loadPresentationItem(item.data, item.type, false);
      });

      // Double-clicking immediately loads item & goes LIVE!
      row.addEventListener('dblclick', () => {
        selectedServiceIndex = index;
        document.querySelectorAll('.service-timeline-item').forEach((r, i) => {
          r.classList.toggle('active', i === index);
        });
        loadPresentationItem(item.data, item.type, true);
      });

      serviceOrderList.appendChild(row);
    });
  }

  function addToServiceOrder(type, title, data) {
    serviceOrder.push({
      id: `svc-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      type,
      title,
      data
    });
    saveStoredLibrary();
    renderServiceOrderList();
  }

  function moveServiceItem(direction) {
    if (selectedServiceIndex < 0) return;
    const targetIdx = selectedServiceIndex + direction;
    if (targetIdx < 0 || targetIdx >= serviceOrder.length) return;

    const temp = serviceOrder[selectedServiceIndex];
    serviceOrder[selectedServiceIndex] = serviceOrder[targetIdx];
    serviceOrder[targetIdx] = temp;
    selectedServiceIndex = targetIdx;

    saveStoredLibrary();
    renderServiceOrderList();
  }

  function removeServiceItem() {
    if (selectedServiceIndex < 0) return;
    serviceOrder.splice(selectedServiceIndex, 1);
    if (selectedServiceIndex >= serviceOrder.length) {
      selectedServiceIndex = serviceOrder.length - 1;
    }
    saveStoredLibrary();
    renderServiceOrderList();
  }

  function clearAllServiceItems() {
    if (serviceOrder.length === 0) return;
    askConfirm('Clear entire Sunday Order of Service?', 'Clear Service Order', 'Clear All').then((yes) => {
      if (yes) {
        serviceOrder = [];
        selectedServiceIndex = -1;
        saveStoredLibrary();
        renderServiceOrderList();
        showToast('Order of Service cleared', 'info');
      }
    });
  }

  // =========================================================================
  // 13. MODALS, SONG BUILDER & OPENLP PARSER
  // =========================================================================
  function parseOpenLPLyrics(rawText) {
    const lines = rawText.split('\n');
    let title = 'Imported Worship Song';
    let author = '';
    const slides = [];

    let currentLabel = 'Verse 1';
    let currentBody = [];

    lines.forEach(line => {
      const trimmed = line.trim();
      if (!trimmed) {
        if (currentBody.length > 0) {
          slides.push({ label: currentLabel, body: currentBody.join('\n') });
          currentBody = [];
        }
        return;
      }

      // Metadata headers
      if (trimmed.toLowerCase().startsWith('title:')) {
        title = trimmed.substring(6).trim();
        return;
      }
      if (trimmed.toLowerCase().startsWith('author:')) {
        author = trimmed.substring(7).trim();
        return;
      }

      // Section labels such as [Verse 1], Chorus:, Stanza 2, or Pre-Chorus.
      const tagMatch = trimmed.match(/^\[?\s*(pre[\s-]?chorus|verse|chorus|stanza|bridge|refrain|intro|outro|ending|tag|v|c)\s*(\d*)\s*\]?\s*:?\s*$/i);
      if (tagMatch) {
        if (currentBody.length > 0) {
          slides.push({ label: currentLabel, body: currentBody.join('\n') });
          currentBody = [];
        }
        const labelKey = tagMatch[1].toLowerCase().replace(/[\s-]/g, '');
        const labelNames = {
          prechorus: 'Pre-Chorus',
          verse: 'Verse',
          chorus: 'Chorus',
          stanza: 'Stanza',
          bridge: 'Bridge',
          refrain: 'Refrain',
          intro: 'Intro',
          outro: 'Outro',
          ending: 'Ending',
          tag: 'Tag',
          v: 'Verse',
          c: 'Chorus'
        };
        currentLabel = `${labelNames[labelKey]}${tagMatch[2] ? ` ${tagMatch[2]}` : ''}`;
        return;
      }

      currentBody.push(line);
    });

    if (currentBody.length > 0) {
      slides.push({ label: currentLabel, body: currentBody.join('\n') });
    }

    return {
      id: `song-${Date.now()}`,
      title,
      author,
      ccli: '',
      slides: slides.length > 0 ? slides : [{ label: 'Lyrics', body: rawText }]
    };
  }

  let editingSongId = null;
  function openSongEditor(song = null) {
    editingSongId = song ? song.id : null;
    document.getElementById('modal-song-title').textContent = song ? 'Edit Worship Song' : 'Create Worship Song';
    document.getElementById('song-form-title').value = song ? song.title : '';
    document.getElementById('song-form-author').value = song ? (song.author || '') : '';
    document.getElementById('song-form-ccli').value = song ? (song.ccli || '') : '';

    if (song && song.slides) {
      const lyricsJoined = song.slides.map(s => `[${s.label}]\n${s.body}`).join('\n\n');
      document.getElementById('song-form-lyrics').value = lyricsJoined;
    } else {
      document.getElementById('song-form-lyrics').value = '';
    }

    modalSong.classList.add('open');
    focusInputSafely(document.getElementById('song-form-title'));
  }

  // =========================================================================
  // 14. EVENT LISTENERS
  // =========================================================================
  function attachEventListeners() {
    // Top Bar Dynamic Font Size Slider (Eliminates OpenLP Theme Friction)
    if (toolbarFontSize) {
      toolbarFontSize.addEventListener('input', (e) => {
        const val = parseInt(e.target.value, 10);
        state.fontSize = val;
        if (badgeFontSize) badgeFontSize.textContent = `${val}px`;
        broadcastDisplayState();
        triggerAutoSave();
      });
    }

    // Font Family
    if (toolbarFontFamily) {
      toolbarFontFamily.addEventListener('change', (e) => {
        state.fontFamily = e.target.value;
        broadcastDisplayState();
        triggerAutoSave();
      });
    }

    // Font Color
    if (toolbarFontColor) {
      toolbarFontColor.addEventListener('input', (e) => {
        state.fontColor = e.target.value;
        broadcastDisplayState();
        triggerAutoSave();
      });
    }

    // Stroke Outline Slider
    if (toolbarStrokeWidth) {
      toolbarStrokeWidth.addEventListener('input', (e) => {
        const val = parseInt(e.target.value, 10);
        state.strokeWidth = val;
        if (badgeStrokeWidth) badgeStrokeWidth.textContent = `${val}px`;
        broadcastDisplayState();
        triggerAutoSave();
      });
    }

    // Shadow Toggle
    if (btnToggleShadow) {
      btnToggleShadow.addEventListener('click', () => {
        state.dropShadow = !state.dropShadow;
        btnToggleShadow.style.borderColor = state.dropShadow ? 'var(--accent-gold)' : 'var(--border-subtle)';
        btnToggleShadow.style.color = state.dropShadow ? 'var(--accent-gold)' : 'var(--text-main)';
        broadcastDisplayState();
        triggerAutoSave();
      });
    }

    // Text Alignment
    if (btnAlignLeft) {
      btnAlignLeft.addEventListener('click', () => {
        state.textAlign = 'left';
        btnAlignLeft.style.borderColor = 'var(--accent-cyan)';
        if (btnAlignCenter) btnAlignCenter.style.borderColor = 'var(--border-subtle)';
        broadcastDisplayState();
        triggerAutoSave();
      });
    }
    if (btnAlignCenter) {
      btnAlignCenter.addEventListener('click', () => {
        state.textAlign = 'center';
        btnAlignCenter.style.borderColor = 'var(--accent-cyan)';
        if (btnAlignLeft) btnAlignLeft.style.borderColor = 'var(--border-subtle)';
        broadcastDisplayState();
        triggerAutoSave();
      });
    }

    // Master Audience Screen Brightness & Image Booster Quick Shortcut
    if (toolbarBrightness) {
      toolbarBrightness.addEventListener('input', (e) => {
        const val = parseInt(e.target.value, 10);
        state.brightness = isNaN(val) ? 100 : Math.max(0, Math.min(200, val));
        if (badgeBrightness) badgeBrightness.textContent = `${state.brightness}%`;
        broadcastDisplayState();
        triggerAutoSave();
      });
    }

    function resetBrightnessToFull() {
      state.brightness = 100;
      if (toolbarBrightness) toolbarBrightness.value = 100;
      if (badgeBrightness) badgeBrightness.textContent = '100%';
      broadcastDisplayState();
      triggerAutoSave();
    }

    if (labelBrightnessReset) {
      labelBrightnessReset.addEventListener('click', resetBrightnessToFull);
    }
    if (badgeBrightness) {
      badgeBrightness.addEventListener('click', resetBrightnessToFull);
    }

    // Fast Action Buttons: Blackout, Theme Only, Clear
    if (btnFastBlackout) {
      btnFastBlackout.addEventListener('click', toggleBlackout);
    }

    if (btnFastTheme) {
      btnFastTheme.addEventListener('click', toggleThemeOnly);
    }

    if (btnFastClear) {
      btnFastClear.addEventListener('click', toggleClearText);
    }

    // =========================================================================
    // ENHANCED NURSERY & CONGREGATION ALERT BANNER CONTROLS
    // =========================================================================
    const bannerInputText = document.getElementById('banner-input-text');
    const bannerCharCount = document.getElementById('banner-char-count');
    const bannerStatusBadge = document.getElementById('banner-modal-status-badge');
    const bannerModalPreview = document.getElementById('banner-modal-preview-banner');
    const bannerPreviewText = document.getElementById('banner-preview-text');
    const bannerPreviewIcon = document.getElementById('banner-preview-icon');
    const bannerDismissSelect = document.getElementById('banner-auto-dismiss-select');
    const bannerChipButtons = document.querySelectorAll('.banner-chip-btn');
    const bannerStyleButtons = document.querySelectorAll('.banner-style-btn');
    const bannerLayoutButtons = document.querySelectorAll('.banner-layout-btn');

    function updateBannerModalPreview() {
      const text = bannerInputText ? bannerInputText.value.trim() : '';
      if (bannerCharCount && bannerInputText) {
        bannerCharCount.textContent = `${bannerInputText.value.length} / 180`;
      }

      const style = state.bannerStyle || 'urgent-red';
      const layout = state.bannerLayout || 'bar';

      let icon = '📢';
      if (style === 'urgent-red') icon = '🚨';
      else if (style === 'amber-warning') icon = '⚠️';
      else if (style === 'royal-blue') icon = '📢';
      else if (style === 'celebration-green') icon = '🕊️';
      else if (style === 'obsidian-glass') icon = '✨';

      if (bannerPreviewIcon) bannerPreviewIcon.textContent = icon;
      if (bannerPreviewText) bannerPreviewText.textContent = text || 'Sample alert notification text here...';

      if (bannerModalPreview) {
        bannerModalPreview.className = `banner-preview-banner ${style} layout-${layout}`;
      }

      if (bannerStatusBadge) {
        if (state.bannerActive && state.bannerText) {
          bannerStatusBadge.textContent = 'LIVE ON AIR';
          bannerStatusBadge.className = 'badge-status-pill badge-live';
        } else {
          bannerStatusBadge.textContent = 'OFF AIR';
          bannerStatusBadge.className = 'badge-status-pill badge-idle';
        }
      }
    }

    if (bannerInputText) {
      bannerInputText.addEventListener('input', updateBannerModalPreview);
    }

    if (bannerChipButtons) {
      bannerChipButtons.forEach(chip => {
        chip.addEventListener('click', () => {
          const tmpl = chip.dataset.template || '';
          const chipStyle = chip.dataset.style || '';
          if (bannerInputText) bannerInputText.value = tmpl;
          if (chipStyle) {
            state.bannerStyle = chipStyle;
            bannerStyleButtons.forEach(btn => btn.classList.toggle('active', btn.dataset.style === chipStyle));
          }
          updateBannerModalPreview();
          if (bannerInputText) bannerInputText.focus();
        });
      });
    }

    if (bannerStyleButtons) {
      bannerStyleButtons.forEach(btn => {
        btn.addEventListener('click', () => {
          state.bannerStyle = btn.dataset.style || 'urgent-red';
          bannerStyleButtons.forEach(b => b.classList.toggle('active', b === btn));
          updateBannerModalPreview();
        });
      });
    }

    if (bannerLayoutButtons) {
      bannerLayoutButtons.forEach(btn => {
        btn.addEventListener('click', () => {
          state.bannerLayout = btn.dataset.layout || 'bar';
          bannerLayoutButtons.forEach(b => b.classList.toggle('active', b === btn));
          updateBannerModalPreview();
        });
      });
    }

    if (bannerDismissSelect) {
      bannerDismissSelect.addEventListener('change', () => {
        state.bannerAutoDismiss = parseInt(bannerDismissSelect.value, 10) || 0;
      });
    }

    // Alert Banner Modal Open
    if (btnOpenBanner) {
      btnOpenBanner.addEventListener('click', () => {
        if (modalBanner) modalBanner.classList.add('open');
        if (bannerInputText && state.bannerText) {
          bannerInputText.value = state.bannerText;
        }
        if (bannerDismissSelect && state.bannerAutoDismiss !== undefined) {
          bannerDismissSelect.value = String(state.bannerAutoDismiss);
        }
        bannerStyleButtons.forEach(btn => btn.classList.toggle('active', btn.dataset.style === state.bannerStyle));
        bannerLayoutButtons.forEach(btn => btn.classList.toggle('active', btn.dataset.layout === state.bannerLayout));
        updateBannerModalPreview();
        focusInputSafely(bannerInputText);
      });
    }

    const btnPubBanner = document.getElementById('btn-publish-banner');
    if (btnPubBanner) {
      btnPubBanner.addEventListener('click', () => {
        const text = bannerInputText ? bannerInputText.value.trim() : '';
        if (!text) {
          showToast('Please enter alert banner text first.', 'warning');
          flashInvalidInput(bannerInputText);
          return;
        }
        state.bannerText = text;
        state.bannerActive = true;
        if (btnOpenBanner) {
          btnOpenBanner.style.color = 'var(--accent-red)';
          btnOpenBanner.style.borderColor = 'var(--accent-red)';
          btnOpenBanner.style.boxShadow = '0 0 10px rgba(239, 68, 68, 0.4)';
        }
        if (window.zionApi && !state.displayOpen) {
          const targetScreenId = selectTargetScreen ? selectTargetScreen.value : null;
          window.zionApi.launchDisplay(targetScreenId).then(() => {
            updateTvStatusUI(true);
            setTimeout(() => broadcastDisplayState(), 200);
          });
        }
        if (modalBanner) modalBanner.classList.remove('open');
        broadcastDisplayState();
        triggerAutoSave();
      });
    }

    const btnClrBanner = document.getElementById('btn-clear-banner');
    if (btnClrBanner) {
      btnClrBanner.addEventListener('click', () => {
        state.bannerText = '';
        state.bannerActive = false;
        if (bannerInputText) bannerInputText.value = '';
        if (btnOpenBanner) {
          btnOpenBanner.style.color = 'var(--text-main)';
          btnOpenBanner.style.borderColor = 'var(--border-subtle)';
          btnOpenBanner.style.boxShadow = 'none';
        }
        if (modalBanner) modalBanner.classList.remove('open');
        broadcastDisplayState();
        triggerAutoSave();
      });
    }

    // TV Output Launch Button
    if (btnLaunchTv) btnLaunchTv.addEventListener('click', toggleTvOutput);

    // Target Screen Selector (OpenLP style)
    if (selectTargetScreen) {
      selectTargetScreen.addEventListener('change', (e) => {
        const targetId = e.target.value;
        if (window.zionApi) {
          window.zionApi.launchDisplay(targetId).then(() => {
            updateTvStatusUI(true);
            setTimeout(() => broadcastDisplayState(), 200);
          });
        }
      });
    }

    // Identify Screens (Flashes large numbers on displays)
    if (btnIdentifyScreens) {
      btnIdentifyScreens.addEventListener('click', () => {
        if (window.zionApi) {
          window.zionApi.identifyScreens();
        }
      });
    }

    // Snap Control Desk back to Laptop
    if (btnSnapLaptop) {
      btnSnapLaptop.addEventListener('click', () => {
        if (window.zionApi) {
          window.zionApi.moveControlToPrimary();
        }
      });
    }

    // Operator Go Live Button
    if (btnPushLive) {
      btnPushLive.addEventListener('click', () => {
        goLiveSlide(state.previewSlideIndex);
      });
    }

    // Slide Navigation
    if (btnSlideNext) btnSlideNext.addEventListener('click', nextSlide);
    if (btnSlidePrev) btnSlidePrev.addEventListener('click', prevSlide);

    // Library Tabs - Robust Multi-Tab Switcher
    const allTabBtns = document.querySelectorAll('.lib-tab-btn');
    const allPanes = document.querySelectorAll('.tab-pane-content');

    allTabBtns.forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        const tabId = btn.dataset.tab;
        if (!tabId) return;

        allTabBtns.forEach(b => b.classList.remove('active'));
        allPanes.forEach(p => p.classList.remove('active'));

        btn.classList.add('active');
        const targetPane = document.getElementById(tabId);
        if (targetPane) {
          targetPane.classList.add('active');
        }

        // Auto-refresh pane content & auto-focus primary search input when switching tabs
        if (tabId === 'tab-media') {
          renderMediaGallery(mediaSearchInput ? mediaSearchInput.value : '');
        } else if (tabId === 'tab-themes') {
          renderThemesPresetGrid();
        } else if (tabId === 'tab-songs') {
          renderSongsList(songsSearchInput ? songsSearchInput.value : '');
          focusInputSafely(songsSearchInput);
        } else if (tabId === 'tab-bibles') {
          if (!bibleDatabase) loadBibleData();
          focusInputSafely(bibleQuickSearch);
        } else if (tabId === 'tab-camera') {
          openCameraDisplaySection();
          enumerateVideoDevices(false);
        } else {
          if (state.cameraDisplaySectionOpen) {
            closeCameraDisplaySection();
          }
        }
      });
    });

    // Search filters
    if (songsSearchInput) {
      songsSearchInput.addEventListener('input', (e) => {
        onlineSongSearchRequestId++;
        renderSongsList(e.target.value);
      });
    }
    const btnSearchSongsOnline = document.getElementById('btn-search-songs-online');
    const modalSongSearchSettings = document.getElementById('modal-song-search-settings');
    const songSearchApiKeyInput = document.getElementById('song-search-api-key');
    const songSearchApiStatus = document.getElementById('song-search-api-status');
    let pendingOnlineSongQuery = '';

    const openSongSearchSettings = async () => {
      if (songSearchApiStatus) songSearchApiStatus.textContent = 'Checking saved key...';
      if (modalSongSearchSettings) modalSongSearchSettings.classList.add('open');
      focusInputSafely(songSearchApiKeyInput);
      try {
        const configured = await window.zionApi.getSongSearchApiKeyStatus();
        if (songSearchApiStatus) {
          songSearchApiStatus.textContent = configured
            ? 'A key is saved on this device. Enter another key to replace it.'
            : 'No API key is configured on this device.';
        }
      } catch (error) {
        console.error('Could not check song search key status:', error);
        if (songSearchApiStatus) songSearchApiStatus.textContent = error.message || 'Could not check the saved key.';
      }
    };

    const runOnlineSongSearch = async (query) => {
      const requestId = ++onlineSongSearchRequestId;
      renderOnlineSongSearchMessage(`🔍 Searching online lyrics for "${query}"...`);
      try {
        const results = await window.zionApi.searchSongsOnline(query);
        if (requestId !== onlineSongSearchRequestId) return;
        renderOnlineSongSearchResults(query, Array.isArray(results) ? results : []);
      } catch (error) {
        if (requestId !== onlineSongSearchRequestId) return;
        console.error('Online song search failed:', error);
        renderOnlineSongSearchMessage(error.message || 'Could not search online lyrics. Check your internet connection.', true);
        showToast(error.message || 'Could not search online lyrics.', 'error');
      }
    };

    if (btnSearchSongsOnline) {
      btnSearchSongsOnline.addEventListener('click', async () => {
        const query = songsSearchInput ? songsSearchInput.value.trim() : '';
        if (!query) {
          showToast('Type a song title or artist to search online.', 'warning');
          if (songsSearchInput) focusInputSafely(songsSearchInput);
          return;
        }
        await runOnlineSongSearch(query);
      });
    }
    if (songsSearchInput && btnSearchSongsOnline) {
      songsSearchInput.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') {
          event.preventDefault();
          btnSearchSongsOnline.click();
        }
      });
    }

    const btnSongSearchSettings = document.getElementById('btn-song-search-settings');
    if (btnSongSearchSettings) btnSongSearchSettings.addEventListener('click', openSongSearchSettings);

    const btnSaveSongSearchApiKey = document.getElementById('btn-save-song-search-api-key');
    if (btnSaveSongSearchApiKey) {
      btnSaveSongSearchApiKey.addEventListener('click', async () => {
        const apiKey = songSearchApiKeyInput ? songSearchApiKeyInput.value.trim() : '';
        if (!apiKey) {
          showToast('Enter your Brave Search API key.', 'warning');
          focusInputSafely(songSearchApiKeyInput);
          return;
        }

        btnSaveSongSearchApiKey.disabled = true;
        try {
          await window.zionApi.saveSongSearchApiKey(apiKey);
          if (songSearchApiKeyInput) songSearchApiKeyInput.value = '';
          if (modalSongSearchSettings) modalSongSearchSettings.classList.remove('open');
          showToast('Search API key saved securely on this device.', 'success');
          const query = pendingOnlineSongQuery;
          pendingOnlineSongQuery = '';
          if (query) await runOnlineSongSearch(query);
        } catch (error) {
          console.error('Could not save search API key:', error);
          if (songSearchApiStatus) songSearchApiStatus.textContent = error.message || 'Could not save the API key.';
          showToast(error.message || 'Could not save the API key.', 'error');
        } finally {
          btnSaveSongSearchApiKey.disabled = false;
        }
      });
    }

    const btnGetBraveSearchApiKey = document.getElementById('btn-get-brave-search-api-key');
    if (btnGetBraveSearchApiKey) {
      btnGetBraveSearchApiKey.addEventListener('click', async () => {
        try {
          await window.zionApi.openExternalUrl('https://brave.com/search/api/');
        } catch (error) {
          console.error('Could not open Brave Search API page:', error);
          showToast('Could not open the Brave Search API page.', 'error');
        }
      });
    }
    if (customSearchInput) customSearchInput.addEventListener('input', (e) => renderCustomSlidesList(e.target.value));


    // Camera Studio & Video Switcher Buttons
    
    // Viewfinder Action Buttons: STRICT TV CONTROL
    // Sidebar Open Studio Button
    const btnSidebarStudio = document.getElementById('btn-sidebar-open-studio');
    if (btnSidebarStudio) {
      btnSidebarStudio.addEventListener('click', () => {
        openCameraDisplaySection();
      });
    }

    const btnRefreshDevs = document.getElementById('btn-refresh-devices');
    if (btnRefreshDevs) {
      btnRefreshDevs.addEventListener('click', () => {
        enumerateVideoDevices(true);
      });
    }

    const btnVfAddPreacher = document.getElementById('btn-vf-add-preacher') || document.getElementById('btn-vf-take-live');
    if (btnVfAddPreacher) {
      btnVfAddPreacher.addEventListener('click', () => {
        const devId = selectedViewfinderDeviceId || state.cameraDeviceId;
        const allSrc = getAllCameraSources();
        const src = allSrc.find(s => s.id === devId) || allSrc[0];
        if (src) {
          switchCameraSource(src.id, src.rawLabel || src.cleanName, 'preacher');
        } else {
          updateCameraMode('preacher');
        }
      });
    }

    const btnVfAddWorship = document.getElementById('btn-vf-add-worship') || document.getElementById('btn-vf-worship-bg');
    if (btnVfAddWorship) {
      btnVfAddWorship.addEventListener('click', () => {
        const devId = selectedViewfinderDeviceId || state.cameraDeviceId;
        const allSrc = getAllCameraSources();
        const src = allSrc.find(s => s.id === devId) || allSrc[0];
        if (src) {
          switchCameraSource(src.id, src.rawLabel || src.cleanName, 'background');
        } else {
          updateCameraMode('background');
        }
      });
    }

    const btnVfRemoveTv = document.getElementById('btn-vf-remove-tv') || document.getElementById('btn-vf-cam-off');
    if (btnVfRemoveTv) {
      btnVfRemoveTv.addEventListener('click', () => {
        updateCameraMode('none');
        showToast('⏹️ Camera removed from congregation TV');
      });
    }


    const btnModePresentation = document.getElementById('mode-switch-presentation');
    const btnModeStudio = document.getElementById('mode-switch-studio');
    if (btnModePresentation) {
      btnModePresentation.addEventListener('click', () => {
        if (state.cameraDisplaySectionOpen) {
          closeCameraDisplaySection();
        }
      });
    }
    if (btnModeStudio) {
      btnModeStudio.addEventListener('click', () => {
        if (!state.cameraDisplaySectionOpen) {
          openCameraDisplaySection();
          enumerateVideoDevices(false);
        }
      });
    }

    const btnOpenCamStudio = document.getElementById('btn-open-camera-studio');
    if (btnOpenCamStudio) {
      btnOpenCamStudio.addEventListener('click', () => {
        if (state.cameraDisplaySectionOpen) {
          closeCameraDisplaySection();
        } else {
          openCameraDisplaySection();
          enumerateVideoDevices(false);
        }
      });
    }

    const btnOpenCamWallLeft = document.getElementById('btn-open-cam-wall-left');
    if (btnOpenCamWallLeft) {
      btnOpenCamWallLeft.addEventListener('click', openCameraDisplaySection);
    }

    const btnCamViewClose = document.getElementById('btn-cam-view-close');
    if (btnCamViewClose) {
      btnCamViewClose.addEventListener('click', closeCameraDisplaySection);
    }

    const btnCamFade = document.getElementById('btn-cam-fade-toggle');
    if (btnCamFade) {
      state.cameraFade = localStorage.getItem('zioncast_cam_fade') !== '0';
      const paintFade = () => {
        const b = document.getElementById('cam-fade-tb-badge');
        if (b) { b.textContent = state.cameraFade ? 'ON' : 'OFF'; b.classList.toggle('off', !state.cameraFade); }
      };
      paintFade();
      btnCamFade.addEventListener('click', () => {
        state.cameraFade = !state.cameraFade;
        localStorage.setItem('zioncast_cam_fade', state.cameraFade ? '1' : '0');
        paintFade();
        broadcastDisplayState();
        showToast(state.cameraFade ? 'Camera fade ON' : 'Camera fade OFF (instant cut)');
      });
    }

    const btnCamViewRefresh = document.getElementById('btn-cam-view-refresh');
    if (btnCamViewRefresh) {
      btnCamViewRefresh.addEventListener('click', async () => {
        await fetchWcamServerInfo();
        enumerateVideoDevices(true);
        if (state.cameraDisplaySectionOpen) renderCameraDisplaySection();
        showToast('🔄 Rescanning connected cameras...');
      });
    }

    const btnCamViewPreacher = document.getElementById('btn-cam-view-preacher');
    if (btnCamViewPreacher) {
      btnCamViewPreacher.addEventListener('click', () => updateCameraMode('preacher'));
    }

    const btnCamViewWorship = document.getElementById('btn-cam-view-worship');
    if (btnCamViewWorship) {
      btnCamViewWorship.addEventListener('click', () => updateCameraMode('background'));
    }

    const btnCamViewOff = document.getElementById('btn-cam-view-off');
    if (btnCamViewOff) {
      btnCamViewOff.addEventListener('click', () => updateCameraMode('none'));
    }

    // Bible Version Switcher & Selectors
    if (bibleVersionSelect) {
      bibleVersionSelect.addEventListener('change', async (e) => {
        await loadBibleData(e.target.value);
        if (bibleResearchActiveQuery) {
          runBibleTopicResearch(bibleResearchActiveQuery, { limit: bibleResearchLimit, silentPreview: true });
        }
        triggerAutoSave();
      });
    }
    if (bibleBookSelect) bibleBookSelect.addEventListener('change', () => updateChapterDropdown(false));
    if (bibleChapterSelect) bibleChapterSelect.addEventListener('change', () => updateVerseDropdown(false));
    if (bibleVerseSelect) bibleVerseSelect.addEventListener('change', () => doBibleLookup());
    if (btnBibleLookup) btnBibleLookup.addEventListener('click', () => doBibleLookup());
    if (bibleQuickSearch) {
      bibleQuickSearch.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') doBibleLookup();
      });
    }

    // Smart Scripture Research & Topic Search Controls
    if (btnBibleTopicSearch) {
      btnBibleTopicSearch.addEventListener('click', () => runBibleTopicResearch());
    }
    if (btnBibleTopicClear) {
      btnBibleTopicClear.addEventListener('click', () => {
        if (bibleTopicSearch) bibleTopicSearch.value = '';
        bibleResearchActiveQuery = '';
        btnBibleTopicClear.style.display = 'none';
        document.querySelectorAll('.bible-topic-chip').forEach(c => c.classList.remove('active'));
        doBibleLookup('');
      });
    }
    if (bibleTopicSearch) {
      bibleTopicSearch.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          if (bibleTopicDebounceTimer) clearTimeout(bibleTopicDebounceTimer);
          runBibleTopicResearch();
        } else if (e.key === 'Escape') {
          bibleTopicSearch.value = '';
          bibleResearchActiveQuery = '';
          if (btnBibleTopicClear) btnBibleTopicClear.style.display = 'none';
          document.querySelectorAll('.bible-topic-chip').forEach(c => c.classList.remove('active'));
          doBibleLookup('');
        }
      });
      bibleTopicSearch.addEventListener('input', () => {
        const val = bibleTopicSearch.value.trim();
        if (btnBibleTopicClear) btnBibleTopicClear.style.display = val.length > 0 ? 'inline-flex' : 'none';
        if (bibleTopicDebounceTimer) clearTimeout(bibleTopicDebounceTimer);
        if (val.length === 0) {
          bibleResearchActiveQuery = '';
          document.querySelectorAll('.bible-topic-chip').forEach(c => c.classList.remove('active'));
          doBibleLookup('');
          return;
        }
        if (val.length >= 3) {
          bibleTopicDebounceTimer = setTimeout(() => {
            runBibleTopicResearch(val, { limit: 50, silentPreview: true });
          }, 260);
        }
      });
    }
    document.querySelectorAll('[data-bible-testament]').forEach((btn) => {
      btn.addEventListener('click', () => {
        bibleResearchTestament = btn.dataset.bibleTestament || 'all';
        document.querySelectorAll('[data-bible-testament]').forEach(b => {
          b.classList.toggle('active', (b.dataset.bibleTestament || 'all') === bibleResearchTestament);
        });
        if (bibleResearchActiveQuery) {
          runBibleTopicResearch(bibleResearchActiveQuery, { limit: bibleResearchLimit, silentPreview: true });
        }
      });
    });
    document.querySelectorAll('[data-bible-topic]').forEach((chip) => {
      chip.addEventListener('click', () => {
        const topic = chip.dataset.bibleTopic || '';
        if (bibleTopicSearch) bibleTopicSearch.value = topic;
        runBibleTopicResearch(topic, { limit: 50 });
      });
    });

    // Camera hardware dropdown
    if (cameraDeviceSelect) {
      cameraDeviceSelect.addEventListener('change', (e) => {
        state.cameraDeviceId = e.target.value;
        const found = state.videoDevices.find(d => d.deviceId === state.cameraDeviceId);
        state.cameraDeviceLabel = found ? (found.label || '') : '';
        if (state.cameraEnabled) updateCameraMode(state.cameraMode);
        triggerAutoSave();
      });
    }
    if (btnRefreshDevices) btnRefreshDevices.addEventListener('click', () => enumerateVideoDevices(true));

    camModeButtons.forEach(btn => {
      btn.addEventListener('click', () => {
        updateCameraMode(btn.dataset.mode);
      });
    });

    if (cameraDimmerSlider) {
      cameraDimmerSlider.addEventListener('input', (e) => {
        const val = parseFloat(e.target.value);
        state.cameraOpacity = val;
        if (badgeCameraDimmer) badgeCameraDimmer.textContent = `${Math.round(val * 100)}%`;
        broadcastDisplayState();
        triggerAutoSave();
      });
    }

    // Browse custom background file (any video or any image)
    if (btnPickCustomBg) {
      btnPickCustomBg.addEventListener('click', async () => {
        if (window.zionApi && window.zionApi.openFileDialog) {
          const res = await window.zionApi.openFileDialog({
            title: 'Select Background Video or Image',
            filters: [
              { name: 'All Media Files (Images & Videos)', extensions: [...ALL_IMAGE_EXTS, ...ALL_VIDEO_EXTS] },
              { name: 'All Videos', extensions: [...ALL_VIDEO_EXTS] },
              { name: 'All Images', extensions: [...ALL_IMAGE_EXTS] },
              { name: 'All Files (*.*)', extensions: ['*'] }
            ]
          });
          if (res && !res.canceled && res.filePaths.length > 0) {
            const filePath = res.filePaths[0];
            const isVideo = isVideoFile(filePath);
            state.backgroundType = isVideo ? 'video' : 'image';
            state.customBgUrl = filePath;
            broadcastDisplayState();
            triggerAutoSave();
          }
        }
      });
    }

    // Service Title Input
    if (serviceTitleInput) {
      serviceTitleInput.addEventListener('input', () => {
        triggerAutoSave();
      });
    }

    // Service Timeline Reordering Buttons
    if (btnServiceMoveUp) btnServiceMoveUp.addEventListener('click', () => moveServiceItem(-1));
    if (btnServiceMoveDown) btnServiceMoveDown.addEventListener('click', () => moveServiceItem(1));
    if (btnServiceRemove) btnServiceRemove.addEventListener('click', removeServiceItem);
    if (btnServiceClear) btnServiceClear.addEventListener('click', clearAllServiceItems);

    // Save & Load Service Order
    if (btnSaveService) {
      btnSaveService.addEventListener('click', async () => {
        if (window.zionApi && window.zionApi.saveFileDialog) {
          const res = await window.zionApi.saveFileDialog({
            title: 'Save ZionCast Service Order',
            defaultPath: `${serviceTitleInput ? serviceTitleInput.value.replace(/\s+/g, '_') : 'ServiceOrder'}.json`
          });
          if (res && !res.canceled && res.filePath) {
            await window.zionApi.writeFile(res.filePath, JSON.stringify({
              title: serviceTitleInput ? serviceTitleInput.value : 'Service Order',
              items: serviceOrder
            }, null, 2));
            showToast('Service order saved successfully!', 'success');
          }
        }
      });
    }

    if (btnLoadService) {
      btnLoadService.addEventListener('click', async () => {
        if (window.zionApi && window.zionApi.openFileDialog) {
          const res = await window.zionApi.openFileDialog({
            title: 'Load ZionCast Service Order',
            filters: [{ name: 'Service Order JSON', extensions: ['json'] }]
          });
          if (res && !res.canceled && res.filePaths.length > 0) {
            const fileRes = await window.zionApi.readFile(res.filePaths[0]);
            if (fileRes.success) {
              try {
                const parsed = JSON.parse(fileRes.data);
                if (parsed.items) {
                  serviceOrder = parsed.items;
                  if (parsed.title && serviceTitleInput) serviceTitleInput.value = parsed.title;
                  saveStoredLibrary();
                  renderServiceOrderList();
                  showToast(`Loaded "${parsed.title || 'Service Order'}"`, 'success');
                }
              } catch (err) {
                showToast('Failed to parse service file: ' + err.message, 'error');
              }
            }
          }
        }
      });
    }

    // Modals Open Buttons
    const btnAddSongModal = document.getElementById('btn-add-song-modal');
    if (btnAddSongModal) btnAddSongModal.addEventListener('click', () => openSongEditor(null));

    const btnImportSongModal = document.getElementById('btn-import-song-modal');
    if (btnImportSongModal) btnImportSongModal.addEventListener('click', () => {
      const titleInput = document.getElementById('import-song-title');
      const authorInput = document.getElementById('import-song-author');
      const lyricsInput = document.getElementById('import-raw-text');
      if (titleInput) titleInput.value = songsSearchInput ? songsSearchInput.value.trim() : '';
      if (authorInput) authorInput.value = '';
      if (lyricsInput) lyricsInput.value = '';
      if (modalImport) modalImport.classList.add('open');
      focusInputSafely(titleInput);
    });

    const openCustomAnnouncementModal = () => {
      if (modalCustom) modalCustom.classList.add('open');
      focusInputSafely(document.getElementById('custom-form-title'));
    };

    const btnAddCustomModal = document.getElementById('btn-add-custom-modal');
    if (btnAddCustomModal) btnAddCustomModal.addEventListener('click', openCustomAnnouncementModal);

    const btnQuickAnnouncement = document.getElementById('btn-quick-announcement');
    if (btnQuickAnnouncement) btnQuickAnnouncement.addEventListener('click', openCustomAnnouncementModal);

    // Modal Close buttons
    document.querySelectorAll('[data-close]').forEach(btn => {
      btn.addEventListener('click', () => {
        const modalId = btn.dataset.close;
        const targetModal = document.getElementById(modalId);
        if (targetModal) targetModal.classList.remove('open');
      });
    });

    // Save Song Handler
    const btnSaveSong = document.getElementById('btn-save-song');
    if (btnSaveSong) {
      btnSaveSong.addEventListener('click', () => {
        const title = (document.getElementById('song-form-title')?.value || '').trim();
        const author = (document.getElementById('song-form-author')?.value || '').trim();
        const ccli = (document.getElementById('song-form-ccli')?.value || '').trim();
        const rawLyrics = (document.getElementById('song-form-lyrics')?.value || '').trim();

        if (!title) {
          showToast('Please enter a song title.', 'warning');
          flashInvalidInput(document.getElementById('song-form-title'));
          return;
        }

        const parsed = parseOpenLPLyrics(`Title: ${title}\nAuthor: ${author}\n\n${rawLyrics}`);
        parsed.ccli = ccli;

        if (editingSongId) {
          const idx = songsLibrary.findIndex(s => s.id === editingSongId);
          if (idx !== -1) songsLibrary[idx] = { ...parsed, id: editingSongId };
        } else {
          songsLibrary.unshift(parsed);
        }

        saveStoredLibrary();
        renderSongsList(songsSearchInput ? songsSearchInput.value : '');
        if (modalSong) modalSong.classList.remove('open');
      });
    }

    // Parse & Import Song Handler
    const btnParseImport = document.getElementById('btn-parse-import');
    if (btnParseImport) {
      btnParseImport.addEventListener('click', () => {
        const raw = (document.getElementById('import-raw-text')?.value || '').trim();
        if (!raw) {
          showToast('Paste the song lyrics before importing.', 'warning');
          focusInputSafely(document.getElementById('import-raw-text'));
          return;
        }
        const parsed = parseOpenLPLyrics(raw);
        const title = (document.getElementById('import-song-title')?.value || '').trim();
        const author = (document.getElementById('import-song-author')?.value || '').trim();
        if (title) parsed.title = title;
        if (author) parsed.author = author;
        songsLibrary.unshift(parsed);
        saveStoredLibrary();
        renderSongsList(songsSearchInput ? songsSearchInput.value : '');
        if (modalImport) modalImport.classList.remove('open');
        showToast(`Imported "${parsed.title}" (${parsed.slides.length} slides)`, 'success');
      });
    }

    // Save Custom Slide Handler
    const btnSaveCustomSlide = document.getElementById('btn-save-custom-slide');
    if (btnSaveCustomSlide) {
      btnSaveCustomSlide.addEventListener('click', () => {
        const title = (document.getElementById('custom-form-title')?.value || '').trim();
        const subtitle = (document.getElementById('custom-form-subtitle')?.value || '').trim();
        const content = (document.getElementById('custom-form-content')?.value || '').trim();
        const theme = document.getElementById('custom-form-theme')?.value || 'celestial-clouds';

        if (!title) {
          showToast('Please enter a title for the announcement slide.', 'warning');
          flashInvalidInput(document.getElementById('custom-form-title'));
          return;
        }

        const chunks = content.split(/\n\s*\n/).filter(c => c.trim().length > 0);
        const headerBlock = subtitle ? `${title}\n${subtitle}` : title;
        const slides = chunks.map((chunk, i) => ({
          label: chunks.length > 1 ? `Slide ${i + 1}` : (subtitle || 'Notice'),
          title: title,
          subtitle: subtitle,
          body: `${headerBlock}\n\n${chunk}`
        }));

        const newCustom = {
          id: `custom-${Date.now()}`,
          title,
          subtitle,
          theme,
          slides: slides.length > 0 ? slides : [{
            label: subtitle || 'Notice',
            title: title,
            subtitle: subtitle,
            body: subtitle ? `${title}\n\n${subtitle}` : title
          }]
        };

        customSlidesLibrary.unshift(newCustom);
        saveStoredLibrary();
        renderCustomSlidesList(customSearchInput ? customSearchInput.value : '');
        renderMediaGallery(mediaSearchInput ? mediaSearchInput.value : '');
        if (modalCustom) modalCustom.classList.remove('open');

        // Reset form inputs for next slide
        const titleEl = document.getElementById('custom-form-title');
        const subEl = document.getElementById('custom-form-subtitle');
        const contEl = document.getElementById('custom-form-content');
        if (titleEl) titleEl.value = '';
        if (subEl) subEl.value = '';
        if (contEl) contEl.value = '';

        // Automatically load newly created announcement into operator desk preview!
        loadPresentationItem(newCustom, 'custom', false);
        showToast(`Saved announcement "${title}"`, 'success');
      });
    }

    // Electron display status changes
    if (window.zionApi && window.zionApi.onDisplayStatusUpdate) {
      window.zionApi.onDisplayStatusUpdate((info) => {
        updateTvStatusUI(info.isOpen);
      const btnExt = document.getElementById('btn-extend-displays');
      if (btnExt) {
        btnExt.style.display = (state.displays.length <= 1) ? 'inline-flex' : 'none';
      }
      });
    }

    if (window.zionApi && window.zionApi.onDisplaysChanged) {
      window.zionApi.onDisplaysChanged(() => {
        queryDisplays();
      });
    }

    // Initialize Theme Builder, Upload Media, Camera Studio, YouTube Player, and Mobile Remote
    initThemeBuilderModal();
    initUploadMediaModal();
    initDroidCamStudio();
    initYouTubeModal();
    initRemoteModal();
    initRemoteActionListener();
    initStageModal();
    initCountdownTimer();
    initDualBibleComparison();
    initAmbientWorshipPads();
    initTvServiceRecorder();
    initAudioOutputRouting();
    initCrewMeetStudio();
    if (serviceTitleInput) {
      serviceTitleInput.addEventListener('input', () => {
        triggerAutoSave();
        syncRemoteStatus();
      });
    }
    setTimeout(() => syncRemoteStatus(true), 500);
  }

  // =========================================================================
  // 15. KEYBOARD SHORTCUTS
  // =========================================================================
  function attachKeyboardShortcuts() {
    window.addEventListener('keydown', (e) => {
      // Never intercept Ctrl/Cmd/Alt shortcuts (e.g. Ctrl+C, Ctrl+V, Ctrl+A)
      if (e.ctrlKey || e.metaKey || e.altKey) {
        return;
      }

      // Close topmost open modal on Escape; never fire live presentation hotkeys while a modal is open!
      const openModals = document.querySelectorAll('.modal-overlay.open');
      if (openModals.length > 0) {
        if (e.key === 'Escape') {
          const topModal = openModals[openModals.length - 1];
          if (topModal && topModal.id !== 'modal-confirm-dialog') {
            e.preventDefault();
            topModal.classList.remove('open');
          }
        }
        return;
      }

      // Don't trigger presentation hotkeys while typing in inputs, textareas, selects, or editable areas
      const targetEl = e.target;
      const isInput = (targetEl && (targetEl.tagName === 'INPUT' || targetEl.tagName === 'TEXTAREA' || targetEl.tagName === 'SELECT' || targetEl.isContentEditable)) ||
                      (document.activeElement && (document.activeElement.tagName === 'INPUT' || document.activeElement.tagName === 'TEXTAREA' || document.activeElement.tagName === 'SELECT' || document.activeElement.isContentEditable));
      if (isInput) {
        return;
      }

      switch (e.key) {
        case 'ArrowRight':
        case ' ': // Spacebar
          e.preventDefault();
          nextSlide();
          break;

        case 'ArrowLeft':
          e.preventDefault();
          prevSlide();
          break;

        case 'b':
        case 'B':
          e.preventDefault();
          state.blackout = !state.blackout;
          btnFastBlackout.classList.toggle('active-blackout', state.blackout);
          broadcastDisplayState();
          break;

        case 'c':
        case 'C':
          e.preventDefault();
          state.clearText = !state.clearText;
          btnFastClear.classList.toggle('active-clear', state.clearText);
          broadcastDisplayState();
          break;

        case 't':
        case 'T':
          e.preventDefault();
          state.themeOnly = !state.themeOnly;
          btnFastTheme.classList.toggle('active-theme', state.themeOnly);
          broadcastDisplayState();
          break;

        case 'F11':
          e.preventDefault();
          if (window.zionApi && window.zionApi.toggleFullscreen) {
            window.zionApi.toggleFullscreen();
          }
          break;
      }
    });

    // =========================================================================
    // AUTOMATIC IN-APP UPDATE CHECKER
    // =========================================================================
    const btnCheckUpdates = document.getElementById('btn-check-updates');
    const updateBadgeIcon = document.getElementById('update-badge-icon');
    const updateBadgeText = document.getElementById('update-badge-text');
    const modalUpdate = document.getElementById('modal-update');
    const updateModalTitle = document.getElementById('update-modal-title');
    const updateModalSubtitle = document.getElementById('update-modal-subtitle');
    const updateModalNotesWrap = document.getElementById('update-modal-notes-wrap');
    const updateModalNotes = document.getElementById('update-modal-notes');
    const btnDownloadUpdate = document.getElementById('btn-download-update');

    async function performUpdateCheck(manual = false) {
      if (!window.zionApi || !window.zionApi.checkForUpdates) return;

      if (manual) {
        if (updateBadgeIcon) updateBadgeIcon.textContent = '⏳';
        if (updateBadgeText) updateBadgeText.textContent = 'Checking...';
        if (modalUpdate) modalUpdate.classList.add('open');
        if (updateModalTitle) updateModalTitle.textContent = 'Checking for updates...';
        if (updateModalSubtitle) updateModalSubtitle.textContent = 'Connecting to GitHub...';
        if (updateModalNotesWrap) updateModalNotesWrap.style.display = 'none';
        if (btnDownloadUpdate) btnDownloadUpdate.style.display = 'none';
      }

      try {
        const res = await window.zionApi.checkForUpdates();
        if (res && res.success) {
          if (res.hasUpdate) {
            if (updateBadgeIcon) updateBadgeIcon.textContent = '🚀';
            if (updateBadgeText) updateBadgeText.textContent = `Update v${res.latestVersion}`;
            if (btnCheckUpdates) {
              btnCheckUpdates.style.color = '#ffffff';
              btnCheckUpdates.style.background = 'linear-gradient(135deg, #d97706, #f59e0b)';
              btnCheckUpdates.style.borderColor = '#fbbf24';
              btnCheckUpdates.style.boxShadow = '0 0 12px rgba(245, 158, 11, 0.5)';
            }

            if (updateModalTitle) updateModalTitle.textContent = `🚀 Update Available: v${res.latestVersion}!`;
            if (updateModalSubtitle) updateModalSubtitle.textContent = `Current installed: v${res.currentVersion} • Latest release: v${res.latestVersion}`;
            if (res.releaseNotes && updateModalNotes) {
              updateModalNotes.textContent = res.releaseNotes;
              if (updateModalNotesWrap) updateModalNotesWrap.style.display = 'block';
            }
            if (btnDownloadUpdate) {
              btnDownloadUpdate.style.display = 'inline-flex';
              btnDownloadUpdate.textContent = '⬇️ Download v' + res.latestVersion;
              btnDownloadUpdate.onclick = () => {
                if (window.zionApi && window.zionApi.openExternalUrl) {
                  window.zionApi.openExternalUrl(res.downloadUrl || res.releaseUrl);
                } else {
                  window.open(res.downloadUrl || res.releaseUrl, '_blank');
                }
              };
            }
          } else {
            if (updateBadgeIcon) updateBadgeIcon.textContent = '✓';
            if (updateBadgeText) updateBadgeText.textContent = `v${res.currentVersion} (Latest)`;
            if (btnCheckUpdates) {
              btnCheckUpdates.style.color = 'var(--accent-gold)';
              btnCheckUpdates.style.background = '';
              btnCheckUpdates.style.boxShadow = 'none';
            }
            if (updateModalTitle) updateModalTitle.textContent = `✓ ZionCast is Up to Date!`;
            if (updateModalSubtitle) updateModalSubtitle.textContent = `You are running the latest version (v${res.currentVersion}).`;
            if (updateModalNotesWrap) updateModalNotesWrap.style.display = 'none';
            if (btnDownloadUpdate) btnDownloadUpdate.style.display = 'none';
          }
        } else {
          if (manual) {
            if (updateModalTitle) updateModalTitle.textContent = 'Could not check for updates';
            if (updateModalSubtitle) updateModalSubtitle.textContent = res?.error || 'Check internet connection and try again.';
            if (btnDownloadUpdate) {
              btnDownloadUpdate.style.display = 'inline-flex';
              btnDownloadUpdate.textContent = '🌐 Open Releases Page';
              btnDownloadUpdate.onclick = () => {
                const url = 'https://github.com/GreatDev14/ZionCast/releases/latest';
                if (window.zionApi && window.zionApi.openExternalUrl) window.zionApi.openExternalUrl(url);
                else window.open(url, '_blank');
              };
            }
          }
          if (updateBadgeIcon) updateBadgeIcon.textContent = '🔄';
          if (updateBadgeText) updateBadgeText.textContent = 'v1.7.10';
        }
      } catch (err) {
        console.warn('Update check warning:', err);
        if (manual && updateModalTitle) {
          updateModalTitle.textContent = 'Update check failed';
          if (updateModalSubtitle) updateModalSubtitle.textContent = err.message;
        }
      }
    }

    if (btnCheckUpdates) {
      btnCheckUpdates.addEventListener('click', () => performUpdateCheck(true));
    }

    // Background check 3 seconds after startup
    setTimeout(() => {
      performUpdateCheck(false);
    }, 3000);
  }

  // =========================================================================
  // 16. SPLIT HEADSET / TV AUDIO ROUTING & CREW COMMS STUDIO (ERROR-FREE MEET)
  // =========================================================================
  async function refreshAudioOutputSelectors() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const outputs = devices.filter(d => d.kind === 'audiooutput');
      const selectIds = ['select-video-audio-sink', 'studio-video-audio-sink'];
      const savedVideoSink = state.videoAudioSinkId || localStorage.getItem('zioncast_video_audio_sink') || '';
      if (savedVideoSink) {
        state.videoAudioSinkId = savedVideoSink;
      }

      selectIds.forEach((id) => {
        const sel = document.getElementById(id);
        if (!sel) return;
        sel.innerHTML = '<option value="">🔊 TV / Video Audio: Default</option>';
        outputs.forEach((d, idx) => {
          const opt = document.createElement('option');
          opt.value = d.deviceId;
          const lbl = d.label || `Audio Output ${idx + 1}`;
          opt.textContent = `🔊 ${lbl}`;
          if (d.deviceId === savedVideoSink) opt.selected = true;
          sel.appendChild(opt);
        });
      });
    } catch (e) {
      console.warn('Could not enumerate audio output devices:', e);
    }
  }

  function initAudioOutputRouting() {
    refreshAudioOutputSelectors();
    if (navigator.mediaDevices && navigator.mediaDevices.addEventListener) {
      navigator.mediaDevices.addEventListener('devicechange', refreshAudioOutputSelectors);
    }

    ['select-video-audio-sink', 'studio-video-audio-sink'].forEach((id) => {
      const sel = document.getElementById(id);
      if (!sel) return;
      sel.addEventListener('change', (e) => {
        const sinkId = e.target.value || '';
        state.videoAudioSinkId = sinkId;
        try { localStorage.setItem('zioncast_video_audio_sink', sinkId); } catch (_) {}
        ['select-video-audio-sink', 'studio-video-audio-sink'].forEach((otherId) => {
          const other = document.getElementById(otherId);
          if (other && other !== sel) other.value = sinkId;
        });
        broadcastDisplayState();
        const label = e.target.options[e.target.selectedIndex]?.textContent || 'Default';
        showToast(`🔊 Media Video audio routed to: ${label}`);
      });
    });
  }

  function normalizeMeetUrl(raw) {
    if (!raw) return { url: '', code: '' };
    const clean = String(raw).trim();
    if (!clean) return { url: '', code: '' };

    const codeMatch = clean.match(/([a-z]{3}-[a-z]{4}-[a-z]{3})/i);
    if (codeMatch) {
      const code = codeMatch[1].toLowerCase();
      return { url: `https://meet.google.com/${code}`, code };
    }
    if (clean.startsWith('https://meet.google.com/')) {
      return { url: clean, code: clean.replace('https://meet.google.com/', '').split('?')[0] };
    }
    if (/^[a-z0-9-]+$/i.test(clean)) {
      return { url: `https://meet.google.com/${clean.toLowerCase()}`, code: clean.toLowerCase() };
    }
    return { url: clean.startsWith('http') ? clean : `https://${clean}`, code: '' };
  }

  function initCrewMeetStudio() {
    const studioSwitchDot = document.getElementById('studio-switch-dot');
    const codeBadge = document.getElementById('meet-code-badge');
    const linkInput = document.getElementById('meet-link-input');
    const btnJoinLink = document.getElementById('btn-meet-join-link');
    const btnLaunchBrowser = document.getElementById('btn-meet-launch-browser');

    const qrContainer = document.getElementById('studio-qr-container');
    const btnToggleQr = document.getElementById('btn-meet-toggle-qr');
    const qrImg = document.getElementById('meet-qr-img');
    const qrUrlLabel = document.getElementById('meet-qr-url-label');
    const btnCopyLink = document.getElementById('btn-meet-copy-link');
    const btnWhatsapp = document.getElementById('btn-meet-whatsapp');
    let meetQrVisible = false;

    async function refreshEmbeddedMeetQr(targetUrl) {
      if (!targetUrl || !meetQrVisible) {
        if (qrContainer) qrContainer.style.display = 'none';
        return;
      }
      if (window.zionApi && window.zionApi.generateQrDataUrl) {
        const res = await window.zionApi.generateQrDataUrl(targetUrl);
        if (res && res.success && qrImg) {
          qrImg.src = res.dataUrl;
        }
      }
      if (qrUrlLabel) qrUrlLabel.textContent = targetUrl;
      if (qrContainer) qrContainer.style.display = 'flex';
    }

    function updateMeetRoomUI(url, code) {
      state.meetUrl = url || '';
      state.meetCode = code || '';
      try {
        if (state.meetUrl) localStorage.setItem('zioncast_meet_url', state.meetUrl);
      } catch (_) {}

      if (codeBadge) {
        codeBadge.textContent = state.meetCode ? `${state.meetCode}` : (state.meetUrl ? 'ACTIVE' : 'STANDBY');
        codeBadge.classList.toggle('active', !!(state.meetCode || state.meetUrl));
      }
      if (linkInput && state.meetUrl && document.activeElement !== linkInput) {
        linkInput.value = state.meetUrl;
      }
      if (studioSwitchDot) {
        studioSwitchDot.classList.toggle('active', !!(state.meetUrl || state.cameraEnabled));
      }
      refreshEmbeddedMeetQr(state.meetUrl);
      syncRemoteStatus();
    }

    if (btnToggleQr) {
      btnToggleQr.addEventListener('click', () => {
        const target = state.meetUrl || (linkInput ? normalizeMeetUrl(linkInput.value).url : '');
        if (!target) {
          showToast('Start or paste a Google Meet room link first to show its QR code.', 'warning');
          return;
        }
        meetQrVisible = !meetQrVisible;
        btnToggleQr.classList.toggle('active', meetQrVisible);
        refreshEmbeddedMeetQr(target);
      });
    }

    async function launchGoogleMeetInAppWindow(targetUrl) {
      const launchUrl = targetUrl || 'https://meet.google.com/new';
      if (window.zionApi && window.zionApi.launchMeetAppWindow) {
        const res = await window.zionApi.launchMeetAppWindow(launchUrl);
        if (res && res.success) {
          showToast(`📞 Google Meet opened cleanly in ${res.browser || 'Browser'} (Headset Only, off TV)`);
          return;
        }
      }
      if (window.zionApi && window.zionApi.openExternalUrl) {
        window.zionApi.openExternalUrl(launchUrl);
      } else {
        window.open(launchUrl, '_blank');
      }
    }

    // Restore saved permanent Google Meet room on startup
    try {
      const savedUrl = localStorage.getItem('zioncast_meet_url') || '';
      if (savedUrl) {
        const parsed = normalizeMeetUrl(savedUrl);
        updateMeetRoomUI(parsed.url, parsed.code);
      }
    } catch (_) {}

    if (btnLaunchBrowser) {
      btnLaunchBrowser.addEventListener('click', () => {
        const target = state.meetUrl || 'https://meet.google.com/new';
        launchGoogleMeetInAppWindow(target);
      });
    }

    if (btnJoinLink && linkInput) {
      const saveAndOpenFromInput = () => {
        const { url, code } = normalizeMeetUrl(linkInput.value);
        if (!url) {
          showToast('Paste a Google Meet link or room code (e.g. abc-defg-hij) first.', 'warning');
          return;
        }
        updateMeetRoomUI(url, code);
        launchGoogleMeetInAppWindow(url);
      };
      btnJoinLink.addEventListener('click', saveAndOpenFromInput);
      linkInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          saveAndOpenFromInput();
        }
      });
      linkInput.addEventListener('blur', () => {
        const { url, code } = normalizeMeetUrl(linkInput.value);
        if (url && url !== state.meetUrl) {
          updateMeetRoomUI(url, code);
        }
      });
    }

    if (btnCopyLink) {
      btnCopyLink.addEventListener('click', () => {
        const target = state.meetUrl || (linkInput ? normalizeMeetUrl(linkInput.value).url : '');
        if (!target) {
          showToast('Start or paste a Meet room link first to copy.', 'warning');
          return;
        }
        navigator.clipboard.writeText(target).then(() => {
          showToast('📋 Google Meet link copied!');
        });
      });
    }

    if (btnWhatsapp) {
      btnWhatsapp.addEventListener('click', () => {
        const target = state.meetUrl || (linkInput ? normalizeMeetUrl(linkInput.value).url : '');
        if (!target) {
          showToast('Start or paste a Meet room link first to share on WhatsApp.', 'warning');
          return;
        }
        const msg = encodeURIComponent(`🎥 ZionCast Crew Comms (Voice Only — keep Camera OFF if using Iriun/Camo): ${target}`);
        const waUrl = `https://wa.me/?text=${msg}`;
        if (window.zionApi && window.zionApi.openExternalUrl) {
          window.zionApi.openExternalUrl(waUrl);
        } else {
          window.open(waUrl, '_blank');
        }
      });
    }

    function flashDirectorCue(cueText) {
      const clean = String(cueText || '').trim();
      if (!clean) return;
      state.meetCueText = clean;
      state.meetCueTime = Date.now();
      document.querySelectorAll('.meet-cue-btn').forEach((b) => {
        b.classList.toggle('active', b.getAttribute('data-cue') === clean);
      });
      syncRemoteStatus();
      const offCount = (state.offlineWirelessCams || []).length;
      if (offCount > 0) {
        showToast(`Flashed cue to ${offCount} Offline /cam phone(s): ${clean}`);
      } else if ((state.activeVdoCamSlots || []).length > 0) {
        showToast('Cue sent to Mobile Remotes — note: Zero-Cert VDO.Ninja phones do not show cues (switch phone QR to Offline HTTPS /cam)', 'warning');
      } else {
        showToast(`Flashed cue to crew phones: ${clean}`);
      }
    }

    // Silent Visual Camera Cues (flashes straight to Offline Cam & Phone Remotes)
    document.querySelectorAll('.meet-cue-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        flashDirectorCue(btn.getAttribute('data-cue'));
      });
    });

    const customCueInput = document.getElementById('meet-custom-cue-input');
    const btnSendCustomCue = document.getElementById('btn-meet-send-cue');
    if (btnSendCustomCue && customCueInput) {
      const submitCustomCue = () => {
        const val = customCueInput.value.trim();
        if (!val) {
          showToast('Type a cue note for your cameramen first.', 'warning');
          return;
        }
        flashDirectorCue(val);
        customCueInput.value = '';
      };
      btnSendCustomCue.addEventListener('click', submitCustomCue);
      customCueInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          submitCustomCue();
        }
      });
    }

    const btnClearCue = document.getElementById('btn-meet-clear-cue');
    if (btnClearCue) {
      btnClearCue.addEventListener('click', () => {
        state.meetCueText = '';
        state.meetCueTime = 0;
        document.querySelectorAll('.meet-cue-btn').forEach((b) => b.classList.remove('active'));
        syncRemoteStatus();
        showToast('Cleared active director cue');
      });
    }

    // Direct Operator-to-Crew Audio Talkback (streams mic to Offline /cam phones cleanly)
    const btnTalkbackMic = document.getElementById('btn-talkback-mic');
    const lblTalkbackMic = document.getElementById('label-talkback-mic');
    const selTalkbackMic = document.getElementById('select-talkback-mic');
    const micMeterWrap = document.getElementById('talkback-mic-meter-wrap');
    const micMeterFill = document.getElementById('talkback-mic-meter-fill');
    let micMeterCtx = null;
    let micMeterRaf = null;

    function stopMicLevelMeter() {
      if (micMeterRaf) {
        cancelAnimationFrame(micMeterRaf);
        micMeterRaf = null;
      }
      if (micMeterCtx) {
        try { micMeterCtx.close(); } catch (_) {}
        micMeterCtx = null;
      }
      if (micMeterFill) micMeterFill.style.width = '0%';
      if (micMeterWrap) micMeterWrap.style.display = 'none';
    }

    function startMicLevelMeter(stream) {
      stopMicLevelMeter();
      if (!stream || !micMeterWrap || !micMeterFill) return;
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        micMeterCtx = new AudioCtx();
        const src = micMeterCtx.createMediaStreamSource(stream);
        const analyser = micMeterCtx.createAnalyser();
        analyser.fftSize = 256;
        src.connect(analyser); // Monitor-only node (not connected to speakers)
        const data = new Uint8Array(analyser.frequencyBinCount);
        micMeterWrap.style.display = 'flex';
        const tick = () => {
          if (!state.talkbackActive || !micMeterCtx) return;
          analyser.getByteFrequencyData(data);
          let peak = 0;
          for (let i = 0; i < data.length; i++) {
            if (data[i] > peak) peak = data[i];
          }
          const pct = Math.min(100, Math.round((peak / 180) * 100));
          micMeterFill.style.width = pct + '%';
          micMeterRaf = requestAnimationFrame(tick);
        };
        tick();
      } catch (_) {}
    }

    async function refreshTalkbackMics() {
      if (!selTalkbackMic || !navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) return;
      try {
        const devs = await navigator.mediaDevices.enumerateDevices();
        const mics = devs.filter(d => d.kind === 'audioinput');
        const cur = selTalkbackMic.value;
        selTalkbackMic.innerHTML = '<option value="">Default Mic</option>';
        mics.forEach((m, idx) => {
          const opt = document.createElement('option');
          opt.value = m.deviceId;
          opt.textContent = m.label || `Mic ${idx + 1}`;
          if (m.deviceId === cur) opt.selected = true;
          selTalkbackMic.appendChild(opt);
        });
      } catch (_) {}
    }
    refreshTalkbackMics();
    if (navigator.mediaDevices && navigator.mediaDevices.addEventListener) {
      navigator.mediaDevices.addEventListener('devicechange', refreshTalkbackMics);
    }

    function stopAllTalkback() {
      state.talkbackActive = false;
      stopMicLevelMeter();
      talkbackPcs.forEach((pc, slot) => {
        try { pc.close(); } catch (_) {}
        sendControlCamSignal({
          type: 'talkback-bye',
          targetRole: 'publisher',
          slot,
          viewerId: offlineControlViewerId
        });
      });
      talkbackPcs.clear();
      talkbackPendingIce.clear();
      if (talkbackStream) {
        talkbackStream.getTracks().forEach(t => t.stop());
        talkbackStream = null;
      }
      if (btnTalkbackMic) btnTalkbackMic.classList.remove('live');
      if (lblTalkbackMic) lblTalkbackMic.textContent = 'Talk to Cams: OFF';
      syncRemoteStatus();
    }

    startTalkbackPeerForSlot = async function(slot, retryCount = 0) {
      const cleanSlot = String(slot || '1');
      if (!talkbackStream) return;
      const old = talkbackPcs.get(cleanSlot);
      if (old) { try { old.close(); } catch (_) {} }
      talkbackPendingIce.set(cleanSlot, []);

      const pc = new RTCPeerConnection({ iceServers: [] });
      talkbackPcs.set(cleanSlot, pc);
      talkbackStream.getAudioTracks().forEach(track => pc.addTrack(track, talkbackStream));

      pc.oniceconnectionstatechange = () => {
        if (talkbackPcs.get(cleanSlot) !== pc || !state.talkbackActive) return;
        if (pc.iceConnectionState === 'failed' && retryCount < 2) {
          setTimeout(() => {
            if (state.talkbackActive && talkbackStream) {
              startTalkbackPeerForSlot(cleanSlot, retryCount + 1);
            }
          }, 600);
        }
      };

      pc.onicecandidate = (ev) => {
        if (ev.candidate) {
          sendControlCamSignal({
            type: 'talkback-ice',
            targetRole: 'publisher',
            slot: cleanSlot,
            viewerId: offlineControlViewerId,
            candidate: ev.candidate
          });
        }
      };

      try {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        await sendControlCamSignal({
          type: 'talkback-offer',
          targetRole: 'publisher',
          slot: cleanSlot,
          viewerId: offlineControlViewerId,
          sdp: pc.localDescription
        });
      } catch (_) {}
    }

    async function acquireSelectedTalkbackStream() {
      const micId = selTalkbackMic && selTalkbackMic.value ? selTalkbackMic.value : '';
      const audioConstraints = micId
        ? { deviceId: { exact: micId }, echoCancellation: true, noiseSuppression: true, autoGainControl: true }
        : { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
      return await navigator.mediaDevices.getUserMedia({ audio: audioConstraints, video: false });
    }

    if (selTalkbackMic) {
      selTalkbackMic.addEventListener('change', async () => {
        if (!state.talkbackActive) return;
        try {
          const newStream = await acquireSelectedTalkbackStream();
          const newTrack = newStream.getAudioTracks()[0];
          if (!newTrack) return;
          if (talkbackStream) {
            talkbackStream.getTracks().forEach(t => t.stop());
          }
          talkbackStream = newStream;
          startMicLevelMeter(talkbackStream);
          talkbackPcs.forEach(pc => {
            pc.getSenders().forEach(sender => {
              if (sender.track && sender.track.kind === 'audio') {
                sender.replaceTrack(newTrack).catch(() => {});
              }
            });
          });
          const micLabel = selTalkbackMic.options[selTalkbackMic.selectedIndex]?.textContent || 'Selected Mic';
          showToast(`🎙️ Switched Talkback mic to: ${micLabel}`);
        } catch (err) {
          showToast('Could not switch mic: ' + (err.message || err.name), 'warning');
        }
      });
    }

    if (btnTalkbackMic) {
      btnTalkbackMic.addEventListener('click', async () => {
        if (state.talkbackActive) {
          stopAllTalkback();
          showToast('Crew Talkback Mic OFF');
          return;
        }
        try {
          talkbackStream = await acquireSelectedTalkbackStream();
          refreshTalkbackMics();
          startMicLevelMeter(talkbackStream);
          state.talkbackActive = true;
          btnTalkbackMic.classList.add('live');
          const offCount = (state.offlineWirelessCams || []).length;
          if (lblTalkbackMic) {
            lblTalkbackMic.textContent = offCount > 0 ? `LIVE (${offCount} Cam${offCount === 1 ? '' : 's'})` : 'Mic LIVE (0 Offline Cams)';
          }
          ensureControlOfflineWcamSse();
          (state.offlineWirelessCams || []).forEach(cam => startTalkbackPeerForSlot(cam.slot));
          syncRemoteStatus();
          if (offCount > 0) {
            showToast(`🎙️ Live Talkback active -> ${offCount} Offline /cam phone(s)`);
          } else {
            showToast('Mic ON — connect phone via 100% Offline HTTPS (/cam) to hear Talkback (VDO.Ninja tabs cannot play ZionCast audio)', 'warning');
          }
        } catch (err) {
          stopAllTalkback();
          showToast('Could not open headset mic: ' + (err.message || err.name), 'warning');
        }
      });
    }

    const btnCrewIncomingMute = document.getElementById('btn-crew-incoming-mute');
    if (btnCrewIncomingMute) {
      btnCrewIncomingMute.addEventListener('click', () => {
        crewIncomingMuted = !crewIncomingMuted;
        crewIncomingAudioEls.forEach(el => {
          el.muted = crewIncomingMuted;
        });
        btnCrewIncomingMute.textContent = crewIncomingMuted ? '🔇 Muted' : '🔊 Hear';
      });
    }
  }

  // Utility escape HTML
  function escapeHtml(str) {
    if (!str) return '';
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  // Boot on DOM ready
  document.addEventListener('DOMContentLoaded', initApp);
})();
