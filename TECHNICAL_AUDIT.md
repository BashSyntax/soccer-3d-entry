# Striker Dome 3D Technical Audit

Date: 2026-12-09

## Scope and project reality

The submitted project is a browser game built with Three.js, ES modules, HTML, CSS, and a small Node static server. It contains no `project.godot`, GDScript, or Godot scenes, so this audit validates the shipped browser game rather than a Godot build. The match uses fixed-step, hand-written gameplay physics; it does not use a physics engine.

The audit covered all application modules under `game/src`, the HTML/CSS shell, server entry point, existing tactical/referee tests, the render/update loop, replay storage, animation and goalkeeper paths, audio, and a live browser session. There is no package manifest or build pipeline in the repository.

## Findings and changes

### Performance

- The main loop advances simulation at a fixed timestep and caps a rendered-frame delta at 50 ms. The match contains a small 6v6 roster; pairwise contact checks are bounded to 78 player pairs before dismissals.
- Stadium spectators, rain, turf spray, roof flags, and confetti use `InstancedMesh`. Crowd animation has distance LOD and staggered update strides.
- Replay data is stored in a preallocated 960-frame circular buffer. With 13 recorded actors and 13 floats per actor, its fixed actor buffer is about 650 KiB, plus ball fields and JavaScript object overhead. Save annotations are capped at 40 entries.
- Found that crowd audio parameters were scheduled from the 60 Hz simulation loop. Updates are now coalesced to at most roughly 10 Hz unless the crowd intensity tier changes. This reduces redundant Web Audio automation scheduling while preserving tier changes.
- Removed `preserveDrawingBuffer: true`; the game does not read pixels from the WebGL canvas. This avoids forcing a retained drawing buffer on every frame. Browser-level screenshots remain available.
- The cinematic replay post-process performs two render passes and a full-resolution color/depth target. It is only enabled for goal replay, so it is not paid during normal play. No automated GPU timer or device-specific CPU profiler is present; frame time, draw calls, shader cost, and thermal behavior have not been measured on target devices.

### Graphics, animation, and audio

- Existing presentation includes ACES tone mapping, a 2048² directional shadow map, stadium lighting, procedural pitch shading, custom player materials, broadcast camera movement, animated celebrations, goalkeeper save poses, rain, and replay post-processing.
- Player and goalkeeper motion is procedural. There are no external skeleton clips or foot-locking assets; foot sliding can occur during sharp turns and long strides. Goalkeeper pose coverage is procedural and does not have artist-authored contact animation.
- Stadium ambience and short effects are synthesized with Web Audio. Sound is created after user interaction where required by browser autoplay rules.
- Only two captain portrait PNGs are supplied. There are no external player, stadium, crowd, or goalkeeper animation files. Those visuals are generated in code; no missing runtime asset blocks launch.

### Gameplay and state safety

- The match clock and phase updates are inside the `PLAYING` branch. VAR review pauses that branch; the live score and clock remain available through the review flow.
- The browser session reached kickoff, the live match HUD, an AI-awarded penalty, VAR review with replay presentation, and a return to live play. The match stayed at 0–0 during the observed session and did not become stuck.
- Fouls, cards, advantage, offside involvement, and duplicate decisions have deterministic unit coverage. The offside evaluator distinguishes an offside position from active involvement.
- Referee audit found the actual card escalation defect: persistent-minor status used `minorCount >= threshold`, so every distinct minor foul after the third remained yellowable; a fourth ordinary minor foul became a second yellow and dismissal. The rule now cautions on threshold crossings (3rd, 6th, … within the rolling window) rather than on every later minor foul.
- Live collision callbacks now share an ID generated when a human or AI tackle starts and paired with the contacted player. The referee reserves that ID before scoring or emitting events, so repeated physics callbacks and synchronous listener re-entry cannot repeat the same decision. The prior 0.85-second player-pair cooldown was removed; it could suppress separate tackles while failing to express true incident identity.
- Each incident keeps bounded diagnostics: detection callbacks, foul-event count, card-evaluation count, final foul and discipline decisions, and processing status. Detailed records expire after 90 match-clock seconds or are evicted above 4096 entries; processed IDs remain until match reset so diagnostics cleanup cannot reopen an incident. Enable logs with `match.officials.setDebugLogging(true)` and inspect records with `match.officials.getIncidentDiagnostics()`.
- Per-player discipline now records yellow count, red status, pending incident, processed disciplinary IDs, and recent minor incidents. Card state is committed before event notifications. Replay footage remains visual-only and is explicitly ignored if a replay-sourced incident reaches the referee API.
- The event trace shows one collision path into `processIncident`. The match event bus has one `onAny` presentation subscriber; those listeners update crowd/audio/stadium presentation and do not call foul/card processing. No recursive referee event loop or duplicate referee controller was found.
- Input previously had no focus-loss cleanup: a key or mouse button could remain logically held if the browser did not deliver its release event. A window-blur and document-hidden handler now clears held keys and shot charge.
- No use of a physics engine means there are no engine transform synchronization callbacks to validate. Collision response and ball integration remain custom simulation code.
- Single-page bootstrapping installs event listeners once. There is no app teardown/recreate lifecycle, so listeners and WebGL resources have no explicit disposal path for hot reload or repeated scene mounting. The current game session is singleton-scoped.

### User experience

- A phone-size browser capture showed the bottom player card, controls, and centered radar competing for the same screen space. Responsive rules now compact the scoreboard, move the radar to the upper right, and arrange player information and control hints in separate rows. The 390×844 layout was visually checked after the change.
- Desktop match HUD, scoreboard, controls, and tactical radar were visually checked at 1280×720.
- Menu and match controls remain present and usable in the audited browser view. A full automated keyboard/controller accessibility audit was not available.

## Validation results

- `node --test tests/*.test.mjs`: **28 passed, 0 failed** (6 tactical AI cases and 22 referee/offside/VAR cases, including requested scenarios A–J).
- `node --check` on application JavaScript modules: passed.
- `git diff --check`: passed.
- Live browser: kickoff, presentation skip, active match, penalty notification, VAR/replay presentation, and return to match observed. Console error/warning log query returned no entries.
- Responsive browser capture at 390×844 and desktop capture at 1280×720 completed. Viewport override was reset afterward.

The browser smoke test did not deterministically exercise goals, goal celebration, explicit replay skipping, goalkeeper saves, full-time, or rematch. Those flows still need a seeded end-to-end scenario or a browser automation harness. Current unit tests do not replace those checks.

## Remaining issues and recommended next steps

1. Add deterministic browser scenarios with controllable possession, shot, save, goal, replay, halftime, full-time, and restart fixtures.
2. Profile on representative desktop and mobile hardware with GPU timers and frame-time sampling. Record draw calls, triangles, shadow cost, and post-process cost before tuning quality defaults.
3. Add teardown/dispose hooks before introducing scene reloads, hot reload, or multiple matches in one page lifetime.
4. Replace procedural locomotion/save poses with authored clips and foot contact handling if animation fidelity becomes a priority.
5. Add touch controls or explicitly label the game as keyboard/mouse only; the responsive layout makes the screen fit but does not create a virtual gamepad.
6. Add a repository-level package/test manifest and CI validation. The project currently relies on Node's built-in test runner and does not have a bundler/build step.
