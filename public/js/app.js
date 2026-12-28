import { renderGame } from "./games/pleineLune/pleineLuneUI.js";
import { renderTiSet } from "./games/tiSet/tiSetUI.js";
import { renderGranBouk } from "./games/granBouk/granBoukUI.js";
import { syncRoleCard } from "./games/pleineLune/roleCard.js?v=toggle";
import { drawQr } from "./lib/qr.js";
import { renderHome, renderJoin, renderSolo } from "./platform/home.js";
import { showToast } from "./platform/errorToast.js";
import { renderMobileLobby } from "./platform/mobileLobby.js";
import { patchTvLobby, renderTvLobby } from "./platform/tvLobby.js";
import { screenOf } from "./router.js";
import { connect, disconnect, emit, on } from "./socket.js";
import { loadIdentity, saveSession } from "./storage.js";
import { startTimerLoop, syncTimerBars } from "./timer.js";
import { requestWakeLock, watchVisibility } from "./wakeLock.js";
import { clipForNarration } from "./games/pleineLune/narrationAudio.js";
import { tickTiSetSfx } from "./games/tiSet/sfx.js";
import { fitTiSetCards } from "./games/tiSet/fitCards.js";
import { flipFrom, markEnters, paintView, prefersReducedMotion, typeNarration } from "./motion.js";

const identity = loadIdentity();
const app = document.querySelector("#app");
app.innerHTML = `<nav id="chrome" hidden>
  <button type="button" class="nav-toggle" data-action="toggle-menu" aria-expanded="false">Menu</button>
  <div id="nav-panel" hidden>
    <button type="button" class="nav-item" data-action="go-home">Accueil</button>
  </div>
</nav><audio id="narration-audio" preload="auto"></audio><audio id="sfx-unlock" preload="auto"></audio><div id="role-dock"></div><div id="view"></div><div id="toast" hidden></div>`;
const view = document.querySelector("#view");
const dock = document.querySelector("#role-dock");

const session = {
  role: null,
  intent: null,
  platform: null,
  tvGame: null,
  myController: null,
  screen: null,
  joinCode: "",
  joinName: identity.playerName,
  joinAvatar: identity.avatar || "fox",
  pendingJoin: null,
  pendingHome: false,
  closedByMe: false,
  menuOpen: false,
  link: [],
  heal: false,
  poisonId: null,
  lastNarration: "",
  lastTypedNarration: "",
  lastHover: "",
  displayMode: "DUAL_SCREEN",
  scene: null,
  seenIds: new Set(),
  seenCardIds: new Set(),
  roundScores: new Map(),
  playerStatus: new Map(),
  lastTiSetSnap: null,
  gbPick: { open: false, cards: [] },
  gbGuideOpen: false,
  gbRoleOpen: false,
  selfId: null
};

const queryRoom = (new URLSearchParams(location.search).get("r") || "")
  .toUpperCase()
  .replace(/[^A-Z2-9]/g, "")
  .slice(0, 4);

function persist() {
  saveSession({
    role: session.role || "",
    roomCode: session.platform?.roomCode || "",
    playerName: session.joinName,
    avatar: session.joinAvatar
  });
}

function gameAction(actionType, payload) {
  emit("game:action", {
    roomCode: session.platform.roomCode,
    actionType,
    payload
  });
}

function configure(settings) {
  emit("game:configure", { roomCode: session.platform.roomCode, settings });
}

function narrationPlayer() {
  return document.querySelector("#narration-audio");
}

function stopVoice() {
  const audio = narrationPlayer();
  if (!audio) return;
  audio.pause();
  audio.removeAttribute("src");
}

function speak(state) {
  if (session.platform?.activeGameId !== "PLEINE_LUNE" || state?.gameId !== "PLEINE_LUNE") {
    stopVoice();
    return;
  }
  const enabled = localStorage.getItem("arcade.voice") === "1";
  const allowed = session.platform?.gameSettings?.voiceNarration !== false;
  const clip = clipForNarration(state);
  const key = `${state.phase}:${state.dayNumber}:${clip || ""}`;
  if (!enabled || !allowed || !clip || key === session.lastNarration) return;
  session.lastNarration = key;
  const audio = narrationPlayer();
  if (!audio) return;
  audio.src = clip;
  audio.play().catch(() => {});
}

function isVip() {
  if (session.role === "DISPLAY" && session.platform?.displayMode === "SINGLE_SCREEN") return true;
  const me = String(session.selfId || "");
  return Boolean(me && session.platform?.players?.some((player) => player.id === me && player.isVip));
}

function paintGame(kind, state) {
  if (!state) return "";
  if (session.platform?.activeGameId === "TI_SET") return renderTiSet(kind, session.platform, state, session);
  if (session.platform?.activeGameId === "GRAN_BOUK") return renderGranBouk(kind, session.platform, state, session);
  return renderGame(kind, session.platform, state, session);
}

function syncChrome(screen) {
  const chrome = document.querySelector("#chrome");
  const onHome = screen === "HOME";
  const inLiveGame = session.platform?.status === "IN_GAME";
  chrome.hidden = onHome || inLiveGame;
  if (onHome || inLiveGame) session.menuOpen = false;
  document.querySelector("#nav-panel").hidden = !session.menuOpen;
  chrome.querySelector(".nav-toggle").setAttribute("aria-expanded", String(session.menuOpen));
}

function htmlFor(screen) {
  if (screen === "HOME") return renderHome();
  if (screen === "JOIN_FORM") return renderJoin(session);
  if (screen === "SOLO_EMPTY") return renderSolo();
  if (screen === "SOLO_LOBBY") return renderMobileLobby(session.platform, session.selfId);
  if (screen === "SOLO_GAME") {
    return `<div class="solo-split">${paintGame("tv", session.tvGame)}${paintGame("mobile", session.myController)}</div>`;
  }
  if (screen === "TV_LOBBY") return renderTvLobby(session.platform);
  if (screen === "MOBILE_LOBBY") return renderMobileLobby(session.platform, session.selfId);
  if (screen === "TV_GAME") return paintGame("tv", session.tvGame);
  if (screen === "MOBILE_GAME") return paintGame("mobile", session.myController);
  return "";
}

function afterPaint() {
  const canvas = view.querySelector("canvas.qr");
  if (canvas && session.platform) {
    const base = session.platform.joinBase || location.origin;
    drawQr(canvas, `${base}/?r=${session.platform.roomCode}`);
  }
  syncTimerBars(view);
  session.seenIds = markEnters(view, session.seenIds, "[data-id]:not(.tiset-card)");

  const pile = view.querySelector(".tiset-pile");
  const nextCards = new Set();
  const fresh = [];
  for (const card of view.querySelectorAll(".tiset-card[data-id]")) {
    const id = card.dataset.id;
    nextCards.add(id);
    if (!session.seenCardIds.has(id)) fresh.push(card);
  }
  if (fresh.length) {
    if (pile && !prefersReducedMotion()) flipFrom(pile, fresh);
    else for (const card of fresh) card.classList.add("is-enter");
  }
  session.seenCardIds = nextCards;

  for (const node of view.querySelectorAll("[data-round-score]")) {
    const id = node.dataset.player;
    const val = Number(node.dataset.roundScore);
    const prev = session.roundScores.get(id);
    if (prev != null && val > prev) node.classList.add("is-pop");
    session.roundScores.set(id, val);
  }

  for (const band of view.querySelectorAll(".tiset-band[data-status]")) {
    const id = band.dataset.id;
    const status = band.dataset.status;
    const prev = session.playerStatus.get(id);
    if (prev && prev !== status) {
      if (status === "BUST") band.classList.add("is-bust");
      else if (status === "FROZEN") band.classList.add("is-frozen");
      else if (status === "STAYED") band.classList.add("is-stayed");
    }
    session.playerStatus.set(id, status);
  }

  const narration = view.querySelector("[data-narration]");
  if (narration) typeNarration(narration, narration.getAttribute("data-narration") || "", session);

  const tableSfx = session.role === "DISPLAY" || session.platform?.displayMode === "SINGLE_SCREEN";
  if (tableSfx && session.platform?.activeGameId === "TI_SET") {
    tickTiSetSfx(session, session.tvGame || session.myController);
  }
  fitTiSetCards(view);
}

function render() {
  const screen = screenOf(session);
  const night = session.role === "PLAYER" && String(session.myController?.phase || "").startsWith("NIGHT_");
  const gameId = session.platform?.activeGameId;
  document.body.className = [
    session.role === "DISPLAY" && session.platform?.displayMode !== "SINGLE_SCREEN" ? "mode-tv" : "",
    session.role === "PLAYER" || session.platform?.displayMode === "SINGLE_SCREEN" ? "mode-mobile" : "",
    night ? "night" : "",
    gameId === "PLEINE_LUNE" ? "theme-lune" : "",
    gameId === "TI_SET" ? "theme-tiset" : "",
    gameId === "GRAN_BOUK" ? "theme-granbouk" : "",
    session.myController?.uiMode === "ROLE_CARD" ? "show-role" : ""
  ].filter(Boolean).join(" ");
  syncChrome(screen);
  syncRoleCard(dock, session.platform?.activeGameId === "PLEINE_LUNE" && session.role === "PLAYER" ? session.myController : null);
  if (screen === "JOIN_FORM" && session.screen === "JOIN_FORM") return;
  if (screen === "TV_LOBBY" && session.screen === "TV_LOBBY") {
    if (patchTvLobby(view, session.platform)) {
      session.screen = screen;
      return;
    }
  }
  const scene = `${screen}:${gameId || ""}:${session.tvGame?.phase || session.myController?.phase || ""}`;
  const sceneChanged = session.scene != null && scene !== session.scene;
  session.screen = screen;
  session.scene = scene;
  paintView(view, htmlFor(screen), { sceneChanged, onAfter: afterPaint });
}

function startDisplay(mode = "DUAL_SCREEN") {
  session.role = "DISPLAY";
  session.intent = mode === "SINGLE_SCREEN" ? "SOLO" : "DISPLAY";
  session.displayMode = mode;
  persist();
  connect({ role: "DISPLAY", displayId: identity.displayId });
}

function startPlayer() {
  session.role = "PLAYER";
  session.intent = "PLAYER";
  persist();
  connect({ role: "PLAYER", playerId: identity.playerId });
}

on("connect", () => {
  if (session.role === "DISPLAY") emit("room:create", { displayMode: session.displayMode || "DUAL_SCREEN" });
  if (session.role === "PLAYER" && session.pendingJoin) emit("player:join", session.pendingJoin);
});

on("platform:state", (state) => {
  session.platform = state;
  if (state.selfId) session.selfId = state.selfId;
  persist();
  if (state.status !== "IN_GAME" && state.status !== "POST_GAME") {
    session.tvGame = null;
    session.myController = null;
    session.lastNarration = "";
    session.lastTypedNarration = "";
    session.seenCardIds = new Set();
    session.roundScores = new Map();
    session.playerStatus = new Map();
    session.lastTiSetSnap = null;
  }
  if (session.pendingHome && state.status === "LOBBY") {
    session.pendingHome = false;
    resetSession();
    render();
    return;
  }
  if (session.role === "PLAYER") requestWakeLock();
  render();
});

on("game:tv_state", (state) => {
  session.tvGame = state;
  render();
  if (session.role === "DISPLAY") speak(state);
});

on("game:controller_state", (state) => {
  if (session.myController?.phase !== state.phase) {
    session.link = [];
    session.heal = false;
    session.poisonId = null;
  }
  if (session.myController?.phase !== state.phase || session.myController?.currentId !== state.currentId) {
    session.gbPick = { open: false, cards: [] };
  }
  if (state.phase === "DRAFT" && !state.myRoleId) session.gbRoleOpen = false;
  session.myController = state;
  render();
});

function resetSession() {
  session.platform = null;
  session.tvGame = null;
  session.myController = null;
  session.role = null;
  session.intent = null;
  session.screen = null;
  session.scene = null;
  session.lastNarration = "";
  session.lastTypedNarration = "";
  session.seenIds = new Set();
  session.seenCardIds = new Set();
  session.roundScores = new Map();
  session.playerStatus = new Map();
  session.lastTiSetSnap = null;
  session.selfId = null;
  session.pendingJoin = null;
  session.pendingHome = false;
  session.menuOpen = false;
  disconnect();
  saveSession({ role: "", roomCode: "" });
}

function leaveRoom() {
  resetSession();
  render();
}

function goHome() {
  session.menuOpen = false;
  if (location.search) history.replaceState({}, "", location.pathname || "/");
  if (session.role === "DISPLAY" && session.platform) {
    session.closedByMe = true;
    emit("room:close", { roomCode: session.platform.roomCode });
    return;
  }
  const status = session.platform?.status;
  if (session.platform && isVip() && ["CONFIGURING", "IN_GAME", "POST_GAME"].includes(status)) {
    session.pendingHome = true;
    emit("room:return_lobby", { roomCode: session.platform.roomCode });
    return;
  }
  resetSession();
  render();
}

function goBack() {
  session.menuOpen = false;
  if (!session.platform) {
    session.intent = null;
    session.screen = null;
    render();
    return;
  }
  const status = session.platform.status;
  if (isVip() && (status === "CONFIGURING" || status === "IN_GAME" || status === "POST_GAME")) {
    emit("room:return_lobby", { roomCode: session.platform.roomCode });
    return;
  }
  if (session.role === "DISPLAY" && status !== "LOBBY" && session.platform.displayMode !== "SINGLE_SCREEN") {
    return;
  }
  if (session.role === "DISPLAY") {
    session.closedByMe = true;
    emit("room:close", { roomCode: session.platform.roomCode });
    return;
  }
  const code = session.platform.roomCode;
  resetSession();
  session.intent = "JOIN";
  session.joinCode = code;
  render();
}

on("platform:error", (error) => {
  if (error.code === "ROOM_NOT_FOUND" && session.closedByMe) {
    session.closedByMe = false;
    leaveRoom();
    return;
  }
  if (session.pendingHome) {
    session.pendingHome = false;
    resetSession();
    render();
    return;
  }
  showToast(error.message || "Erreur");
  if (error.code === "ROOM_NOT_FOUND" && session.platform) {
    session.platform = null;
    session.tvGame = null;
    session.myController = null;
    session.role = null;
    session.intent = null;
    session.screen = null;
    session.scene = null;
    disconnect();
    saveSession({ role: "", roomCode: "" });
    render();
  }
});

on("connect_error", () => showToast("Connexion impossible."));

app.addEventListener("click", (event) => {
  const silent = document.querySelector("#sfx-unlock");
  if (silent && !silent.dataset.ready) {
    silent.src = "/audio/tiSet/deal.wav";
    silent.volume = 0;
    silent.play().then(() => {
      silent.pause();
      silent.currentTime = 0;
      silent.volume = 1;
      silent.dataset.ready = "1";
    }).catch(() => {});
  }
  const button = event.target.closest("[data-action]");
  if (!button || button.disabled) return;
  if (document.body.classList.contains("mode-mobile")) navigator.vibrate?.(12);
  const action = button.dataset.action;
  if (action === "host") startDisplay();
  else if (action === "show-join") {
    session.intent = "JOIN";
    session.screen = null;
    render();
  } else if (action === "solo") {
    startDisplay("SINGLE_SCREEN");
  } else if (action === "toggle-menu") {
    session.menuOpen = !session.menuOpen;
    syncChrome(screenOf(session));
  } else if (action === "go-home") {
    goHome();
  } else if (action === "home" || action === "back") {
    goBack();
  } else if (action === "avatar") {
    session.joinAvatar = button.dataset.avatar;
    for (const node of view.querySelectorAll("[data-avatar]")) {
      node.classList.toggle("is-selected", node.dataset.avatar === session.joinAvatar);
    }
  } else if (action === "join") {
    session.joinCode = view.querySelector("#room-code").value.trim().toUpperCase();
    session.joinName = view.querySelector("#player-name").value;
    session.pendingJoin = {
      roomCode: session.joinCode,
      name: session.joinName,
      avatar: session.joinAvatar
    };
    startPlayer();
  } else if (action === "voice") {
    localStorage.setItem("arcade.voice", "1");
    const audio = narrationPlayer();
    if (audio) {
      audio.src = "/audio/pleineLune/role_reveal.wav";
      audio.play().catch(() => {});
    }
    showToast("La voix passera par les haut-parleurs de la TV.");
  } else if (action === "select-game") {
    emit("room:select_game", { roomCode: session.platform.roomCode, gameId: button.dataset.game });
  } else if (action === "score-delta") {
    configure({ targetScore: Number(session.platform.gameSettings.targetScore || 200) + Number(button.dataset.delta) });
  } else if (action === "tiset-hit") {
    gameAction("HIT", {});
  } else if (action === "tiset-stay") {
    gameAction("STAY", {});
  } else if (action === "tiset-target") {
    gameAction("PICK_TARGET", { targetId: button.dataset.id });
  } else if (action === "buildings-delta") {
    configure({ targetBuildings: Number(session.platform.gameSettings.targetBuildings) + Number(button.dataset.delta) });
  } else if (action === "gb-guide") {
    session.gbGuideOpen = !session.gbGuideOpen;
    render();
  } else if (action === "gb-role") {
    session.gbRoleOpen = !session.gbRoleOpen;
    render();
  } else if (action === "gb-draft") {
    gameAction("DRAFT_PICK", { roleId: button.dataset.id });
  } else if (action === "gb-coins") {
    gameAction("TAKE_COINS", {});
  } else if (action === "gb-draw") {
    gameAction("DRAW_CARDS", {});
  } else if (action === "gb-keep") {
    gameAction("KEEP_CARD", { cardId: button.dataset.id });
  } else if (action === "gb-build") {
    gameAction("BUILD", { cardId: button.dataset.id });
  } else if (action === "gb-end") {
    gameAction("END_TURN", {});
  } else if (action === "gb-power-open") {
    session.gbPick = { open: !session.gbPick.open, cards: [] };
    render();
  } else if (action === "gb-select") {
    const id = button.dataset.id;
    const cards = session.gbPick.cards;
    session.gbPick.cards = cards.includes(id) ? cards.filter((item) => item !== id) : [...cards, id].slice(-3);
    render();
  } else if (action === "gb-power") {
    gameAction("USE_POWER", {});
  } else if (action === "gb-power-role") {
    gameAction("USE_POWER", { roleId: button.dataset.id });
  } else if (action === "gb-power-cards") {
    gameAction("USE_POWER", { cardIds: session.gbPick.cards });
  } else if (action === "gb-power-destroy") {
    gameAction("USE_POWER", { playerId: button.dataset.player, cardId: button.dataset.id });
  } else if (action === "role-delta") {
    const roles = { ...session.platform.gameSettings.roles };
    const count = session.platform.players.length;
    const key = button.dataset.role;
    const next = Number(roles[key] || 0) + Number(button.dataset.delta);
    const others = Object.entries(roles).reduce((sum, [role, value]) => (
      role === key ? sum : sum + Number(value || 0)
    ), 0);
    roles[key] = Math.max(0, Math.min(16, Math.min(next, count - others)));
    configure({ roles });
  } else if (action === "day-delta") {
    configure({ dayDurationSec: Number(session.platform.gameSettings.dayDurationSec) + Number(button.dataset.delta) });
  } else if (action === "toggle") {
    const key = button.dataset.key;
    configure({ [key]: !session.platform.gameSettings[key] });
  } else if (action === "add-bot") {
    emit("room:add_bot", { roomCode: session.platform.roomCode, difficulty: "TACTICAL" });
  } else if (action === "bot-diff") {
    emit("room:update_bot", {
      roomCode: session.platform.roomCode,
      botId: button.dataset.bot,
      difficulty: button.dataset.diff
    });
  } else if (action === "remove-bot") {
    emit("room:remove_bot", { roomCode: session.platform.roomCode, botId: button.dataset.bot });
  } else if (action === "start") {
    emit("game:start", { roomCode: session.platform.roomCode });
  } else if (action === "close-room") {
    session.closedByMe = true;
    emit("room:close", { roomCode: session.platform.roomCode });
  } else if (action === "return-lobby") {
    emit("room:return_lobby", { roomCode: session.platform.roomCode });
  } else if (action === "link-toggle") {
    const id = button.dataset.id;
    session.link = session.link.includes(id)
      ? session.link.filter((item) => item !== id)
      : [...session.link, id].slice(-2);
    render();
  } else if (action === "link-send") {
    gameAction("LINK_PAIR", { targetIds: session.link.slice() });
  } else if (action === "pack-vote") {
    session.lastHover = button.dataset.id;
    gameAction("PACK_HOVER", { targetId: button.dataset.id });
  } else if (action === "pack-lock") {
    const targetId = session.myController?.actionData?.selectedId
      || session.lastHover;
    if (targetId) gameAction("PACK_VOTE", { targetId });
  } else if (action === "pick-target") {
    gameAction(session.myController.actionData.submitAction, { targetId: button.dataset.id });
  } else if (action === "vote-blank") {
    gameAction("DAY_VOTE", { targetId: null });
  } else if (action === "alch-heal") {
    session.heal = !session.heal;
    render();
  } else if (action === "alch-poison") {
    session.poisonId = session.poisonId === button.dataset.id ? null : button.dataset.id;
    render();
  } else if (action === "alch-send") {
    gameAction("ALCHEMIST_ACTION", { heal: session.heal, poisonTargetId: session.poisonId });
  } else if (action === "toggle-role") {
    const open = button.classList.toggle("is-open");
    button.setAttribute("aria-expanded", String(open));
  } else if (action === "ack-role") {
    gameAction("ACK_ROLE", {});
  } else if (action === "ready") {
    gameAction("READY_TO_VOTE", { ready: true });
  } else if (action === "convert") {
    emit("room:convert_to_bot", { roomCode: session.platform.roomCode, targetId: button.dataset.id });
  }
});

app.addEventListener("pointerover", (event) => {
  const target = event.target.closest("[data-hover]");
  if (!target || target.dataset.hover === session.lastHover) return;
  session.lastHover = target.dataset.hover;
  gameAction("PACK_HOVER", { targetId: target.dataset.hover });
});

function boot() {
  if (queryRoom && identity.role === "PLAYER" && identity.roomCode === queryRoom) {
    session.pendingJoin = {
      roomCode: queryRoom,
      name: identity.playerName || "Joueur",
      avatar: identity.avatar || "fox"
    };
    session.joinName = session.pendingJoin.name;
    startPlayer();
    return;
  }
  if (queryRoom) {
    session.intent = "JOIN";
    session.joinCode = queryRoom;
    render();
    return;
  }
  if (identity.role === "DISPLAY") {
    startDisplay();
    return;
  }
  if (identity.role === "PLAYER" && identity.roomCode) {
    session.pendingJoin = {
      roomCode: identity.roomCode,
      name: identity.playerName || "Joueur",
      avatar: identity.avatar || "fox"
    };
    startPlayer();
    return;
  }
  render();
}

startTimerLoop();
watchVisibility();
boot();

if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  });
}
