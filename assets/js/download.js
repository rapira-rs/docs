(function () {
  const root = document.getElementById('download-builds');
  const dataEl = document.getElementById('rapira-releases-data');
  const labelsEl = document.getElementById('rapira-download-labels');
  if (!root || !dataEl || !labelsEl) return;

  const RELEASES_URL = 'https://github.com/rapira-rs/rapira/releases';
  const OS_ORDER = ['linux', 'macos', 'windows'];
  const OS_LABELS = { linux: 'Linux', macos: 'macOS', windows: 'Windows' };
  const ARCH_ORDER = ['x86_64', 'aarch64'];
  const ARCH_LABELS = { x86_64: 'x86-64', aarch64: 'ARM64' };
  const FORMAT_ORDER = ['tar.gz', 'static.tar.gz', 'zip', 'deb', 'rpm'];
  const FORMAT_LABELS = { 'tar.gz': 'tar.gz', 'static.tar.gz': 'static tar.gz', zip: 'zip', deb: '.deb', rpm: '.rpm' };

  let data = { builds: [], nightly: [] };
  let labels = {};
  try {
    data = JSON.parse(dataEl.textContent || '{}');
    labels = JSON.parse(labelsEl.textContent || '{}');
  } catch (_) {}

  const builds = Array.isArray(data.builds) ? data.builds : [];
  const nightly = Array.isArray(data.nightly) ? data.nightly : [];

  if (builds.length === 0) {
    root.innerHTML = '';
    const p = document.createElement('p');
    p.className = 'db-status';
    p.append(document.createTextNode((labels.error || 'Release data unavailable.') + ' '));
    const a = document.createElement('a');
    a.href = RELEASES_URL;
    a.target = '_blank';
    a.rel = 'noopener';
    a.textContent = labels.releases || 'Releases';
    p.appendChild(a);
    root.appendChild(p);
    return;
  }

  const osList = OS_ORDER.filter(function (o) {
    return builds.some(function (b) { return b.os === o; });
  });

  const ua = navigator.userAgent || '';
  const detected = /Windows/i.test(ua) ? 'windows' : /Mac/i.test(ua) ? 'macos' : 'linux';
  const state = {
    os: osList.includes(detected) ? detected : (osList[0] || ''),
    arch: '',
    php: '',
    format: '',
  };

  function resolveState() {
    const archList = ARCH_ORDER.filter(function (a) {
      return builds.some(function (b) { return b.os === state.os && b.arch === a; });
    });
    if (!archList.includes(state.arch)) state.arch = archList[0] || '';

    const phpSet = new Set();
    builds.forEach(function (b) {
      if (b.os === state.os && b.arch === state.arch) phpSet.add(b.php);
    });
    const phpList = Array.from(phpSet).sort(function (a, b) {
      return a.localeCompare(b, undefined, { numeric: true });
    });
    if (!phpList.includes(state.php)) state.php = phpList[phpList.length - 1] || '';

    const formatList = FORMAT_ORDER.filter(function (f) {
      return builds.some(function (b) {
        return b.os === state.os && b.arch === state.arch && b.php === state.php && b.format === f;
      });
    });
    if (!formatList.includes(state.format)) state.format = formatList[0] || '';

    const selected = builds.find(function (b) {
      return b.os === state.os && b.arch === state.arch && b.php === state.php && b.format === state.format;
    });

    const nightlyCandidates = nightly.filter(function (b) {
      return b.os === state.os && b.arch === state.arch && b.php === state.php;
    });
    const nightlyBuild = nightlyCandidates.find(function (b) { return b.format === state.format; }) || nightlyCandidates[0] || null;
    const nightlyPageUrl = state.os === 'windows'
      ? 'https://github.com/rapira-rs/rapira-windows/releases/tag/nightly'
      : 'https://github.com/rapira-rs/rapira/releases/tag/nightly';

    return { archList, phpList, formatList, selected, nightlyBuild, nightlyPageUrl };
  }

  function makeRow(labelText, values, current, formatLabel, onSelect) {
    const row = document.createElement('div');
    row.className = 'db-row';
    const lbl = document.createElement('div');
    lbl.className = 'db-label';
    lbl.textContent = labelText;
    const opts = document.createElement('div');
    opts.className = 'db-options';
    opts.setAttribute('role', 'radiogroup');
    opts.setAttribute('aria-label', labelText);

    values.forEach(function (val) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'db-opt' + (val === current ? ' is-active' : '');
      btn.setAttribute('role', 'radio');
      btn.setAttribute('aria-checked', val === current ? 'true' : 'false');
      btn.textContent = formatLabel(val);
      btn.addEventListener('click', function () {
        onSelect(val);
        render();
      });
      opts.appendChild(btn);
    });

    row.appendChild(lbl);
    row.appendChild(opts);
    return row;
  }

  function extSvg() {
    return '<svg class="ext-icon" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M5 3h6v6M11 3L4 10" stroke-linecap="square"/></svg>';
  }

  function dlSvg() {
    return '<svg class="icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M8 2.5v7.5M5 7.5L8 10.5L11 7.5M3 13h10" stroke-linecap="square"/></svg>';
  }

  function render() {
    const r = resolveState();
    root.innerHTML = '';

    root.appendChild(makeRow(labels.os || 'Operating system', osList, state.os, function (v) { return OS_LABELS[v] || v; }, function (v) { state.os = v; }));
    root.appendChild(makeRow(labels.arch || 'Architecture', r.archList, state.arch, function (v) { return ARCH_LABELS[v] || v; }, function (v) { state.arch = v; }));
    root.appendChild(makeRow(labels.php || 'PHP version', r.phpList, state.php, function (v) { return 'PHP ' + v; }, function (v) { state.php = v; }));

    if (r.formatList.length > 1) {
      root.appendChild(makeRow(labels.format || 'Format', r.formatList, state.format, function (v) { return FORMAT_LABELS[v] || v; }, function (v) { state.format = v; }));
    }

    if (state.os === 'windows') {
      const tpl = document.getElementById('tpl-windows-note');
      if (tpl) root.appendChild(tpl.content.cloneNode(true));
    } else if (state.os !== 'linux') {
      const tpl = document.getElementById('tpl-dev-note');
      if (tpl) root.appendChild(tpl.content.cloneNode(true));
    }

    if (!r.selected) return;

    const actions = document.createElement('div');
    actions.className = 'db-actions';

    const dlBtn = document.createElement('a');
    dlBtn.className = 'db-button';
    dlBtn.href = r.selected.url;
    dlBtn.innerHTML = dlSvg();
    dlBtn.append(document.createTextNode(' ' + (labels.download || 'Download') + ' '));
    const ver = document.createElement('span');
    ver.className = 'db-version';
    ver.textContent = r.selected.version;
    dlBtn.appendChild(ver);
    actions.appendChild(dlBtn);

    if (r.nightlyBuild) {
      const split = document.createElement('div');
      split.className = 'db-split';
      const nDl = document.createElement('a');
      nDl.className = 'db-nightly';
      nDl.href = r.nightlyBuild.url;
      nDl.title = r.nightlyBuild.name;
      nDl.append(document.createTextNode((labels.nightly || 'Nightly') + ' '));
      const nVer = document.createElement('span');
      nVer.className = 'db-version';
      nVer.textContent = String(r.nightlyBuild.version || '').replace(/-nightly\..*$/, '');
      nDl.appendChild(nVer);

      const nPage = document.createElement('a');
      nPage.className = 'db-nightly db-nightly-page';
      nPage.href = r.nightlyPageUrl;
      nPage.target = '_blank';
      nPage.rel = 'noopener';
      nPage.setAttribute('aria-label', labels.nightlyPage || 'Nightly release page');
      nPage.title = labels.nightlyPage || 'Nightly release page';
      nPage.innerHTML = extSvg();

      split.appendChild(nDl);
      split.appendChild(nPage);
      actions.appendChild(split);
    } else {
      const nLink = document.createElement('a');
      nLink.className = 'db-nightly db-split';
      nLink.href = r.nightlyPageUrl;
      nLink.target = '_blank';
      nLink.rel = 'noopener';
      nLink.title = labels.nightlyPage || 'Nightly release page';
      nLink.append(document.createTextNode((labels.nightly || 'Nightly') + ' '));
      nLink.insertAdjacentHTML('beforeend', extSvg());
      actions.appendChild(nLink);
    }

    root.appendChild(actions);

    const meta = document.createElement('div');
    meta.className = 'db-meta';
    const fileLine = document.createElement('div');
    fileLine.className = 'db-file';
    fileLine.textContent = r.selected.name + ' · ' + (r.selected.size / 1048576).toFixed(1) + ' MB';
    meta.appendChild(fileLine);

    if (r.selected.sha256) {
      const shaLine = document.createElement('div');
      shaLine.className = 'db-sha';
      const shaLbl = document.createElement('span');
      shaLbl.textContent = 'SHA-256';
      const shaCode = document.createElement('code');
      shaCode.textContent = r.selected.sha256;
      shaLine.appendChild(shaLbl);
      shaLine.appendChild(shaCode);
      meta.appendChild(shaLine);
    }

    root.appendChild(meta);
  }

  render();
})();
