(() => {
  const defaults = {
    fontFamily: 'Outfit',
    fontSize: 38,
    fontColor: '#ffffff',
    bold: true,
    italic: false,
    letterSpacing: 0,
    lineSpacing: 1.3,
    textAlign: 'center',
    shadow: true,
    outlineWidth: 0,
    outlineColor: '#000000',
    backgroundBox: false,
    backgroundColor: '#080b12',
    backgroundOpacity: 0.72,
    position: 'bottom-center',
    horizontal: 50,
    vertical: 88,
    animation: 'fade-in',
    speed: 5,
    duration: 0.65
  };

  const presets = [
    {
      id: 'classic-worship',
      name: 'Classic Worship',
      config: {
        ...defaults,
        fontFamily: 'Cinzel',
        fontSize: 40,
        letterSpacing: 0.3,
        lineSpacing: 1.4,
        outlineWidth: 1,
        animation: 'fade-in'
      }
    },
    {
      id: 'modern-worship',
      name: 'Modern Worship',
      config: {
        ...defaults,
        fontFamily: 'Outfit',
        fontSize: 39,
        backgroundBox: true,
        backgroundOpacity: 0.35,
        animation: 'fade-in',
        duration: 0.55
      }
    },
    {
      id: 'broadcast-lower-third',
      name: 'Broadcast Lower Third',
      config: {
        ...defaults,
        fontFamily: 'Inter',
        fontSize: 31,
        textAlign: 'left',
        backgroundBox: true,
        backgroundOpacity: 0.88,
        position: 'bottom-left',
        animation: 'slide-up',
        duration: 0.45
      }
    },
    {
      id: 'typewriter',
      name: 'Typewriter',
      config: {
        ...defaults,
        fontSize: 36,
        backgroundBox: true,
        backgroundOpacity: 0.68,
        animation: 'typewriter',
        speed: 5
      }
    },
    {
      id: 'scrolling-lyrics',
      name: 'Scrolling Lyrics',
      config: {
        ...defaults,
        fontSize: 34,
        backgroundBox: true,
        backgroundOpacity: 0.72,
        animation: 'scrolling-ticker',
        speed: 5
      }
    }
  ];

  const allowedPositions = new Set([
    'top-left', 'top-center', 'top-right',
    'bottom-left', 'bottom-center', 'bottom-right',
    'middle', 'custom'
  ]);
  const allowedAnimations = new Set([
    'typewriter', 'fade-in', 'slide-up', 'slide-down',
    'slide-left', 'slide-right', 'word-reveal',
    'scrolling-ticker', 'none'
  ]);
  const runningAnimations = new WeakMap();

  function clamp(value, min, max, fallback) {
    const number = Number(value);
    return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback;
  }

  function normalize(config = {}) {
    const source = config && typeof config === 'object' ? config : {};
    const color = (value, fallback) => /^#[0-9a-f]{6}$/i.test(String(value || ''))
      ? String(value)
      : fallback;
    const fontFamily = String(source.fontFamily || defaults.fontFamily)
      .replace(/[;<>{}]/g, '')
      .slice(0, 64);
    const position = allowedPositions.has(source.position) ? source.position : defaults.position;
    const animation = allowedAnimations.has(source.animation) ? source.animation : defaults.animation;
    const textAlign = ['left', 'center', 'right'].includes(source.textAlign) ? source.textAlign : defaults.textAlign;

    return {
      fontFamily: fontFamily || defaults.fontFamily,
      fontSize: clamp(source.fontSize, 16, 96, defaults.fontSize),
      fontColor: color(source.fontColor, defaults.fontColor),
      bold: source.bold === undefined ? defaults.bold : !!source.bold,
      italic: !!source.italic,
      letterSpacing: clamp(source.letterSpacing, -2, 12, defaults.letterSpacing),
      lineSpacing: clamp(source.lineSpacing, 0.8, 2.5, defaults.lineSpacing),
      textAlign,
      shadow: source.shadow === undefined ? defaults.shadow : !!source.shadow,
      outlineWidth: clamp(source.outlineWidth, 0, 8, defaults.outlineWidth),
      outlineColor: color(source.outlineColor, defaults.outlineColor),
      backgroundBox: !!source.backgroundBox,
      backgroundColor: color(source.backgroundColor, defaults.backgroundColor),
      backgroundOpacity: clamp(source.backgroundOpacity, 0, 0.95, defaults.backgroundOpacity),
      position,
      horizontal: clamp(source.horizontal, 0, 100, defaults.horizontal),
      vertical: clamp(source.vertical, 0, 100, defaults.vertical),
      animation,
      speed: clamp(source.speed, 1, 10, defaults.speed),
      duration: clamp(source.duration, 0.15, 5, defaults.duration)
    };
  }

  function toRgba(hex, opacity) {
    const value = hex.slice(1);
    const red = parseInt(value.slice(0, 2), 16);
    const green = parseInt(value.slice(2, 4), 16);
    const blue = parseInt(value.slice(4, 6), 16);
    return `rgba(${red}, ${green}, ${blue}, ${opacity})`;
  }

  function setPosition(container, config, ticker) {
    const style = container.style;
    style.position = 'absolute';
    style.width = ticker ? '100%' : '88%';
    style.maxWidth = ticker ? 'none' : '1500px';
    style.left = 'auto';
    style.right = 'auto';
    style.top = 'auto';
    style.bottom = 'auto';
    style.transform = 'none';

    if (ticker) {
      style.left = '0';
      style.top = 'auto';
      style.bottom = '8%';
      if (config.position.startsWith('top-')) {
        style.top = '8%';
        style.bottom = 'auto';
      } else if (config.position === 'middle') {
        style.top = '50%';
        style.bottom = 'auto';
        style.transform = 'translateY(-50%)';
      } else if (config.position === 'custom') {
        style.top = `${config.vertical}%`;
        style.bottom = 'auto';
        style.transform = 'translateY(-50%)';
      }
      return;
    }

    const anchors = {
      'top-left': { left: '6%', top: '7%' },
      'top-center': { left: '50%', top: '7%', transform: 'translateX(-50%)' },
      'top-right': { right: '6%', top: '7%' },
      'bottom-left': { left: '6%', bottom: '8%' },
      'bottom-center': { left: '50%', bottom: '8%', transform: 'translateX(-50%)' },
      'bottom-right': { right: '6%', bottom: '8%' },
      middle: { left: '50%', top: '50%', transform: 'translate(-50%, -50%)' },
      custom: {
        left: `${config.horizontal}%`,
        top: `${config.vertical}%`,
        transform: 'translate(-50%, -50%)'
      }
    };
    const anchor = anchors[config.position];
    Object.keys(anchor).forEach((key) => {
      style[key] = anchor[key];
    });
  }

  function stop(container) {
    const running = runningAnimations.get(container);
    if (running && running.timer) clearInterval(running.timer);
    runningAnimations.delete(container);
  }

  function hide(container) {
    if (!container) return;
    stop(container);
    container.style.display = 'none';
    container.classList.remove('is-ticker');
  }

  function render(container, lyrics, rawConfig) {
    if (!container) return false;
    const textElement = container.querySelector('.animated-lyrics-text');
    if (!textElement) return false;

    const text = String(lyrics || '');
    const config = normalize(rawConfig);
    const signature = JSON.stringify([text, config]);
    const previous = runningAnimations.get(container);
    if (previous && previous.signature === signature) {
      container.style.display = 'block';
      return false;
    }
    stop(container);

    const isTicker = config.animation === 'scrolling-ticker';
    container.style.display = 'block';
    container.classList.toggle('is-ticker', isTicker);
    setPosition(container, config, isTicker);

    const textStyle = textElement.style;
    textStyle.fontFamily = `"${config.fontFamily}", sans-serif`;
    textStyle.fontSize = `${config.fontSize}px`;
    textStyle.fontWeight = config.bold ? '700' : '400';
    textStyle.fontStyle = config.italic ? 'italic' : 'normal';
    textStyle.letterSpacing = `${config.letterSpacing}px`;
    textStyle.lineHeight = String(config.lineSpacing);
    textStyle.textAlign = config.textAlign;
    textStyle.color = config.fontColor;
    textStyle.textShadow = config.shadow ? '0 3px 14px rgba(0, 0, 0, 0.92)' : 'none';
    textStyle.webkitTextStroke = config.outlineWidth > 0
      ? `${config.outlineWidth}px ${config.outlineColor}`
      : 'none';
    textStyle.paintOrder = 'stroke fill';
    textStyle.backgroundColor = config.backgroundBox
      ? toRgba(config.backgroundColor, config.backgroundOpacity)
      : 'transparent';
    textStyle.padding = config.backgroundBox ? '0.42em 0.72em' : '0';
    textStyle.borderRadius = config.backgroundBox ? '0.34em' : '0';
    textStyle.animation = 'none';
    textStyle.whiteSpace = isTicker ? 'pre' : 'pre-wrap';
    textStyle.wordBreak = isTicker ? 'normal' : 'break-word';
    textStyle.paddingLeft = '0';
    textStyle.display = 'block';
    textStyle.maxWidth = '100%';
    textElement.textContent = '';

    const animation = config.animation;
    const duration = `${config.duration}s`;
    if (animation === 'typewriter') {
      const characters = Array.from(text);
      let index = 0;
      textElement.style.whiteSpace = 'pre-wrap';
      const timer = setInterval(() => {
        const current = runningAnimations.get(container);
        if (!current || current.signature !== signature || current.timer !== timer) {
          clearInterval(timer);
          return;
        }
        index += 1;
        textElement.textContent = characters.slice(0, index).join('');
        if (index >= characters.length) {
          clearInterval(timer);
          current.timer = null;
        }
      }, Math.max(12, Math.round(120 / config.speed)));
      runningAnimations.set(container, { signature, timer });
      if (!characters.length) textElement.textContent = '';
      return true;
    }

    if (animation === 'word-reveal') {
      const parts = text.split(/(\s+)/);
      let wordIndex = 0;
      parts.forEach((part) => {
        if (!part) return;
        if (/^\s+$/.test(part)) {
          textElement.appendChild(document.createTextNode(part));
          return;
        }
        const word = document.createElement('span');
        word.className = 'animated-lyrics-word';
        word.textContent = part;
        word.style.animation = `zc-lyrics-word ${duration}ms ease both`;
        word.style.animationDelay = `${wordIndex * Math.max(10, Math.round(160 / config.speed))}ms`;
        textElement.appendChild(word);
        wordIndex += 1;
      });
    } else {
      textElement.textContent = text;
      const animations = {
        'fade-in': 'zc-lyrics-fade',
        'slide-up': 'zc-lyrics-up',
        'slide-down': 'zc-lyrics-down',
        'slide-left': 'zc-lyrics-left',
        'slide-right': 'zc-lyrics-right'
      };
      if (animations[animation]) {
        textStyle.animation = `${animations[animation]} ${duration} cubic-bezier(0.16, 1, 0.3, 1) both`;
      } else if (isTicker) {
        const seconds = Math.max(5, Math.round(65 - config.speed * 6));
        textStyle.animation = `zc-lyrics-ticker ${seconds}s linear infinite`;
        textStyle.display = 'inline-block';
        textStyle.maxWidth = 'none';
        textStyle.setProperty('--ticker-start-x', `${container.clientWidth || window.innerWidth}px`);
      }
    }

    runningAnimations.set(container, { signature, timer: null });
    return true;
  }

  window.ZionLyricsAnimation = {
    defaults: () => ({ ...defaults }),
    presets: () => presets.map((preset) => ({
      id: preset.id,
      name: preset.name,
      config: normalize(preset.config)
    })),
    normalize,
    render,
    hide
  };
})();
