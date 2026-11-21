(() => {
  'use strict';

  const POINTS_ALGS = [12, 9, 7, 5, 4, 3, 3, 2, 2, 2, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0];
  const state = { matches: [], selected: new Map(), teamNames: new Map(), currentRows: [] };
  const $ = (selector) => document.querySelector(selector);
  const fileInput = $('#stats-file');
  const dropZone = $('#drop-zone');
  const status = $('#import-status');

  const asText = (value, fallback = '') => value == null || value === '' ? fallback : String(value);
  const intValue = (value, fallback = 0) => {
    const n = Number(value);
    return Number.isFinite(n) ? Math.trunc(n) : fallback;
  };

  function showStatus(message, kind = '') {
    status.textContent = message;
    status.dataset.kind = kind;
  }

  function normalizeMatches(input) {
    const matches = Array.isArray(input) ? input : input && Array.isArray(input.matches) ? input.matches : null;
    if (!matches) throw new Error('JSONにmatches配列がありません。試合配列または { "matches": [...] } を指定してください。');
    return matches.map((match, index) => {
      const players = match?.player_results;
      if (!Array.isArray(players)) throw new Error(`${index + 1}件目のplayer_resultsが配列ではありません。`);
      const teamsById = new Map();
      for (const player of players) {
        if (player?.teamNum == null) continue;
        const key = String(player.teamNum);
        if (!teamsById.has(key)) teamsById.set(key, { id: key, name: asText(player.teamName, `Team ${key}`), placement: intValue(player.teamPlacement), kills: 0 });
        const team = teamsById.get(key);
        team.kills += Math.max(0, intValue(player.kills));
        if (player.teamName) team.name = asText(player.teamName);
        if (player.teamPlacement != null) team.placement = intValue(player.teamPlacement);
      }
      const teams = [...teamsById.values()];
      const completed = teams.length > 0 && teams.some((team) => team.placement === 1) && teams.every((team) => team.placement > 0);
      return {
        index,
        mid: asText(match.mid, `試合 ${index + 1}`),
        started: asText(match.match_start, ''),
        map: asText(match.map_name, 'マップ不明'),
        teams,
        completed
      };
    });
  }

  function formatDate(value) {
    if (!value) return '日時不明';
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat('ja-JP', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
  }

  function loadInput(json) {
    const matches = normalizeMatches(json);
    state.matches = matches;
    state.selected.clear();
    state.teamNames.clear();
    for (const match of matches) for (const team of match.teams) {
      if (!state.teamNames.has(team.name)) state.teamNames.set(team.name, team.name);
    }
    renderMatches();
    renderStandings();
    showStatus(`${matches.length}試合を読み込みました。完了済みはチェックして集計に含めてください。`, 'success');
    $('#reset-all').disabled = false;
  }

  function renderMatches() {
    const list = $('#match-list');
    if (!state.matches.length) {
      list.className = 'empty-state';
      list.textContent = 'JSONに試合がありません。';
      return;
    }
    list.className = 'match-list';
    list.replaceChildren();
    for (const match of state.matches) {
      const card = document.createElement('article');
      card.className = `match-card${state.selected.has(match.index) ? ' is-selected' : ''}`;
      const description = document.createElement('div');
      const meta = document.createElement('div'); meta.className = 'match-meta';
      const map = document.createElement('span'); map.className = 'match-map'; map.textContent = match.map;
      const mid = document.createElement('span'); mid.textContent = `ID: ${match.mid}`;
      meta.append(map, mid);
      const title = document.createElement('div'); title.className = 'match-title'; title.textContent = `API試合 ${match.index + 1} · ${formatDate(match.started)}`;
      const sub = document.createElement('div'); sub.className = 'match-meta'; sub.textContent = `${match.teams.length}チーム · ${match.completed ? '完了' : '未完了'}`;
      description.append(meta, title, sub);

      const controls = document.createElement('div'); controls.className = 'match-controls';
      const matchLabel = document.createElement('label'); matchLabel.textContent = '大会試合番号';
      const matchNumber = document.createElement('input'); matchNumber.type = 'number'; matchNumber.min = '1'; matchNumber.step = '1'; matchNumber.value = String(match.index + 1); matchNumber.setAttribute('aria-label', `API試合 ${match.index + 1} の大会試合番号`);
      matchLabel.append(matchNumber);
      const capLabel = document.createElement('label'); capLabel.textContent = 'キル上限';
      const cap = document.createElement('input'); cap.type = 'number'; cap.min = '0'; cap.step = '1'; cap.placeholder = 'なし'; cap.value = state.selected.get(match.index)?.killCap ?? ''; cap.setAttribute('aria-label', `API試合 ${match.index + 1} のキル上限`);
      capLabel.append(cap);
      const check = document.createElement('input'); check.type = 'checkbox'; check.className = 'match-check'; check.checked = state.selected.has(match.index); check.disabled = !match.completed; check.setAttribute('aria-label', `API試合 ${match.index + 1} を集計する`);
      check.addEventListener('change', () => {
        if (check.checked) state.selected.set(match.index, { matchNumber: Math.max(1, intValue(matchNumber.value, 1)), killCap: cap.value === '' ? null : Math.max(0, intValue(cap.value)) });
        else state.selected.delete(match.index);
        card.classList.toggle('is-selected', check.checked); renderStandings();
      });
      const update = () => {
        if (state.selected.has(match.index)) state.selected.set(match.index, { matchNumber: Math.max(1, intValue(matchNumber.value, 1)), killCap: cap.value === '' ? null : Math.max(0, intValue(cap.value)) });
        renderStandings();
      };
      matchNumber.addEventListener('change', update); cap.addEventListener('change', update);
      controls.append(matchLabel, capLabel, check);
      card.append(description, controls); list.append(card);
    }
  }

  function getPointsTable() {
    if ($('#placement-system').value === 'algs') return POINTS_ALGS;
    const values = $('#points-input').value.split(',').map((v) => Number(v.trim()));
    if (values.length !== 20 || values.some((v) => !Number.isFinite(v) || v < 0)) throw new Error('カスタム順位ポイントは、0以上の数値を20個入力してください。');
    return values;
  }

  function buildRows() {
    const points = getPointsTable();
    const rows = new Map();
    const selections = [...state.selected.entries()].sort((a, b) => a[1].matchNumber - b[1].matchNumber);
    const usedNumbers = new Set();
    for (const [, settings] of selections) {
      if (usedNumbers.has(settings.matchNumber)) throw new Error(`大会試合番号 ${settings.matchNumber} が重複しています。`);
      usedNumbers.add(settings.matchNumber);
    }
    for (const [matchIndex, settings] of selections) {
      const match = state.matches[matchIndex];
      for (const team of match.teams) {
        const original = team.name || `Team ${team.id}`;
        const name = state.teamNames.get(original) || original;
        if (!rows.has(original)) rows.set(original, { original, name, matches: 0, placementPoints: 0, kills: 0, total: 0, matchScores: [] });
        const row = rows.get(original);
        const placementPt = points[team.placement - 1] ?? 0;
        const validKills = settings.killCap == null ? team.kills : Math.min(team.kills, settings.killCap);
        row.matches += 1; row.placementPoints += placementPt; row.kills += validKills; row.total += placementPt + validKills;
        row.matchScores.push({ matchNumber: settings.matchNumber, placement: team.placement, kills: validKills, total: placementPt + validKills });
      }
    }
    return [...rows.values()].sort((a, b) => b.total - a.total || b.placementPoints - a.placementPoints || b.kills - a.kills || a.name.localeCompare(b.name, 'ja'));
  }

  function renderStandings() {
    const body = $('#standings-body');
    body.replaceChildren();
    try {
      const rows = buildRows(); state.currentRows = rows;
      if (!rows.length) {
        const tr = document.createElement('tr'); const td = document.createElement('td'); td.colSpan = 6; td.className = 'table-empty'; td.textContent = '読み込まれた試合はありません。'; tr.append(td); body.append(tr);
      } else rows.forEach((row, index) => {
        const tr = document.createElement('tr');
        const rank = document.createElement('td'); rank.className = 'rank-cell'; rank.textContent = String(index + 1).padStart(2, '0');
        const teamCell = document.createElement('td');
        const input = document.createElement('input'); input.className = 'team-name-input'; input.type = 'text'; input.value = row.name; input.setAttribute('aria-label', `${row.original} の表示名`);
        input.addEventListener('change', () => { state.teamNames.set(row.original, input.value.trim() || row.original); renderStandings(); });
        const sub = document.createElement('span'); sub.className = 'team-sub'; sub.textContent = row.original;
        teamCell.append(input, sub);
        tr.append(rank, teamCell);
        for (const value of [row.matches, row.placementPoints, row.kills, row.total]) { const td = document.createElement('td'); td.textContent = String(value); tr.append(td); }
        body.append(tr);
      });
      const selectedCount = state.selected.size;
      $('#result-summary').textContent = selectedCount ? `${selectedCount}試合 · ${rows.length}チームを集計中` : '試合を選択すると集計結果が表示されます。';
      const enabled = rows.length > 0; $('#download-csv').disabled = !enabled; $('#download-png').disabled = !enabled;
    } catch (error) {
      const tr = document.createElement('tr'); const td = document.createElement('td'); td.colSpan = 6; td.className = 'table-empty'; td.textContent = error.message; tr.append(td); body.append(tr);
      $('#result-summary').textContent = '集計設定を確認してください。'; $('#download-csv').disabled = true; $('#download-png').disabled = true;
    }
  }

  function download(filename, blob) {
    const url = URL.createObjectURL(blob); const link = document.createElement('a'); link.href = url; link.download = filename; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function csvCell(value) { return `"${String(value).replaceAll('"', '""')}"`; }
  function exportCsv() {
    const header = ['順位', 'チーム名', '試合数', '順位ポイント', 'Kills', '合計ポイント'];
    const rows = [header, ...state.currentRows.map((r, i) => [i + 1, r.name, r.matches, r.placementPoints, r.kills, r.total])];
    const csv = '\uFEFF' + rows.map((row) => row.map(csvCell).join(',')).join('\r\n');
    download('fbc-standings.csv', new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  }

  function exportPng() {
    const rows = state.currentRows;
    const canvas = document.createElement('canvas'); const width = 1200; const rowHeight = 62; const top = 235; const height = top + Math.max(rows.length, 1) * rowHeight + 54;
    canvas.width = width; canvas.height = height; const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#0a1323'; ctx.fillRect(0, 0, width, height);
    const gradient = ctx.createLinearGradient(0, 0, width, 0); gradient.addColorStop(0, '#10233a'); gradient.addColorStop(1, '#17334a'); ctx.fillStyle = gradient; ctx.fillRect(0, 0, width, 200);
    ctx.fillStyle = '#71e5ed'; ctx.font = '700 20px sans-serif'; ctx.fillText('FOX BATTLE CUP  /  TOURNAMENT STATS', 60, 55);
    ctx.fillStyle = '#ffffff'; ctx.font = '800 42px sans-serif'; ctx.fillText($('#event-name').value.trim() || 'FoxBattleCup', 60, 115);
    ctx.fillStyle = '#b6c8d8'; ctx.font = '18px sans-serif'; ctx.fillText(`${state.selected.size} MATCHES  ·  ${rows.length} TEAMS`, 60, 160);
    const cols = [65, 180, 655, 815, 930, 1040]; const labels = ['#', 'TEAM', 'GAMES', 'PLACE PT', 'KILLS', 'TOTAL'];
    ctx.fillStyle = '#20354b'; ctx.fillRect(45, 205, width - 90, 48); ctx.font = '700 16px sans-serif'; ctx.fillStyle = '#a9bdcf';
    labels.forEach((label, i) => ctx.fillText(label, cols[i], 236));
    rows.forEach((r, i) => {
      const y = top + i * rowHeight; ctx.fillStyle = i % 2 ? '#101e32' : '#13263a'; ctx.fillRect(45, y, width - 90, rowHeight);
      ctx.fillStyle = i === 0 ? '#f4c66f' : '#e8eff6'; ctx.font = i === 0 ? '800 22px sans-serif' : '600 20px sans-serif';
      [String(i + 1).padStart(2, '0'), r.name.slice(0, 30), String(r.matches), String(r.placementPoints), String(r.kills), String(r.total)].forEach((value, j) => ctx.fillText(value, cols[j], y + 39));
    });
    ctx.fillStyle = '#8da3b8'; ctx.font = '13px sans-serif'; ctx.fillText('FoxBattleCup · ALGS placement points + kills', 60, height - 22);
    canvas.toBlob((blob) => { if (blob) download('fbc-standings.png', blob); }, 'image/png');
  }

  async function readFile(file) {
    if (!file) return;
    try { loadInput(JSON.parse(await file.text())); }
    catch (error) { showStatus(`読み込みに失敗しました: ${error.message}`, 'error'); }
  }

  fileInput.addEventListener('change', () => readFile(fileInput.files?.[0]));
  $('#load-paste').addEventListener('click', () => {
    try { loadInput(JSON.parse($('#stats-json').value)); }
    catch (error) { showStatus(`読み込みに失敗しました: ${error.message}`, 'error'); }
  });
  for (const eventName of ['dragenter', 'dragover']) dropZone.addEventListener(eventName, (event) => { event.preventDefault(); dropZone.classList.add('is-over'); });
  for (const eventName of ['dragleave', 'drop']) dropZone.addEventListener(eventName, (event) => { event.preventDefault(); dropZone.classList.remove('is-over'); });
  dropZone.addEventListener('drop', (event) => readFile(event.dataTransfer?.files?.[0]));
  $('#placement-system').addEventListener('change', () => { $('#custom-points').hidden = $('#placement-system').value !== 'custom'; renderStandings(); });
  $('#points-input').addEventListener('change', renderStandings);
  $('#download-csv').addEventListener('click', exportCsv);
  $('#download-png').addEventListener('click', exportPng);
  $('#reset-all').addEventListener('click', () => {
    state.matches = []; state.selected.clear(); state.teamNames.clear(); state.currentRows = [];
    fileInput.value = ''; $('#stats-json').value = ''; $('#match-list').className = 'empty-state'; $('#match-list').textContent = '先にStats JSONを読み込んでください。';
    $('#standings-body').replaceChildren(); const tr = document.createElement('tr'); const td = document.createElement('td'); td.colSpan = 6; td.className = 'table-empty'; td.textContent = '読み込まれた試合はありません。'; tr.append(td); $('#standings-body').append(tr);
    $('#result-summary').textContent = '試合を選択すると集計結果が表示されます。'; $('#download-csv').disabled = true; $('#download-png').disabled = true; $('#reset-all').disabled = true; showStatus('データ未読み込み');
  });
})();
