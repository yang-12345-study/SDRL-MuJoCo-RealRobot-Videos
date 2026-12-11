(() => {
  const $ = (selector) => document.querySelector(selector);
  const videoGrid = $("#video-grid");
  const videoFilter = $("#video-filter");
  const canvas = $("#trajectory-canvas");
  const emptyPlot = $("#plot-empty");
  const fileInput = $("#trajectory-file");
  const fileStatus = $("#file-status");
  const pointCount = $("#point-count");
  const plotTitle = $("#plot-title");
  const progressControl = $("#trajectory-progress");
  const playControl = $("#play-trajectory");
  const ctx = canvas.getContext("2d");
  const state = { videos: [], sample: null, domain: "3d", method: "SDRL-NN", progress: 1, playing: false, timer: null };

  const methodLabels = ["SDRL-NN", "SDRL-Rule"];
  const colors = { evader: "#59dbc5", pursuer: "#6bb7ff", goal: "#ffab70", grid: "#263a50", text: "#8294aa" };

  function localVideoPath(record, collection) {
    const name = record.file.split("/").pop();
    if (collection === "gym") {
      return `assets/videos/gym/${record.domain}/${name}`;
    }
    if (record.setting === "MuJoCo 2D car") return `assets/videos/mujoco/${name}`;
    return `assets/videos/robot/${name}`;
  }

  function localPosterPath(record) {
    return `assets/previews/${record.preview.split("/").pop()}`;
  }

  function outcomeLabel(outcome) {
    return ({ goal: "Goal reached", success: "Success", caught: "Intercepted", oob: "Out of bounds", failure: "Failure", failure_type_unavailable: "Failure (type not recorded)" })[outcome] || outcome || "Recorded outcome";
  }

  function renderVideos() {
    const filter = videoFilter.value;
    const records = state.videos.filter((item) => filter === "all" || item.collection === filter);
    videoGrid.querySelectorAll("video").forEach(video => video.pause());
    videoGrid.innerHTML = "";
    records.forEach((item) => {
      const card = document.createElement("article");
      card.className = item.collection === "robot" ? "video-card robot-card" : "video-card";
      const poster = document.createElement("button");
      poster.className = "poster-button";
      poster.type = "button";
      const name = item.method || item.display_label;
      poster.setAttribute("aria-label", `Play ${name}`);
      poster.innerHTML = `<img loading="lazy" src="${localPosterPath(item)}" alt="${name} preview"><span class="play">▶</span>`;
      poster.addEventListener("click", () => {
        const video = document.createElement("video");
        video.controls = true;
        video.autoplay = true;
        video.playsInline = true;
        video.src = localVideoPath(item, item.collection);
        poster.replaceWith(video);
      });
      const outcomeClass = ['goal', 'success'].includes(item.outcome) ? "reached" : "failure";
      const speed = item.speed_relative_to_simulation || item.speed_relative_to_recording;
      const baselineContext = item.method_id === "medium_pure"
        ? `Case ${item.case_id} · Gym Aero · Train-set single-policy baseline · 24,002,560 interaction steps`
        : item.method_id === "medium_residual"
          ? `Case ${item.case_id} · Gym Aero · Train-set single-policy baseline · 24,018,944 interaction steps`
          : null;
      const context = item.collection === "gym"
        ? (baselineContext || `Case ${item.case_id} · backend: ${item.actual_backend}`)
        : item.collection === "robot"
          ? `${item.scenario || "1v2"} · recording label: ${item.display_label || item.actual_controller} · seed unverified`
          : `Case ${item.case_id} · matched initial state`;
      card.append(poster);
      card.insertAdjacentHTML("beforeend", `<div class="video-info"><div class="video-meta"><span>${item.domainLabel || item.setting || item.collection}</span><span>${item.scenario || "selected case"}</span></div><div class="method-name">${item.method || item.display_label}</div><div class="video-outcome ${outcomeClass}">${outcomeLabel(item.outcome)}</div></div>`);
      const provenance = document.createElement('p');
      provenance.className = 'video-context';
      provenance.textContent = `${context}. ${speed}× source speed; terminal frames may be held.${item.collection === 'robot' && item.display_label === 'SDRL-Rule' ? ' Provenance does not independently establish a frozen-rule controller trial.' : ''}`;
      card.querySelector('.video-info').append(provenance);
      videoGrid.append(card);
    });
    if (!records.length) videoGrid.innerHTML = '<div class="loading">No videos in this collection.</div>';
  }

  async function loadJson(path) {
    const response = await fetch(path);
    if (!response.ok) throw new Error(`${path}: ${response.status}`);
    return response.json();
  }

  async function loadVideoManifests() {
    try {
      const [gym, mujoco] = await Promise.all([
        loadJson("assets/video_manifest_gym.json"),
        loadJson("assets/video_manifest_mujoco.json"),
      ]);
      const gymItems = gym.videos.map((item) => ({ ...item, collection: "gym", domainLabel: item.domain === "3d" ? "Aircraft · 3D" : "Aircraft · Aero" }));
      const mujocoItems = mujoco.videos.map((item) => ({ ...item, collection: item.setting === "MuJoCo 2D car" ? "mujoco" : "robot", domainLabel: item.setting }));
      state.videos = [...gymItems, ...mujocoItems];
      renderVideos();
    } catch (error) {
      videoGrid.innerHTML = `<div class="loading">Video metadata could not be loaded. Reload the page or view the source repository.</div>`;
      console.error(error);
    }
  }

  function addPlotControls() {
    const tools = document.querySelector(".plot-tools");
    const domain = document.createElement("select");
    domain.id = "trajectory-domain";
    domain.setAttribute('aria-label', 'Trajectory environment');
    domain.innerHTML = '<option value="3d">3D case 330</option><option value="aero">Aero case 330</option>';
    const method = document.createElement("select");
    method.id = "trajectory-method";
    method.setAttribute('aria-label', 'Trajectory controller');
    method.innerHTML = methodLabels.map((name) => `<option>${name}</option>`).join("");
    domain.addEventListener("change", () => loadSample(domain.value));
    method.value = state.method;
    method.addEventListener("change", () => { stopPlayback(); state.method = method.value; state.progress = 1; drawPlot(); });
    tools.prepend(method, domain);
  }

  function normalizeRows(rows) {
    if (!Array.isArray(rows)) throw new Error('Expected an array of trajectory rows.');
    const required = ['evader_x', 'evader_y', 'p1_x', 'p1_y', 'p2_x', 'p2_y'];
    if (rows.some((row) => required.some((key) => row[key] === undefined || String(row[key]).trim() === '' || !Number.isFinite(Number(row[key]))))) {
      throw new Error('Missing or invalid required coordinate columns.');
    }
    return rows.map((row) => ({
      evader: [Number(row.evader_x), Number(row.evader_y), Number(row.evader_z || 0)],
      pursuers: [[Number(row.p1_x), Number(row.p1_y), Number(row.p1_z || 0)], [Number(row.p2_x), Number(row.p2_y), Number(row.p2_z || 0)]],
      goal: row.goal_x !== undefined && row.goal_y !== undefined ? [Number(row.goal_x), Number(row.goal_y), Number(row.goal_z || 0)] : null,
    }));
  }

  function parseTrajectoryObject(value) {
    if (value && value.methods) return value;
    const rows = Array.isArray(value) ? value : value.trajectory || value.frames || [];
    const normalized = normalizeRows(rows);
    if (normalized.length < 2) throw new Error('At least two valid coordinate rows are required.');
    return { schema_version: 1, domain: "uploaded", coordinate_unit: "user-defined", methods: { Uploaded: { rows: normalized } } };
  }

  function sampleRows(methodData) {
    if (methodData.rows) return methodData.rows;
    return methodData.evader.map((point, index) => ({ evader: point, pursuers: methodData.pursuers.map((path) => path[index]), goal: methodData.goal }));
  }

  function pointsForPlot(rows) {
    const all = [];
    rows.forEach((row) => { all.push(row.evader, ...row.pursuers, row.goal); });
    const finite = all.filter((point) => point && point.every(Number.isFinite));
    const xs = finite.map((point) => point[0]);
    const ys = finite.map((point) => point[1]);
    const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
    return { minX, maxX, minY, maxY };
  }

  function drawPlot() {
    if (!state.sample) return;
    const data = state.sample.methods[state.method] || state.sample.methods[Object.keys(state.sample.methods)[0]];
    const rows = sampleRows(data);
    if (!rows.length) return;
    const rect = canvas.getBoundingClientRect();
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.max(1, Math.floor(rect.width * ratio));
    canvas.height = Math.max(1, Math.floor(rect.height * ratio));
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    const width = rect.width, height = rect.height;
    ctx.clearRect(0, 0, width, height);
    const bounds = pointsForPlot(rows);
    const pad = 38, sx = width - 2 * pad, sy = height - 2 * pad;
    const spanX = Math.max(bounds.maxX - bounds.minX, 1), spanY = Math.max(bounds.maxY - bounds.minY, 1);
    const scale = Math.min(sx / spanX, sy / spanY);
    const tx = (x) => pad + (x - bounds.minX) * scale + (sx - spanX * scale) / 2;
    const ty = (y) => height - pad - (y - bounds.minY) * scale - (sy - spanY * scale) / 2;
    ctx.strokeStyle = colors.grid; ctx.lineWidth = 1;
    for (let i = 0; i <= 5; i += 1) { const x = pad + sx * i / 5; const y = pad + sy * i / 5; ctx.beginPath(); ctx.moveTo(x, pad); ctx.lineTo(x, height - pad); ctx.stroke(); ctx.beginPath(); ctx.moveTo(pad, y); ctx.lineTo(width - pad, y); ctx.stroke(); }
    ctx.fillStyle = colors.text; ctx.font = "10px DM Mono, monospace"; ctx.fillText(`${state.sample.coordinate_unit || "units"} · top-down projection`, 12, 18);
    const visible = rows.slice(0, Math.max(2, Math.floor(state.progress * rows.length)));
    function path(points, color, lineWidth) { ctx.beginPath(); points.forEach((point, index) => { if (!point) return; const x = tx(point[0]), y = ty(point[1]); if (!index) ctx.moveTo(x, y); else ctx.lineTo(x, y); }); ctx.strokeStyle = color; ctx.lineWidth = lineWidth; ctx.stroke(); }
    path(visible.map((row) => row.pursuers[0]), colors.pursuer, 1.5); path(visible.map((row) => row.pursuers[1]), colors.pursuer, 1.5); path(visible.map((row) => row.evader), colors.evader, 2.5);
    const first = rows[0], last = visible[visible.length - 1];
    [[first.evader, colors.evader], [last.evader, colors.evader], [last.pursuers[0], colors.pursuer], [last.pursuers[1], colors.pursuer]].forEach(([point, color]) => { if (!point) return; ctx.beginPath(); ctx.arc(tx(point[0]), ty(point[1]), 4, 0, Math.PI * 2); ctx.fillStyle = color; ctx.fill(); });
    const goal = first.goal; if (goal) { ctx.strokeStyle = colors.goal; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(tx(goal[0]), ty(goal[1]), 7, 0, Math.PI * 2); ctx.stroke(); ctx.fillStyle = colors.goal; ctx.fillText("goal", tx(goal[0]) + 10, ty(goal[1]) + 3); }
    ctx.fillStyle=colors.text;ctx.font="9px DM Mono, monospace";ctx.textAlign="center";ctx.fillText("Downrange (m)",width/2,height-7);ctx.save();ctx.translate(12,height/2);ctx.rotate(-Math.PI/2);ctx.fillText("Cross-range (m)",0,0);ctx.restore();ctx.textAlign="start";
    pointCount.textContent = `${visible.length}/${rows.length} frames · ${state.sample.domain || "uploaded"}`;
    progressControl.value = String(Math.round(state.progress * 1000));
    plotTitle.textContent = `${state.sample.domain === "3d" ? "3D kinematic" : state.sample.domain === "aero" ? "Aero dynamic" : "Uploaded"} · ${state.method}`;
    emptyPlot.hidden = true;
  }

  async function loadSample(domain) {
    stopPlayback();
    state.domain = domain;
    try {
      state.sample = await loadJson(`assets/trajectories/${domain}_case330.json`);
      state.method = "SDRL-NN";
      $('#trajectory-method').replaceChildren(...Object.keys(state.sample.methods).map(name=>new Option(name,name)));
      $("#trajectory-method").value = state.method;
      state.progress = 1;
      fileStatus.textContent='Case 330 · saved frame index replay. Use Play or drag the progress bar.';
      drawPlot();
    } catch (error) { fileStatus.textContent = "Sample unavailable; reload the page or import a saved trajectory."; console.error(error); }
  }

  function parseCsv(text) {
    const lines = text.trim().split(/\r?\n/).filter(Boolean);
    const headers = lines.shift().replace(/^\uFEFF/, '').split(",").map((header) => header.trim());
    return lines.map((line) => { const cells = line.split(","); return Object.fromEntries(headers.map((header, index) => [header, cells[index]])); });
  }

  fileInput.addEventListener("change", async () => {
    const file = fileInput.files[0]; if (!file) return;
    try { const text = await file.text(); const parsed = file.name.toLowerCase().endsWith(".json") ? JSON.parse(text) : parseCsv(text); const imported=parseTrajectoryObject(parsed); if(!Object.keys(imported.methods||{}).length) throw new Error('No methods in the trajectory file'); Object.values(imported.methods).forEach(data=>{ if(sampleRows(data).length<2) throw new Error('Two frames required'); }); stopPlayback(); state.sample = imported; state.method = Object.keys(state.sample.methods)[0]; state.progress = 1; $("#trajectory-method").replaceChildren(...Object.keys(state.sample.methods).map(name=>new Option(name,name))); fileStatus.textContent = `${file.name} · processed locally`; drawPlot(); } catch (error) { fileStatus.textContent = `Could not parse ${file.name}. Check the coordinate schema.`; }
  });
  function stopPlayback() { clearInterval(state.timer); state.playing=false; playControl.textContent='▶'; playControl.setAttribute('aria-label','Play trajectory'); }
  playControl.addEventListener("click", () => {
    if (state.playing) { stopPlayback(); return; }
    if (state.progress >= 1) state.progress=0.02;
    state.playing=true; playControl.textContent='Ⅱ'; playControl.setAttribute('aria-label','Pause trajectory');
    state.timer=setInterval(() => { state.progress += 0.012; if (state.progress >= 1) { state.progress=1; stopPlayback(); } drawPlot(); },45);
  });
  progressControl.addEventListener('input', () => { stopPlayback(); state.progress=Number(progressControl.value)/1000; drawPlot(); });
  $("#reset-plot").addEventListener("click", () => { stopPlayback(); state.progress=1; drawPlot(); });
  videoFilter.addEventListener("change", renderVideos);
  window.addEventListener("resize", drawPlot);
  addPlotControls(); loadVideoManifests(); loadSample("3d");
})();
