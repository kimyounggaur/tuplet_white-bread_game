// Models are loaded only after the visitor chooses to explore the workshop.
const exploreButton = document.getElementById("workshopExplore");
const dialog = document.getElementById("workshopDialog");
const canvas = document.getElementById("modelCanvas");
const poster = document.getElementById("modelPoster");
const status = document.getElementById("modelStatus");
const selector = document.getElementById("modelSelect");
const resetButton = document.getElementById("modelReset");
const closeButton = document.getElementById("modelClose");

const groups = [
  ["공방", "backgrounds", [
    ["workshop_wide", "공방 전체"],
    ["workshop_mobile", "작은 공방"],
    ["cutting_board_background", "도마 작업 공간"],
  ]],
  ["건물과 시설", "facilities", [
    ["bakery_exterior", "4/4 식빵 공방"],
    ["bakery_oven", "베이킹 오븐"],
    ["bread_shelf", "식빵 선반"],
    ["cutting_workbench", "제빵 작업대"],
  ]],
  ["제빵 도구", "objects", [
    ["01_bread_loaf", "통식빵"],
    ["02_bread_slice", "식빵 한 조각"],
    ["03_cutting_board", "나무 도마"],
    ["04_bread_knife", "빵칼"],
    ["05_order_ticket", "주문서"],
    ["06_recipe_book", "레시피북"],
    ["07_flour_jar", "밀가루병"],
  ]],
  ["주문과 조작", "ui", [
    ["button_play", "재생 버튼"],
    ["button_settings", "설정 버튼"],
    ["button_sound", "소리 버튼"],
    ["order_listen", "듣기 주문"],
    ["order_score", "악보 주문"],
    ["order_voice", "말 주문"],
    ["recipe_card", "레시피 카드"],
    ["stamp_complete", "완성 도장"],
    ["stamp_master", "장인 도장"],
  ]],
  ["타이머", "character", [
    ["timer_normal", "타이머 · 기본"],
    ["timer_happy", "타이머 · 기쁨"],
    ["timer_puzzled", "타이머 · 갸웃"],
    ["timer_counting", "타이머 · 박자 세기"],
  ]],
];
const labels = new Map(groups.flatMap(([, folder, items]) => items.map(([slug, label]) => [`${folder}/${slug}`, label])));
const angles = {
  "objects/01_bread_loaf": [27, 23],
  "objects/02_bread_slice": [15, 15],
  "objects/03_cutting_board": [16, 65],
  "objects/04_bread_knife": [10, 65],
  "objects/05_order_ticket": [10, 67],
  "objects/06_recipe_book": [14, 58],
  "objects/07_flour_jar": [19, 16],
  "facilities/bakery_exterior": [22, 14],
  "facilities/bakery_oven": [21, 14],
  "facilities/bread_shelf": [19, 12],
  "facilities/cutting_workbench": [24, 19],
};

let libraries;
let view = null;
let generation = 0;
let pendingFetch = null;
let pendingFrame = 0;
let resizeObserver = null;
let resetting = false;

function modules() {
  if (!libraries) {
    libraries = Promise.all([
      import("../vendor/three/three.module.min.js"),
      import("../vendor/three/GLTFLoader.js"),
      import("../vendor/three/OrbitControls.js"),
      import("../vendor/three/RoomEnvironment.js"),
    ]).catch((error) => {
      libraries = null;
      throw error;
    });
  }
  return libraries;
}

function requestRender() {
  if (!dialog.open || document.hidden || !view || view.failed || !view.model || pendingFrame) return;
  pendingFrame = requestAnimationFrame(() => {
    pendingFrame = 0;
    if (!dialog.open || document.hidden || !view?.model || view.failed) return;
    try {
      view.renderer.render(view.scene, view.camera);
      canvas.hidden = false;
      poster.hidden = true;
    } catch {
      showFallback("그림으로 공방을 둘러볼 수 있어요.");
    }
  });
}

function releaseModel(model) {
  if (!model) return;
  const geometries = new Set();
  const materials = new Set();
  const textures = new Set();
  model.traverse((object) => {
    if (object.geometry) geometries.add(object.geometry);
    const list = Array.isArray(object.material) ? object.material : [object.material];
    list.filter(Boolean).forEach((material) => {
      materials.add(material);
      Object.values(material).forEach((value) => {
        if (value?.isTexture) textures.add(value);
      });
    });
  });
  geometries.forEach((geometry) => geometry.dispose());
  materials.forEach((material) => material.dispose());
  textures.forEach((texture) => {
    const bitmap = texture.source?.data;
    texture.dispose();
    if (typeof bitmap?.close === "function") bitmap.close();
  });
}

function removeCurrentModel() {
  if (!view?.model) return;
  view.scene.remove(view.model);
  releaseModel(view.model);
  view.model = null;
  view.initial = null;
}

function showFallback(message) {
  cancelAnimationFrame(pendingFrame);
  pendingFrame = 0;
  canvas.hidden = true;
  poster.hidden = false;
  status.textContent = message;
  resetButton.disabled = true;
  if (view) {
    view.failed = true;
    view.controls.enabled = false;
  }
}

function resize() {
  if (!view || !dialog.open) return;
  const bounds = canvas.parentElement.getBoundingClientRect();
  const width = Math.max(1, Math.round(bounds.width));
  const height = Math.max(1, Math.round(bounds.height));
  if (width < 2 || height < 2) return;
  const aspect = width / height;
  const frame = view.frame;
  if (frame) {
    const frameWidth = Math.max(frame.width, frame.height * aspect);
    const frameHeight = frameWidth / aspect;
    view.camera.left = -frameWidth / 2;
    view.camera.right = frameWidth / 2;
    view.camera.top = frameHeight / 2;
    view.camera.bottom = -frameHeight / 2;
    view.camera.updateProjectionMatrix();
  }
  view.renderer.setSize(width, height, false);
  requestRender();
}

function createView(THREE, OrbitControls, RoomEnvironment) {
  const context = canvas.getContext("webgl2", { alpha: true, antialias: true, powerPreference: "low-power" });
  if (!context) throw new Error("WebGL is unavailable");
  const renderer = new THREE.WebGLRenderer({ canvas, context, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.toneMappingExposure = 1.25;
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.001, 1000);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = false;
  controls.autoRotate = false;
  controls.enablePan = false;
  controls.minZoom = 0.45;
  controls.maxZoom = 4;
  controls.minPolarAngle = 0.05;
  controls.maxPolarAngle = Math.PI - 0.05;
  controls.addEventListener("change", requestRender);
  const hemisphere = new THREE.HemisphereLight(0xeaf5ff, 0xb99162, 1.5);
  scene.add(hemisphere);
  const key = new THREE.DirectionalLight(0xffe3bf, 3.5);
  const fill = new THREE.DirectionalLight(0xd5e8ff, 1.8);
  const rim = new THREE.DirectionalLight(0xffeccd, 2);
  key.position.set(-3, 5, 4);
  fill.position.set(4, 2, 3);
  rim.position.set(2, 4, -3);
  scene.add(key, fill, rim);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  let environment = null;
  try {
    environment = pmrem.fromScene(room, 0.04);
    scene.environment = environment.texture;
    scene.environmentIntensity = 0.7;
  } catch {
    // Direct studio lights still illuminate the model on limited graphics hardware.
  } finally {
    room.dispose();
    pmrem.dispose();
  }
  view = { THREE, renderer, scene, camera, controls, environment, model: null, frame: null, initial: null, failed: false };
  if (typeof ResizeObserver === "function") {
    resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(canvas.parentElement);
  }
  resize();
}

function fitModel(gltf, key) {
  const { THREE, scene, camera, controls } = view;
  view.model = gltf.scene;
  scene.add(gltf.scene);
  gltf.scene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(gltf.scene);
  if (box.isEmpty()) throw new Error("The model has no geometry");
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const extent = Math.max(size.x, size.y, size.z, 0.01);
  const embeddedCamera = key.startsWith("backgrounds/")
    ? gltf.cameras.find((item) => item.name.includes("Composition")) || gltf.cameras[0]
    : null;
  if (embeddedCamera?.isOrthographicCamera) {
    embeddedCamera.updateWorldMatrix(true, false);
    embeddedCamera.getWorldPosition(camera.position);
    embeddedCamera.getWorldQuaternion(camera.quaternion);
    view.frame = {
      width: embeddedCamera.right - embeddedCamera.left,
      height: embeddedCamera.top - embeddedCamera.bottom,
    };
    const direction = camera.getWorldDirection(new THREE.Vector3());
    controls.target.copy(camera.position).addScaledVector(direction, camera.position.distanceTo(center));
  } else {
    const [yaw, elevation] = angles[key] || (key.startsWith("character/") ? [12, 9] : [9, 8]);
    const theta = THREE.MathUtils.degToRad(yaw);
    const phi = THREE.MathUtils.degToRad(elevation);
    const direction = new THREE.Vector3(Math.sin(theta) * Math.cos(phi), Math.sin(phi), Math.cos(theta) * Math.cos(phi));
    camera.position.copy(center).addScaledVector(direction, extent * 3);
    camera.lookAt(center);
    controls.target.copy(center);
    camera.updateMatrixWorld(true);
    const local = new THREE.Box3();
    for (const x of [box.min.x, box.max.x]) {
      for (const y of [box.min.y, box.max.y]) {
        for (const z of [box.min.z, box.max.z]) {
          local.expandByPoint(new THREE.Vector3(x, y, z).applyMatrix4(camera.matrixWorldInverse));
        }
      }
    }
    view.frame = { width: (local.max.x - local.min.x) * 1.16, height: (local.max.y - local.min.y) * 1.16 };
  }
  camera.near = Math.max(extent * 0.001, 0.0001);
  camera.far = Math.max(extent * 20, 10);
  camera.zoom = 1;
  camera.updateProjectionMatrix();
  controls.enabled = true;
  controls.update();
  view.initial = { position: camera.position.clone(), quaternion: camera.quaternion.clone(), target: controls.target.clone() };
  resize();
}

async function loadModel(key) {
  const label = labels.get(key);
  if (!label) return;
  const token = ++generation;
  pendingFetch?.abort();
  const abort = new AbortController();
  pendingFetch = abort;
  removeCurrentModel();
  canvas.hidden = true;
  poster.hidden = false;
  poster.src = `assets/remaster/images/${key}.webp`;
  poster.alt = label;
  canvas.setAttribute("aria-label", `${label} 입체 모형`);
  status.textContent = "입체 모형을 불러오고 있어요.";
  resetButton.disabled = true;
  try {
    const [THREE, { GLTFLoader }, { OrbitControls }, { RoomEnvironment }] = await modules();
    if (token !== generation || !dialog.open) return;
    if (!view) createView(THREE, OrbitControls, RoomEnvironment);
    if (view.renderer.getContext().isContextLost()) throw new Error("The graphics context is unavailable");
    view.failed = false;
    const response = await fetch(`assets/remaster/models/${key}.glb`, { signal: abort.signal });
    if (!response.ok) throw new Error(`Model request failed with status ${response.status}`);
    const buffer = await response.arrayBuffer();
    if (token !== generation || !dialog.open) return;
    const gltf = await new GLTFLoader().parseAsync(buffer, new URL("assets/remaster/models/", document.baseURI).href);
    if (token !== generation || !dialog.open) {
      releaseModel(gltf.scene);
      return;
    }
    fitModel(gltf, key);
    status.textContent = "드래그·방향키로 회전하고, 두 손가락·휠·+·−로 확대해요.";
    resetButton.disabled = false;
    requestRender();
  } catch (error) {
    if (token !== generation || !dialog.open || error.name === "AbortError") return;
    removeCurrentModel();
    console.warn("공방 3D 모형을 표시하지 못했습니다.", error);
    const unavailable = error.message === "WebGL is unavailable";
    showFallback(unavailable
      ? "이 기기에서는 3D 보기를 지원하지 않아 그림으로 보여 드려요. 다른 모형도 골라 보세요."
      : "입체 모형을 열기 어려워 그림으로 보여 드려요. 다른 모형도 골라 보세요.");
  } finally {
    if (pendingFetch === abort) pendingFetch = null;
  }
}

function resetView() {
  if (!view?.initial || resetting) return;
  resetting = true;
  const { camera, controls, initial } = view;
  camera.position.copy(initial.position);
  camera.quaternion.copy(initial.quaternion);
  camera.zoom = 1;
  controls.target.copy(initial.target);
  camera.updateProjectionMatrix();
  controls.update();
  requestRender();
  resetting = false;
}

function keyboardView(event) {
  if (!view?.model || event.altKey || event.ctrlKey || event.metaKey) return;
  const keys = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "+", "=", "-", "0", "Home"];
  if (!keys.includes(event.key)) return;
  event.preventDefault();
  event.stopPropagation();
  const { THREE, camera, controls } = view;
  if (event.key === "0" || event.key === "Home") {
    resetView();
    return;
  }
  if (["+", "=", "-"].includes(event.key)) {
    camera.zoom = THREE.MathUtils.clamp(camera.zoom * (event.key === "-" ? 1 / 1.15 : 1.15), controls.minZoom, controls.maxZoom);
    camera.updateProjectionMatrix();
  } else {
    const relative = camera.position.clone().sub(controls.target);
    const spherical = new THREE.Spherical().setFromVector3(relative);
    const step = Math.PI / 24;
    if (event.key === "ArrowLeft") spherical.theta -= step;
    if (event.key === "ArrowRight") spherical.theta += step;
    if (event.key === "ArrowUp") spherical.phi -= step;
    if (event.key === "ArrowDown") spherical.phi += step;
    spherical.phi = THREE.MathUtils.clamp(spherical.phi, controls.minPolarAngle, controls.maxPolarAngle);
    camera.position.copy(controls.target).add(new THREE.Vector3().setFromSpherical(spherical));
    camera.lookAt(controls.target);
  }
  controls.update();
  requestRender();
}

function disposeView() {
  generation++;
  pendingFetch?.abort();
  pendingFetch = null;
  cancelAnimationFrame(pendingFrame);
  pendingFrame = 0;
  resizeObserver?.disconnect();
  resizeObserver = null;
  if (!view) return;
  removeCurrentModel();
  view.controls.dispose();
  view.scene.environment = null;
  view.environment?.dispose();
  view.renderer.dispose();
  view = null;
  canvas.hidden = true;
  poster.hidden = false;
}

if (exploreButton && dialog && canvas && poster && status && selector && resetButton && closeButton) {
  selector.replaceChildren(...groups.map(([label, folder, items]) => {
    const optgroup = document.createElement("optgroup");
    optgroup.label = label;
    for (const [slug, title] of items) {
      const option = document.createElement("option");
      option.value = `${folder}/${slug}`;
      option.textContent = title;
      optgroup.append(option);
    }
    return optgroup;
  }));
  canvas.tabIndex = 0;
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-describedby", "modelStatus");
  canvas.setAttribute("aria-keyshortcuts", "ArrowLeft ArrowRight ArrowUp ArrowDown + - Home");
  exploreButton.addEventListener("click", () => {
    if (dialog.open) return;
    dialog.showModal();
    selector.value = "backgrounds/workshop_wide";
    loadModel(selector.value);
  });
  selector.addEventListener("change", () => loadModel(selector.value));
  resetButton.addEventListener("click", resetView);
  closeButton.addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", () => {
    if (dialog.open) return;
    disposeView();
    exploreButton.focus({ preventScroll: true });
  });
  canvas.addEventListener("keydown", keyboardView);
  canvas.addEventListener("webglcontextlost", (event) => {
    event.preventDefault();
    generation++;
    pendingFetch?.abort();
    removeCurrentModel();
    showFallback("그림으로 공방을 둘러볼 수 있어요. 닫은 뒤 다시 열어 주세요.");
  });
  canvas.addEventListener("webglcontextrestored", () => {
    if (dialog.open) loadModel(selector.value);
  });
  window.addEventListener("resize", resize);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      cancelAnimationFrame(pendingFrame);
      pendingFrame = 0;
    } else {
      requestRender();
    }
  });
  window.addEventListener("pagehide", disposeView);
}
