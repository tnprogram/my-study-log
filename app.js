const STORAGE_KEY = "study-log.entries.v1";

const understandingLevels = {
  1: {
    label: "これから",
    score: 1,
  },
  2: {
    label: "少し",
    score: 2,
  },
  3: {
    label: "半分くらい",
    score: 3,
  },
  4: {
    label: "よく理解",
    score: 4,
  },
  5: {
    label: "ばっちり",
    score: 5,
  },
};

const form = document.querySelector("#study-form");
const dateInput = document.querySelector("#entry-date");
const subjectInput = document.querySelector("#entry-subject");
const minutesInput = document.querySelector("#entry-minutes");
const noteInput = document.querySelector("#entry-note");
const clearButton = document.querySelector("#clear-button");
const entryList = document.querySelector("#entry-list");
const emptyState = document.querySelector("#empty-state");
const saveState = document.querySelector("#save-state");
const charCount = document.querySelector("#char-count");
const editingLabel = document.querySelector("#editing-label");
const entryCount = document.querySelector("#entry-count");
const summaryRow = document.querySelector("#summary-row");
const searchInput = document.querySelector("#search-input");
const levelFilter = document.querySelector("#level-filter");
const rhythmChart = document.querySelector("#rhythm-chart");
const biorhythmMessage = document.querySelector("#biorhythm-message");
const biorhythmDetail = document.querySelector("#biorhythm-detail");

let entries = loadEntries();
let editingEntryId = null;

function loadEntries() {
  const rawEntries = localStorage.getItem(STORAGE_KEY);

  if (!rawEntries) {
    return [];
  }

  try {
    const parsedEntries = JSON.parse(rawEntries);
    return Array.isArray(parsedEntries) ? parsedEntries : [];
  } catch {
    return [];
  }
}

function saveEntries() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
}

function getTodayIso() {
  const now = new Date();
  const timezoneOffset = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - timezoneOffset).toISOString().slice(0, 10);
}

function parseIsoDate(dateText) {
  return new Date(`${dateText}T00:00:00`);
}

function createId() {
  if (globalThis.crypto && typeof globalThis.crypto.randomUUID === "function") {
    return globalThis.crypto.randomUUID();
  }

  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function sortEntries() {
  entries.sort((a, b) => b.date.localeCompare(a.date));
}

function getSelectedUnderstanding() {
  return form.elements.understanding.value;
}

function setSelectedUnderstanding(level) {
  const levelInput = form.querySelector(`input[name="understanding"][value="${level}"]`);

  if (levelInput) {
    levelInput.checked = true;
  }
}

function clearSelectedUnderstanding() {
  form.querySelectorAll('input[name="understanding"]').forEach((input) => {
    input.checked = false;
  });
}

function formatDate(dateText) {
  const date = parseIsoDate(dateText);
  return new Intl.DateTimeFormat("ja-JP", {
    month: "long",
    day: "numeric",
    weekday: "short",
  }).format(date);
}

function formatShortDate(dateText) {
  const date = parseIsoDate(dateText);
  return new Intl.DateTimeFormat("ja-JP", {
    month: "numeric",
    day: "numeric",
  }).format(date);
}

function escapeHtml(text) {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function getFilteredEntries() {
  const query = searchInput.value.trim().toLowerCase();
  const selectedLevel = levelFilter.value;

  return entries.filter((entry) => {
    const level = understandingLevels[entry.understanding];
    const matchesLevel = selectedLevel === "all" || String(entry.understanding) === selectedLevel;
    const searchableText = `${entry.date} ${entry.subject} ${entry.note} ${level?.label ?? ""}`.toLowerCase();
    const matchesQuery = !query || searchableText.includes(query);

    return matchesLevel && matchesQuery;
  });
}

function renderEntries() {
  const filteredEntries = getFilteredEntries();

  entryList.innerHTML = filteredEntries
    .map((entry) => {
      const level = understandingLevels[entry.understanding] ?? understandingLevels[3];

      return `
        <li class="entry-card">
          <div class="entry-topline">
            <span class="entry-date">${formatDate(entry.date)}</span>
            <span class="level-badge">理解度 ${entry.understanding}/5・${level.label}</span>
          </div>
          <div class="entry-meta">${escapeHtml(entry.subject)}・${entry.minutes}分</div>
          <p class="entry-note">${escapeHtml(entry.note)}</p>
          <div class="entry-actions">
            <button type="button" data-action="edit" data-id="${entry.id}">編集</button>
            <button class="danger-button" type="button" data-action="delete" data-id="${entry.id}">削除</button>
          </div>
        </li>
      `;
    })
    .join("");

  if (entries.length > 0 && filteredEntries.length === 0) {
    emptyState.innerHTML = `
      <strong>条件に合う記録がありません</strong>
      <span>検索ワードや理解度の絞り込みを変えてみてください。</span>
    `;
  } else {
    emptyState.innerHTML = `
      <strong>学習記録はまだありません</strong>
      <span>学んだことを記録すると、ここに積み重なっていきます。</span>
    `;
  }

  emptyState.hidden = filteredEntries.length > 0;
  entryList.hidden = filteredEntries.length === 0;
}

function renderSummary() {
  entryCount.textContent = entries.length;

  summaryRow.innerHTML = Object.entries(understandingLevels)
    .map(([levelKey, level]) => {
      const count = entries.filter((entry) => String(entry.understanding) === levelKey).length;
      return `<span class="summary-chip">${levelKey}・${level.label} ${count}件</span>`;
    })
    .join("");
}

function renderBiorhythm() {
  if (entries.length === 0) {
    rhythmChart.innerHTML = "";
    biorhythmMessage.textContent = "学習を記録すると表示されます";
    biorhythmDetail.textContent = "最近7件の理解度をふり返ります。点数は自分の目安です。";
    return;
  }

  const recentEntries = [...entries]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 7)
    .reverse();
  const totalScore = recentEntries.reduce((sum, entry) => {
    return sum + (understandingLevels[entry.understanding]?.score ?? understandingLevels[3].score);
  }, 0);
  const average = totalScore / recentEntries.length;
  const firstScore =
    understandingLevels[recentEntries[0].understanding]?.score ?? understandingLevels[3].score;
  const lastEntry = recentEntries[recentEntries.length - 1];
  const lastScore = understandingLevels[lastEntry.understanding]?.score ?? understandingLevels[3].score;
  const trend = lastScore - firstScore;

  rhythmChart.innerHTML = createBiorhythmSvg(recentEntries);

  biorhythmMessage.textContent = getProgressMessage(trend, average, recentEntries.length);
  biorhythmDetail.textContent = `最近${recentEntries.length}件の平均: ${average.toFixed(1)} / 5`;
}

function createBiorhythmSvg(recentEntries) {
  const width = 360;
  const height = 170;
  const padding = {
    top: 22,
    right: 18,
    bottom: 34,
    left: 28,
  };
  const chartWidth = width - padding.left - padding.right;
  const chartHeight = height - padding.top - padding.bottom;
  const points = recentEntries.map((entry, index) => {
    const level = understandingLevels[entry.understanding] ?? understandingLevels[3];
    const x =
      recentEntries.length === 1
        ? padding.left + chartWidth / 2
        : padding.left + (chartWidth / (recentEntries.length - 1)) * index;
    const y = padding.top + ((5 - level.score) / 4) * chartHeight;

    return {
      x,
      y,
      entry,
      level,
    };
  });
  const lastPoint = points[points.length - 1];
  const lineShape =
    points.length === 1
      ? buildSinglePointWave(points[0], chartWidth)
      : {
          path: buildSmoothPath(points),
          startX: points[0].x,
          endX: lastPoint.x,
        };
  const areaPath = `${lineShape.path} L ${lineShape.endX} ${height - padding.bottom} L ${
    lineShape.startX
  } ${height - padding.bottom} Z`;

  return `
    <svg
      class="rhythm-svg"
      viewBox="0 0 ${width} ${height}"
      role="img"
      aria-label="最近${recentEntries.length}件の理解度の推移"
    >
      <defs>
        <linearGradient id="rhythm-line-gradient" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="#2b8a78" />
          <stop offset="100%" stop-color="#78b7a5" />
        </linearGradient>
        <linearGradient id="rhythm-area-gradient" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#78b7a5" stop-opacity="0.24" />
          <stop offset="100%" stop-color="#2b8a78" stop-opacity="0.03" />
        </linearGradient>
      </defs>
      <g class="rhythm-grid" aria-hidden="true">
        <line x1="${padding.left}" y1="${padding.top}" x2="${width - padding.right}" y2="${padding.top}" />
        <line x1="${padding.left}" y1="${padding.top + chartHeight / 2}" x2="${
          width - padding.right
        }" y2="${padding.top + chartHeight / 2}" />
        <line x1="${padding.left}" y1="${height - padding.bottom}" x2="${width - padding.right}" y2="${
          height - padding.bottom
        }" />
      </g>
      <path class="rhythm-area" d="${areaPath}" aria-hidden="true"></path>
      <path class="rhythm-wave" d="${lineShape.path}" aria-hidden="true"></path>
      ${points
        .map((point) => {
          return `
            <g class="rhythm-point">
              <circle cx="${point.x}" cy="${point.y}" r="4.6"></circle>
              <text class="rhythm-score" x="${point.x}" y="${point.y - 10}" text-anchor="middle">${point.level.score}</text>
              <text class="rhythm-axis-label" x="${point.x}" y="${height - 10}" text-anchor="middle">${formatShortDate(
                point.entry.date,
              )}</text>
            </g>
          `;
        })
        .join("")}
    </svg>
  `;
}

function buildSmoothPath(points) {
  return points.reduce((path, point, index) => {
    if (index === 0) {
      return `M ${point.x} ${point.y}`;
    }

    const previousPoint = points[index - 1];
    const controlX = (previousPoint.x + point.x) / 2;
    return `${path} C ${controlX} ${previousPoint.y}, ${controlX} ${point.y}, ${point.x} ${point.y}`;
  }, "");
}

function buildSinglePointWave(point, chartWidth) {
  const waveWidth = chartWidth * 0.56;
  const startX = point.x - waveWidth / 2;
  const endX = point.x + waveWidth / 2;
  const lift = 24;

  return {
    path: `M ${startX} ${point.y} C ${startX + waveWidth * 0.25} ${point.y - lift}, ${
      startX + waveWidth * 0.75
    } ${point.y + lift}, ${endX} ${point.y}`,
    startX,
    endX,
  };
}

function getProgressMessage(trend, average, entryLength) {
  if (entryLength === 1) {
    return "最初の学びを記録しました";
  }

  if (trend >= 2) {
    return "理解が深まっています";
  }

  if (trend >= 0.5) {
    return "前回より手応えあり";
  }

  if (trend <= -2) {
    return "復習ポイントが見つかりました";
  }

  if (trend <= -0.5) {
    return "もう一度ふり返ってみよう";
  }

  if (average >= 4) {
    return "理解度を保てています";
  }

  if (average <= 2.2) {
    return "少しずつ復習してみよう";
  }

  return "学びを積み重ねています";
}

function render() {
  sortEntries();
  renderSummary();
  renderBiorhythm();
  renderEntries();
}

function resetForm() {
  form.reset();
  dateInput.value = getTodayIso();
  clearSelectedUnderstanding();
  editingEntryId = null;
  subjectInput.value = "";
  minutesInput.value = "";
  noteInput.value = "";
  editingLabel.textContent = "今日の学習を記録しています";
  updateCharCount();
  updateSaveState("未保存");
}

function updateCharCount() {
  charCount.textContent = noteInput.value.length;
}

function updateSaveState(text) {
  saveState.textContent = text;
}

function loadEntryIntoForm(entry) {
  dateInput.value = entry.date;
  subjectInput.value = entry.subject;
  minutesInput.value = entry.minutes;
  setSelectedUnderstanding(entry.understanding);
  noteInput.value = entry.note;
  editingEntryId = entry.id;
  editingLabel.textContent = `${formatDate(entry.date)}・${entry.subject}を編集中`;
  updateCharCount();
  updateSaveState("編集中");
}

form.addEventListener("submit", (event) => {
  event.preventDefault();

  const date = dateInput.value;
  const subject = subjectInput.value.trim();
  const minutes = Number(minutesInput.value);
  const understanding = getSelectedUnderstanding();
  const note = noteInput.value.trim();

  if (!date || !subject || !minutesInput.value || minutes < 1 || minutes > 1440 || !understanding || !note) {
    updateSaveState("入力を確認");
    return;
  }

  const existingIndex = entries.findIndex(
    (entry) =>
      entry.id === editingEntryId ||
      (entry.date === date && entry.subject.toLowerCase() === subject.toLowerCase()),
  );
  const now = new Date().toISOString();
  const existingEntry = existingIndex >= 0 ? entries[existingIndex] : null;
  const nextEntry = {
    id: existingEntry?.id ?? createId(),
    date,
    subject,
    minutes,
    understanding: Number(understanding),
    note,
    createdAt: existingEntry?.createdAt ?? now,
    updatedAt: now,
  };

  if (existingIndex >= 0) {
    entries[existingIndex] = nextEntry;
  } else {
    entries.push(nextEntry);
  }

  saveEntries();
  render();
  loadEntryIntoForm(nextEntry);
  updateSaveState("保存済み");
});

dateInput.addEventListener("change", () => {
  if (!dateInput.value) {
    return;
  }

  const existingEntry = entries.find(
    (entry) =>
      entry.date === dateInput.value &&
      entry.subject.toLowerCase() === subjectInput.value.trim().toLowerCase(),
  );

  if (existingEntry) {
    loadEntryIntoForm(existingEntry);
    return;
  }

  editingEntryId = null;
  clearSelectedUnderstanding();
  minutesInput.value = "";
  noteInput.value = "";
  editingLabel.textContent = "新しい学習記録を書いています";
  updateCharCount();
  updateSaveState("未保存");
});

subjectInput.addEventListener("change", () => {
  if (!dateInput.value || !subjectInput.value.trim()) {
    editingEntryId = null;
    return;
  }

  const existingEntry = entries.find(
    (entry) =>
      entry.date === dateInput.value &&
      entry.subject.toLowerCase() === subjectInput.value.trim().toLowerCase(),
  );

  if (existingEntry) {
    loadEntryIntoForm(existingEntry);
    return;
  }

  editingEntryId = null;
  editingLabel.textContent = "新しい学習記録を書いています";
  updateSaveState("編集中");
});

noteInput.addEventListener("input", () => {
  updateCharCount();
  updateSaveState("編集中");
});

form.querySelector("#level-grid").addEventListener("change", () => {
  updateSaveState("編集中");
});

clearButton.addEventListener("click", () => {
  resetForm();
});

entryList.addEventListener("click", (event) => {
  const button = event.target.closest("button");

  if (!button) {
    return;
  }

  const entryId = button.dataset.id;
  const entry = entries.find((item) => item.id === entryId);

  if (!entry) {
    return;
  }

  if (button.dataset.action === "edit") {
    loadEntryIntoForm(entry);
    document.querySelector(".editor-panel").scrollIntoView({ behavior: "smooth", block: "start" });
    return;
  }

  if (button.dataset.action === "delete") {
    const shouldDelete = confirm(`${formatDate(entry.date)}の「${entry.subject}」の学習記録を削除しますか？`);

    if (!shouldDelete) {
      return;
    }

    entries = entries.filter((item) => item.id !== entry.id);
    saveEntries();
    render();
    resetForm();
  }
});

searchInput.addEventListener("input", renderEntries);
levelFilter.addEventListener("change", renderEntries);

dateInput.value = getTodayIso();
updateCharCount();
render();
