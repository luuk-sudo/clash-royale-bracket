const STORAGE_KEY = "royal-arena-tournament-v1";

const initialState = () => ({
  players: [],
  groupSize: 4,
  groups: [],
  phase: "registration",
  leagueMatches: [],
  knockoutMatches: [],
  knockoutHistory: [],
  knockoutRound: 0,
  knockoutByes: [],
  bracketStage: "winners",
  advancingUpperIds: [],
  lowerChampionId: null,
  upperChampionId: null,
  championId: null
});

const readSavedState = () => {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return initialState();
    const parsed = JSON.parse(saved);
    if (!parsed || !Array.isArray(parsed.players) || !["registration", "groups", "league", "knockout", "complete"].includes(parsed.phase)) {
      throw new Error("Ongeldige opgeslagen toernooidata.");
    }
    return {
      ...initialState(),
      ...parsed,
      knockoutHistory: Array.isArray(parsed.knockoutHistory) ? parsed.knockoutHistory : [],
      bracketStage: parsed.bracketStage || "winners",
      advancingUpperIds: Array.isArray(parsed.advancingUpperIds) ? parsed.advancingUpperIds : []
    };
  } catch (error) {
    console.error("Toernooi kon niet worden geladen:", error);
    return initialState();
  }
};

let state = readSavedState();

const elements = {
  playerForm: document.querySelector("#player-form"),
  nameInput: document.querySelector("#player-name"),
  trophiesInput: document.querySelector("#player-trophies"),
  formMessage: document.querySelector("#form-message"),
  groupSize: document.querySelector("#group-size"),
  createGroups: document.querySelector("#create-groups"),
  rosterList: document.querySelector("#roster-list"),
  rosterCaption: document.querySelector("#roster-caption"),
  rosterCount: document.querySelector("#roster-count"),
  playerCount: document.querySelector("#player-count"),
  heroPhase: document.querySelector("#hero-phase"),
  arenaStatus: document.querySelector("#arena-status"),
  arenaContent: document.querySelector("#arena-content"),
  scoreboard: document.querySelector("#scoreboard-body"),
  resetButton: document.querySelector("#reset-tournament"),
  resetDialog: document.querySelector("#reset-dialog")
};

const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (character) => ({
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;"
})[character]);

const playerById = (id) => state.players.find((player) => player.id === id);
const trophyLabel = (trophies) => `${Number(trophies).toLocaleString("nl-NL")} 🏆`;

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (error) {
    console.error("Toernooi kon niet lokaal worden opgeslagen:", error);
    elements.formMessage.textContent = "Opslaan is niet gelukt. Controleer de browserinstellingen.";
  }
}

function setPhase(phase) {
  state.phase = phase;
  const phaseNames = {
    registration: "INSCHRIJVING",
    groups: "GROEPSINDELING",
    league: "GROEPSFASE",
    knockout: "KNOCK-OUT",
    complete: "KAMPIOEN"
  };
  elements.heroPhase.textContent = phaseNames[phase];
  document.querySelectorAll(".phase-step").forEach((step) => {
    const order = ["registration", "groups", "league", "knockout"];
    const currentIndex = order.indexOf(phase === "complete" ? "knockout" : phase);
    const stepIndex = order.indexOf(step.dataset.step);
    step.classList.toggle("active", stepIndex === currentIndex);
    step.classList.toggle("done", stepIndex < currentIndex || phase === "complete");
  });
}

function renderRoster() {
  elements.rosterList.innerHTML = "";
  elements.rosterCount.textContent = state.players.length;
  elements.playerCount.textContent = state.players.length;
  elements.rosterCaption.textContent = state.players.length
    ? `${state.players.length} ${state.players.length === 1 ? "speler" : "spelers"} aangemeld`
    : "Nog niemand aangemeld";

  if (!state.players.length) {
    elements.rosterList.innerHTML = '<li class="roster-empty">Je eerste speler komt hier te staan.</li>';
    return;
  }

  state.players.forEach((player) => {
    const row = document.createElement("li");
    row.className = "roster-row";
    row.innerHTML = `
      <span class="player-avatar" aria-hidden="true">${escapeHtml(player.name.slice(0, 1).toUpperCase())}</span>
      <span class="roster-name">${escapeHtml(player.name)}</span>
      <span class="trophy-value">${trophyLabel(player.trophies)}</span>
      ${state.phase === "registration" ? `<button class="remove-player" type="button" aria-label="Verwijder ${escapeHtml(player.name)}">×</button>` : ""}
    `;
    const removeButton = row.querySelector(".remove-player");
    if (removeButton) {
      removeButton.addEventListener("click", () => {
        state.players = state.players.filter((entry) => entry.id !== player.id);
        saveState();
        render();
      });
    }
    elements.rosterList.append(row);
  });
}

function getGroupStandings(groupIndex) {
  const group = state.groups[groupIndex];
  const standings = group.map((player) => ({ ...player, wins: 0, losses: 0, points: 0 }));
  const byId = new Map(standings.map((player) => [player.id, player]));
  state.leagueMatches
    .filter((match) => match.groupIndex === groupIndex && match.winnerId)
    .forEach((match) => {
      const winner = byId.get(match.winnerId);
      const loser = byId.get(match.playerIds.find((id) => id !== match.winnerId));
      if (winner) {
        winner.wins += 1;
        winner.points += 3;
      }
      if (loser) {
        loser.losses += 1;
        loser.points += 1;
      }
    });
  return standings.sort((a, b) => b.points - a.points || b.wins - a.wins || b.trophies - a.trophies || a.name.localeCompare(b.name, "nl"));
}

function getTotalScores() {
  const scores = new Map(state.players.map((player) => [player.id, { ...player, wins: 0, losses: 0, points: 0 }]));
  [...state.leagueMatches, ...state.knockoutHistory, ...state.knockoutMatches].forEach((match) => {
    if (!match.winnerId) return;
    const winner = scores.get(match.winnerId);
    const loser = scores.get(match.playerIds.find((id) => id !== match.winnerId));
    if (winner) {
      winner.points += 3;
      winner.wins += 1;
    }
    if (loser) {
      loser.points += 1;
      loser.losses += 1;
    }
  });
  return [...scores.values()].sort((a, b) => b.points - a.points || b.wins - a.wins || b.trophies - a.trophies || a.name.localeCompare(b.name, "nl"));
}

function renderScoreboard() {
  const scoredPlayers = getTotalScores().filter((player) => player.points > 0);
  if (!scoredPlayers.length) {
    elements.scoreboard.innerHTML = '<p class="scoreboard-empty">De ranglijst verschijnt zodra de eerste wedstrijd is gespeeld.</p>';
    return;
  }

  elements.scoreboard.innerHTML = `
    <table class="score-table">
      <thead><tr><th>PLEK</th><th>SPELER</th><th>W</th><th>V</th><th>PUNTEN</th></tr></thead>
      <tbody>${scoredPlayers.map((player, index) => `
        <tr>
          <td class="score-rank">${String(index + 1).padStart(2, "0")}</td>
          <td class="score-player">${escapeHtml(player.name)}</td>
          <td>${player.wins}</td>
          <td>${player.losses}</td>
          <td class="score-points">${player.points}</td>
        </tr>`).join("")}
      </tbody>
    </table>
  `;
}

function getMatchCard(match, label) {
  const first = playerById(match.playerIds[0]);
  const second = playerById(match.playerIds[1]);
  if (!first || !second) return "";
  const completed = Boolean(match.winnerId);
  const archived = Boolean(match.archived);
  const winnerName = playerById(match.winnerId)?.name;
  return `
    <div class="match-card ${completed ? "completed" : ""}">
      <span class="match-group">${escapeHtml(label)}</span>
      <button class="match-player ${match.winnerId === first.id ? "winner" : ""}" type="button" data-match-id="${match.id}" data-winner-id="${first.id}" ${archived ? "disabled" : ""} aria-label="Selecteer ${escapeHtml(first.name)} als winnaar">${escapeHtml(first.name)}</button>
      <span class="versus">VS</span>
      <button class="match-player ${match.winnerId === second.id ? "winner" : ""}" type="button" data-match-id="${match.id}" data-winner-id="${second.id}" ${archived ? "disabled" : ""} aria-label="Selecteer ${escapeHtml(second.name)} als winnaar">${escapeHtml(second.name)}</button>
      <span class="${completed ? "match-result" : "pending-label"}">${completed ? `✓ ${escapeHtml(winnerName)} wint` : "KIES WINNAAR"}</span>
    </div>
  `;
}

function attachWinnerHandlers(matches) {
  elements.arenaContent.querySelectorAll(".match-player").forEach((button) => {
    button.addEventListener("click", () => {
      const match = matches.find((entry) => entry.id === button.dataset.matchId);
      if (!match) return;
      match.winnerId = button.dataset.winnerId;
      saveState();
      render();
    });
  });
}

function renderGroupCards() {
  return `<div class="group-overview">${state.groups.map((group, index) => `
    <article class="group-card">
      <div class="group-card-head"><strong>GROEP ${String.fromCharCode(65 + index)}</strong><span>${group.length} spelers</span></div>
      ${group.map((player) => `<div class="group-player"><span>${escapeHtml(player.name)}</span><span class="trophy-value">${trophyLabel(player.trophies)}</span></div>`).join("")}
    </article>
  `).join("")}</div>`;
}

function renderGroups() {
  elements.arenaContent.innerHTML = `
    <div class="start-row">
      <p>De groepen zijn gebalanceerd op trophies.<br><strong>Klaar voor de strijd?</strong></p>
      <button class="button button-gold" id="start-tournament" type="button">START TOERNOOI <span>→</span></button>
    </div>
    ${renderGroupCards()}
  `;
  elements.arenaContent.querySelector("#start-tournament").addEventListener("click", startTournament);
}

function renderLeague() {
  const completedCount = state.leagueMatches.filter((match) => match.winnerId).length;
  const allMatchesComplete = completedCount === state.leagueMatches.length;
  const groupedMatches = state.groups.map((group, groupIndex) => ({
    groupIndex,
    matches: state.leagueMatches.filter((match) => match.groupIndex === groupIndex)
  }));
  elements.arenaContent.innerHTML = `
    <div class="start-row">
      <p><strong>GROEPSFASE</strong><br>Iedere speler speelt tegen iedereen in de eigen groep. Winst = 3 punten, verlies = 1 punt.</p>
      <button class="button button-gold" id="start-knockout" type="button" ${allMatchesComplete ? "" : "disabled"}>NAAR KNOCK-OUT <span>→</span></button>
    </div>
    ${groupedMatches.map(({ groupIndex, matches }) => `
      <section>
        <div class="match-section-title"><h3>GROEP ${String.fromCharCode(65 + groupIndex)}</h3><span>${matches.filter((match) => match.winnerId).length}/${matches.length} wedstrijden</span></div>
        <div class="match-list compact">${matches.map((match) => getMatchCard(match, `GROEP ${String.fromCharCode(65 + groupIndex)}`)).join("")}</div>
      </section>
    `).join("")}
  `;
  elements.arenaContent.querySelector("#start-knockout").addEventListener("click", beginKnockoutPhase);
  attachWinnerHandlers(state.leagueMatches);
}

function buildKnockoutRound(playerIds) {
  state.knockoutRound += 1;
  const players = playerIds.slice();
  state.bracketStage = "winners";
  state.knockoutByes = [];
  if (players.length % 2 === 1) state.knockoutByes.push(players.splice(Math.floor(players.length / 2), 1)[0]);
  state.knockoutMatches = [];
  while (players.length > 1) {
    const first = players.shift();
    const last = players.pop();
    state.knockoutMatches.push({
      id: `knockout-${state.knockoutRound}-${state.knockoutMatches.length + 1}`,
      playerIds: [first, last],
      winnerId: null
    });
  }
}

function buildLosersRound(playerIds) {
  const players = playerIds.slice();
  state.bracketStage = "losers";
  state.knockoutByes = [];
  if (players.length % 2 === 1) state.knockoutByes.push(players.splice(Math.floor(players.length / 2), 1)[0]);
  state.knockoutMatches = [];
  while (players.length > 1) {
    const first = players.shift();
    const last = players.pop();
    state.knockoutMatches.push({
      id: `losers-${state.knockoutRound}-${state.knockoutHistory.length + state.knockoutMatches.length + 1}`,
      playerIds: [first, last],
      winnerId: null
    });
  }
}

function beginKnockoutPhase() {
  setPhase("knockout");
  const qualifiers = [];
  state.groups.forEach((_, groupIndex) => {
    qualifiers.push(...getGroupStandings(groupIndex).slice(0, 2).map((player) => player.id));
  });
  if (qualifiers.length <= 1) {
    state.championId = qualifiers[0] || null;
    setPhase("complete");
    saveState();
    render();
    return;
  }
  state.knockoutHistory = [];
  state.lowerChampionId = null;
  state.upperChampionId = null;
  buildKnockoutRound(qualifiers);
  saveState();
  render();
}

function startGrandFinal() {
  state.bracketStage = "grand-final";
  state.knockoutByes = [];
  state.knockoutMatches = [{
    id: `grand-final-${state.knockoutHistory.length + 1}`,
    playerIds: [state.upperChampionId, state.lowerChampionId],
    winnerId: null
  }];
}

function advanceKnockoutRound() {
  if (state.knockoutMatches.some((match) => !match.winnerId)) return;
  const completedMatches = state.knockoutMatches;
  state.knockoutHistory.push(...completedMatches.map((match) => ({
    ...match,
    bracketStage: state.bracketStage,
    round: state.knockoutRound,
    archived: true
  })));
  const advancing = completedMatches.map((match) => match.winnerId).concat(state.knockoutByes);

  if (state.bracketStage === "winners") {
    const eliminated = completedMatches.map((match) => match.playerIds.find((id) => id !== match.winnerId));
    if (advancing.length === 1) state.upperChampionId = advancing[0];
    state.advancingUpperIds = advancing;
    const lowerEntrants = [...(state.lowerChampionId ? [state.lowerChampionId] : []), ...eliminated];
    buildLosersRound(lowerEntrants);
  } else if (state.bracketStage === "losers") {
    if (advancing.length === 1) {
      state.lowerChampionId = advancing[0];
      if (state.upperChampionId) startGrandFinal();
      else buildKnockoutRound(state.advancingUpperIds);
    } else {
      buildLosersRound(advancing);
    }
  } else if (state.bracketStage === "grand-final") {
    if (completedMatches[0].winnerId === state.upperChampionId) {
      state.championId = state.upperChampionId;
      state.knockoutMatches = [];
      setPhase("complete");
    } else {
      state.bracketStage = "reset-final";
      state.knockoutByes = [];
      state.knockoutMatches = [{
        id: `reset-final-${state.knockoutHistory.length + 1}`,
        playerIds: [state.upperChampionId, state.lowerChampionId],
        winnerId: null
      }];
    }
  } else if (state.bracketStage === "reset-final") {
    state.championId = completedMatches[0].winnerId;
    state.knockoutMatches = [];
    setPhase("complete");
  }
  saveState();
  render();
}

function renderKnockout() {
  const byes = state.knockoutByes.map((id) => playerById(id)?.name).filter(Boolean);
  const allMatchesComplete = state.knockoutMatches.every((match) => match.winnerId);
  const stageLabels = {
    winners: "WINNAARSBRACKET",
    losers: "LOSERS BRACKET",
    "grand-final": "GROTE FINALE",
    "reset-final": "HERKANSINGSFINALE"
  };
  const instructions = {
    winners: "Winnaars gaan door. Verliezers krijgen een tweede kans in de losers bracket.",
    losers: "De winnaar blijft in de losers bracket; de verliezer is uitgeschakeld.",
    "grand-final": "De kampioen van de winnaars speelt tegen de kampioen van de losers bracket.",
    "reset-final": "De losers-bracketkampioen won de finale. Dit duel bepaalt de kampioen."
  };
  elements.arenaContent.innerHTML = `
    <div class="start-row">
      <p><strong>${stageLabels[state.bracketStage]}</strong><br>${instructions[state.bracketStage]}</p>
      <button class="button button-gold" id="advance-bracket" type="button" ${allMatchesComplete ? "" : "disabled"}>${state.bracketStage === "grand-final" || state.bracketStage === "reset-final" ? "BEVESTIG UITSLAG" : "VOLGENDE RONDE"} <span>→</span></button>
    </div>
    <div class="bracket-label">${stageLabels[state.bracketStage]}${state.bracketStage === "winners" || state.bracketStage === "losers" ? ` · RONDE ${state.knockoutRound}` : ""}</div>
    <div class="match-list">${state.knockoutMatches.map((match, index) => getMatchCard(match, `DUEL ${index + 1}`)).join("")}</div>
    ${byes.length ? `<p class="qualifier-note">⚡ ${byes.map(escapeHtml).join(", ")} ${byes.length === 1 ? "gaat" : "gaan"} door met een bye.</p>` : ""}
    ${state.knockoutHistory.length ? `<div class="bracket-label">GESPEELDE WEDSTRIJDEN</div><div class="match-list compact">${state.knockoutHistory.map((match) => getMatchCard(match, `${stageLabels[match.bracketStage]} · R${match.round}`)).join("")}</div>` : ""}
    <p class="qualifier-note">Je kunt de winnaar wijzigen zolang je de volgende ronde nog niet hebt bevestigd.</p>
  `;
  elements.arenaContent.querySelector("#advance-bracket").addEventListener("click", advanceKnockoutRound);
  attachWinnerHandlers(state.knockoutMatches);
}

function renderComplete() {
  const champion = playerById(state.championId);
  elements.arenaContent.innerHTML = `
    ${champion ? `<div class="champion-banner"><span class="champion-crown" aria-hidden="true">♛</span><div><small>DE KAMPIOEN VAN DE ARENA</small><strong>${escapeHtml(champion.name)}</strong></div></div>` : ""}
    <div class="match-section-title"><h3>LAATSTE WEDSTRIJDEN</h3><span>Toernooi afgerond</span></div>
    <div class="match-list">${[...state.knockoutHistory, ...state.knockoutMatches].map((match, index) => getMatchCard(match, match.bracketStage ? `${match.bracketStage.toUpperCase()} · R${match.round}` : `DUEL ${index + 1}`)).join("")}</div>
    <p class="qualifier-note">Gefeliciteerd aan alle spelers. Start een nieuw toernooi om opnieuw te spelen.</p>
  `;
}

function setArenaStatus() {
  const statuses = {
    registration: ["WACHT OP SPELERS", false],
    groups: ["GROEPEN KLAAR", false],
    league: ["TOERNOOI LIVE", true],
    knockout: ["KNOCK-OUT LIVE", true],
    complete: ["TOERNOOI AFGEROND", false]
  };
  const [label, live] = statuses[state.phase];
  elements.arenaStatus.innerHTML = `<span class="status-dot"></span> ${label}`;
  elements.arenaStatus.classList.toggle("is-live", live);
}

function renderArena() {
  setArenaStatus();
  if (state.phase === "registration") {
    elements.arenaContent.innerHTML = `
      <div class="empty-arena">
        <div class="empty-crown" aria-hidden="true">♛</div>
        <h3>DE ARENA WACHT</h3>
        <p>Meld minstens twee spelers aan en maak daarna de groepen om het toernooi te starten.</p>
        <div class="empty-towers" aria-hidden="true"><span>♜</span><span class="empty-swords">⚔</span><span>♜</span></div>
      </div>
    `;
  } else if (state.phase === "groups") renderGroups();
  else if (state.phase === "league") renderLeague();
  else if (state.phase === "knockout") renderKnockout();
  else renderComplete();
}

function render() {
  setPhase(state.phase);
  renderRoster();
  elements.groupSize.value = String(state.groupSize);
  elements.groupSize.disabled = state.phase !== "registration";
  elements.createGroups.disabled = state.phase !== "registration" || state.players.length < 2;
  elements.createGroups.innerHTML = state.phase === "registration" ? "CREËER GROEPEN <span>→</span>" : "GROEPEN GEMAAKT ✓";
  elements.playerForm.querySelectorAll("input, button").forEach((control) => {
    control.disabled = state.phase !== "registration";
  });
  renderArena();
  renderScoreboard();
}

function distributeGroups(players, maxGroupSize) {
  const sortedPlayers = players.slice().sort((a, b) => b.trophies - a.trophies || a.name.localeCompare(b.name, "nl"));
  const groupCount = Math.ceil(sortedPlayers.length / maxGroupSize);
  const groups = Array.from({ length: groupCount }, () => []);
  sortedPlayers.forEach((player, index) => {
    const round = Math.floor(index / groupCount);
    const position = index % groupCount;
    const groupIndex = round % 2 === 0 ? position : groupCount - 1 - position;
    groups[groupIndex].push(player);
  });
  return groups;
}

function createLeagueSchedule() {
  state.leagueMatches = [];
  state.groups.forEach((group, groupIndex) => {
    for (let first = 0; first < group.length; first += 1) {
      for (let second = first + 1; second < group.length; second += 1) {
        state.leagueMatches.push({
          id: `group-${groupIndex}-${first}-${second}`,
          groupIndex,
          playerIds: [group[first].id, group[second].id],
          winnerId: null
        });
      }
    }
  });
}

function startTournament() {
  createLeagueSchedule();
  if (!state.leagueMatches.length) {
    elements.formMessage.textContent = "Er zijn niet genoeg spelers om wedstrijden te plannen.";
    return;
  }
  setPhase("league");
  saveState();
  render();
}

elements.playerForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const name = elements.nameInput.value.trim();
  const trophies = Number(elements.trophiesInput.value);
  if (!name || !Number.isInteger(trophies) || trophies < 0 || trophies > 100000) {
    elements.formMessage.textContent = "Vul een voornaam en een geldig aantal trophies in.";
    return;
  }
  if (state.players.some((player) => player.name.toLocaleLowerCase("nl") === name.toLocaleLowerCase("nl"))) {
    elements.formMessage.textContent = "Deze voornaam staat al op de deelnemerslijst.";
    return;
  }
  state.players.push({ id: crypto.randomUUID(), name, trophies });
  elements.formMessage.textContent = "";
  elements.playerForm.reset();
  elements.nameInput.focus();
  saveState();
  render();
});

elements.groupSize.addEventListener("change", () => {
  state.groupSize = Number(elements.groupSize.value);
  saveState();
});

elements.createGroups.addEventListener("click", () => {
  if (state.players.length < 2 || state.phase !== "registration") return;
  state.groups = distributeGroups(state.players, state.groupSize);
  setPhase("groups");
  saveState();
  render();
});

elements.resetButton.addEventListener("click", () => elements.resetDialog.showModal());
elements.resetDialog.addEventListener("close", () => {
  if (elements.resetDialog.returnValue !== "reset") return;
  state = initialState();
  saveState();
  render();
});

render();
