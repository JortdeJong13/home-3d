import { captureView, WalkTransition } from './viewer/walkTransition';
import type { StairArrival } from './viewer/walkSpace';
import { WalkthroughController } from './viewer/walkthroughController';
import { batchMobileMeshes, warmHouse } from './viewer/mobileScene';
import { mobileRendering } from './model/renderProfile';
import * as THREE from 'three';
import { buildHouseStages } from './geometry/houseBuilder';
import { IsometricCameraController, CameraPreset } from './viewer/cameraController';
import { EdgeBlurPass } from './viewer/edgeBlur';
import { SkyRenderer } from './viewer/skyRenderer';
import { createLightingRig, applyDayNightState } from './viewer/dayNightController';
import {
  FLOOR_STOPS,
  MAGNETIC_SNAP_RADIUS,
  applyScrollProgressToScene,
  findMagneticSnapStop,
} from './viewer/scrollTimeline';
import { WeatherSystem } from './viewer/weatherSystem';
import { SEASON_ORDER, SeasonId, SeasonWeights, createSeasonWeights } from './model/seasons';

// =============================================================================
// 1. INITIALISE THREE.JS SCENE & SOFT ARCHITECTURAL DIORAMA RENDERER
// =============================================================================
const canvas = document.getElementById('webgl-canvas') as HTMLCanvasElement;
function paintStatus() {
  return new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
}

performance.mark('huis-start');

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  alpha: true,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, mobileRendering ? 1.25 : 1.5));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;
renderer.shadowMap.needsUpdate = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.04;

const scene = new THREE.Scene();
const edgeBlur = new EdgeBlurPass(renderer);
const lightingRig = createLightingRig(scene);
let walk: WalkthroughController | undefined;
const cameraController = new IsometricCameraController(canvas);

// State
let isNightTarget = false;
let targetNightPhase = 0.0; // Increments by +1.0 per toggle (even = Day, odd = Night) for continuous 180° forward rotation
let currentNightPhase = 0.0;

let activeSeason: SeasonId = 'summer';
let targetSeasonWeights: SeasonWeights = createSeasonWeights(activeSeason);
const currentSeasonWeights: SeasonWeights = createSeasonWeights(activeSeason);

// Scroll state: smooth damped interpolation of physical scroll progress
let rawScrollProgress = 0.0;
let smoothedScrollProgress = 0.0;

// Support trackpad pinch-to-zoom (ctrlKey + wheel) on canvas while letting regular wheel scroll the page
canvas.addEventListener(
  'wheel',
  (e: WheelEvent) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      if (walk) return;
      const factor = e.deltaY < 0 ? 1.06 : 0.94;
      cameraController.zoomByFactor(factor);
    }
  },
  { passive: false }
);

const skyCanvas = document.getElementById('sky-canvas') as HTMLCanvasElement;
const skyRenderer = new SkyRenderer(skyCanvas, cameraController.camera);
const stages = buildHouseStages();
const houseGroups = stages.next().value;
scene.add(houseGroups.root);
applyDayNightState(lightingRig, houseGroups, 0, currentSeasonWeights);

// Keep unfinished floors out of the picture without moving them during the lighting bake.
const floors = [houseGroups.groundGroup, houseGroups.firstGroup, houseGroups.secondGroup, houseGroups.roofGroup];
let lastPlotFrame = performance.now();
function drawPlot(now: number) {
  for (const floor of floors) floor.visible = false;
  cameraController.update(Math.min(.05, (now - lastPlotFrame) / 1000));
  lastPlotFrame = now;
  skyRenderer.update(0, currentSeasonWeights);
  edgeBlur.render(scene, cameraController.camera);
  for (const floor of floors) floor.visible = true;
}

async function prepareWithCamera(steps: Iterable<unknown>) {
  let deadline = performance.now() + 8;
  for (const _ of steps) {
    if (performance.now() < deadline) continue;
    const now = await new Promise<number>(resolve => requestAnimationFrame(resolve));
    drawPlot(now);
    deadline = performance.now() + 8;
  }
}

drawPlot(lastPlotFrame);
performance.measure('Kavel tot eerste frame', 'huis-start');
await paintStatus();
await prepareWithCamera(stages);
if (mobileRendering) batchMobileMeshes(houseGroups);
const weatherSystem = new WeatherSystem(houseGroups);
applyDayNightState(lightingRig, houseGroups, 0, currentSeasonWeights);
applyScrollProgressToScene(houseGroups, 0);
performance.measure('Huis opbouwen', 'huis-start');

// Keep walkthrough pointer handlers off the interactive plot during warmup.
const preview = new WalkthroughController(houseGroups, document.createElement('canvas'), () => {});
await prepareWithCamera(warmHouse(houseGroups, renderer,
  mesh => edgeBlur.compileMesh(mesh, scene, cameraController.camera),
  mesh => renderer.compile(mesh, preview.camera, scene)));
applyScrollProgressToScene(houseGroups, 1);
// Upload geometry and draw each arrival view. Restore the plot in the same
// frame so the browser never presents the interior during startup.
renderer.shadowMap.needsUpdate = true;
for (const floor of [1, 2, 3]) {
  preview.goTo(floor);
  renderer.render(scene, preview.camera);
}
preview.dispose();
applyScrollProgressToScene(houseGroups, 0);
renderer.shadowMap.needsUpdate = true;
edgeBlur.render(scene, cameraController.camera);
document.getElementById('floor-selector')!.inert = false;
document.getElementById('bottom-bar')!.inert = false;
document.documentElement.classList.remove('building');
if (canvas.clientWidth !== window.innerWidth || canvas.clientHeight !== window.innerHeight) {
  renderer.setSize(window.innerWidth, window.innerHeight);
  cameraController.handleResize(window.innerWidth, window.innerHeight);
}
document.getElementById('hint-label')!.textContent = 'Scroll naar beneden';
performance.measure('Huis en binnenkijken gereed', 'huis-start');

const selectorFillEl = document.getElementById('selector-line-fill');
const scrollHintEl = document.getElementById('scroll-hint');
const floorDotBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('.floor-dot-btn'));
const seasonBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('#season-switcher .season-btn'));

const btnDayNight = document.getElementById('btn-day-night');
const dayNightIcon = document.getElementById('day-night-icon');
const dayNightLabel = document.getElementById('day-night-label');

function getMaxScrollPx(): number {
  return Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
}

function syncScrollFromWindow() {
  const maxScroll = getMaxScrollPx();
  rawScrollProgress = THREE.MathUtils.clamp(window.scrollY / maxScroll, 0, 1);
}

// Programmatic scroll & gentle, strictly monotonic (non-oscillating) magnetic floor snapping
const MAGNETIC_SNAP_IDLE_MS = 220;
const MAGNETIC_SNAP_SCROLLEND_DELAY_MS = 40;
const SCROLL_KEYS = new Set(['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' ']);

let scrollAnimId = 0;
let activeScrollAnimKind: 'none' | 'click' | 'snap' = 'none';
let programmaticTargetIndex: number | null = null;
let activeLabelTimeout: ReturnType<typeof setTimeout> | null = null;
let suppressSnapUntilMs = 0;
let hasPendingUserScroll = false;
let isTouchOnPage = false;
let snapIdleTimer: ReturnType<typeof setTimeout> | null = null;

function clearSnapIdleTimer() {
  if (snapIdleTimer !== null) {
    clearTimeout(snapIdleTimer);
    snapIdleTimer = null;
  }
}

function cancelProgrammaticScroll(clearSuppression = true) {
  scrollAnimId++;
  activeScrollAnimKind = 'none';
  programmaticTargetIndex = null;
  clearSnapIdleTimer();
  if (clearSuppression) {
    suppressSnapUntilMs = 0;
  }
}

function scheduleMagneticSnap(delayMs = MAGNETIC_SNAP_IDLE_MS) {
  clearSnapIdleTimer();
  if (!hasPendingUserScroll || isTouchOnPage || activeScrollAnimKind !== 'none') return;
  snapIdleTimer = setTimeout(() => {
    snapIdleTimer = null;
    tryMagneticSnap();
  }, delayMs);
}

function animateMagneticSnapTo(targetY: number, distProgress: number) {
  const startY = window.scrollY;
  const distance = targetY - startY;
  if (Math.abs(distance) < 1.5) return;

  clearSnapIdleTimer();
  hasPendingUserScroll = false;
  programmaticTargetIndex = null;
  activeScrollAnimKind = 'snap';

  const normDist = Math.min(1, distProgress / MAGNETIC_SNAP_RADIUS);
  const durationMs = Math.round(280 + normDist * 380);
  const startTime = performance.now();
  const id = ++scrollAnimId;
  let prevWrittenY = startY;
  let lastWrittenY = startY;

  const step = (nowMs: number) => {
    if (id !== scrollAnimId) return;

    // Yield immediately if an external scroll (e.g. scrollbar thumb drag) moved the page
    const currentY = window.scrollY;
    const minExpected = Math.min(prevWrittenY, lastWrittenY) - 8;
    const maxExpected = Math.max(prevWrittenY, lastWrittenY) + 8;
    if (currentY < minExpected || currentY > maxExpected) {
      activeScrollAnimKind = 'none';
      suppressSnapUntilMs = 0;
      return;
    }

    const p = Math.min(1, (nowMs - startTime) / durationMs);
    // Smoothstep (3p^2 - 2p^3): zero velocity at start & end, strictly monotonic, zero overshoot
    const e = p * p * (3 - 2 * p);
    const nextY = p >= 1 ? targetY : startY + distance * e;

    prevWrittenY = lastWrittenY;
    window.scrollTo(0, nextY);
    lastWrittenY = window.scrollY;
    syncScrollFromWindow();

    if (p < 1) {
      requestAnimationFrame(step);
    } else {
      activeScrollAnimKind = 'none';
      hasPendingUserScroll = false;
      suppressSnapUntilMs = performance.now() + 260;
    }
  };
  requestAnimationFrame(step);
}

function tryMagneticSnap() {
  if (!hasPendingUserScroll || isTouchOnPage || activeScrollAnimKind !== 'none') return;
  if (performance.now() < suppressSnapUntilMs) return;

  // One-shot per user scroll gesture: cannot re-trigger or oscillate
  hasPendingUserScroll = false;
  syncScrollFromWindow();

  const stop = findMagneticSnapStop(rawScrollProgress);
  if (!stop) return;

  const targetY = Math.round(stop.progress * getMaxScrollPx());
  if (Math.abs(targetY - window.scrollY) < 1.5) return;

  animateMagneticSnapTo(targetY, Math.abs(rawScrollProgress - stop.progress));
}

function onWindowScroll() {
  if (walk) return;
  syncScrollFromWindow();
  if (activeScrollAnimKind !== 'none' || performance.now() < suppressSnapUntilMs) return;

  hasPendingUserScroll = true;
  if (!isTouchOnPage) {
    scheduleMagneticSnap(MAGNETIC_SNAP_IDLE_MS);
  }
}

window.scrollTo(0, 0);
window.addEventListener('scroll', onWindowScroll, { passive: true });
window.addEventListener(
  'scrollend',
  () => {
    if (
      activeScrollAnimKind !== 'none' ||
      performance.now() < suppressSnapUntilMs ||
      isTouchOnPage ||
      !hasPendingUserScroll
    ) {
      return;
    }
    scheduleMagneticSnap(MAGNETIC_SNAP_SCROLLEND_DELAY_MS);
  },
  { passive: true }
);
syncScrollFromWindow();

function showFloorLabel(index: number, durationMs = 1800) {
  for (const btn of floorDotBtns) {
    const idx = Number(btn.dataset.stopIndex ?? -1);
    btn.classList.toggle('label-visible', idx === index);
  }
  if (activeLabelTimeout !== null) {
    clearTimeout(activeLabelTimeout);
  }
  activeLabelTimeout = setTimeout(() => {
    for (const btn of floorDotBtns) {
      btn.classList.remove('label-visible');
    }
    activeLabelTimeout = null;
  }, durationMs);
}

// Slow, eased programmatic scroll for floor-selector clicks (native smooth scroll is too fast).
function animateScrollTo(targetY: number, targetIdx?: number) {
  const roundedTargetY = Math.round(targetY);
  const startY = window.scrollY;
  const distance = roundedTargetY - startY;
  clearSnapIdleTimer();
  hasPendingUserScroll = false;

  if (targetIdx !== undefined) {
    programmaticTargetIndex = targetIdx;
    showFloorLabel(targetIdx, 10000);
  }
  if (Math.abs(distance) < 1) {
    activeScrollAnimKind = 'none';
    suppressSnapUntilMs = performance.now() + 260;
    if (targetIdx !== undefined) {
      programmaticTargetIndex = null;
      showFloorLabel(targetIdx, 1800);
    }
    return;
  }

  activeScrollAnimKind = 'click';
  const levels = Math.abs(distance) / (getMaxScrollPx() * 0.25);
  const durationMs = Math.min(5200, 1700 + levels * 1100);
  const startTime = performance.now();
  const id = ++scrollAnimId;
  const step = (nowMs: number) => {
    if (id !== scrollAnimId) return;
    const p = Math.min(1, (nowMs - startTime) / durationMs);
    const e = 1 - (1 - p) * (1 - p); // ease-out: starts moving immediately, settles gently
    window.scrollTo(0, p >= 1 ? roundedTargetY : startY + distance * e);
    syncScrollFromWindow();
    if (p < 1) {
      requestAnimationFrame(step);
    } else {
      activeScrollAnimKind = 'none';
      hasPendingUserScroll = false;
      suppressSnapUntilMs = performance.now() + 260;
      if (programmaticTargetIndex !== null) {
        const finalIdx = programmaticTargetIndex;
        programmaticTargetIndex = null;
        showFloorLabel(finalIdx, 1800);
      }
    }
  };
  requestAnimationFrame(step);
}
// Manual wheel / page-scroll touch input cancels a running click-scroll or magnetic snap
// (ignore pinch-zoom and touches on the 3D canvas or UI controls so orbiting/panning/toggling keeps the floor animation running)
window.addEventListener(
  'wheel',
  (e) => {
    if (e.ctrlKey || e.metaKey) return;
    cancelProgrammaticScroll(true);
  },
  { passive: true }
);
window.addEventListener(
  'touchstart',
  (e) => {
    const target = e.target as Element | null;
    if (target?.closest?.('#webgl-canvas, #floor-selector, #bottom-bar')) return;
    isTouchOnPage = true;
    cancelProgrammaticScroll(true);
  },
  { passive: true }
);
const handlePageTouchEnd = () => {
  if (!isTouchOnPage) return;
  isTouchOnPage = false;
  if (hasPendingUserScroll) {
    scheduleMagneticSnap(MAGNETIC_SNAP_IDLE_MS);
  }
};
window.addEventListener('touchend', handlePageTouchEnd, { passive: true });
window.addEventListener('touchcancel', handlePageTouchEnd, { passive: true });

// Manual Floor Selector Dots (Section 5.4) + Touch/Pointer Swipe-to-Step
const floorSelectorEl = document.getElementById('floor-selector');
let suppressSelectorClick = false;

if (floorSelectorEl) {
  let swipePointerId: number | null = null;
  let swipeStartY = 0;

  const getCurrentStopIndex = (): number => {
    if (walk) return walk.index;
    if (programmaticTargetIndex !== null) return programmaticTargetIndex;
    let closestIdx = 0;
    let closestDist = Infinity;
    for (let i = 0; i < FLOOR_STOPS.length; i++) {
      const d = Math.abs(rawScrollProgress - FLOOR_STOPS[i].progress);
      if (d < closestDist) {
        closestDist = d;
        closestIdx = i;
      }
    }
    return closestIdx;
  };

  floorSelectorEl.addEventListener('pointerdown', (e) => {
    swipePointerId = e.pointerId;
    swipeStartY = e.clientY;
  });

  window.addEventListener('pointerup', (e) => {
    if (swipePointerId !== e.pointerId) return;
    const dy = e.clientY - swipeStartY;
    swipePointerId = null;

    if (Math.abs(dy) > 24) {
      suppressSelectorClick = true;
      setTimeout(() => {
        suppressSelectorClick = false;
      }, 80);
      const currentIdx = getCurrentStopIndex();
      const nextIdx = dy > 0
        ? Math.min(FLOOR_STOPS.length - 1, currentIdx + 1)
        : Math.max(0, currentIdx - 1);
      const stop = FLOOR_STOPS[nextIdx];
      if (stop) {
        if (walk) visitFloor(nextIdx);
        else animateScrollTo(stop.progress * getMaxScrollPx(), nextIdx);
      }
    }
  });

  window.addEventListener('pointercancel', (e) => {
    if (swipePointerId === e.pointerId) {
      swipePointerId = null;
    }
  });
}

for (const btn of floorDotBtns) {
  btn.addEventListener('click', () => {
    if (suppressSelectorClick) return;
    const idx = Number(btn.dataset.stopIndex ?? 0);
    const stop = FLOOR_STOPS[idx];
    if (!stop) return;
    if (walk) return visitFloor(idx);
    const targetScrollY = stop.progress * getMaxScrollPx();
    animateScrollTo(targetScrollY, idx);
  });
}

// Season Switcher (Spring / Summer / Autumn / Winter)
function setSeason(season: SeasonId) {
  activeSeason = season;
  targetSeasonWeights = createSeasonWeights(season);
  for (const btn of seasonBtns) {
    btn.classList.toggle('active', btn.dataset.season === season);
  }
}

for (const btn of seasonBtns) {
  btn.addEventListener('click', () => {
    const s = btn.dataset.season as SeasonId | undefined;
    if (s && SEASON_ORDER.includes(s)) {
      setSeason(s);
    }
  });
}

// Day / Night Toggle with Rotating Celestial Backdrop (Section 5.2)
btnDayNight?.addEventListener('click', () => {
  isNightTarget = !isNightTarget;
  targetNightPhase += 1.0;
  document.body.classList.toggle('night-mode', isNightTarget);
  if (dayNightIcon) {
    dayNightIcon.textContent = isNightTarget ? '🌙' : '☀️';
    dayNightIcon.style.transform = `rotate(${targetNightPhase * 180}deg)`;
  }
  if (dayNightLabel) dayNightLabel.textContent = isNightTarget ? 'Avond' : 'Dag';
});

window.addEventListener('keydown', (e) => {
  if (walk) {
    if (e.key === 'Escape') switchView(false);
    else if (e.key.toLowerCase() === 'n') btnDayNight?.click();
    else walk.keyDown(e);
    return;
  }
  if (SCROLL_KEYS.has(e.key)) {
    cancelProgrammaticScroll(true);
    return;
  }
  if (e.key === 'b' || e.key === 'B') {
    edgeBlur.enabled = !edgeBlur.enabled; // compare with / without edge diffusion
  } else if (e.key === 'n' || e.key === 'N') {
    btnDayNight?.click();
  } else if (e.key === 's' || e.key === 'S') {
    const nextIdx = (SEASON_ORDER.indexOf(activeSeason) + 1) % SEASON_ORDER.length;
    setSeason(SEASON_ORDER[nextIdx]);
  } else if (e.key === 'r' || e.key === 'R') {
    cameraController.resetToDefault();
  }
});

function visitFloor(index: number, arrival?: StairArrival) {
  if (!walk) return;
  walk.goTo(index, arrival);
  showFloorLabel(walk.index);
  syncSelector(FLOOR_STOPS[walk.index].progress,walk.index);
}

function syncSelector(progress: number, index: number) {
  if (selectorFillEl) selectorFillEl.style.height = (progress*100).toFixed(1)+'%';
  scrollHintEl?.classList.toggle('hidden', progress > .05);
  for (const btn of floorDotBtns) btn.classList.toggle('active', Number(btn.dataset.stopIndex) === index);
}

let transition: WalkTransition | undefined;

function snapshot() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  // Capture before WebGL discards its back buffer.
  renderFrame(performance.now());
  return captureView(canvas, skyCanvas);
}

function switchView(entering: boolean) {
  if (entering === !!walk) return;
  transition?.finish();
  transition = undefined;
  const eye = walk?.camera.position;
  const frame = snapshot();
  if (entering) enterWalk();
  else restoreModel();
  renderer.shadowMap.needsUpdate = needsRender = true;
  lastSkyUpdate = -Infinity;
  if (frame) {
    transition = new WalkTransition(frame, cameraController.camera, eye ?? walk!.camera.position, walk?.camera);
  }
}

function enterWalk() {
  cancelProgrammaticScroll();
  hasPendingUserScroll = false;
  document.documentElement.classList.add('walking');
  cameraController.controls.enabled = false;
  applyScrollProgressToScene(houseGroups,1);
  walk = new WalkthroughController(houseGroups, canvas, arrival => {
    transition?.finish();
    transition = undefined;
    const frame = snapshot();
    visitFloor(arrival.index, arrival);
    if (frame) {
      const fade = frame.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 360, easing: 'ease-in-out', fill: 'forwards' });
      fade.onfinish = fade.oncancel = () => frame.remove();
    }
  });
  skyRenderer.camera = walk.camera;
  const currentStopIndex = Math.round(smoothedScrollProgress * (FLOOR_STOPS.length - 1));
  const interiorStopIndex = currentStopIndex === 0 || currentStopIndex === FLOOR_STOPS.length - 1
    ? 1
    : currentStopIndex;
  visitFloor(interiorStopIndex);
}

function restoreModel() {
  walk?.dispose();
  walk = undefined;
  skyRenderer.camera = cameraController.camera;
  cameraController.controls.enabled = true;
  document.documentElement.classList.remove('walking');
  suppressSnapUntilMs = performance.now()+200;
  window.scrollTo(0,rawScrollProgress*getMaxScrollPx());
  const stop = applyScrollProgressToScene(houseGroups,smoothedScrollProgress);
  syncSelector(smoothedScrollProgress,stop.index);
  showFloorLabel(-1);
}
document.getElementById('btn-walk')?.addEventListener('click', () => switchView(true));
document.getElementById('btn-return')?.addEventListener('click', () => switchView(false));

// Camera Presets & Reset
const camPresetBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-cam-preset]'));
for (const btn of camPresetBtns) {
  btn.addEventListener('click', () => {
    const presetId = btn.dataset.camPreset as CameraPreset['id'];
    cameraController.autoRotate = false; // choosing a camera view stops the auto-orbit
    cameraController.transitionToPreset(presetId);
    for (const b of camPresetBtns) b.classList.toggle('active', b === btn);
  });
}

document.getElementById('btn-cam-reset')?.addEventListener('click', () => {
  cameraController.resetToDefault();
  for (const b of camPresetBtns) {
    b.classList.toggle('active', b.dataset.camPreset === 'default_iso');
  }
});

// =============================================================================
// 3. INTERACTIVE DOOR & GATE POINTER RAYCASTING (Hover-to-open / Click-to-pin)
// =============================================================================
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();

function updatePointerRay(clientX: number, clientY: number) {
  pointer.x = (clientX / window.innerWidth) * 2 - 1;
  pointer.y = -(clientY / window.innerHeight) * 2 + 1;
  raycaster.setFromCamera(pointer, cameraController.camera);
}

let pointerDownX = 0;
let pointerDownY = 0;

canvas.addEventListener('pointerdown', (e) => {
  canvas.title = '';
  pointerDownX = e.clientX;
  pointerDownY = e.clientY;
});

canvas.addEventListener('pointermove', (e) => {
  if (!walk && e.buttons === 0) {
    updatePointerRay(e.clientX, e.clientY);
    const control = houseGroups.lighting.pick(raycaster);
    const label = control ? houseGroups.lighting.label(control) : '';
    if (canvas.title !== label) canvas.title = label;
    if (control) {
      houseGroups.doorManager.clearHover();
      canvas.style.cursor = 'pointer';
      return;
    }
    const hasDoorHover = houseGroups.doorManager.handlePointerMove(raycaster);
    canvas.style.cursor = hasDoorHover ? 'pointer' : 'default';
  }
});

canvas.addEventListener('pointerleave', () => {
  canvas.title = '';
  houseGroups.doorManager.clearHover();
  canvas.style.cursor = 'default';
});

canvas.addEventListener('click', (e) => {
  if (walk) return;
  const dragDist = Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY);
  if (dragDist > 5) return;

  updatePointerRay(e.clientX, e.clientY);
  const control = houseGroups.lighting.pick(raycaster);
  if (control) houseGroups.lighting.toggle(control);
  else houseGroups.doorManager.handleClick(raycaster);
});

window.addEventListener('resize', () => {
  suppressSnapUntilMs = Math.max(suppressSnapUntilMs, performance.now() + 180);
  clearSnapIdleTimer();
  if (walk) walk.resize();
  else syncScrollFromWindow();
  lastSkyUpdate = -Infinity;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, mobileRendering ? 1.25 : 1.5));
  renderer.setSize(window.innerWidth, window.innerHeight);
  cameraController.handleResize(window.innerWidth, window.innerHeight);
  needsRender = true;
});

// =============================================================================
// 4. MAIN ANIMATION LOOP
// =============================================================================
let lastTime = performance.now();
let lastTrackedStopIndex = -1;
let lastUiScrollProgress = -1;
let needsRender = true;
let lastSkyUpdate = -Infinity;

function animate(now: number) {
  requestAnimationFrame(animate);

  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  // 1. Smoothly damp scroll progress toward actual scroll bar position
  const diffScroll = rawScrollProgress - smoothedScrollProgress;
  let scrollChanged = false;
  if (!walk && Math.abs(diffScroll) > 0.0001) {
    smoothedScrollProgress += diffScroll * (1 - Math.exp(-dt * 4.8));
    scrollChanged = true;
  } else if (!walk && smoothedScrollProgress !== rawScrollProgress) {
    smoothedScrollProgress = rawScrollProgress;
    scrollChanged = true;
  }

  const activeStop = scrollChanged
    ? applyScrollProgressToScene(houseGroups, smoothedScrollProgress)
    : undefined;

  // 2. Smoothly animate interactive doors & assets
  const doorsMoved = houseGroups.doorManager.update(dt);
  if (doorsMoved) houseGroups.lighting.moving.update();

  // Sync Floor Selector UI only when scroll progress changes
  if (activeStop && Math.abs(smoothedScrollProgress - lastUiScrollProgress) > 0.0001) {
    lastUiScrollProgress = smoothedScrollProgress;
    syncSelector(smoothedScrollProgress,activeStop.index);
    if (lastTrackedStopIndex === -1) {
      lastTrackedStopIndex = activeStop.index;
    } else if (activeStop.index !== lastTrackedStopIndex) {
      lastTrackedStopIndex = activeStop.index;
      if (programmaticTargetIndex === null) {
        showFloorLabel(activeStop.index, 1800);
      }
    }
  }

  // 3. Smoothly animate Day / Night transition & Season weights
  let lightingDirty = false;
  if (Math.abs(targetNightPhase - currentNightPhase) > 0.0005) {
    currentNightPhase += (targetNightPhase - currentNightPhase) * (1 - Math.exp(-dt * 3.2));
    lightingDirty = true;
  }

  const seasonDamp = 1 - Math.exp(-dt * 2.4);
  for (const s of SEASON_ORDER) {
    const diff = targetSeasonWeights[s] - currentSeasonWeights[s];
    if (Math.abs(diff) > 0.0004) {
      currentSeasonWeights[s] += diff * seasonDamp;
      lightingDirty = true;
    } else if (currentSeasonWeights[s] !== targetSeasonWeights[s]) {
      currentSeasonWeights[s] = targetSeasonWeights[s];
      lightingDirty = true;
    }
  }

  if (lightingDirty) {
    applyDayNightState(lightingRig, houseGroups, currentNightPhase, currentSeasonWeights);
  }

  if (houseGroups.lighting.update(dt)) needsRender = true;
  const nightFactor = currentNightFactor();

  // 4. Update Camera Controls & skip heavy GPU passes when completely idle
  const cameraMoved = walk ? walk.update(dt, doorsMoved) : cameraController.update(dt);
  if (transition) {
    if (!transition.update(now)) transition = undefined;
    needsRender = true;
  }
  const weatherActive = weatherSystem.hasActiveWeather(currentSeasonWeights, nightFactor);

  if (scrollChanged || doorsMoved || lightingDirty) {
    renderer.shadowMap.needsUpdate = true;
  }

  if (!needsRender && !scrollChanged && !doorsMoved && !lightingDirty && !cameraMoved) {
    if (!weatherActive) return;
  }
  needsRender = false;

  if (!mobileRendering || transition || cameraMoved || lightingDirty || now - lastSkyUpdate >= 100) {
    skyRenderer.update(currentNightPhase, currentSeasonWeights);
    lastSkyUpdate = now;
  }
  renderFrame(now, nightFactor);
}

function currentNightFactor() {
  const cycle = ((currentNightPhase % 2) + 2) % 2;
  return cycle <= 1 ? cycle : 2 - cycle;
}

function renderFrame(now: number, nightFactor = currentNightFactor()) {
  if (walk) renderer.render(scene, walk.camera);
  else edgeBlur.render(scene, cameraController.camera);
  weatherSystem.updateAndRender(
    renderer,
    walk?.camera ?? cameraController.camera,
    walk ? null : edgeBlur,
    now * 0.001,
    currentSeasonWeights,
    nightFactor,
    walk ? 1 : smoothedScrollProgress
  );
}

requestAnimationFrame(animate);
