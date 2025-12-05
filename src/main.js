import {
  runCommandComparison,
  buildCommandReport,
} from "./testing/commandComparison.js";
import {
  runTimingSimulation,
  buildTimingReport,
} from "./testing/timingComparison.js";

// Use relative URL so Vite proxy handles /api/* requests
const BRIDGE_BASE = import.meta.env.VITE_BRIDGE_URL ?? "";

const state = {
  boards: [],
  strategies: [],
  selectedBoard: "",
  selectedStrategy: "",
  loading: false,
  status: "Ready",
  reportText: "",
  latest: null,
  bridgeOnline: false,
};

const app = document.getElementById("app");

// Bridge status banner (hidden when online)
const bridgeBanner = document.createElement("div");
bridgeBanner.id = "bridge-status";
bridgeBanner.className = "bridge-banner hidden";
const bridgeText = document.createElement("span");
bridgeText.id = "bridgeText";
bridgeText.textContent = "Bridge server unavailable";
const restartBtn = document.createElement("button");
restartBtn.id = "restartBridgeBtn";
restartBtn.textContent = "Restart Bridge";
restartBtn.addEventListener("click", requestBridgeRestart);
bridgeBanner.append(bridgeText, restartBtn);

const heading = document.createElement("h1");
heading.textContent = "Arduino Upload Validation";

const description = document.createElement("p");
description.textContent =
  "Pick a board and strategy, then run the protocol harnesses to compare command sequences and timing.";

typeLabel(description, "description");

const controlsCard = createCard();
const controlHeader = document.createElement("h2");
controlHeader.textContent = "Test Parameters";
controlsCard.append(controlHeader);

const form = document.createElement("div");
form.className = "grid";

const boardField = createField("Board (FQBN)");
const boardSelect = document.createElement("select");
boardSelect.addEventListener("change", (event) => {
  state.selectedBoard = event.target.value;
  updateRunButton();
});
boardField.append(boardSelect);
form.append(boardField);

const strategyField = createField("Strategy");
const strategySelect = document.createElement("select");
strategySelect.addEventListener("change", (event) => {
  state.selectedStrategy = event.target.value;
  updateRunButton();
});
strategyField.append(strategySelect);
form.append(strategyField);

const buttonRow = document.createElement("div");
buttonRow.className = "button-row";

const runBoardOnlyButton = document.createElement("button");
runBoardOnlyButton.textContent = "Run Board Protocol Only";
runBoardOnlyButton.addEventListener("click", runBoardProtocolOnly);
runBoardOnlyButton.disabled = true;

const runButton = document.createElement("button");
runButton.textContent = "Run comparison";
runButton.addEventListener("click", runComparisons);
runButton.disabled = true;

const downloadButton = document.createElement("button");
downloadButton.textContent = "Download TXT report";
downloadButton.disabled = true;
downloadButton.addEventListener("click", downloadReport);

buttonRow.append(runBoardOnlyButton, runButton, downloadButton);

controlsCard.append(form, buttonRow);

const statusCard = createCard();
const statusLabel = document.createElement("p");
statusLabel.className = "status";
statusLabel.textContent = state.status;
statusCard.append(statusLabel);

const summaryCard = createCard();
const summaryHeader = document.createElement("h2");
summaryHeader.textContent = "Latest Run";
summaryCard.append(summaryHeader);
const summaryList = document.createElement("ul");
summaryList.className = "summary";
summaryCard.append(summaryList);

const logCard = createCard();
const logHeader = document.createElement("h2");
logHeader.textContent = "Combined Report";
const logPre = document.createElement("pre");
logPre.className = "log";
logPre.textContent = "No runs yet.";
logCard.append(logHeader, logPre);

app.append(
  bridgeBanner,
  heading,
  description,
  controlsCard,
  statusCard,
  summaryCard,
  logCard
);

applyStyles();
loadInitialData();

function typeLabel(element, className) {
  element.classList.add(className);
}

function createCard() {
  const card = document.createElement("section");
  card.className = "card";
  return card;
}

function createField(labelText) {
  const wrapper = document.createElement("label");
  wrapper.className = "field";
  const title = document.createElement("span");
  title.textContent = labelText;
  wrapper.append(title);
  return wrapper;
}

function applyStyles() {
  const style = document.createElement("style");
  style.textContent = `
    .bridge-banner {
      background: #c53030;
      color: #fff;
      padding: 0.75rem 1rem;
      border-radius: 8px;
      margin-bottom: 1rem;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
    }
    .bridge-banner.hidden { display: none; }
    .bridge-banner.busy { background: #805ad5; }
    .bridge-banner button {
      background: rgba(255,255,255,0.2);
      border: 1px solid rgba(255,255,255,0.4);
      color: #fff;
      padding: 0.4rem 0.8rem;
      border-radius: 4px;
      cursor: pointer;
      font-size: 0.85rem;
    }
    .bridge-banner button:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }
    .description { color: #9cdcfe; margin-bottom: 1rem; }
    .card {
      background: #252526;
      border: 1px solid #3c3c3c;
      border-radius: 10px;
      padding: 1.5rem;
      margin-bottom: 1.5rem;
      box-shadow: 0 10px 30px rgba(0,0,0,0.2);
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
      gap: 1rem;
      margin-bottom: 1rem;
    }
    .field {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      font-weight: 600;
      color: #dcdcaa;
    }
    select {
      background: #1b1b1b;
      color: #d4d4d4;
      border: 1px solid #3c3c3c;
      border-radius: 6px;
      padding: 0.6rem;
      font-size: 0.95rem;
    }
    .button-row {
      display: flex;
      gap: 0.75rem;
      flex-wrap: wrap;
    }
    button {
      background: #0e639c;
      border: none;
      color: #fff;
      padding: 0.65rem 1.2rem;
      border-radius: 6px;
      font-size: 0.95rem;
      cursor: pointer;
      transition: background 0.2s ease;
    }
    button:hover:not(:disabled) {
      background: #1177bb;
    }
    button:disabled {
      background: #3c3c3c;
      cursor: not-allowed;
    }
    .status {
      margin: 0;
      font-size: 0.95rem;
      color: #c586c0;
    }
    .summary {
      list-style: none;
      padding: 0;
      margin: 0;
      display: grid;
      gap: 0.5rem;
    }
    .summary li {
      background: #1b1b1b;
      border: 1px solid #2d2d2d;
      border-radius: 6px;
      padding: 0.6rem 0.8rem;
      font-family: "Cascadia Code", "Fira Code", monospace;
      font-size: 0.9rem;
    }
    .summary .pass { color: #4ec9b0; }
    .summary .fail { color: #f44747; }
    .summary .info { color: #c586c0; }
    .summary .detail {
      color: #9cdcfe;
      font-size: 0.75rem;
      margin-top: 0.25rem;
    }
    .log {
      background: #1b1b1b;
      border: 1px solid #2d2d2d;
      border-radius: 6px;
      padding: 1rem;
      min-height: 240px;
      overflow-x: auto;
      font-size: 0.85rem;
      line-height: 1.5;
    }
  `;
  document.head.append(style);
}

function setBridgeStatus({ online, message = "", busy = false }) {
  state.bridgeOnline = online;
  if (online) {
    bridgeBanner.classList.add("hidden");
    bridgeBanner.classList.remove("busy");
    restartBtn.disabled = false;
    return;
  }
  bridgeBanner.classList.remove("hidden");
  if (busy) {
    bridgeBanner.classList.add("busy");
  } else {
    bridgeBanner.classList.remove("busy");
  }
  bridgeText.textContent = message || "Bridge server unavailable";
  restartBtn.disabled = busy;
}

async function requestBridgeRestart() {
  setBridgeStatus({
    online: false,
    busy: true,
    message: "Restarting Arduino Bridge...",
  });
  try {
    const response = await fetch(`${BRIDGE_BASE}/api/restart`, {
      method: "POST",
    });
    if (!response.ok) {
      const payload = await response.json().catch(() => ({}));
      throw new Error(payload.error || `HTTP ${response.status}`);
    }
    setBridgeStatus({
      online: false,
      busy: true,
      message: "Bridge restarting – reloading shortly...",
    });
    setTimeout(() => window.location.reload(), 4000);
  } catch (error) {
    console.error("[Bridge Restart]", error);
    setBridgeStatus({
      online: false,
      message: `Restart failed: ${error.message}`,
    });
  }
}

function updateRunButton() {
  runBoardOnlyButton.disabled = !state.selectedBoard || state.loading;
  runButton.disabled =
    !state.selectedBoard || !state.selectedStrategy || state.loading;
}

function setStatus(message, loading = false) {
  state.status = message;
  state.loading = loading;
  statusLabel.textContent = message;
  updateRunButton();
}

async function loadInitialData() {
  setStatus("Loading boards and strategies...", true);
  try {
    const [boards, strategies] = await Promise.all([
      fetchBoards(),
      fetchStrategies(),
    ]);
    state.boards = boards;
    state.strategies = strategies;
    populateSelect(
      boardSelect,
      boards.map((b) => ({
        value: b.fqbn,
        label: `${b.name} (${b.fqbn})`,
      }))
    );
    populateSelect(
      strategySelect,
      strategies.map((s) => ({
        value: s.name,
        label: s.name,
      }))
    );
    state.selectedBoard = boardSelect.value;
    state.selectedStrategy = strategySelect.value;
    setStatus("Select parameters and run a comparison.");
    setBridgeStatus({ online: true });
  } catch (error) {
    console.error(error);
    setStatus(`Failed to load metadata: ${error.message}`);
    setBridgeStatus({
      online: false,
      message: `Bridge unavailable – ${error.message}`,
    });
  } finally {
    state.loading = false;
    updateRunButton();
  }
}

function populateSelect(select, items) {
  select.innerHTML = "";
  items.forEach((item) => {
    const option = document.createElement("option");
    option.value = item.value;
    option.textContent = item.label;
    select.append(option);
  });
}

async function fetchBoards() {
  const response = await fetch(`${BRIDGE_BASE}/api/boards`);
  if (!response.ok) throw new Error("Bridge /api/boards request failed");
  const data = await response.json();
  const map = new Map();
  for (const board of data.boards ?? []) {
    if (!board.fqbn) continue;
    if (!map.has(board.fqbn)) map.set(board.fqbn, board);
  }
  return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
}

async function fetchStrategies() {
  const response = await fetch(`${BRIDGE_BASE}/api/strategies`);
  if (!response.ok) throw new Error("Bridge /api/strategies request failed");
  const data = await response.json();
  return (data.strategies ?? []).map((entry) => ({
    name: entry.name,
    file: entry.file,
  }));
}

async function runBoardProtocolOnly() {
  if (!state.selectedBoard) return;
  setStatus("Running board protocol capture...", true);
  downloadButton.disabled = true;
  summaryList.innerHTML = "";
  logPre.textContent =
    "Capturing board protocol steps...\n\nThis runs the command harness WITHOUT comparing to a strategy.\nUse the output to create or refine a strategy file.\n\n";

  // Run with board only, no strategy comparison
  const commandResult = await runCommandComparison({
    boardFqbn: state.selectedBoard,
    strategyName: null, // No strategy - just capture board protocol
  });

  const timeStamp = new Date().toISOString();

  // Build a detailed protocol trace for strategy creation
  const protocolSteps = [];
  protocolSteps.push(`# Protocol Capture for ${state.selectedBoard}`);
  protocolSteps.push(
    `# Protocol: ${commandResult.protocolDescription || "Unknown"}`
  );
  protocolSteps.push(`# Generated: ${timeStamp}`);
  protocolSteps.push(
    `# Use this to create/update a strategy in src/strategies/`
  );
  protocolSteps.push("");
  protocolSteps.push("## Captured Command Sequence");
  protocolSteps.push("");

  if (commandResult.actual && commandResult.actual.length > 0) {
    commandResult.actual.forEach((cmd, idx) => {
      protocolSteps.push(`Step ${idx + 1}: ${cmd}`);
    });
  } else if (commandResult.logs && commandResult.logs.length > 0) {
    commandResult.logs.forEach((entry, idx) => {
      protocolSteps.push(`${idx + 1}. [${entry.level}] ${entry.message}`);
    });
  } else {
    protocolSteps.push(
      "No commands captured. Check board selection and try again."
    );
  }

  protocolSteps.push("");
  protocolSteps.push("## Raw Result");
  protocolSteps.push(JSON.stringify(commandResult, null, 2));

  const report = protocolSteps.join("\n");

  state.reportText = report;
  state.latest = {
    commandResult,
    timingResult: null,
    timeStamp,
    boardOnly: true,
  };
  setStatus("Board protocol capture complete.");
  downloadButton.disabled = false;

  renderBoardOnlySummary(commandResult, timeStamp);
  logPre.textContent = report;
}

function renderBoardOnlySummary(commandResult, timeStamp) {
  summaryList.innerHTML = "";

  const capturedCount = commandResult.actual?.length || 0;

  const rows = [
    {
      label: "Protocol",
      value: commandResult.protocolDescription || "Unknown",
      cls: "info",
      detail: `Board: ${state.selectedBoard}`,
    },
    {
      label: "Commands captured",
      value: capturedCount > 0 ? `${capturedCount} commands` : "None",
      cls: capturedCount > 0 ? "pass" : "fail",
      detail: `Runtime ${commandResult.runtimeMs || 0} ms`,
    },
    {
      label: "Board",
      value: state.selectedBoard,
      cls: "info",
      detail: timeStamp,
    },
  ];

  rows.forEach((row) => {
    const li = document.createElement("li");
    const title = document.createElement("div");
    title.textContent = row.label;
    const value = document.createElement("div");
    value.className = row.cls;
    value.textContent = row.value;
    const detail = document.createElement("div");
    detail.className = "detail";
    detail.textContent = row.detail;
    li.append(title, value, detail);
    summaryList.append(li);
  });
}

async function runComparisons() {
  if (!state.selectedBoard || !state.selectedStrategy) return;
  setStatus("Running command comparison...", true);
  downloadButton.disabled = true;
  summaryList.innerHTML = "";
  logPre.textContent = "Running tests...";

  const commandResult = await runCommandComparison({
    boardFqbn: state.selectedBoard,
    strategyName: state.selectedStrategy,
  });
  const commandReport = buildCommandReport(commandResult);

  setStatus("Running timing simulation...", true);
  const timingResult = await runTimingSimulation({
    boardFqbn: state.selectedBoard,
    strategyName: state.selectedStrategy,
  });
  const timingReport = buildTimingReport(timingResult);

  const timeStamp = new Date().toISOString();
  const combinedReport = [
    `Board: ${state.selectedBoard}`,
    `Strategy: ${state.selectedStrategy}`,
    `Generated: ${timeStamp}`,
    "",
    commandReport,
    timingReport,
  ].join("\n");

  state.reportText = combinedReport;
  state.latest = { commandResult, timingResult, timeStamp };
  setStatus("Comparison complete.");
  downloadButton.disabled = false;

  renderSummary();
  logPre.textContent = combinedReport;
}

function renderSummary() {
  summaryList.innerHTML = "";
  if (!state.latest) {
    const li = document.createElement("li");
    li.textContent = "No runs yet.";
    summaryList.append(li);
    return;
  }

  const { commandResult, timingResult, timeStamp } = state.latest;

  // Check testability first - this is the most important status
  const isTestable = commandResult.testable !== false;
  const isCompatible = commandResult.compatible !== false;

  const rows = [];

  // Show testability status prominently if not testable
  if (!isTestable) {
    rows.push({
      label: "⛔ Strategy Testability",
      value:
        commandResult.testabilityStatus === "server-only"
          ? "SERVER-ONLY (not testable)"
          : "NO MOCK PORT",
      cls: "fail",
      detail:
        commandResult.testabilityReason ||
        "This strategy cannot be tested in the browser",
    });
  } else {
    rows.push({
      label: "Board/Strategy Compatibility",
      value: isCompatible ? "COMPATIBLE" : "MISMATCH",
      cls: isCompatible ? "pass" : "fail",
      detail:
        commandResult.compatibilityReason ||
        `${commandResult.protocolDescription || "Unknown protocol"}`,
    });
  }

  // Command comparison - show different info based on testability
  if (!isTestable) {
    rows.push({
      label: "Command comparison",
      value: "SKIPPED",
      cls: "info",
      detail: "No protocol commands to compare",
    });
  } else {
    rows.push({
      label: "Command comparison",
      value:
        commandResult.failCount === 0 && isCompatible
          ? "PASS"
          : `${commandResult.failCount} mismatches`,
      cls: commandResult.failCount === 0 && isCompatible ? "pass" : "fail",
      detail: `Runtime ${commandResult.runtimeMs} ms`,
    });
  }

  // Timing simulation - check its testability too
  const timingTestable = timingResult.testable !== false;
  if (!timingTestable) {
    rows.push({
      label: "Timing simulation",
      value: "SKIPPED",
      cls: "info",
      detail:
        timingResult.testabilityReason || "No timing simulation available",
    });
  } else {
    rows.push({
      label: "Timing simulation",
      value: timingResult.success ? "PASS" : "FAIL",
      cls: timingResult.success ? "pass" : "fail",
      detail: `Runtime ${timingResult.totalRuntime} ms`,
    });
  }

  rows.push({
    label: "Timestamp",
    value: timeStamp,
    cls: "info",
    detail: `${state.selectedBoard} via ${state.selectedStrategy}`,
  });

  rows.forEach((row) => {
    const li = document.createElement("li");
    const title = document.createElement("div");
    title.textContent = row.label;
    const value = document.createElement("div");
    value.className = row.cls === "info" ? "info" : row.cls;
    value.textContent = row.value;
    const detail = document.createElement("div");
    detail.className = "detail";
    detail.textContent = row.detail;
    li.append(title, value, detail);
    summaryList.append(li);
  });
}

function downloadReport() {
  if (!state.reportText) return;
  const timestamp = state.latest?.timeStamp ?? new Date().toISOString();
  const safeBoard = state.selectedBoard.replace(/[^a-z0-9]+/gi, "-");
  const safeStrategy = state.selectedStrategy.replace(/[^a-z0-9]+/gi, "-");
  const fileName = `protocol-report-${safeBoard}-${safeStrategy}-${timestamp}.txt`;
  const blob = new Blob([state.reportText], { type: "text/plain" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
