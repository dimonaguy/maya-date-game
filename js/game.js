(() => {
  "use strict";

  const POSES = [
    "normal_sweet", "normal_talk", "suspicious", "jealous", "crazy", "offended", "slap",
    "nervous_laugh", "flirty_smug", "leaning_close", "eye_roll"
  ];
  const PRIORITY_POSES = ["normal_sweet", "normal_talk", "suspicious", "flirty_smug", "nervous_laugh"];
  const MOUTHS = ["s1", "s2", "s3", "s4", "t1", "t2", "t3", "t4"];
  const HANDS = ["hand_calm", "hand_explain", "hand_shrug"];
  const STAGE_FG_MAP = {
    1: "assets/fg/fg_cafe.webp",
    2: "assets/fg/fg_bar.webp",
    3: "assets/fg/fg_outdoor_restaurant.webp"
  };
  const STAGE_AMBIENT_MAP = {
    1: "assets/sfx/ambient_restaurant.mp3",
    2: "assets/sfx/ambient_bar.mp3",
    3: "assets/sfx/ambient_restaurant.mp3"
  };
  const STAGE_AMBIENT_MAP_SHIRA = {
    1: "assets/sfx/ambient_restaurant_shira.mp3",
    2: "assets/sfx/ambient_bar_shira.mp3",
    3: "assets/sfx/ambient_restaurant_shira.mp3"
  };
  const MIN_VISEME_HOLD_MS = 110;

  const ASSET_V = "?v=12";
  const CHARACTERS = {
    maya: {
      id: "maya",
      name: "מאיה",
      age: 27,
      storyUrl: "js/story.json",
      mouthConfigUrl: "js/mouth_config.json",
      lipsyncUrl: "js/lipsync.json",
      spritePrefix: "assets/sprites/maya_",
      mobilePrefix: "assets/maya_mobile/maya_",
      mouthPrefix: "assets/mouths/mouth_",
      audioPrefix: "assets/audio/"
    },
    roni: {
      id: "roni",
      name: "רוני",
      age: 29,
      storyUrl: "js/story_roni.json",
      mouthConfigUrl: "js/mouth_config_roni.json",
      lipsyncUrl: "js/lipsync_roni.json",
      spritePrefix: "assets/sprites_roni/roni_",
      mobilePrefix: "assets/roni_mobile/roni_",
      mouthPrefix: "assets/mouths_roni/mouth_",
      audioPrefix: "assets/audio_roni/"
    },
    shira: {
      id: "shira",
      name: "שירה",
      age: 31,
      storyUrl: "js/story_shira.json",
      mouthConfigUrl: "js/mouth_config_shira.json",
      lipsyncUrl: "js/lipsync_shira.json",
      spritePrefix: "assets/sprites_shira/shira_",
      mobilePrefix: "assets/shira_mobile/shira_",
      mouthPrefix: "assets/mouths_shira/mouth_",
      audioPrefix: "assets/audio_shira/"
    }
  };

  const mobileMq = window.matchMedia("(max-width: 768px)");

  function isMobileViewport() {
    return mobileMq.matches || window.innerWidth <= 768;
  }

  function getActiveChar() {
    return CHARACTERS[state.characterId] || CHARACTERS.maya;
  }

  function getSpriteUrl(poseName, charId) {
    const ch = (charId && CHARACTERS[charId]) || getActiveChar();
    if (isMobileViewport()) {
      return ch.mobilePrefix + poseName + ".webp" + ASSET_V;
    }
    return ch.spritePrefix + poseName + ".png" + ASSET_V;
  }

  const state = {
    characterId: "maya",
    charCache: {},
    story: null,
    mouthConfig: null,
    lipsync: null,
    lives: 3,
    paranoia: 25,
    currentStage: 1,
    pendingNextStageId: null,
    lastEndKey: null,
    currentNodeId: null,
    currentPose: "normal_sweet",
    muted: false,
    showSubtitles: true,
    busy: false,
    slapsTaken: 0,
    goodChoices: 0,
    voiceAudio: new Audio(),
    ambientAudio: new Audio(),
    ambientUnlocked: false,
    activeAmbientSrc: null,
    spriteSwapPending: false,
    sfxCache: {},
    preloadedImages: [],
    lipsyncRaf: null,
    activeClipId: null,
    idleTimer: null,
    hesitationTimer: null,
    walkbackTriggered: false,
    audioCtx: null,
    audioUnlocked: false,
    pendingAudioRetry: null,
    pendingAudioMuteSkip: null
  };

  // Expose debug handle for automated QA verification
  window.__GAME_STATE__ = state;
  window.__GAME_DEBUG__ = { setStageBg: (id) => { state.currentStage = id; setStageBg(id); playAmbientForStage(id); }, setPose: (p) => setPose(p), setMouthViseme: (v) => setMouthViseme(v), selectCharacter: (cid) => selectCharacter(cid), getState: () => ({ characterId: state.characterId, currentStage: state.currentStage, currentNodeId: state.currentNodeId }) };

  // DOM Elements
  const el = {
    root: document.getElementById("game-root"),
    bgImg: document.getElementById("bg-img"),
    fgImg: document.getElementById("fg-img"),
    stage: document.getElementById("stage"),
    hud: document.getElementById("hud"),
    hearts: Array.from(document.querySelectorAll(".heart")),
    stagePill: document.getElementById("stage-pill"),
    paranoiaWrap: document.querySelector(".paranoia-wrap"),
    paranoiaFill: document.getElementById("paranoia-fill"),
    paranoiaStatus: document.getElementById("paranoia-status"),
    btnShare: document.getElementById("btn-share"),
    btnStartShare: document.getElementById("btn-start-share"),
    btnMute: document.getElementById("btn-mute"),
    btnSubs: document.getElementById("btn-subs"),
    btnRestart: document.getElementById("btn-restart"),
    rig: document.getElementById("character-rig"),
    sprite: document.getElementById("maya-sprite"),
    mouth: document.getElementById("mouth-overlay"),
    handLayer: document.getElementById("pov-hand-layer"),
    handImg: document.getElementById("pov-hand-img"),
    toast: document.getElementById("reaction-toast"),
    thoughtBubble: document.getElementById("thought-bubble"),
    thoughtText: document.getElementById("thought-text"),
    bottomPanel: document.getElementById("bottom-panel"),
    dialogueBox: document.getElementById("dialogue-box"),
    speakerName: document.getElementById("speaker-name"),
    dialogueText: document.getElementById("dialogue-text"),
    speakingDot: document.getElementById("speaking-dot"),
    choices: document.getElementById("choices-container"),
    damageFlash: document.getElementById("damage-flash"),
    slapBadge: document.getElementById("slap-impact-badge"),
    startScreen: document.getElementById("start-screen"),
    btnStart: document.getElementById("btn-start"),
    endScreen: document.getElementById("end-screen"),
    endBadge: document.getElementById("end-badge"),
    endTitle: document.getElementById("end-title"),
    endSubtitle: document.getElementById("end-subtitle"),
    endQuote: document.getElementById("end-quote"),
    endStats: document.getElementById("end-stats"),
    btnPlayAgain: document.getElementById("btn-play-again"),
    btnSwitchChar: document.getElementById("btn-switch-char"),
    charCards: Array.from(document.querySelectorAll(".char-card")),
    audioUnlockDesc: document.getElementById("audio-unlock-desc"),
    stageClearScreen: document.getElementById("stage-clear-screen"),
    stageClearBadge: document.getElementById("stage-clear-badge"),
    stageClearTitle: document.getElementById("stage-clear-title"),
    stageClearSubtitle: document.getElementById("stage-clear-subtitle"),
    stageClearQuote: document.getElementById("stage-clear-quote"),
    stageClearStats: document.getElementById("stage-clear-stats"),
    btnNextStage: document.getElementById("btn-next-stage"),
    btnEndWa: document.getElementById("btn-end-wa"),
    btnEndFb: document.getElementById("btn-end-fb"),
    btnEndCopy: document.getElementById("btn-end-copy"),
    shareModal: document.getElementById("share-modal"),
    btnCloseShare: document.getElementById("btn-close-share"),
    btnModalWa: document.getElementById("btn-modal-wa"),
    btnModalFb: document.getElementById("btn-modal-fb"),
    btnModalCopy: document.getElementById("btn-modal-copy"),
    audioUnlockModal: document.getElementById("audio-unlock-modal"),
    btnUnlockAudio: document.getElementById("btn-unlock-audio"),
    btnContinueMuted: document.getElementById("btn-continue-muted")
  };

  let dataReady = null;
  let pendingStart = false;

  function preloadImageUrl(url) {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    state.preloadedImages.push(img);
    return img;
  }

  // Immediately preload Maya sprites + Stage 1 assets on Home screen BEFORE Start is clicked
  const preloadedChars = {};
  function preloadCharacterAssets(charId) {
    const ch = CHARACTERS[charId] || CHARACTERS.maya;
    if (el.sprite && state.characterId === ch.id) {
      el.sprite.src = getSpriteUrl("normal_sweet", ch.id);
    }
    if (preloadedChars[ch.id]) return;
    preloadedChars[ch.id] = true;
    PRIORITY_POSES.forEach(p => preloadImageUrl(getSpriteUrl(p, ch.id)));
    MOUTHS.forEach(m => preloadImageUrl(ch.mouthPrefix + m + ".png" + ASSET_V));
    setTimeout(() => {
      POSES.filter(p => !PRIORITY_POSES.includes(p)).forEach(p => preloadImageUrl(getSpriteUrl(p, ch.id)));
    }, 200);
  }

  function startEarlyPreload() {
    preloadCharacterAssets(state.characterId);
    preloadImageUrl("assets/bg/bg_cafe.jpg" + ASSET_V);
    preloadImageUrl("assets/fg/fg_cafe.webp" + ASSET_V);
    setTimeout(() => {
      preloadImageUrl("assets/bg/bg_bar.jpg" + ASSET_V);
      preloadImageUrl("assets/fg/fg_bar.webp" + ASSET_V);
      preloadImageUrl("assets/bg/bg_outdoor_restaurant.jpg" + ASSET_V);
      preloadImageUrl("assets/fg/fg_outdoor_restaurant.webp" + ASSET_V);
      HANDS.forEach(hh => preloadImageUrl("assets/hands/" + hh + ".png" + ASSET_V));
    }, 200);
  }

  async function fetchJson(url, tries = 3) {
    let lastErr = null;
    for (let i = 0; i < tries; i++) {
      try {
        const res = await fetch(url + ASSET_V, { cache: "no-cache" });
        if (!res.ok) throw new Error("HTTP " + res.status + " " + url);
        return await res.json();
      } catch (e) {
        lastErr = e;
        await new Promise(r => setTimeout(r, 400 * (i + 1)));
      }
    }
    throw lastErr;
  }

  function setStartLoading(isLoading) {
    if (!el.btnStart) return;
    if (isLoading) {
      if (!el.btnStart.dataset.label) el.btnStart.dataset.label = el.btnStart.textContent;
      el.btnStart.textContent = "טוען את הדייט...";
      el.btnStart.classList.add("loading");
    } else {
      if (el.btnStart.dataset.label) el.btnStart.textContent = el.btnStart.dataset.label;
      el.btnStart.classList.remove("loading");
    }
  }

  let sfxLoaded = false;
  async function loadCharacterData(charId) {
    const ch = CHARACTERS[charId] || CHARACTERS.maya;
    if (state.charCache[ch.id]) {
      const cached = state.charCache[ch.id];
      if (state.characterId === ch.id) {
        state.story = cached.story;
        state.mouthConfig = cached.mouth;
        state.lipsync = cached.lip;
      }
      return cached;
    }
    const [story, mouth, lip] = await Promise.all([
      fetchJson(ch.storyUrl),
      fetchJson(ch.mouthConfigUrl),
      fetchJson(ch.lipsyncUrl)
    ]);
    const bundle = { story, mouth, lip };
    state.charCache[ch.id] = bundle;
    if (state.characterId === ch.id) {
      state.story = story;
      state.mouthConfig = mouth;
      state.lipsync = lip;
    }
    return bundle;
  }

  async function loadData() {
    await loadCharacterData(state.characterId);
    if (!sfxLoaded) {
      sfxLoaded = true;
      try {
        ["slap", "hit", "click", "good", "gameover", "win"].forEach(name => {
          const a = new Audio("assets/sfx/" + name + ".mp3");
          a.preload = "auto";
          state.sfxCache[name] = a;
        });
        setPose("normal_sweet");
      } catch (e) { console.warn("preload issue", e); }
    }
  }

  function selectCharacter(charId) {
    if (!CHARACTERS[charId]) return;
    state.characterId = charId;
    const ch = getActiveChar();
    el.charCards.forEach(card => {
      const isSel = card.dataset.char === ch.id;
      card.classList.toggle("selected", isSel);
      card.setAttribute("aria-checked", isSel ? "true" : "false");
    });
    const label = "בוא נתחיל את הדייט עם " + ch.name + " 🍷";
    if (el.btnStart) {
      el.btnStart.dataset.label = label;
      if (!el.btnStart.classList.contains("loading")) {
        el.btnStart.textContent = label;
      }
    }
    if (el.sprite) el.sprite.alt = ch.name;
    if (el.audioUnlockDesc) {
      el.audioUnlockDesc.textContent = "כדי לשמוע את הקול של " + ch.name + " ואת התגובות שלה בזמן הדייט, צריך ללחוץ כאן כדי לאשר לדפדפן להפעיל שמע.";
    }
    preloadCharacterAssets(ch.id);
    if (state.charCache[ch.id]) {
      const c = state.charCache[ch.id];
      state.story = c.story;
      state.mouthConfig = c.mouth;
      state.lipsync = c.lip;
      dataReady = Promise.resolve();
    } else {
      state.story = null;
      dataReady = loadCharacterData(ch.id).then(() => {
        setStartLoading(false);
        if (pendingStart) { pendingStart = false; safeStartGame(); }
      }).catch(err => {
        console.error("Failed to load character data", err);
        setStartLoading(false);
      });
    }
  }

  function returnToStartScreen() {
    stopVoice();
    stopAmbient();
    clearDynamicTimers();
    hidePovHand();
    if (el.root) el.root.classList.add("on-start");
    el.hud.classList.add("hidden");
    el.bottomPanel.classList.add("hidden");
    el.endScreen.classList.add("hidden");
    if (el.stageClearScreen) el.stageClearScreen.classList.add("hidden");
    closeShareModal();
    el.startScreen.classList.remove("hidden");
  }

  function init() {
    if (el.root) el.root.classList.add("on-start");
    // Preload lightweight sprites & Stage 1 assets IMMEDIATELY on Home screen
    startEarlyPreload();

    // Update sprite resolution if viewport crosses 768px breakpoint
    const onMqChange = () => {
      if (state.currentPose && el.sprite) {
        el.sprite.src = getSpriteUrl(state.currentPose);
      }
    };
    if (mobileMq.addEventListener) mobileMq.addEventListener("change", onMqChange);

    // Bind buttons IMMEDIATELY so Start always responds, even while data loads
    bindUI();
    dataReady = loadData().then(() => {
      setStartLoading(false);
      if (pendingStart) { pendingStart = false; safeStartGame(); }
    }).catch(err => {
      console.error("Failed to load game data", err);
      dataReady = null;
      setStartLoading(false);
      if (el.btnStart) el.btnStart.textContent = "נסה שוב ↻";
    });
  }

  function safeStartGame() {
    try {
      if (!state.story) {
        pendingStart = true;
        setStartLoading(true);
        if (!dataReady) init();
        return;
      }
      startGame();
    } catch (e) {
      console.error("startGame failed", e);
    }
  }


  const SILENT_WAV_URI = "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA";

  try {
    state.voiceAudio.preload = "auto";
    state.voiceAudio.setAttribute("playsinline", "");
    state.voiceAudio.setAttribute("webkit-playsinline", "");
    state.ambientAudio.preload = "auto";
    state.ambientAudio.loop = true;
    state.ambientAudio.setAttribute("playsinline", "");
    state.ambientAudio.setAttribute("webkit-playsinline", "");
  } catch (e) {}

  function playAmbientForStage(stageId) {
    const ambMap = state.characterId === "shira" ? STAGE_AMBIENT_MAP_SHIRA : STAGE_AMBIENT_MAP;
    const src = (ambMap[stageId] || ambMap[1]) + ASSET_V;
    if (!src) return;
    const fullSrc = src + ASSET_V;
    const amb = state.ambientAudio;
    amb.loop = true;
    amb.muted = state.muted;
    if (state.activeAmbientSrc !== fullSrc) {
      state.activeAmbientSrc = fullSrc;
      amb.src = fullSrc;
    }
    if (!state.muted) {
      try {
        const p = amb.play();
        if (p && typeof p.then === "function") {
          p.then(() => { state.ambientUnlocked = true; }).catch(() => {});
        }
      } catch (e) {}
    }
  }

  function stopAmbient() {
    try {
      state.ambientAudio.pause();
      state.ambientAudio.currentTime = 0;
    } catch (e) {}
  }

  function unlockAudioSync(opts = {}) {
    const primeVoice = opts.primeVoice !== false;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) {
        if (!state.audioCtx) state.audioCtx = new AC();
        if (state.audioCtx.state === "suspended") {
          state.audioCtx.resume().catch(() => {});
        }
        try {
          const buf = state.audioCtx.createBuffer(1, 1, 22050);
          const src = state.audioCtx.createBufferSource();
          src.buffer = buf;
          src.connect(state.audioCtx.destination);
          src.start(0);
        } catch (e) {}
      }
    } catch (e) {}

    if (primeVoice && !state.audioUnlocked && !state.activeClipId) {
      try {
        const a = state.voiceAudio;
        a.src = SILENT_WAV_URI;
        const p = a.play();
        if (p && typeof p.then === "function") {
          p.then(() => {
            state.audioUnlocked = true;
          }).catch(() => {});
        }
      } catch (e) {}
    }
    if (!state.ambientUnlocked && !state.activeAmbientSrc) {
      try {
        const amb = state.ambientAudio;
        amb.src = SILENT_WAV_URI;
        const p2 = amb.play();
        if (p2 && typeof p2.then === "function") {
          p2.then(() => {
            state.ambientUnlocked = true;
            amb.pause();
          }).catch(() => {});
        }
      } catch (e) {}
    }
  }

  function openAudioUnlockModal(onRetry, onMuteSkip) {
    state.pendingAudioRetry = onRetry;
    state.pendingAudioMuteSkip = onMuteSkip;
    if (el.audioUnlockModal) el.audioUnlockModal.classList.remove("hidden");
  }

  function closeAudioUnlockModal() {
    state.pendingAudioRetry = null;
    state.pendingAudioMuteSkip = null;
    if (el.audioUnlockModal) el.audioUnlockModal.classList.add("hidden");
  }

  function isAudioBlockedError(err) {
    if (!err) return false;
    const name = String(err.name || "");
    const msg = String(err.message || "");
    return name === "NotAllowedError" || name === "AbortError" || /notallowed|user didn't interact|play() failed/i.test(msg);
  }

  function bindUI() {
    el.btnStart.addEventListener("click", () => {
      unlockAudioSync({ primeVoice: !state.story });
      try { playSfx("click"); } catch (e) {}
      safeStartGame();
    });
    el.btnPlayAgain.addEventListener("click", () => {
      unlockAudioSync({ primeVoice: !state.story });
      try { playSfx("click"); } catch (e) {}
      safeStartGame();
    });
    el.charCards.forEach(card => {
      card.addEventListener("click", () => {
        try { playSfx("click"); } catch (e) {}
        selectCharacter(card.dataset.char);
      });
    });

    if (el.btnSwitchChar) {
      el.btnSwitchChar.addEventListener("click", () => {
        try { playSfx("click"); } catch (e) {}
        returnToStartScreen();
      });
    }

    el.btnRestart.addEventListener("click", () => {
      try { playSfx("click"); } catch (e) {}
      returnToStartScreen();
    });
    if (el.btnUnlockAudio) {
      el.btnUnlockAudio.addEventListener("click", () => {
        unlockAudioSync({ primeVoice: false });
        const retry = state.pendingAudioRetry;
        closeAudioUnlockModal();
        if (!state.muted && state.currentStage) playAmbientForStage(state.currentStage);
        if (typeof retry === "function") retry();
      });
    }
    if (el.btnContinueMuted) {
      el.btnContinueMuted.addEventListener("click", () => {
        state.muted = true;
        state.voiceAudio.muted = true;
        state.ambientAudio.muted = true;
        try { state.ambientAudio.pause(); } catch (e) {}
        if (el.btnMute) el.btnMute.textContent = "🔇";
        const skip = state.pendingAudioMuteSkip;
        closeAudioUnlockModal();
        if (typeof skip === "function") skip();
      });
    }
    el.btnMute.addEventListener("click", () => {
      state.muted = !state.muted;
      state.voiceAudio.muted = state.muted;
      state.ambientAudio.muted = state.muted;
      if (state.muted) {
        try { state.ambientAudio.pause(); } catch (e) {}
      } else if (state.activeAmbientSrc && el.startScreen.classList.contains("hidden") && el.endScreen.classList.contains("hidden")) {
        try { state.ambientAudio.play().catch(() => {}); } catch (e) {}
      }
      el.btnMute.textContent = state.muted ? "🔇" : "🔊";
    });
    el.btnSubs.addEventListener("click", () => {
      state.showSubtitles = !state.showSubtitles;
      el.btnSubs.classList.toggle("active", state.showSubtitles);
      el.dialogueBox.classList.toggle("hidden", !state.showSubtitles);
    });
    if (el.btnNextStage) {
      el.btnNextStage.addEventListener("click", () => {
        try { playSfx("click"); } catch (e) {}
        proceedToNextStage();
      });
    }
    if (el.btnShare) el.btnShare.addEventListener("click", () => openShareModal());
    if (el.btnStartShare) el.btnStartShare.addEventListener("click", () => openShareModal());
    if (el.btnCloseShare) el.btnCloseShare.addEventListener("click", () => closeShareModal());
    if (el.shareModal) {
      el.shareModal.addEventListener("click", (ev) => {
        if (ev.target === el.shareModal) closeShareModal();
      });
    }
    if (el.btnModalCopy) el.btnModalCopy.addEventListener("click", () => copyTextWithFeedback(el.btnModalCopy, getGameShareText()));
    if (el.btnEndCopy) el.btnEndCopy.addEventListener("click", () => copyTextWithFeedback(el.btnEndCopy, getResultShareText()));
  }

  function getStageObj(stageId) {
    const stages = (state.story && state.story.stages) || [];
    return stages.find(s => s.id === stageId) || { id: 1, name: "מסעדה", bg: "assets/bg/bg_cafe.jpg", startNode: "L1_START" };
  }

  function setStageBg(stageId) {
    const st = getStageObj(stageId);
    state.currentStage = st.id;
    if (el.bgImg && st.bg) {
      el.bgImg.src = st.bg + ASSET_V;
    }
    const fgUrl = STAGE_FG_MAP[st.id] || STAGE_FG_MAP[1];
    if (el.fgImg && fgUrl) {
      el.fgImg.src = fgUrl + ASSET_V;
    }
  }

  function getShareUrl() {
    try { return window.location.href.split("#")[0]; } catch { return ""; }
  }

  function getGameShareText() {
    const name = getActiveChar().name;
    return "הצלחתי להיכנס לדייט עם " + name + "... נראה אם תשרדו 3 שלבים (מסעדה, בר ומסעדה בחוץ) בלי לחטוף 3 סטירות! 😂👋 " + getShareUrl();
  }

  function getResultShareText() {
    const url = getShareUrl();
    const st = getStageObj(state.currentStage);
    const name = getActiveChar().name;
    if (state.lastEndKey === "END_GAMEOVER") {
      return "חטפתי 3 סטירות מ" + name + " ונפסלתי בשלב " + st.id + " (" + st.name + ") 😂👋 בואו לראות אם אתם שורדים את הדייט! " + url;
    }
    return "שרדתי את כל 3 השלבים בדייט עם " + name + " (מסעדה, בר ומסעדה בחוץ) עם " + state.lives + "/3 לבבות ו־" + state.slapsTaken + " סטירות! 😂🍷 חושבים שתעשו יותר טוב? " + url;
  }

  function buildWaUrl(text) { return "https://wa.me/?text=" + encodeURIComponent(text); }
  function buildFbUrl(quote) { return "https://www.facebook.com/sharer/sharer.php?u=" + encodeURIComponent(getShareUrl()) + "&quote=" + encodeURIComponent(quote); }

  function openShareModal() {
    const text = getGameShareText();
    if (el.btnModalWa) el.btnModalWa.href = buildWaUrl(text);
    if (el.btnModalFb) el.btnModalFb.href = buildFbUrl(text);
    if (el.shareModal) el.shareModal.classList.remove("hidden");
  }

  function closeShareModal() { if (el.shareModal) el.shareModal.classList.add("hidden"); }

  function copyTextWithFeedback(btn, text) {
    const orig = btn.dataset.origLabel || btn.textContent;
    btn.dataset.origLabel = orig;
    const done = () => { btn.textContent = "הועתק! ✓"; setTimeout(() => { btn.textContent = orig; }, 1800); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(() => { done(); });
    } else { done(); }
  }

  function playSfx(name) {
    if (state.muted) return;
    const base = state.sfxCache[name];
    if (!base) return;
    const clone = base.cloneNode();
    clone.volume = name === "slap" ? 0.95 : 0.7;
    clone.play().catch(() => {});
  }

  function setSpeaker(who) {
    const isPlayer = who === "player";
    el.dialogueBox.classList.toggle("player-speaking", isPlayer);
    el.speakerName.textContent = isPlayer ? "אתה" : getActiveChar().name;
    el.speakingDot.textContent = isPlayer ? "● מדבר..." : "● מדברת...";
  }

  let handTimers = [];
  function clearHandTimers() { handTimers.forEach(clearTimeout); handTimers = []; }

  function showPovHand(handName) {
    el.handLayer.classList.remove("active", "align-left", "align-right");
    if (!handName || !HANDS.includes(handName)) return;
    el.handImg.src = "assets/hands/" + handName + ".png" + ASSET_V;
    if (handName === "hand_explain") el.handLayer.classList.add("align-right");
    else el.handLayer.classList.add("align-left");
    void el.handLayer.offsetWidth;
    el.handLayer.classList.add("active");
  }

  function showPovHandBrief(handName, delayMs = 300, visibleMs = 1350) {
    clearHandTimers();
    hidePovHand();
    if (!handName || !HANDS.includes(handName)) return;
    handTimers.push(setTimeout(() => {
      if (el.choices.querySelector("button")) return;
      showPovHand(handName);
    }, delayMs));
    handTimers.push(setTimeout(() => hidePovHand(), delayMs + visibleMs));
  }

  function hidePovHand() {
    clearHandTimers();
    el.handLayer.classList.remove("active");
  }

  function setPose(poseName, motionClass = null) {
    if (!POSES.includes(poseName)) poseName = "normal_sweet";
    state.currentPose = poseName;
    const nextUrl = getSpriteUrl(poseName);
    const sameUrl = el.sprite.getAttribute("src") === nextUrl;
    if (sameUrl) {
      state.spriteSwapPending = false;
      positionMouthForPose(poseName);
    } else {
      state.spriteSwapPending = true;
      el.mouth.classList.remove("visible");
      el.sprite.onload = () => {
        if (state.currentPose === poseName) {
          positionMouthForPose(poseName);
          state.spriteSwapPending = false;
        }
      };
      el.sprite.src = nextUrl;
      if (el.sprite.complete && el.sprite.naturalWidth > 0) {
        positionMouthForPose(poseName);
        state.spriteSwapPending = false;
      }
    }

    // Raise Maya above the foreground table ONLY during slap lunge
    if (el.stage) {
      el.stage.classList.toggle("slap-above-table", poseName === "slap");
    }

    const intense = poseName === "crazy" || poseName === "suspicious" || poseName === "jealous" || poseName === "leaning_close";
    el.root.classList.toggle("zoom-tense", intense);

    el.rig.classList.remove("shift-left", "shift-right", "lean-in", "twitch", "slap-lunge", "idle-breathe");
    if (motionClass) {
      void el.rig.offsetWidth;
      el.rig.classList.add(motionClass);
    } else {
      el.rig.classList.add("idle-breathe");
    }
  }

  function positionMouthForPose(poseName) {
    const cfg = state.mouthConfig && state.mouthConfig[poseName];
    if (!cfg) return;
    const rot = typeof cfg.rot === "number" ? cfg.rot : (cfg.angle || 0);
    el.mouth.style.left = cfg.leftPct + "%";
    el.mouth.style.top = cfg.topPct + "%";
    el.mouth.style.width = cfg.widthPct + "%";
    el.mouth.style.height = cfg.heightPct + "%";
    el.mouth.style.transform = "translate(-50%, -50%) rotate(" + rot + "deg)";
  }

  function setMouthViseme(level) {
    if (!level || level <= 0 || state.spriteSwapPending) {
      el.mouth.classList.remove("visible");
      return;
    }
    const cfg = state.mouthConfig && state.mouthConfig[state.currentPose];
    const isTense = cfg && cfg.mood === "tense";
    const lvl = Math.max(1, Math.min(4, Math.round(level)));
    const key = (isTense ? "t" : "s") + lvl;

    const targetSrc = getActiveChar().mouthPrefix + key + ".png" + ASSET_V;
    if (!el.mouth.getAttribute("src") || el.mouth.getAttribute("src") !== targetSrc) {
      el.mouth.setAttribute("src", targetSrc);
    }
    el.mouth.classList.add("visible");
  }

  function stopVoice() {
    if (state.lipsyncRaf) {
      cancelAnimationFrame(state.lipsyncRaf);
      state.lipsyncRaf = null;
    }
    state.voiceAudio.pause();
    state.voiceAudio.currentTime = 0;
    state.activeClipId = null;
    setMouthViseme(0);
    el.speakingDot.classList.add("hidden");
  }

  function playVoice(clipId, opts = {}) {
    const isMaya = opts.speaker !== "player";
    return new Promise((resolve) => {
      stopVoice();
      state.activeClipId = clipId;
      state.walkbackTriggered = false;
      const audio = state.voiceAudio;
      audio.src = getActiveChar().audioPrefix + clipId + ".mp3" + ASSET_V;
      audio.muted = state.muted;
      el.speakingDot.classList.remove("hidden");

      const timeline = isMaya && state.lipsync ? state.lipsync[clipId] : null;
      let lastViseme = 0;
      let lastVisemeAt = 0;
      if (!isMaya) setMouthViseme(0);

      function tick() {
        if (state.activeClipId !== clipId || audio.paused || audio.ended) {
          setMouthViseme(0);
          return;
        }
        const t = audio.currentTime;
        if (isMaya) {
          if (opts.walkbackAt && !state.walkbackTriggered && audio.duration > 0 && (t / audio.duration) >= opts.walkbackAt) {
            state.walkbackTriggered = true;
            setPose(opts.walkbackPose || "nervous_laugh", "twitch");
            setTimeout(() => {
              if (state.activeClipId === clipId) {
                setPose("normal_sweet", "shift-right");
              }
            }, 680);
          } else if (opts.midPose && !opts._midDone && audio.duration > 0 && (t / audio.duration) >= 0.42) {
            opts._midDone = true;
            setPose(opts.midPose, "lean-in");
          }

          if (timeline) {
            const nowMs = performance.now();
            const idx = Math.floor(t * timeline.fps);
            const targetV = idx >= 0 && idx < timeline.v.length ? timeline.v[idx] : 0;
            if (targetV <= 0) {
              lastViseme = 0;
              lastVisemeAt = nowMs;
              setMouthViseme(0);
            } else if (lastViseme === 0 || (targetV !== lastViseme && (nowMs - lastVisemeAt) >= MIN_VISEME_HOLD_MS)) {
              lastViseme = targetV;
              lastVisemeAt = nowMs;
              setMouthViseme(targetV);
            } else {
              setMouthViseme(lastViseme);
            }
          }
        } else {
          setMouthViseme(0);
        }
        state.lipsyncRaf = requestAnimationFrame(tick);
      }

      const finish = () => {
        audio.removeEventListener("ended", finish);
        audio.removeEventListener("error", finish);
        setMouthViseme(0);
        el.speakingDot.classList.add("hidden");
        resolve();
      };

      audio.addEventListener("ended", finish);
      audio.addEventListener("error", finish);

      const startPlayback = () => {
        const playPromise = audio.play();
        if (playPromise && typeof playPromise.then === "function") {
          playPromise.then(() => {
            state.audioUnlocked = true;
            state.lipsyncRaf = requestAnimationFrame(tick);
          }).catch((err) => {
            if (!state.muted && isAudioBlockedError(err)) {
              openAudioUnlockModal(
                () => {
                  try { audio.currentTime = 0; } catch (e) {}
                  audio.muted = state.muted;
                  const p2 = audio.play();
                  if (p2 && typeof p2.then === "function") {
                    p2.then(() => {
                      state.audioUnlocked = true;
                      state.lipsyncRaf = requestAnimationFrame(tick);
                    }).catch(() => finish());
                  } else {
                    state.lipsyncRaf = requestAnimationFrame(tick);
                  }
                },
                () => finish()
              );
            } else {
              finish();
            }
          });
        } else {
          state.lipsyncRaf = requestAnimationFrame(tick);
        }
      };

      startPlayback();
    });
  }

  function updateHearts(animateLostIdx = -1) {
    el.hearts.forEach((h, i) => {
      h.classList.remove("lost", "breaking");
      if (i >= state.lives) {
        if (i === animateLostIdx) {
          h.classList.add("breaking");
        } else {
          h.classList.add("lost");
        }
      }
    });
  }

  function updateParanoia(delta) {
    state.paranoia = Math.max(10, Math.min(100, state.paranoia + delta));
    el.paranoiaFill.style.width = state.paranoia + "%";
    let status = "רגועה יחסית";
    if (state.paranoia >= 80) status = "על סף פיצוץ!";
    else if (state.paranoia >= 60) status = "מצב פרנויה!";
    else if (state.paranoia >= 40) status = "מתחילה לחשוד...";
    el.paranoiaStatus.textContent = status;
    el.paranoiaWrap.classList.toggle("high", state.paranoia >= 65);
  }

  function showToast(msg, duration = 1800) {
    el.toast.textContent = msg;
    el.toast.classList.remove("hidden");
    clearTimeout(el.toast._t);
    el.toast._t = setTimeout(() => el.toast.classList.add("hidden"), duration);
  }

  function showThought(text) {
    if (!text) {
      el.thoughtBubble.classList.add("hidden");
      return;
    }
    el.thoughtText.textContent = text;
    el.thoughtBubble.classList.remove("hidden");
  }

  function clearDynamicTimers() {
    clearInterval(state.idleTimer);
    clearTimeout(state.hesitationTimer);
    state.idleTimer = null;
    state.hesitationTimer = null;
  }

  function startUnexpectedShifts(basePose, shiftPose) {
    clearDynamicTimers();
    const varietyFlashes = [shiftPose || "suspicious", "crazy", "eye_roll", "leaning_close", "nervous_laugh"];
    state.idleTimer = setInterval(() => {
      if (state.busy) return;
      const roll = Math.random();
      if (roll < 0.38) {
        const flashPose = varietyFlashes[Math.floor(Math.random() * varietyFlashes.length)];
        setPose(flashPose, "twitch");
        setTimeout(() => {
          if (!state.busy) setPose(basePose);
        }, 360);
      } else if (roll < 0.72) {
        el.rig.classList.remove("idle-breathe");
        const cls = Math.random() < 0.5 ? "shift-left" : "shift-right";
        el.rig.classList.add(cls);
        setTimeout(() => {
          el.rig.classList.remove(cls);
          if (!state.busy) el.rig.classList.add("idle-breathe");
        }, 900);
      } else {
        el.rig.classList.remove("idle-breathe");
        el.rig.classList.add("lean-in");
        setTimeout(() => {
          el.rig.classList.remove("lean-in");
          if (!state.busy) el.rig.classList.add("idle-breathe");
        }, 950);
      }
    }, 3300);

    state.hesitationTimer = setTimeout(async () => {
      if (state.busy) return;
      state.busy = true;
      const laughId = Math.random() < 0.5 ? "laugh_tense_1" : "laugh_tense_2";
      setSpeaker("maya");
      setPose("nervous_laugh", "twitch");
      showToast("😬 שתיקה מביכה...", 2000);
      await playVoice(laughId, { speaker: "maya" });
      setPose(basePose);
      state.busy = false;
    }, 11500);
  }

  function startGame() {
    clearDynamicTimers();
    stopVoice();
    hidePovHand();
    if (el.root) el.root.classList.remove("on-start");
    state.lives = state.story.maxLives;
    state.paranoia = 25;
    state.slapsTaken = 0;
    state.goodChoices = 0;
    state.lastEndKey = null;
    state.pendingNextStageId = null;
    state.busy = false;
    setStageBg(1);
    playAmbientForStage(1);

    el.startScreen.classList.add("hidden");
    el.endScreen.classList.add("hidden");
    if (el.stageClearScreen) el.stageClearScreen.classList.add("hidden");
    closeShareModal();
    el.hud.classList.remove("hidden");
    el.bottomPanel.classList.remove("hidden");
    el.dialogueBox.classList.toggle("hidden", !state.showSubtitles);

    updateHearts();
    updateParanoia(0);
    enterNode(state.story.startNode);
  }

  async function enterNode(nodeId) {
    clearDynamicTimers();
    hidePovHand();
    const node = state.story.nodes[nodeId];
    if (!node) return;
    state.currentNodeId = nodeId;
    state.busy = true;

    const stageId = node.stage || state.currentStage || 1;
    if (stageId !== state.currentStage) setStageBg(stageId);
    const stObj = getStageObj(stageId);
    el.stagePill.textContent = "שלב " + stObj.id + "/3 · " + stObj.name + " · " + node.layer + "/5";
    setSpeaker("maya");
    el.dialogueText.textContent = node.text;
    el.choices.innerHTML = "";
    showThought("");

    setPose(node.pose);
    if (node.layer >= 3) updateParanoia(8);

    await playVoice(node.audioId, {
      speaker: "maya",
      midPose: node.walkbackAt ? node.moodShiftPose : null,
      walkbackAt: node.walkbackAt || null,
      walkbackPose: node.walkbackPose || "nervous_laugh"
    });

    showThought(node.thought || "");
    renderChoices(node);
    state.busy = false;
    startUnexpectedShifts(node.pose, node.moodShiftPose);
  }

  function renderChoices(node) {
    el.choices.innerHTML = "";
    node.choices.forEach((choice) => {
      const btn = document.createElement("button");
      btn.className = "choice-btn";
      btn.dataset.choiceId = choice.id;
      btn.textContent = choice.label;
      btn.addEventListener("click", () => handleChoice(node, choice, btn));
      el.choices.appendChild(btn);
    });
  }

  async function triggerSlapEffect() {
    setPose("slap", "slap-lunge");
    playSfx("slap");
    setTimeout(() => playSfx("hit"), 90);

    el.damageFlash.classList.remove("active");
    el.slapBadge.classList.remove("active");
    el.root.classList.remove("screen-shake");
    void el.damageFlash.offsetWidth;
    el.damageFlash.classList.add("active");
    el.slapBadge.classList.add("active");
    el.root.classList.add("screen-shake");

    const lostIdx = state.lives - 1;
    state.lives = Math.max(0, state.lives - 1);
    state.slapsTaken += 1;
    updateHearts(lostIdx);
    updateParanoia(25);

    await new Promise(r => setTimeout(r, 780));
    el.root.classList.remove("screen-shake");
  }

  async function handleChoice(node, choice, clickedBtn) {
    if (state.busy) return;
    state.busy = true;
    clearDynamicTimers();
    playSfx("click");
    showThought("");

    el.choices.innerHTML = "";

    setSpeaker("player");
    el.dialogueText.textContent = choice.label;
    setPose(node.listenPose || "suspicious", "shift-left");
    setMouthViseme(0);

    if (choice.handGesture) {
      showPovHandBrief(choice.handGesture);
    }

    if (choice.playerAudioId) {
      await playVoice(choice.playerAudioId, { speaker: "player" });
    }
    hidePovHand();

    await new Promise(r => setTimeout(r, 200));

    setSpeaker("maya");
    el.dialogueText.textContent = choice.reactText;
    setPose(choice.reactPose, choice.isTrap ? "lean-in" : "shift-right");

    if (!choice.isTrap) {
      state.goodChoices += 1;
      playSfx("good");
      updateParanoia(-10);
      showToast("😅 ניצלת בקושי!", 1600);
      await playVoice(choice.reactAudioId, { speaker: "maya" });
    } else {
      showToast("⚠️ אאוץ׳! הפעלת מלכודת!", 1500);
      await playVoice(choice.reactAudioId, { speaker: "maya" });
      await triggerSlapEffect();
    }

    if (state.lives <= 0) {
      await showEnding("END_GAMEOVER");
      return;
    }

    if (choice.next === "STAGE_CLEAR_1") { await showStageClear(1); return; }
    if (choice.next === "STAGE_CLEAR_2") { await showStageClear(2); return; }
    if (choice.next === "END_EVAL") {
      const endKey = state.lives === state.story.maxLives ? "END_PERFECT" : "END_SURVIVED";
      await showEnding(endKey);
      return;
    }

    await new Promise(r => setTimeout(r, 340));
    enterNode(choice.next);
  }

  async function showStageClear(completedStageId) {
    clearDynamicTimers();
    hidePovHand();
    const st = getStageObj(completedStageId);
    state.pendingNextStageId = completedStageId + 1;
    setSpeaker("maya");
    setPose(st.clearPose || "flirty_smug", "lean-in");
    el.dialogueText.textContent = st.clearText || "";
    el.choices.innerHTML = "";
    showThought("");
    playSfx("win");
    if (st.clearAudioId) await playVoice(st.clearAudioId, { speaker: "maya" });
    el.stageClearBadge.textContent = "שלב " + completedStageId + " מתוך 3 הושלם!";
    el.stageClearTitle.textContent = st.clearTitle || ("עברת את שלב " + completedStageId + "!");
    el.stageClearSubtitle.textContent = st.clearSubtitle || "";
    el.stageClearQuote.textContent = st.clearText ? ("״" + st.clearText + "״") : "";
    el.stageClearStats.innerHTML = "<span>❤️ חיים שממשיכים איתך: " + state.lives + " / " + state.story.maxLives + "</span><span>👋 סטירות עד כה: " + state.slapsTaken + "</span>";
    el.btnNextStage.textContent = st.clearBtn || ("ממשיכים לשלב " + (completedStageId + 1));
    el.stageClearScreen.classList.remove("hidden");
    state.busy = false;
  }

  function proceedToNextStage() {
    const nextId = state.pendingNextStageId;
    if (!nextId) return;
    state.pendingNextStageId = null;
    stopVoice();
    el.stageClearScreen.classList.add("hidden");
    setStageBg(nextId);
    playAmbientForStage(nextId);
    state.paranoia = nextId === 2 ? 30 : 35;
    updateParanoia(0);
    const nextSt = getStageObj(nextId);
    enterNode(nextSt.startNode);
  }

  async function showEnding(endKey) {
    clearDynamicTimers();
    hidePovHand();
    stopAmbient();
    state.lastEndKey = endKey;
    const ending = state.story.endings[endKey];
    const stObj = getStageObj(state.currentStage);
    setSpeaker("maya");
    setPose(ending.pose, endKey === "END_PERFECT" ? "lean-in" : null);
    el.dialogueText.textContent = ending.text;
    el.choices.innerHTML = "";
    showThought("");
    playSfx(endKey === "END_GAMEOVER" ? "gameover" : "win");
    await playVoice(ending.audioId, { speaker: "maya" });
    el.endBadge.textContent = endKey === "END_GAMEOVER" ? ("GAME OVER · שלב " + stObj.id) : "ניצחון! סוף הדייט";
    el.endTitle.textContent = ending.title;
    el.endSubtitle.textContent = endKey === "END_GAMEOVER" ? ("נפסלת בשלב " + stObj.id + " (" + stObj.name + ") — נגמרו לך החיים!") : ending.subtitle;
    el.endQuote.textContent = "״" + ending.text + "״";
    const stageStat = endKey === "END_GAMEOVER" ? ("<span>📍 נפלת בשלב: " + stObj.id + "/3 (" + stObj.name + ")</span>") : "<span>🏆 שלבים ששרדת: 3 / 3</span>";
    el.endStats.innerHTML = stageStat + "<span>❤️ חיים שנותרו: " + state.lives + " / " + state.story.maxLives + "</span><span>👋 סטירות שחטפת: " + state.slapsTaken + "</span><span>🧠 תשובות חכמות: " + state.goodChoices + "</span>";
    const resultText = getResultShareText();
    if (el.btnEndWa) el.btnEndWa.href = buildWaUrl(resultText);
    if (el.btnEndFb) el.btnEndFb.href = buildFbUrl(resultText);
    el.endScreen.classList.remove("hidden");
    state.busy = false;
  }

  init();
})();
