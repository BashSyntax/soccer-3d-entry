import * as THREE from 'three';
import { PHYSICS } from './config.js';
import { buildStadium } from './stadium.js';
import { createBall } from './ball.js';
import { createBroadcastCamera } from './camera.js';
import { createMatchAudio } from './audio.js';
import { createInputController } from './input.js';
import { createMatchEngine } from './match.js';
import { createHudController } from './hud.js';
import { createTransferMarket } from './market.js';
import { createCompetitionManager } from './competitions.js';
import { createAtmosphereSystem } from './atmosphere.js';
import { createReplaySystem } from './replay.js';
import { createCinematicPostProcessor } from './cinematicPost.js';

async function loadShaderText(path) {
  const res = await fetch(path);
  return res.text();
}

async function bootstrapStrikerDome() {
  const canvas = document.getElementById('stadium-canvas');
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2('#0c1e34', 0.0046);

  const hemiLight = new THREE.HemisphereLight('#c4e0ff', '#163d24', 0.92);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight('#fff6e5', 1.65);
  keyLight.position.set(28, 46, 30);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.camera.left = -46;
  keyLight.shadow.camera.right = 46;
  keyLight.shadow.camera.top = 36;
  keyLight.shadow.camera.bottom = -36;
  keyLight.shadow.camera.near = 10;
  keyLight.shadow.camera.far = 120;
  keyLight.shadow.bias = -0.0006;
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight('#84c8ff', 0.55);
  rimLight.position.set(-34, 28, -28);
  scene.add(rimLight);

  const [vert, frag] = await Promise.all([
    loadShaderText('./src/shaders/atmosphere.vert'),
    loadShaderText('./src/shaders/atmosphere.frag'),
  ]);

  const stadium = buildStadium(scene, { vert, frag });
  const atmosphere = createAtmosphereSystem(scene, { hemiLight, keyLight, rimLight }, stadium.skyDome);
  const replay = createReplaySystem(13, 960);
  const cinematicPost = createCinematicPostProcessor(renderer);
  const ball = createBall(scene);
  const cameraRig = createBroadcastCamera(window.innerWidth / window.innerHeight);
  const audio = createMatchAudio();
  const inputController = createInputController(canvas, cameraRig.camera);
  const competitions = createCompetitionManager();

  let match = null;
  const market = createTransferMarket((signedSpec) => {
    match?.applySignedPlayer(signedSpec);
    refreshAllMenuPanels();
    audio.playWhistle(false);
  });
  match = createMatchEngine(scene, stadium, ball, audio, cameraRig, market, competitions, atmosphere, replay);
  const hud = createHudController();

  // Connect Match Event Bus to Dynamic Stadium Crowd, Audio, LEDs, Screens, and PA
  match.events.onAny((evt) => {
    stadium.triggerStadiumEvent(evt.type, evt);
    if (evt.type === 'near_miss') {
      audio.playNearMissGasp();
      atmosphere.pushAnnouncement('SO CLOSE!', 'OFF THE WOODWORK! THE CROWD GASPS!', 2.2);
    } else if (evt.type === 'save' || evt.type === 'spectacular_save') {
      audio.playSaveCheer(evt.type === 'spectacular_save');
    } else if (evt.type === 'penalty') {
      audio.playWhistle(true);
      audio.playAnnouncementChime();
      atmosphere.pushAnnouncement('PENALTY!', 'REFEREE POINTS TO THE SPOT!', 3.0);
    } else if (evt.type === 'red_card') {
      audio.playWhistle(true);
      audio.playAnnouncementChime();
      atmosphere.pushAnnouncement('RED CARD!', 'SENDING OFF — STADIUM ERUPTS!', 3.0);
    } else if (evt.type === 'prematch' || evt.type === 'match_winner') {
      audio.playAnnouncementChime();
    }
  });

  const settingsOverlay = document.getElementById('settings-overlay');
  const swapNote = document.getElementById('swap-status-note');
  let settingsOpen = false;
  let activeHubTab = 'home';
  let selectedStarterId = 'h-fw';

  function syncPills() {
    document.querySelectorAll('[data-diff]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.diff === match.state.difficultyId);
    });
    document.querySelectorAll('[data-form]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.form === match.state.formationId);
    });
    document.querySelectorAll('[data-tactic-cat]').forEach((btn) => {
      const cat = btn.dataset.tacticCat;
      btn.classList.toggle('active', match.state.tactics[cat] === btn.dataset.tacticVal);
    });
    document.querySelectorAll('[data-referee]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.referee === match.state.refereePersonality);
    });
    document.querySelectorAll('[data-mode]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.mode === competitions.state.mode);
    });
    document.querySelectorAll('[data-opp]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.opp === competitions.state.selectedOpponentId);
    });
    document.querySelectorAll('[data-league]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.league === competitions.state.selectedLeagueId);
    });
    document.querySelectorAll('[data-cup]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.cup === competitions.state.selectedCupId);
    });
    document.querySelectorAll('[data-nation]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.nation === match.state.homeClub.nationId);
    });
    document.querySelectorAll('[data-badge]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.badge === match.state.homeClub.badgeId);
    });
    document.querySelectorAll('[data-kit]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.kit === match.state.homeClub.kitId);
    });
    document.querySelectorAll('[data-pattern]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.pattern === match.state.homeClub.pattern);
    });
    document.querySelectorAll('[data-weather]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.weather === atmosphere.getWeatherId());
    });
    const crowdCfg = stadium.crowd.getSettings();
    document.querySelectorAll('[data-crowd-quality]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.crowdQuality === crowdCfg.quality);
    });
    document.querySelectorAll('[data-crowd-density]').forEach((btn) => {
      btn.classList.toggle('active', Math.abs(Number(btn.dataset.crowdDensity) - crowdCfg.density) < 0.06);
    });
    const oppWrap = document.getElementById('opponent-picker-wrap');
    if (oppWrap) oppWrap.classList.toggle('hidden', competitions.state.mode !== 'quick');
  }

  function refreshAllMenuPanels() {
    syncPills();
    hud.renderSquadPanel(
      match.players,
      match.bench,
      selectedStarterId,
      (starterId) => {
        selectedStarterId = starterId;
        const p = match.players.find((pl) => pl.id === starterId);
        if (swapNote && p) swapNote.textContent = `Selected #${p.number} ${p.name} (${p.role}). Click any Bench player below to swap.`;
        refreshAllMenuPanels();
      },
      (benchIdx) => {
        const sub = match.bench[benchIdx];
        if (match.swapStarterWithBench(selectedStarterId, benchIdx) && swapNote && sub) {
          swapNote.textContent = `Swapped #${sub.number} ${sub.name} into the starting 3D lineup!`;
          refreshAllMenuPanels();
        }
      },
    );
    hud.renderCompetitionsPanel(competitions);
    hud.renderTransferList(market.state, (id) => {
      market.buyTransferPlayer(id);
      refreshAllMenuPanels();
    });
  }

  function switchHubTab(tabId) {
    activeHubTab = tabId;
    document.querySelectorAll('.hub-tab').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.hub === tabId);
    });
    ['home', 'matchday', 'club', 'squad', 'competitions', 'market'].forEach((id) => {
      document.getElementById(`hub-pane-${id}`)?.classList.toggle('hidden', id !== tabId);
    });
    refreshAllMenuPanels();
  }

  document.querySelectorAll('.hub-tab').forEach((btn) => {
    btn.addEventListener('click', () => switchHubTab(btn.dataset.hub));
  });

  document.querySelectorAll('[data-goto]').forEach((btn) => {
    btn.addEventListener('click', () => switchHubTab(btn.dataset.goto));
  });

  document.querySelectorAll('[data-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      competitions.setMode(btn.dataset.mode);
      refreshAllMenuPanels();
    });
  });

  document.querySelectorAll('[data-opp]').forEach((btn) => {
    btn.addEventListener('click', () => {
      competitions.setOpponent(btn.dataset.opp);
      refreshAllMenuPanels();
    });
  });

  document.querySelectorAll('[data-league]').forEach((btn) => {
    btn.addEventListener('click', () => {
      competitions.setLeague(btn.dataset.league);
      refreshAllMenuPanels();
    });
  });

  document.querySelectorAll('[data-cup]').forEach((btn) => {
    btn.addEventListener('click', () => {
      competitions.setCup(btn.dataset.cup);
      refreshAllMenuPanels();
    });
  });

  const nameInput = document.getElementById('input-club-name');
  const codeInput = document.getElementById('input-club-code');
  nameInput?.addEventListener('input', () => {
    match.updateHomeClub({ name: nameInput.value });
    if (codeInput) codeInput.value = match.state.homeClub.code;
    refreshAllMenuPanels();
  });
  codeInput?.addEventListener('input', () => {
    match.updateHomeClub({ code: codeInput.value });
    refreshAllMenuPanels();
  });

  document.querySelectorAll('[data-nation]').forEach((btn) => {
    btn.addEventListener('click', () => {
      match.updateHomeClub({ nationId: btn.dataset.nation });
      refreshAllMenuPanels();
    });
  });

  document.querySelectorAll('[data-badge]').forEach((btn) => {
    btn.addEventListener('click', () => {
      match.updateHomeClub({ badgeId: btn.dataset.badge });
      refreshAllMenuPanels();
    });
  });

  document.querySelectorAll('[data-kit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      match.updateHomeClub({ kitId: btn.dataset.kit });
      refreshAllMenuPanels();
    });
  });

  document.querySelectorAll('[data-pattern]').forEach((btn) => {
    btn.addEventListener('click', () => {
      match.updateHomeClub({ pattern: btn.dataset.pattern });
      refreshAllMenuPanels();
    });
  });

  document.querySelectorAll('[data-weather]').forEach((btn) => {
    btn.addEventListener('click', () => {
      atmosphere.setWeather(btn.dataset.weather);
      syncPills();
    });
  });

  document.querySelectorAll('[data-crowd-quality]').forEach((btn) => {
    btn.addEventListener('click', () => {
      stadium.setCrowdQuality(btn.dataset.crowdQuality);
      syncPills();
    });
  });

  document.querySelectorAll('[data-crowd-density]').forEach((btn) => {
    btn.addEventListener('click', () => {
      stadium.setCrowdDensity(Number(btn.dataset.crowdDensity));
      syncPills();
    });
  });

  document.getElementById('btn-skip-presentation')?.addEventListener('click', () => {
    match.skipCinematic();
  });

  document.getElementById('btn-skip-replay')?.addEventListener('click', () => {
    match.skipCinematic();
  });

  document.getElementById('btn-replay-pause')?.addEventListener('click', () => {
    replay.togglePause();
  });

  document.getElementById('btn-replay-again')?.addEventListener('click', () => {
    replay.replayAgain();
  });

  document.querySelectorAll('[data-rcam]').forEach((btn) => {
    btn.addEventListener('click', () => replay.setCameraMode(btn.dataset.rcam));
  });

  document.querySelectorAll('[data-rspeed]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const val = btn.dataset.rspeed;
      replay.setSpeedMode(val === 'auto' ? 'auto' : Number(val));
    });
  });

  document.getElementById('replay-timeline')?.addEventListener('click', (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = (e.clientX - rect.left) / rect.width;
    replay.seekNormalized(ratio);
  });

  const camBtn = document.getElementById('btn-toggle-cam');
  camBtn?.addEventListener('click', () => {
    const mode = cameraRig.toggleCameraMode();
    camBtn.textContent = `CAM: ${mode === 'dynamic' ? 'DYNAMIC PRO' : 'TELE'}`;
  });

  document.querySelectorAll('[data-diff]').forEach((btn) => {
    btn.addEventListener('click', () => {
      match.setDifficulty(btn.dataset.diff);
      syncPills();
    });
  });

  document.querySelectorAll('[data-form]').forEach((btn) => {
    btn.addEventListener('click', () => {
      match.setFormation(btn.dataset.form);
      syncPills();
    });
  });

  document.querySelectorAll('[data-tactic-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      match.setTacticOption(btn.dataset.tacticCat, btn.dataset.tacticVal);
      syncPills();
    });
  });

  document.querySelectorAll('[data-referee]').forEach((btn) => {
    btn.addEventListener('click', () => {
      match.setRefereePersonality(btn.dataset.referee);
      syncPills();
    });
  });

  document.getElementById('btn-team-talk')?.addEventListener('click', () => {
    match.runTeamTalkRecovery();
    if (swapNote) swapNote.textContent = 'Team Talk delivered! Squad Morale (+10%) & Stamina recovered.';
    refreshAllMenuPanels();
  });

  document.getElementById('btn-kickoff')?.addEventListener('click', () => {
    settingsOpen = false;
    settingsOverlay?.classList.add('hidden');
    match.startNewMatch();
  });

  document.getElementById('btn-play-cup')?.addEventListener('click', () => {
    competitions.setMode('cup');
    match.startNewMatch();
  });

  document.getElementById('btn-play-league')?.addEventListener('click', () => {
    competitions.setMode('league');
    match.startNewMatch();
  });

  document.getElementById('btn-rematch')?.addEventListener('click', () => {
    match.startNewMatch();
  });

  function openMenuTab(tabId) {
    settingsOpen = false;
    settingsOverlay?.classList.add('hidden');
    match.returnToMainMenu();
    switchHubTab(tabId);
  }

  document.getElementById('btn-ft-menu')?.addEventListener('click', () => openMenuTab('home'));
  document.getElementById('btn-back-menu')?.addEventListener('click', () => openMenuTab('home'));
  document.getElementById('btn-open-market')?.addEventListener('click', () => openMenuTab('market'));

  document.getElementById('btn-open-settings')?.addEventListener('click', () => {
    settingsOpen = true;
    settingsOverlay?.classList.remove('hidden');
    syncPills();
    hud.renderInMatchSubs(match.bench, (benchIdx) => {
      match.swapStarterWithBench(match.state.controlledId, benchIdx);
      settingsOpen = false;
      settingsOverlay?.classList.add('hidden');
      refreshAllMenuPanels();
    });
  });
  document.getElementById('btn-close-settings')?.addEventListener('click', () => {
    settingsOpen = false;
    settingsOverlay?.classList.add('hidden');
  });

  // Full-Time Statistics / Player Performance Tabs
  const ftTabStats = document.getElementById('ft-tab-stats');
  const ftTabRatings = document.getElementById('ft-tab-ratings');
  const ftPaneStats = document.getElementById('ft-pane-stats');
  const ftPaneRatings = document.getElementById('ft-pane-ratings');
  ftTabStats?.addEventListener('click', () => {
    ftTabStats.classList.add('active');
    ftTabRatings?.classList.remove('active');
    ftPaneStats?.classList.remove('hidden');
    ftPaneRatings?.classList.add('hidden');
  });
  ftTabRatings?.addEventListener('click', () => {
    ftTabRatings.classList.add('active');
    ftTabStats?.classList.remove('active');
    ftPaneRatings?.classList.remove('hidden');
    ftPaneStats?.classList.add('hidden');
  });

  // Hub Market sub-tabs
  const hubTabTr = document.getElementById('hub-tab-transfers');
  const hubTabAuc = document.getElementById('hub-tab-auction');
  const hubPaneTr = document.getElementById('hub-pane-transfers');
  const hubPaneAuc = document.getElementById('hub-pane-auction');
  hubTabTr?.addEventListener('click', () => {
    hubTabTr.classList.add('active');
    hubTabAuc?.classList.remove('active');
    hubPaneTr?.classList.remove('hidden');
    hubPaneAuc?.classList.add('hidden');
  });
  hubTabAuc?.addEventListener('click', () => {
    hubTabAuc.classList.add('active');
    hubTabTr?.classList.remove('active');
    hubPaneAuc?.classList.remove('hidden');
    hubPaneTr?.classList.add('hidden');
  });

  document.getElementById('hub-btn-bid-half')?.addEventListener('click', () => market.placeAuctionBid(0.5));
  document.getElementById('hub-btn-bid-one')?.addEventListener('click', () => market.placeAuctionBid(1.0));
  document.getElementById('hub-btn-next-lot')?.addEventListener('click', () => market.nextAuctionLot());

  const soundBtn = document.getElementById('btn-sound');
  soundBtn?.addEventListener('click', () => {
    audio.setEnabled(!audio.isEnabled());
    soundBtn.textContent = `AUDIO: ${audio.isEnabled() ? 'ON' : 'OFF'}`;
  });

  window.addEventListener('resize', () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    cameraRig.camera.aspect = w / h;
    cameraRig.camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    cinematicPost.resize();
  });

  refreshAllMenuPanels();

  window.__STRIKER_DOME__ = {
    match,
    market,
    competitions,
    atmosphere,
    replay,
    celebrations: match.celebrations,
    presentation: match.presentation,
    cinematicPost,
    ball,
    stadium,
    cameraRig,
    hud,
    renderer,
    scene,
    switchHubTab,
    openMenuTab,
  };

  let lastTime = performance.now();
  let accumulator = 0;
  let elapsed = 0;

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    accumulator += dt;

    let latestInput = null;
    const auctionLive = match.state.phase === 'TITLE' && activeHubTab === 'market';
    while (accumulator >= PHYSICS.fixedDt) {
      latestInput = inputController.sample(PHYSICS.fixedDt);
      elapsed += PHYSICS.fixedDt;
      market.stepAuction(PHYSICS.fixedDt, auctionLive);
      if (!settingsOpen) {
        match.step(PHYSICS.fixedDt, latestInput);
        stadium.setClubColors(match.state.homeClub.primaryHex, match.state.opponentClub.primaryHex);
        const totalSecs = Math.floor(Math.min(1, match.state.clockSeconds / 180) * 90 * 60);
        const clockText = `${String(Math.floor(totalSecs / 60)).padStart(2, '0')}:${String(totalSecs % 60).padStart(2, '0')}`;
        stadium.updateStadium(PHYSICS.fixedDt, elapsed, {
          phase: match.state.phase,
          ball,
          cameraPos: cameraRig.camera.position,
          homeCode: match.state.homeClub.code,
          awayCode: match.state.opponentClub.code,
          scoreHome: match.state.score.home,
          scoreAway: match.state.score.away,
          clockText,
        });
        audio.setCrowdIntensity(stadium.crowd.getIntensity());
        atmosphere.updateAtmosphere(PHYSICS.fixedDt);
        cameraRig.updateBroadcastCamera(PHYSICS.fixedDt, elapsed, match.state, ball, match.players, replay, match.celebrations, match.presentation);
      }
      accumulator -= PHYSICS.fixedDt;
    }

    hud.updateHud(match.state, match.players, ball, latestInput, market.state, competitions, atmosphere, cameraRig.camera, replay, match.presentation);
    if (match.state.phase === 'GOAL_REPLAY' && cinematicPost.isSupported()) {
      cinematicPost.render(scene, cameraRig.camera, cameraRig.getCinematicParams());
    } else {
      renderer.render(scene, cameraRig.camera);
    }
  }

  requestAnimationFrame(frame);
}

bootstrapStrikerDome();
