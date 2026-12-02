(function () {
  /* Language dropdown */
  const langWrap = document.getElementById('lang-menu-wrap');
  const langToggle = document.getElementById('lang-toggle');
  const langPopover = document.getElementById('lang-popover');
  if (langWrap && langToggle && langPopover) {
    const closeLang = function () {
      langPopover.hidden = true;
      langToggle.setAttribute('aria-expanded', 'false');
    };
    langToggle.addEventListener('click', function (e) {
      e.stopPropagation();
      const open = langPopover.hidden;
      langPopover.hidden = !open;
      langToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    document.addEventListener('click', function (e) {
      if (!langPopover.hidden && !langWrap.contains(e.target)) closeLang();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !langPopover.hidden) {
        closeLang();
        langToggle.focus();
      }
    });
  }

  /* Mobile top navigation drawer */
  const mobileNavBtn = document.getElementById('mobile-nav-toggle');
  const mobileNavDrawer = document.getElementById('mobile-nav-drawer');
  if (mobileNavBtn && mobileNavDrawer) {
    mobileNavBtn.addEventListener('click', function () {
      const open = mobileNavDrawer.hidden;
      mobileNavDrawer.hidden = !open;
      mobileNavBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
  }

  /* Mobile docs sidebar drawer */
  const sidebarOpen = document.getElementById('sidebar-open');
  const sidebar = document.getElementById('docs-sidebar');
  const sidebarBackdrop = document.getElementById('sidebar-backdrop');
  if (sidebarOpen && sidebar && sidebarBackdrop) {
    const setSidebar = function (open) {
      sidebar.classList.toggle('is-open', open);
      sidebarBackdrop.hidden = !open;
      sidebarOpen.setAttribute('aria-expanded', open ? 'true' : 'false');
    };
    sidebarOpen.addEventListener('click', function () {
      setSidebar(!sidebar.classList.contains('is-open'));
    });
    sidebarBackdrop.addEventListener('click', function () {
      setSidebar(false);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && sidebar.classList.contains('is-open')) setSidebar(false);
    });
  }

  /* Copy code buttons */
  document.addEventListener('click', function (e) {
    const btn = e.target.closest('[data-copy-code]');
    if (!btn) return;
    const block = btn.closest('.code-block');
    const code = block && block.querySelector('pre code');
    if (!code) return;
    const text = code.innerText;
    const finish = function () {
      const copied = btn.dataset.copied || 'Copied';
      const label = btn.dataset.label || 'Copy';
      btn.textContent = copied;
      btn.classList.add('is-copied');
      clearTimeout(btn._timer);
      btn._timer = setTimeout(function () {
        btn.textContent = label;
        btn.classList.remove('is-copied');
      }, 1500);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(finish, function () {});
    }
  });

  /* Home interop segmented tabs */
  document.querySelectorAll('[data-tabs]').forEach(function (group) {
    const tabs = Array.from(group.querySelectorAll('[data-tab-index]'));
    const panels = Array.from(group.querySelectorAll('[data-tab-panel]'));
    function activate(idx) {
      tabs.forEach(function (t, i) {
        t.setAttribute('aria-selected', i === idx ? 'true' : 'false');
      });
      panels.forEach(function (p, i) {
        p.classList.toggle('is-active', i === idx);
      });
    }
    tabs.forEach(function (t, i) {
      t.addEventListener('click', function () {
        activate(i);
      });
      t.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          const next = (i + 1) % tabs.length;
          activate(next);
          tabs[next].focus();
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          const prev = (i - 1 + tabs.length) % tabs.length;
          activate(prev);
          tabs[prev].focus();
        }
      });
    });
  });

  /* Markdown code-group tabs */
  document.querySelectorAll('[data-code-group]').forEach(function (group) {
    const bar = group.querySelector('.code-group-tabs');
    const panels = Array.from(group.querySelectorAll('.code-group-panel'));
    if (!bar || panels.length === 0) return;

    const buttons = panels.map(function (panel, idx) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'code-group-tab';
      btn.setAttribute('role', 'tab');
      btn.textContent = panel.dataset.tabLabel || 'Tab ' + (idx + 1);
      btn.setAttribute('aria-selected', idx === 0 ? 'true' : 'false');
      panel.hidden = idx !== 0;
      btn.addEventListener('click', function () {
        buttons.forEach(function (b, j) {
          b.setAttribute('aria-selected', j === idx ? 'true' : 'false');
          panels[j].hidden = j !== idx;
        });
      });
      bar.appendChild(btn);
      return btn;
    });
  });

  /* Active TOC heading tracking */
  const tocLinks = Array.from(document.querySelectorAll('.docs-toc nav a[href^="#"]'));
  if (tocLinks.length > 0 && 'IntersectionObserver' in window) {
    const headings = tocLinks
      .map(function (a) {
        const id = decodeURIComponent(a.getAttribute('href').slice(1));
        return { link: a, el: document.getElementById(id) };
      })
      .filter(function (item) {
        return item.el;
      });
    const observer = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          headings.forEach(function (h) {
            h.link.classList.toggle('is-active', h.el === entry.target);
          });
        });
      },
      { rootMargin: '-72px 0px -75% 0px', threshold: 0 }
    );
    headings.forEach(function (h) {
      observer.observe(h.el);
    });
  }

  /* Pagefind lazy-loaded search modal */
  const searchModal = document.getElementById('search-modal');
  const searchOpen = document.getElementById('search-open');
  const searchClose = document.getElementById('search-close');
  const searchInput = document.getElementById('search-input');
  const searchResults = document.getElementById('search-results');

  if (searchModal && searchOpen && searchClose && searchInput && searchResults) {
    let pagefind = null;
    let loading = false;
    let failed = false;
    let selectedIdx = -1;
    let debounceTimer = null;

    async function ensurePagefind() {
      if (pagefind || loading || failed) return pagefind;
      loading = true;
      try {
        pagefind = await import('/pagefind/pagefind.js');
        await pagefind.init();
      } catch (_) {
        failed = true;
      } finally {
        loading = false;
      }
      return pagefind;
    }

    function openSearch() {
      searchModal.hidden = false;
      searchInput.focus();
      searchInput.select();
      ensurePagefind();
    }

    function closeSearch() {
      searchModal.hidden = true;
      searchOpen.focus();
    }

    function renderState(msg) {
      searchResults.innerHTML = '';
      const p = document.createElement('div');
      p.className = 'search-state';
      p.textContent = msg;
      searchResults.appendChild(p);
    }

    async function runQuery(query) {
      const q = query.trim();
      selectedIdx = -1;
      if (!q) {
        searchResults.innerHTML = '';
        return;
      }
      if (!pagefind && !failed) {
        renderState(searchModal.dataset.loading || 'Loading...');
        await ensurePagefind();
      }
      if (!pagefind) {
        renderState(searchModal.dataset.unavailable || 'Search unavailable.');
        return;
      }
      const res = await pagefind.search(q);
      if (searchInput.value.trim() !== q) return;
      const top = await Promise.all(res.results.slice(0, 8).map(function (r) { return r.data(); }));
      searchResults.innerHTML = '';
      if (top.length === 0) {
        renderState(searchModal.dataset.empty || 'No results.');
        return;
      }
      top.forEach(function (item) {
        const a = document.createElement('a');
        a.className = 'search-result';
        a.href = item.url;
        a.setAttribute('role', 'option');
        const title = document.createElement('div');
        title.className = 'search-result-title';
        title.textContent = (item.meta && item.meta.title) || item.url;
        const excerpt = document.createElement('div');
        excerpt.className = 'search-result-excerpt';
        excerpt.innerHTML = item.excerpt || '';
        a.appendChild(title);
        a.appendChild(excerpt);
        searchResults.appendChild(a);
      });
    }

    searchOpen.addEventListener('click', openSearch);
    searchClose.addEventListener('click', closeSearch);
    searchModal.addEventListener('click', function (e) {
      if (e.target === searchModal) closeSearch();
    });

    searchInput.addEventListener('input', function () {
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(function () {
        runQuery(searchInput.value);
      }, 120);
    });

    searchInput.addEventListener('keydown', function (e) {
      const items = Array.from(searchResults.querySelectorAll('.search-result'));
      if (e.key === 'Escape') {
        e.preventDefault();
        closeSearch();
        return;
      }
      if (items.length === 0) return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        selectedIdx = (selectedIdx + 1) % items.length;
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        selectedIdx = (selectedIdx - 1 + items.length) % items.length;
      } else if (e.key === 'Enter' && selectedIdx >= 0) {
        e.preventDefault();
        items[selectedIdx].click();
        return;
      } else {
        return;
      }
      items.forEach(function (el, i) {
        el.classList.toggle('is-selected', i === selectedIdx);
      });
      items[selectedIdx].scrollIntoView({ block: 'nearest' });
    });

    document.addEventListener('keydown', function (e) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (searchModal.hidden) openSearch();
        else closeSearch();
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = e.target && e.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (e.target && e.target.isContentEditable)) return;
      if (e.key === '/') {
        e.preventDefault();
        openSearch();
      }
    });
  }
})();
