const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const engineSource = fs.readFileSync(path.join(__dirname, '..', 'lyrics-animation.js'), 'utf8');

function makeClassList() {
  const classes = new Set();
  return {
    add(name) { classes.add(name); },
    remove(name) { classes.delete(name); },
    contains(name) { return classes.has(name); },
    toggle(name, force) {
      if (force === undefined) force = !classes.has(name);
      if (force) classes.add(name);
      else classes.delete(name);
      return force;
    }
  };
}

function makeElement() {
  const element = {
    className: '',
    classList: makeClassList(),
    children: [],
    clientWidth: 480,
    style: {
      setProperty(name, value) { this[name] = value; }
    },
    appendChild(child) { this.children.push(child); },
    querySelector(selector) {
      return selector === '.animated-lyrics-text' ? this.textElement : null;
    }
  };
  let text = '';
  Object.defineProperty(element, 'textContent', {
    get() { return text; },
    set(value) {
      text = String(value);
      element.children = [];
    }
  });
  return element;
}

function createEngine(timerApi = {}) {
  const document = {
    createElement() {
      const element = makeElement();
      return element;
    },
    createTextNode(text) {
      return { textContent: String(text), nodeType: 3 };
    }
  };
  const window = { innerWidth: 1920 };
  vm.runInNewContext(engineSource, {
    window,
    document,
    setInterval: timerApi.setInterval || setInterval,
    clearInterval: timerApi.clearInterval || clearInterval
  });
  return window.ZionLyricsAnimation;
}

function makeOverlay() {
  const overlay = makeElement();
  overlay.textElement = makeElement();
  return overlay;
}

test('normalizes unsafe values and provides the five built-in presets', () => {
  const engine = createEngine();
  const config = engine.normalize({
    fontSize: 500,
    fontColor: 'red',
    position: 'outside',
    animation: 'unknown'
  });

  assert.equal(config.fontSize, 96);
  assert.equal(config.fontColor, '#ffffff');
  assert.equal(config.position, 'bottom-center');
  assert.equal(config.animation, 'fade-in');
  assert.deepEqual(Array.from(engine.presets(), (preset) => preset.name), [
    'Classic Worship',
    'Modern Worship',
    'Broadcast Lower Third',
    'Typewriter',
    'Scrolling Lyrics'
  ]);
});

test('renders custom positioning and the supported CSS animation effects', () => {
  const engine = createEngine();
  const overlay = makeOverlay();
  const defaults = engine.defaults();
  const effects = {
    'fade-in': 'zc-lyrics-fade',
    'slide-up': 'zc-lyrics-up',
    'slide-down': 'zc-lyrics-down',
    'slide-left': 'zc-lyrics-left',
    'slide-right': 'zc-lyrics-right'
  };

  engine.render(overlay, 'Lyrics', { ...defaults, position: 'custom', horizontal: 34, vertical: 62 });
  assert.equal(overlay.style.left, '34%');
  assert.equal(overlay.style.top, '62%');
  assert.equal(overlay.textElement.style.fontSize, '38px');

  Object.entries(effects).forEach(([effect, keyframe]) => {
    engine.hide(overlay);
    engine.render(overlay, 'Lyrics', { ...defaults, animation: effect });
    assert.match(overlay.textElement.style.animation, new RegExp(keyframe));
  });

  engine.hide(overlay);
  engine.render(overlay, 'Lyrics', { ...defaults, animation: 'scrolling-ticker' });
  assert.equal(overlay.classList.contains('is-ticker'), true);
  assert.match(overlay.textElement.style.animation, /zc-lyrics-ticker/);

  engine.hide(overlay);
  engine.render(overlay, 'Lyrics', { ...defaults, animation: 'none' });
  assert.equal(overlay.textElement.style.animation, 'none');

  engine.hide(overlay);
  assert.equal(overlay.style.display, 'none');
});

test('supports word reveal and progressively renders typewriter text', async () => {
  const engine = createEngine();
  const overlay = makeOverlay();

  engine.render(overlay, 'One two', { ...engine.defaults(), animation: 'word-reveal' });
  assert.equal(overlay.textElement.children.filter((child) => child.className === 'animated-lyrics-word').length, 2);

  engine.hide(overlay);
  engine.render(overlay, 'Go', { ...engine.defaults(), animation: 'typewriter', speed: 10 });
  await new Promise((resolve) => setTimeout(resolve, 40));
  assert.equal(overlay.textElement.textContent, 'Go');
});

test('ignores a queued typewriter tick after a newer slide replaces it', () => {
  const intervals = [];
  const clearedIntervals = new Set();
  const engine = createEngine({
    setInterval(callback) {
      const id = intervals.length + 1;
      intervals.push({ id, callback });
      return id;
    },
    clearInterval(id) {
      clearedIntervals.add(id);
    }
  });
  const overlay = makeOverlay();
  const defaults = engine.defaults();
  const typewriter = { ...defaults, animation: 'typewriter' };

  assert.equal(engine.render(overlay, 'Old slide text', typewriter), true);
  assert.equal(engine.render(overlay, 'Old slide text', typewriter), false);
  assert.equal(intervals.length, 1);
  assert.equal(engine.render(overlay, 'New slide text', { ...defaults, animation: 'fade-in' }), true);
  assert.equal(clearedIntervals.has(intervals[0].id), true);

  intervals[0].callback();
  assert.equal(overlay.textElement.textContent, 'New slide text');
});
