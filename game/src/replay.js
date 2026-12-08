export function createReplaySystem(maxFrames = 180) {
  const frames = [];
  let playbackIndex = 0;
  let playbackSpeed = 0.52;
  let playbackAccum = 0;
  let active = false;

  function clear() {
    frames.length = 0;
    playbackIndex = 0;
    playbackAccum = 0;
    active = false;
  }

  function recordFrame(players, ball) {
    if (active) return;
    const snap = {
      ball: { x: ball.x, y: ball.y, z: ball.z, rx: ball.mesh.rotation.x, rz: ball.mesh.rotation.z },
      players: players.map((p) => ({
        x: p.x,
        z: p.z,
        facing: p.facing,
        vx: p.vx,
        vz: p.vz,
        kickTimer: p.kickTimer,
        diveTimer: p.diveTimer,
        diveDir: p.diveDir,
      })),
    };
    frames.push(snap);
    if (frames.length > maxFrames) frames.shift();
  }

  function startReplay() {
    if (frames.length < 30) return false;
    active = true;
    // Play back the final ~2.4 seconds leading up to & through the goal
    playbackIndex = Math.max(0, frames.length - 145);
    playbackAccum = 0;
    return true;
  }

  function stopReplay() {
    active = false;
  }

  function stepReplay(players, ball, animatePlayerRig, dt) {
    if (!active || frames.length === 0) return true;

    playbackAccum += dt * 60 * playbackSpeed;
    while (playbackAccum >= 1) {
      playbackIndex += 1;
      playbackAccum -= 1;
    }

    if (playbackIndex >= frames.length) {
      active = false;
      return true;
    }

    const snap = frames[playbackIndex];
    ball.mesh.position.set(snap.ball.x, snap.ball.y, snap.ball.z);
    ball.mesh.rotation.x = snap.ball.rx;
    ball.mesh.rotation.z = snap.ball.rz;
    ball.shadow.position.set(snap.ball.x, 0.03, snap.ball.z);

    for (let i = 0; i < players.length && i < snap.players.length; i++) {
      const p = players[i];
      const sp = snap.players[i];
      p.x = sp.x;
      p.z = sp.z;
      p.facing = sp.facing;
      p.vx = sp.vx;
      p.vz = sp.vz;
      p.kickTimer = sp.kickTimer;
      p.diveTimer = sp.diveTimer;
      p.diveDir = sp.diveDir;
      animatePlayerRig(p, dt * playbackSpeed, false);
    }

    return false;
  }

  function getProgress() {
    if (!active || frames.length === 0) return 0;
    return Math.min(1, playbackIndex / frames.length);
  }

  return {
    clear,
    recordFrame,
    startReplay,
    stopReplay,
    stepReplay,
    isActive: () => active,
    getProgress,
  };
}
