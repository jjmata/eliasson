import * as THREE from 'three';

// Units are metres. Only the rig is translated or rotated during immersive
// presentation. The headset owns the camera, including eye height and pitch.
export function installWalk({
  renderer, scene, camera, rig, canvas, resolve, teleportTarget,
  onSpace = () => {}, onSunset = () => {}, onStep = () => {}, onView = () => {}, onTime = () => {}, onState = () => {},
}) {
  const xr = renderer.xr;
  xr.enabled = true;
  camera.rotation.order = 'YXZ';
  const clamp = THREE.MathUtils.clamp;
  const head = new THREE.Vector3();
  const local = new THREE.Vector3();
  const orientation = new THREE.Quaternion();
  const angles = new THREE.Euler(0, 0, 0, 'YXZ');
  const standing = camera.position.y || 1.62;
  const home = [rig.position.x, rig.position.z, rig.rotation.y + camera.rotation.y, camera.rotation.x];
  let session, starting, initialPose, desktopFov, destroyed;
  let heading = home[2], tilt = home[3];

  // Rotating about the headset, not the reference-space origin, keeps
  // snap turns stationary after the user has walked across their room.
  function place(x, z, yaw) {
    rig.rotation.y = yaw - angles.y;
    head.copy(local).applyQuaternion(rig.quaternion);
    rig.position.x = x - head.x;
    rig.position.z = z - head.z;
    head.add(rig.position);
    heading = yaw;
  }

  function snapTo(x, z, yaw = 0, pitch = 0) {
    clearInput();
    if (session && xr.isPresenting) {
      if (initialPose) initialPose = [x, z, yaw];
      else place(x, z, yaw);
      return;
    }
    rig.position.set(x, 0, z);
    rig.rotation.set(0, 0, 0);
    camera.position.set(0, standing, 0);
    camera.rotation.set(pitch, yaw, 0, 'YXZ');
    heading = yaw;
    tilt = pitch;
  }

  const cleanups = [];
  function listen(obj, type, fn) {
    obj.addEventListener(type, fn);
    cleanups.push(() => obj.removeEventListener(type, fn));
  }

  const keys = new Set();
  const controls = new Set(['KeyW','KeyA','KeyS','KeyD','ArrowLeft','ArrowRight',
    'ArrowUp','ArrowDown','ShiftLeft','ShiftRight']);
  const originalAction = canvas.style.touchAction;
  canvas.style.touchAction = 'none';
  let look, stick, aim;
  function clearInput() {
    keys.clear();
    look = stick = aim = null;
    arc.visible = marker.visible = false;
  }
  listen(window, 'blur', clearInput);
  listen(document, 'visibilitychange', clearInput);
  listen(window, 'keydown', e => {
    if (session || !controls.has(e.code) || e.metaKey || e.altKey || e.ctrlKey ||
        e.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    e.preventDefault();
    if (!e.repeat && !e.code.startsWith('Shift')) onState('moving');
    keys.add(e.code);
  });
  listen(window, 'keyup', e => keys.delete(e.code));

  // Drag anywhere to look. On touchscreens a second fingertip acts as a
  // joystick, so the visitor may also walk while looking around.
  listen(canvas, 'pointerdown', e => {
    if (session || e.button !== 0) return;
    if (!look) look = { id: e.pointerId, x: e.clientX, y: e.clientY };
    else if (!stick && e.pointerType === 'touch') {
      stick = { id: e.pointerId, x: e.clientX, y: e.clientY, side: 0, forward: 0 };
    } else return;
    canvas.setPointerCapture(e.pointerId);
    onState('moving');
  });
  listen(canvas, 'pointermove', e => {
    if (e.pointerId === look?.id) {
      const speed = clamp(2 / Math.max(1, canvas.clientHeight), 0.002, 0.006);
      camera.rotation.y -= (e.clientX - look.x) * speed;
      camera.rotation.x = clamp(camera.rotation.x - (e.clientY - look.y) * speed, -1.54, 1.54);
      look.x = e.clientX;
      look.y = e.clientY;
    } else if (e.pointerId === stick?.id) {
      stick.side = (e.clientX - stick.x) / 58;
      stick.forward = (stick.y - e.clientY) / 58;
    }
  });
  for (const type of ['pointerup','pointercancel','lostpointercapture']) {
    listen(canvas, type, e => {
      if (e.pointerId === look?.id) look = null;
      if (e.pointerId === stick?.id) stick = null;
    });
  }

  // A low ballistic arc works when pointing horizontally at distant floor
  // or down at nearby floor. It appears only when a trigger is held.
  const origin = new THREE.Vector3(), ray = new THREE.Vector3();
  const points = new THREE.BufferAttribute(new Float32Array(33 * 3), 3);
  points.setUsage(THREE.DynamicDrawUsage);
  const arc = new THREE.Line(
    new THREE.BufferGeometry().setAttribute('position', points),
    new THREE.LineBasicMaterial({ transparent: true, opacity: 0.86, depthWrite: false, toneMapped: false }),
  );
  const marker = new THREE.Mesh(
    new THREE.RingGeometry(0.155, 0.193, 48),
    new THREE.MeshBasicMaterial({ color: 0xfffbdc, transparent: true, opacity: 0.95,
      depthWrite: false, toneMapped: false, side: THREE.DoubleSide }),
  );
  arc.frustumCulled = false;
  marker.rotation.x = -Math.PI / 2;
  scene.add(arc, marker);
  clearInput();

  function showAim(hand) {
    if (!hand.visible || !session || initialPose) {
      arc.visible = marker.visible = false;
      return false;
    }
    hand.updateWorldMatrix(true, false);
    origin.setFromMatrixPosition(hand.matrixWorld);
    ray.set(0, 0, -1).transformDirection(hand.matrixWorld).multiplyScalar(7.3);
    const g = 8.2;
    const t = (ray.y + Math.sqrt(ray.y ** 2 + 2 * g * Math.max(0, origin.y))) / g;
    const x = origin.x + ray.x * t, z = origin.z + ray.z * t;
    const valid = origin.y > 0 && teleportTarget(x, z);
    arc.visible = true;
    arc.material.color.setHex(valid ? 0xfffbdc : 0xff8b6b);
    marker.visible = valid;
    marker.position.set(x, 0.022, z);
    for (let i = 0; i < points.count; i++) {
      const u = t * i / (points.count - 1);
      points.setXYZ(i, origin.x + ray.x*u, origin.y + ray.y*u - 0.5*g*u*u, origin.z + ray.z*u);
    }
    points.needsUpdate = true;
    return valid;
  }
  const hands = [xr.getController(0), xr.getController(1)];
  for (const hand of hands) {
    rig.add(hand);
    listen(hand, 'selectstart', () => { if (session) aim = hand; });
    listen(hand, 'select', () => {
      if (showAim(hand)) place(marker.position.x, marker.position.z, heading);
      aim = null;
      arc.visible = marker.visible = false;
    });
    for (const type of ['selectend', 'disconnected']) {
      listen(hand, type, () => {
        if (aim === hand) {
          aim = null;
          arc.visible = marker.visible = false;
        }
      });
    }
  }

  const buttons = new WeakMap();
  function sticks() {
    let side = 0, forward = 0;
    for (const source of session.inputSources) {
      const pad = source.gamepad;
      if (!pad) continue;
      const offset = pad.axes.length >= 4 ? 2 : 0;
      const x = pad.axes[offset] || 0, y = pad.axes[offset + 1] || 0;
      if (!buttons.has(source)) buttons.set(source, { turn: false, time: false });
      const latch = buttons.get(source);
      if (source.handedness === 'left') {
        const r = Math.hypot(x, y);
        if (r > 0.16) {
          const factor = Math.min(1, (r - 0.16) / 0.84) / r;
          side = x * factor;
          forward = -y * factor;
        }
      } else if (Math.abs(x) > 0.72 && !latch.turn) {
        place(head.x, head.z, heading - Math.sign(x) * Math.PI / 6);
        latch.turn = true;
      } else if (Math.abs(x) < 0.29) latch.turn = false;
      // One action per squeeze, even across a scene change or controller reorder.
      const grip = !!pad.buttons[1]?.pressed;
      if (grip && !latch.grip) {
        if (source.handedness === 'left') onSpace();
        if (source.handedness === 'right') onSunset();
      }
      latch.grip = grip;
      const time = !!pad.buttons[4]?.pressed;
      if (time && !latch.time) onTime(source.handedness === 'left' ? -1 : 1);
      latch.time = time;
      const change = !!pad.buttons[5]?.pressed;
      if (change && !latch.change) onView(source.handedness === 'left' ? -1 : 1);
      latch.change = change;
    }
    return [side, forward];
  }

  function update(dt) {
    dt = clamp(dt || 0, 0, 0.05);
    let side, forward, speed = 1.35;
    if (session) {
      if (!xr.isPresenting || (session.visibilityState && session.visibilityState !== 'visible')) return;
      const frame = xr.getFrame();
      const space = xr.getReferenceSpace();
      const pose = frame && space && frame.getViewerPose(space);
      if (!pose) return;
      local.copy(pose.transform.position);
      orientation.copy(pose.transform.orientation);
      angles.setFromQuaternion(orientation);
      tilt = angles.x;
      if (initialPose) {
        place(...initialPose);
        initialPose = null;
      }
      head.copy(local).applyQuaternion(rig.quaternion).add(rig.position);
      heading = rig.rotation.y + angles.y;
      [side, forward] = sticks();
      if (aim) {
        showAim(aim);
        return;
      }
    } else {
      if (keys.has('ShiftLeft') || keys.has('ShiftRight')) speed = 2.7;
      camera.rotation.y += (keys.has('ArrowLeft') - keys.has('ArrowRight')) * 1.55 * dt;
      side = keys.has('KeyD') - keys.has('KeyA') + (stick?.side || 0);
      forward = (keys.has('KeyW') || keys.has('ArrowUp')) -
        (keys.has('KeyS') || keys.has('ArrowDown')) + (stick?.forward || 0);
      head.copy(rig.position);
      heading = rig.rotation.y + camera.rotation.y;
    }
    if (!side && !forward) return;
    const stride = dt * speed / Math.max(1, Math.hypot(forward, side));
    const c = Math.cos(heading), s = Math.sin(heading);
    const target = resolve(head.x, head.z,
      head.x + (c*side - s*forward) * stride, head.z - (s*side + c*forward) * stride);
    const dx = target.x - head.x, dz = target.z - head.z;
    rig.position.x += dx;
    rig.position.z += dz;
    head.x += dx;
    head.z += dz;
    if (dx || dz) onStep(Math.hypot(dx, dz));
  }

  function ended() {
    if (!session) return;
    session.removeEventListener('visibilitychange', clearInput);
    session = null;
    camera.fov = desktopFov;
    camera.updateProjectionMatrix();
    if (initialPose) snapTo(...initialPose, tilt);
    else snapTo(head.x, head.z, heading, clamp(tilt, -1.54, 1.54));
    initialPose = null;
    if (!destroyed) onState('ended');
  }

  async function enterVR() {
    if (session || starting || destroyed) return;
    if (!window.isSecureContext) throw new Error('Open the HTTPS site directly in your Quest browser.');
    if (!navigator.xr?.requestSession) throw new Error('Open this link directly in Meta Quest Browser to enter VR.');
    starting = true;
    let next;
    try {
      // Request in the click handler, before awaiting any capability checks.
      next = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor'] });
      let space = 'local-floor';
      try { await next.requestReferenceSpace(space); }
      catch { space = 'local'; }
      if (destroyed) { await next.end(); return; }
      clearInput();
      desktopFov = camera.fov;
      tilt = camera.rotation.x;
      initialPose = [rig.position.x, rig.position.z, rig.rotation.y + camera.rotation.y];
      rig.position.y = space === 'local' ? standing : 0;
      xr.setReferenceSpaceType(space);
      session = next;
      next.addEventListener('visibilitychange', clearInput);
      await xr.setSession(next);
      next.addEventListener('end', ended, { once: true });
      onState('entered');
    } catch (error) {
      if (next) await next.end().catch(() => {});
      ended();
      if (error.name === 'NotSupportedError') throw new Error('Immersive VR is unavailable here. Open this page directly in Meta Quest Browser.');
      if (error.name === 'SecurityError' || error.name === 'NotAllowedError') {
        throw new Error('Allow VR access in the Quest browser and open the site in its own tab.');
      }
      throw new Error('Could not enter VR. ' + (error.message || error.name || 'Try again from the headset.'));
    } finally {
      starting = false;
    }
  }
  async function exitVR() { if (session) await session.end(); }
  function dispose() {
    destroyed = true;
    clearInput();
    exitVR().catch(() => {});
    for (const cleanup of cleanups) cleanup();
    canvas.style.touchAction = originalAction;
    for (const hand of hands) rig.remove(hand);
    for (const object of [arc, marker]) {
      scene.remove(object);
      object.geometry.dispose();
      object.material.dispose();
    }
  }

  return { update, enterVR, exitVR, reset: () => snapTo(...home), snapTo, dispose };
}
