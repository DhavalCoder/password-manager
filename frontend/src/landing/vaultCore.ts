// "Vault core": a decorative Three.js scene for the landing hero.
// Patterns follow the threejs-skills guidance: capped pixel ratio, few draw
// calls (one LineSegments, one Mesh, one Points), resize handling, normalized
// pointer input, and full disposal on teardown.
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  EdgesGeometry,
  Group,
  IcosahedronGeometry,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Points,
  PointsMaterial,
  Scene,
  WebGLRenderer,
} from 'three';

const TRUST = new Color('#60A5FA');
const SECURE = new Color('#34D399');

/** Mounts the scene into `canvas`; returns a cleanup function. */
export function mountVaultCore(canvas: HTMLCanvasElement): () => void {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));

  const scene = new Scene();
  const camera = new PerspectiveCamera(40, 1, 0.1, 100);
  camera.position.set(0, 0, 7.5);

  const core = new Group();
  scene.add(core);

  // Outer shell: crisp edges of a low-poly icosahedron (one draw call).
  const shellSource = new IcosahedronGeometry(1.9, 1);
  const shellGeometry = new EdgesGeometry(shellSource);
  shellSource.dispose();
  const shellMaterial = new LineBasicMaterial({ color: TRUST, transparent: true, opacity: 0.55 });
  const shell = new LineSegments(shellGeometry, shellMaterial);
  core.add(shell);

  // Inner key: a faint solid core.
  const innerGeometry = new IcosahedronGeometry(0.75, 0);
  const innerMaterial = new MeshBasicMaterial({ color: SECURE, transparent: true, opacity: 0.18, wireframe: false });
  const inner = new Mesh(innerGeometry, innerMaterial);
  core.add(inner);

  // Encrypted "shards": points on a tilted orbit band around the core.
  const COUNT = 420;
  const positions = new Float32Array(COUNT * 3);
  const colors = new Float32Array(COUNT * 3);
  for (let i = 0; i < COUNT; i++) {
    const angle = Math.random() * Math.PI * 2;
    const radius = 2.6 + Math.random() * 0.9;
    positions[i * 3] = Math.cos(angle) * radius;
    positions[i * 3 + 1] = (Math.random() - 0.5) * 0.35;
    positions[i * 3 + 2] = Math.sin(angle) * radius;
    const c = Math.random() < 0.7 ? TRUST : SECURE;
    colors.set([c.r, c.g, c.b], i * 3);
  }
  const shardGeometry = new BufferGeometry();
  shardGeometry.setAttribute('position', new BufferAttribute(positions, 3));
  shardGeometry.setAttribute('color', new BufferAttribute(colors, 3));
  const shardMaterial = new PointsMaterial({
    size: 0.045,
    sizeAttenuation: true,
    vertexColors: true,
    transparent: true,
    opacity: 0.85,
    blending: AdditiveBlending,
    depthWrite: false,
  });
  const shards = new Points(shardGeometry, shardMaterial);
  shards.rotation.x = 0.42;
  scene.add(shards);

  // Resize to the canvas' CSS box.
  const resize = () => {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(canvas);
  resize();

  // Gentle pointer parallax (normalized device coordinates, eased).
  const target = { x: 0, y: 0 };
  const onPointerMove = (e: PointerEvent) => {
    target.x = (e.clientX / window.innerWidth) * 2 - 1;
    target.y = -(e.clientY / window.innerHeight) * 2 + 1;
  };
  window.addEventListener('pointermove', onPointerMove, { passive: true });

  // Render only while visible (on screen and tab not hidden).
  let onScreen = true;
  const intersection = new IntersectionObserver(([entry]) => { onScreen = entry.isIntersecting; });
  intersection.observe(canvas);

  let last = performance.now();
  renderer.setAnimationLoop((now) => {
    if (!onScreen || document.hidden) { last = now; return; }
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    core.rotation.y += dt * 0.12;
    core.rotation.x += (target.y * 0.25 - core.rotation.x) * 0.04;
    core.rotation.z += (-target.x * 0.12 - core.rotation.z) * 0.04;
    inner.rotation.y -= dt * 0.35;
    shards.rotation.y += dt * 0.05;
    renderer.render(scene, camera);
  });

  return () => {
    renderer.setAnimationLoop(null);
    window.removeEventListener('pointermove', onPointerMove);
    resizeObserver.disconnect();
    intersection.disconnect();
    shellGeometry.dispose();
    shellMaterial.dispose();
    innerGeometry.dispose();
    innerMaterial.dispose();
    shardGeometry.dispose();
    shardMaterial.dispose();
    renderer.dispose();
  };
}
