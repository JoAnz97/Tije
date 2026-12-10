import { renderGame } from "./games/pleineLune/pleineLuneUI.js";
import { renderTiSet } from "./games/tiSet/tiSetUI.js";
import { syncRoleCard } from "./games/pleineLune/roleCard.js";
import { drawQr } from "./lib/qr.js";
import { renderHome, renderJoin, renderSolo } from "./platform/home.js";
import { showToast } from "./platform/errorToast.js";
import { renderMobileLobby } from "./platform/mobileLobby.js";
import { renderTvLobby } from "./platform/tvLobby.js";
import { screenOf } from "./router.js";
import { connect, disconnect, emit, on } from "./socket.js";
import { loadIdentity, saveSession } from "./storage.js";
import { startTimerLoop } from "./timer.js";
import { requestWakeLock, watchVisibility } from "./wakeLock.js";

const identity = loadIdentity();
const app = document.querySelector("#app");
app.innerHTML = `<nav id="chrome" hidden>
  <button type="button" class="nav-toggle" data-action="toggle-menu" aria-expanded="false">Menu</button>
  <div id="nav-panel" hidden>
    <button type="button" class="nav-item" data-action="go-home">Accueil</button>
  </div>
</nav><div id="role-dock"></div><div id="view"></div><div id="toast" hidden></div>`;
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
  closedByMe: false,
  menuOpen: false,
  link: [],
  heal: false,
  poisonId: null,
  lastNarration: "",
  lastHover: "",
  displayMode: "DUAL_SCREEN"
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

function speak(state) {
  const enabled = localStorage.getItem("arcade.voice") === "1";
  const allowed = session.platform?.gameSettings?.voiceNarration !== false;
  const key = `${state.phase}:${state.dayNumber}:${state.narrationText}`;
  if (!enabled || !allowed || !state.narrationText || key === session.lastNarration) return;
  session.lastNarration = key;
  if (!window.speechSynthesis) return;
  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(state.narrationText);
  utter.lang = "fr-FR";
  window.speechSynthesis.speak(utter);
}

function isVip() {
  if (session.role === "DISPLAY" && session.platform?.displayMode === "SINGLE_SCREEN") return true;
  return Boolean(session.platform?.players?.some((player) => player.id === identity.playerId && player.isVip));
}

function paintGame(kind, state) {
  if (!state) return "";
  if (session.platform?.activeGameId === "TI_SET") return renderTiSet(kind, session.platform, state, session);
  return renderGame(kind, session.platform, state, session);
}

function syncChrome(screen) {
  const chrome = document.querySelector("#chrome");
  const onHome = screen === "HOME";
  chrome.hidden = onHome;
  if (onHome) session.menuOpen = false;
  document.querySelector("#nav-panel").hidden = !session.menuOpen;
  chrome.querySelector(".nav-toggle").setAttribute("aria-expanded", String(session.menuOpen));
}

function render() {
  const screen = screenOf(session);
  const night = session.role === "PLAYER" && String(session.myController?.phase || "").startsWith("NIGHT_");
  document.body.className = [
    session.role === "DISPLAY" && session.platform?.displayMode !== "SINGLE_SCREEN" ? "mode-tv" : "",
    session.role === "PLAYER" || session.platform?.displayMode === "SINGLE_SCREEN" ? "mode-mobile" : "",
    night ? "night" : "",
    session.myController?.uiMode === "ROLE_CARD" ? "show-role" : ""
  ].filter(Boolean).join(" ");
  syncChrome(screen);
  syncRoleCard(dock, session.platform?.activeGameId === "PLEINE_LUNE" && session.role === "PLAYER" ? session.myController : null);
  if (screen === "JOIN_FORM" && session.screen === "JOIN_FORM") return;
  session.screen = screen;
  if (screen === "HOME") view.innerHTML = renderHome();
  else if (screen === "JOIN_FORM") view.innerHTML = renderJoin(session);
  else if (screen === "SOLO_EMPTY") view.innerHTML = renderSolo();
  else if (screen === "SOLO_LOBBY") view.innerHTML = renderMobileLobby(session.platform, identity.playerId);
  else if (screen === "SOLO_GAME") {
    view.innerHTML = `<div class="solo-split">${paintGame("tv", session.tvGame)}${paintGame("mobile", session.myController)}</div>`;
  }
  else if (screen === "TV_LOBBY") view.innerHTML = renderTvLobby(session.platform);
  else if (screen === "MOBILE_LOBBY") view.innerHTML = renderMobileLobby(session.platform, identity.playerId);
  else if (screen === "TV_GAME") view.innerHTML = paintGame("tv", session.tvGame);
  else if (screen === "MOBILE_GAME") view.innerHTML = paintGame("mobile", session.myController);
  const canvas = view.querySelector("canvas.qr");
  if (canvas && session.platform) {
    const base = session.platform.joinBase || location.origin;
    drawQr(canvas, `${base}/?r=${session.platform.roomCode}`);
  }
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
  persist();
  if (state.status !== "IN_GAME" && state.status !== "POST_GAME") {
    session.tvGame = null;
    session.myController = null;
    session.lastNarration = "";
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
  session.lastNarration = "";
  session.pendingJoin = null;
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
  resetSession();
  render();
}

function goBack() {
  session.menuOpen = false;
  if (!session.platform || session.intent === "JOIN" || session.intent === "SOLO") {
    session.intent = null;
    session.screen = null;
    render();
    return;
  }
  if (session.platform.status === "CONFIGURING" && (session.role === "DISPLAY" || isVip())) {
    emit("room:return_lobby", { roomCode: session.platform.roomCode });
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
  showToast(error.message || "Erreur");
  if (error.code === "ROOM_NOT_FOUND" && session.platform) {
    session.platform = null;
    session.tvGame = null;
    session.myController = null;
    session.role = null;
    session.intent = null;
    session.screen = null;
    disconnect();
    saveSession({ role: "", roomCode: "" });
    render();
  }
});

on("connect_error", () => showToast("Connexion impossible."));

app.addEventListener("click", (event) => {
  const button = event.target.closest("[data-action]");
  if (!button || button.disabled) return;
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
    showToast("La voix lira la narration.");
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
  } else if (action === "role-delta") {
    const roles = { ...session.platform.gameSettings.roles };
    const next = Number(roles[button.dataset.role] || 0) + Number(button.dataset.delta);
    roles[button.dataset.role] = Math.max(0, Math.min(16, next));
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
    gameAction("PACK_VOTE", { targetId: button.dataset.id });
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
