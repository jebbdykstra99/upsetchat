/* SubX upsetchat declared market fork (opt-in). Does not edit Shared Shell core. */
(function (global) {
  'use strict';

  var SITE_ID = 'upsetchat';
  var STATE_KEY = 'upsetchat_fork_state';
  var VOTE_COL = 'impactVotes';
  var TOPIC_PREFIX = 'upset:';

  var VERTICALS = [
    { id: 'all', label: 'All' },
    { id: 'politics', label: 'Politics' },
    { id: 'sports', label: 'Sports' }
  ];

  var SUBS = {
    politics: [
      { id: 'all-politics', label: 'All Politics' },
      { id: 'usa', label: 'USA' },
      { id: 'international', label: 'International' }
    ],
    sports: [
      { id: 'all-sports', label: 'All Sports' },
      { id: 'football', label: 'Football' },
      { id: 'basketball', label: 'Basketball' },
      { id: 'baseball', label: 'Baseball' },
      { id: 'hockey', label: 'Hockey' },
      { id: 'soccer', label: 'Soccer (European Football)' },
      { id: 'tennis', label: 'Tennis' },
      { id: 'golf', label: 'Golf' },
      { id: 'combat', label: 'Combat / Motorsport' },
      { id: 'olympics', label: 'Olympics & More' }
    ]
  };

  var NEST_MAP = {
    sports: { vertical: 'sports', sub: '' },
    'miracle-on-ice': { vertical: 'sports', sub: 'hockey' },
    'super-bowl-iii': { vertical: 'sports', sub: 'football' },
    'douglas-tyson': { vertical: 'sports', sub: 'combat' },
    leicester: { vertical: 'sports', sub: 'soccer' },
    'appalachian-state': { vertical: 'sports', sub: 'football' },
    politics: { vertical: 'politics', sub: '' },
    'truman-1948': { vertical: 'politics', sub: 'usa' },
    'attlee-1945': { vertical: 'politics', sub: 'international' },
    'ventura-1998': { vertical: 'politics', sub: 'usa' },
    'brat-cantor': { vertical: 'politics', sub: 'usa' },
    'chamorro-1990': { vertical: 'politics', sub: 'international' }
  };

  var SUB_KEYWORDS = {
    usa: [
      'truman', 'dewey', 'cantor', 'brat', 'ventura', 'minnesota',
      'electoral college', 'electoral vote', 'white house', 'capitol',
      'congress', 'senate', 'midterm', 'primaries', 'primary night',
      'united states', ' u.s.', ' usa ', 'washington'
    ],
    international: [
      'attlee', 'labour', 'westminster', 'chamorro', 'nicaragua',
      'parliament', 'downing street', 'commons'
    ],
    football: [
      'super bowl', 'nfl', 'touchdown', 'quarterback', 'appalachian',
      'jets 16', 'colts 7', 'orange bowl', 'college football'
    ],
    basketball: [
      'nba', 'basketball', 'march madness', 'ncaa tournament', 'buzzer beater'
    ],
    baseball: [
      'mlb', 'baseball', 'world series', 'walk-off', 'walk off'
    ],
    hockey: [
      'nhl', 'hockey', 'miracle on ice', 'lake placid', 'stanley cup'
    ],
    soccer: [
      'soccer', 'premier league', 'leicester', 'fifa', 'uefa',
      'champions league', 'world cup', 'european football'
    ],
    tennis: [
      'tennis', 'wimbledon', 'us open', 'roland garros', 'australian open'
    ],
    golf: [
      'golf', 'masters', 'pga', 'ryder cup', 'open championship'
    ],
    combat: [
      'tyson', 'douglas', 'boxing', 'ufc', 'mma', 'knockout',
      'formula 1', 'f1 ', 'nascar', 'motogp', 'motorsport', 'tokyo dome'
    ],
    olympics: [
      'olympics', 'olympic', 'medal round', 'gold medal'
    ]
  };

  var POLITICS_WORDS = [
    'politics', 'election', 'electoral', 'ballot', 'campaign', 'vote count',
    'president', 'governor', 'senator', 'congress', 'parliament', 'primary'
  ].concat(SUB_KEYWORDS.usa).concat(SUB_KEYWORDS.international);

  var SPORTS_WORDS = [
    'sports', 'score', 'upset', 'champion', 'final', 'vs', 'versus'
  ].concat(
    SUB_KEYWORDS.football, SUB_KEYWORDS.basketball, SUB_KEYWORDS.baseball,
    SUB_KEYWORDS.hockey, SUB_KEYWORDS.soccer, SUB_KEYWORDS.tennis,
    SUB_KEYWORDS.golf, SUB_KEYWORDS.combat, SUB_KEYWORDS.olympics
  );

  var state = { vertical: 'all', sub: '', sort: 'new' };
  var postCache = {};
  var voteCounts = {};
  var myVotes = {};
  var demoMode = false;
  var applying = false;
  var voteUnsub = null;
  var postUnsub = null;
  var hidesUnsub = null;
  var hiddenIds = {};
  var bootTimer = 0;

  function hasOwn(obj, key) {
    return Object.prototype.hasOwnProperty.call(obj, key);
  }

  function norm(s) {
    return String(s || '').toLowerCase().replace(/[_/]+/g, ' ').replace(/\s+/g, ' ').trim();
  }

  function containsWord(hay, needle) {
    var h = ' ' + norm(hay) + ' ';
    var n = norm(needle);
    if (!n) return false;
    return h.indexOf(n) !== -1;
  }

  function unique(list) {
    var out = [];
    var seen = {};
    for (var i = 0; i < list.length; i++) {
      var v = list[i];
      if (!v || seen[v]) continue;
      seen[v] = true;
      out.push(v);
    }
    return out;
  }

  function topicIdsOf(post) {
    var raw = (post && post.topicIds) || [];
    if (!Array.isArray(raw)) return [];
    var out = [];
    for (var i = 0; i < raw.length; i++) {
      var id = typeof raw[i] === 'string' ? raw[i].trim() : (raw[i] && raw[i].id ? String(raw[i].id).trim() : '');
      if (id) out.push(id);
    }
    return out;
  }

  function parseTopicIds(ids) {
    var vertical = '';
    var sub = '';
    for (var i = 0; i < ids.length; i++) {
      var id = String(ids[i] || '');
      if (id.indexOf(TOPIC_PREFIX) !== 0) continue;
      var rest = id.slice(TOPIC_PREFIX.length);
      var parts = rest.split(':');
      if (parts[0] === 'politics' || parts[0] === 'sports') {
        vertical = parts[0];
        if (parts[1] && parts[1].indexOf('all-') !== 0) sub = parts[1];
      }
    }
    return { vertical: vertical, sub: sub };
  }

  function keywordHit(text, words) {
    var hay = norm(text);
    for (var i = 0; i < words.length; i++) {
      if (containsWord(hay, words[i])) return true;
    }
    return false;
  }

  function classifyPost(post) {
    var out = { vertical: '', sub: '', source: '' };
    if (!post) return out;
    var structuredV = post.vertical || post.category;
    var structuredS = post.subCategory || post.subcategory || post.sub;
    if (structuredV === 'politics' || structuredV === 'sports') {
      out.vertical = structuredV;
      out.sub = structuredS || '';
      out.source = 'field';
    }
    var fromTopics = parseTopicIds(topicIdsOf(post));
    if (!out.vertical && fromTopics.vertical) {
      out.vertical = fromTopics.vertical;
      out.sub = fromTopics.sub;
      out.source = 'topicIds';
    } else if (out.vertical && !out.sub && fromTopics.sub && fromTopics.vertical === out.vertical) {
      out.sub = fromTopics.sub;
    }
    var nest = norm(post.nestSlug || post.nest || '');
    if (nest && hasOwn(NEST_MAP, nest)) {
      var mapped = NEST_MAP[nest];
      if (!out.vertical) {
        out.vertical = mapped.vertical;
        out.sub = mapped.sub;
        out.source = 'nest';
      } else if (!out.sub && mapped.vertical === out.vertical) {
        out.sub = mapped.sub;
      }
    }
    var text = (post.text || '') + ' ' + (post.title || '') + ' ' + (post.name || '');
    if (!out.sub) {
      var groups = out.vertical === 'politics'
        ? ['usa', 'international']
        : (out.vertical === 'sports'
          ? ['football', 'basketball', 'baseball', 'hockey', 'soccer', 'tennis', 'golf', 'combat', 'olympics']
          : ['usa', 'international', 'football', 'basketball', 'baseball', 'hockey', 'soccer', 'tennis', 'golf', 'combat', 'olympics']);
      for (var i = 0; i < groups.length; i++) {
        if (keywordHit(text, SUB_KEYWORDS[groups[i]] || [])) {
          out.sub = groups[i];
          if (!out.vertical) {
            out.vertical = (groups[i] === 'usa' || groups[i] === 'international') ? 'politics' : 'sports';
            out.source = 'keyword';
          }
          break;
        }
      }
    }
    if (!out.vertical) {
      if (keywordHit(text, POLITICS_WORDS)) {
        out.vertical = 'politics';
        out.source = out.source || 'keyword';
      } else if (keywordHit(text, SPORTS_WORDS)) {
        out.vertical = 'sports';
        out.source = out.source || 'keyword';
      }
    }
    if (out.sub && (out.sub === 'all-politics' || out.sub === 'all-sports')) out.sub = '';
    return out;
  }

  function postMatches(post, vertical, sub) {
    if (!vertical || vertical === 'all') return true;
    var c = classifyPost(post);
    if (c.vertical !== vertical) return false;
    if (!sub || sub.indexOf('all-') === 0) return true;
    return c.sub === sub;
  }

  function topicIdsForSelection(vertical, sub) {
    if (!vertical || vertical === 'all') return [];
    var ids = [TOPIC_PREFIX + vertical];
    if (sub && allowedSub(vertical, sub) && sub.indexOf('all-') !== 0) ids.push(TOPIC_PREFIX + vertical + ':' + sub);
    return ids;
  }

  function defaultSub(vertical) {
    if (vertical === 'politics') return 'all-politics';
    if (vertical === 'sports') return 'all-sports';
    return '';
  }

  function allowedSub(vertical, sub) {
    if (!vertical || vertical === 'all' || !sub) return false;
    var list = SUBS[vertical] || [];
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === sub) return true;
    }
    return false;
  }

  function sanitizeSub(vertical, sub) {
    if (!vertical || vertical === 'all') return '';
    if (allowedSub(vertical, sub)) return sub;
    return defaultSub(vertical);
  }

  function demoAllowed() {
    var host = '';
    try { host = String(location.hostname || '').toLowerCase(); } catch (e) {}
    return host === 'localhost' || host === '127.0.0.1' || host === '::1';
  }

  function isModeratedPost(post, id) {
    if (!post) return true;
    var postId = id || post.id || '';
    if (postId && hiddenIds[postId]) return true;
    if (post.parentId && hiddenIds[post.parentId]) return true;
    if (post.authorUid && hiddenIds['uid:' + post.authorUid]) return true;
    if (post.hidden === true || post.removed === true || post.deleted === true) return true;
    var status = post.status;
    if (status === 'hidden' || status === 'removed' || status === 'deleted') return true;
    return false;
  }

  function evictModeratedCache() {
    Object.keys(postCache).forEach(function (id) {
      if (isModeratedPost(postCache[id], id)) delete postCache[id];
    });
  }

  function loadState() {
    var next = { vertical: 'all', sub: '', sort: 'new' };
    try {
      var raw = sessionStorage.getItem(STATE_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          if (parsed.vertical === 'politics' || parsed.vertical === 'sports' || parsed.vertical === 'all') next.vertical = parsed.vertical;
          if (typeof parsed.sub === 'string') next.sub = sanitizeSub(next.vertical, parsed.sub);
          if (parsed.sort === 'new' || parsed.sort === 'hot' || parsed.sort === 'impactful') next.sort = parsed.sort;
        }
      }
    } catch (e) {}
    try {
      var q = new URLSearchParams(location.search);
      var v = q.get('v');
      var s = q.get('s');
      var sort = q.get('sort');
      if (v === 'politics' || v === 'sports' || v === 'all') next.vertical = v;
      if (s) next.sub = sanitizeSub(next.vertical, s);
      if (sort === 'new' || sort === 'hot' || sort === 'impactful') next.sort = sort;
    } catch (e2) {}
    next.sub = sanitizeSub(next.vertical, next.sub);
    state = next;
    return state;
  }

  function saveState() {
    try { sessionStorage.setItem(STATE_KEY, JSON.stringify(state)); } catch (e) {}
    try {
      var u = new URL(location.href);
      if (state.vertical && state.vertical !== 'all') u.searchParams.set('v', state.vertical);
      else u.searchParams.delete('v');
      if (state.vertical !== 'all' && state.sub && state.sub.indexOf('all-') !== 0) u.searchParams.set('s', state.sub);
      else u.searchParams.delete('s');
      if (state.sort && state.sort !== 'new') u.searchParams.set('sort', state.sort);
      else u.searchParams.delete('sort');
      if (u.href !== location.href) history.replaceState(history.state, '', u);
    } catch (e2) {}
  }

  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var val = attrs[k];
        if (val == null || val === false) return;
        if (k === 'className') node.className = val;
        else if (k === 'text') node.textContent = val;
        else if (k.indexOf('aria') === 0 || k.indexOf('data') === 0 || k === 'id' || k === 'type' || k === 'role' || k === 'title' || k === 'hidden') {
          node.setAttribute(k === 'hidden' ? 'hidden' : k, val === true ? '' : String(val));
        } else if (k === 'hidden' ) {
          node.hidden = !!val;
        } else {
          node.setAttribute(k, String(val));
        }
      });
    }
    (children || []).forEach(function (child) {
      if (child == null) return;
      node.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
    });
    return node;
  }

  function currentUser() {
    try {
      return (global.firebase && firebase.auth && firebase.auth().currentUser) || null;
    } catch (e) {
      return null;
    }
  }

  function liveUid() {
    var u = currentUser();
    return u && !u.isAnonymous ? u.uid : null;
  }

  function isVerified() {
    var u = currentUser();
    return !!(u && !u.isAnonymous && u.emailVerified);
  }

  function fbDb() {
    try {
      return (global.firebase && firebase.firestore && firebase.apps && firebase.apps.length) ? firebase.firestore() : null;
    } catch (e) {
      return null;
    }
  }

  function voteIdFor(uid, postId) {
    return String(uid) + '__' + String(postId);
  }

  function openSignIn() {
    var ov = document.getElementById('cv-auth-overlay');
    var btn = document.querySelector('.sidebar-auth button, #profile-signin-prompt-btn, #cv-google-login, .accent-btn');
    if (btn && document.body.contains(btn)) {
      try { btn.click(); return; } catch (e) {}
    }
    if (ov) ov.classList.add('open');
  }

  function statusMsg(msg) {
    var box = document.getElementById('thoughts-compose-err');
    if (!box) {
      var compose = document.getElementById('thoughts-compose-wrap');
      if (!compose) return;
      box = el('div', { id: 'thoughts-compose-err', role: 'status' });
      compose.appendChild(box);
    }
    box.textContent = msg || '';
  }

  function articleRecord(article) {
    var id = article.getAttribute('data-post-id') || '';
    var cached = postCache[id] || {};
    var textEl = article.querySelector('.post-text, .subx-md-lead, .subx-md-p, .subx-md-title');
    var nameEl = article.querySelector('.post-name');
    return {
      id: id,
      text: cached.text || (textEl ? textEl.textContent : ''),
      title: cached.title || '',
      name: cached.name || (nameEl ? nameEl.textContent : ''),
      nestSlug: cached.nestSlug || '',
      topicIds: cached.topicIds || [],
      vertical: cached.vertical,
      subCategory: cached.subCategory,
      authorUid: cached.authorUid || '',
      parentId: cached.parentId || '',
      hidden: cached.hidden,
      removed: cached.removed,
      deleted: cached.deleted,
      status: cached.status,
      ms: cached.ms || 0,
      likes: cached.likes || 0
    };
  }

  function collectArticles() {
    var feed = document.getElementById('thoughts-feed');
    if (!feed) return [];
    return Array.prototype.slice.call(feed.querySelectorAll('article.post:not(.post-reply)'));
  }

  function ensureChrome() {
    var page = document.getElementById('page-thoughts');
    if (!page) return null;
    var existing = document.getElementById('upset-fork-chrome');
    if (existing) return existing;
    var chrome = el('div', { id: 'upset-fork-chrome', className: 'upset-fork-chrome' });
    var tabs = el('div', { className: 'upset-fork-tabs', role: 'tablist', 'aria-label': 'Upset verticals' });
    VERTICALS.forEach(function (v) {
      tabs.appendChild(el('button', {
        type: 'button',
        className: 'upset-fork-tab',
        role: 'tab',
        id: 'upset-tab-' + v.id,
        'data-upset-vertical': v.id,
        'aria-selected': v.id === state.vertical ? 'true' : 'false',
        text: v.label
      }));
    });
    var sort = el('div', { className: 'upset-fork-controls' }, [
      el('span', { className: 'upset-fork-sort-label', text: 'Sort' }),
      el('div', { className: 'upset-fork-sort', role: 'group', 'aria-label': 'Sort upsets' }, [
        el('button', { type: 'button', 'data-upset-sort': 'new', 'aria-pressed': 'false', text: 'New' }),
        el('button', { type: 'button', 'data-upset-sort': 'hot', 'aria-pressed': 'false', text: 'Hot' }),
        el('button', { type: 'button', 'data-upset-sort': 'impactful', 'aria-pressed': 'false', text: 'Most Impactful' })
      ])
    ]);
    var pills = el('div', { id: 'upset-fork-pills', className: 'upset-fork-pills', role: 'list', 'aria-label': 'Upset filters' });
    chrome.appendChild(tabs);
    chrome.appendChild(sort);
    chrome.appendChild(pills);
    var compose = document.getElementById('thoughts-compose-wrap');
    var feedTabs = page.querySelector('.thoughts-tabs');
    if (feedTabs && feedTabs.parentNode) feedTabs.parentNode.insertBefore(chrome, feedTabs.nextSibling);
    else if (compose && compose.parentNode) compose.parentNode.insertBefore(chrome, compose);
    else page.insertBefore(chrome, page.firstChild);
    chrome.addEventListener('click', onChromeClick);
    return chrome;
  }

  function syncScrollCues() {
    var ids = ['upset-fork-pills', 'upset-compose-tags'];
    for (var i = 0; i < ids.length; i++) {
      var row = document.getElementById(ids[i]);
      if (!row) continue;
      var scrollable = row.classList.contains('is-open') && (row.scrollWidth > row.clientWidth + 1);
      row.classList.toggle('is-scrollable', scrollable);
    }
  }

  function renderPills() {
    var row = document.getElementById('upset-fork-pills');
    if (!row) return;
    while (row.firstChild) row.removeChild(row.firstChild);
    var list = SUBS[state.vertical] || [];
    if (!list.length) {
      row.classList.remove('is-open');
      row.classList.remove('is-scrollable');
      return;
    }
    row.classList.add('is-open');
    list.forEach(function (item) {
      var on = state.sub === item.id || (!state.sub && item.id.indexOf('all-') === 0);
      row.appendChild(el('button', {
        type: 'button',
        className: 'upset-pill',
        role: 'listitem',
        'data-upset-sub': item.id,
        'aria-pressed': on ? 'true' : 'false',
        text: item.label
      }));
    });
    syncScrollCues();
  }

  function syncChrome() {
    document.querySelectorAll('[data-upset-vertical]').forEach(function (btn) {
      btn.setAttribute('aria-selected', btn.getAttribute('data-upset-vertical') === state.vertical ? 'true' : 'false');
    });
    document.querySelectorAll('[data-upset-sort]').forEach(function (btn) {
      btn.setAttribute('aria-pressed', btn.getAttribute('data-upset-sort') === state.sort ? 'true' : 'false');
    });
    renderPills();
    syncComposer();
  }

  function onChromeClick(e) {
    var vBtn = e.target.closest('[data-upset-vertical]');
    if (vBtn) {
      e.preventDefault();
      e.stopPropagation();
      setVertical(vBtn.getAttribute('data-upset-vertical'));
      return;
    }
    var sBtn = e.target.closest('[data-upset-sub]');
    if (sBtn) {
      e.preventDefault();
      e.stopPropagation();
      setSub(sBtn.getAttribute('data-upset-sub'));
      return;
    }
    var sortBtn = e.target.closest('[data-upset-sort]');
    if (sortBtn) {
      e.preventDefault();
      e.stopPropagation();
      setSort(sortBtn.getAttribute('data-upset-sort'));
    }
  }

  function setVertical(id) {
    if (id !== 'all' && id !== 'politics' && id !== 'sports') return;
    state.vertical = id;
    state.sub = defaultSub(id);
    saveState();
    syncChrome();
    applyFeed();
    renderLeaderboard();
  }

  function setSub(id) {
    state.sub = sanitizeSub(state.vertical, id);
    saveState();
    syncChrome();
    applyFeed();
    renderLeaderboard();
  }

  function setSort(id) {
    if (id !== 'new' && id !== 'hot' && id !== 'impactful') return;
    state.sort = id;
    saveState();
    if (id === 'new' || id === 'hot') {
      var tab = document.querySelector('[data-thoughts-tab="' + id + '"]');
      if (tab) tab.click();
    }
    syncChrome();
    applyFeed();
    renderLeaderboard();
  }

  function ensureComposer() {
    var wrap = document.getElementById('thoughts-compose-wrap');
    if (!wrap) return;
    if (document.getElementById('upset-compose-tags')) return;
    var box = el('div', { id: 'upset-compose-tags', className: 'upset-compose-tags' });
    var footer = wrap.querySelector('.thoughts-compose-footer') || wrap.querySelector('.thoughts-compose-divider');
    if (footer && footer.parentNode) footer.parentNode.insertBefore(box, footer);
    else wrap.appendChild(box);
    box.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-compose-vertical], [data-compose-sub]');
      if (!btn) return;
      e.preventDefault();
      if (btn.hasAttribute('data-compose-vertical')) setVertical(btn.getAttribute('data-compose-vertical'));
      else setSub(btn.getAttribute('data-compose-sub'));
    });
  }

  function syncComposer() {
    var box = document.getElementById('upset-compose-tags');
    if (!box) return;
    while (box.firstChild) box.removeChild(box.firstChild);
    if (state.vertical === 'all') {
      box.classList.remove('is-open');
      box.classList.remove('is-scrollable');
      return;
    }
    box.classList.add('is-open');
    box.appendChild(el('span', { className: 'upset-compose-label', text: 'Post in' }));
    VERTICALS.filter(function (v) { return v.id !== 'all'; }).forEach(function (v) {
      box.appendChild(el('button', {
        type: 'button',
        className: 'upset-pill',
        'data-compose-vertical': v.id,
        'aria-pressed': state.vertical === v.id ? 'true' : 'false',
        text: v.label
      }));
    });
    (SUBS[state.vertical] || []).forEach(function (item) {
      if (item.id.indexOf('all-') === 0) return;
      box.appendChild(el('button', {
        type: 'button',
        className: 'upset-pill',
        'data-compose-sub': item.id,
        'aria-pressed': state.sub === item.id ? 'true' : 'false',
        text: item.label
      }));
    });
    syncScrollCues();
  }

  function decoratePosts() {
    collectArticles().forEach(function (article) {
      if (article.querySelector('[data-upset-vote]')) return;
      var id = article.getAttribute('data-post-id');
      if (!id) return;
      var actions = article.querySelector('.post-actions');
      if (!actions) return;
      var uid = liveUid();
      var count = voteCounts[id] || 0;
      var on = !!(uid && myVotes[id]);
      var btn = el('button', {
        type: 'button',
        className: 'upset-impact-btn' + (on ? ' is-on' : ''),
        'data-upset-vote': '1',
        'data-post-id': id,
        'aria-pressed': on ? 'true' : 'false',
        title: 'Most Impactful'
      }, [
        el('span', { className: 'upset-impact-label', text: 'Impactful' }),
        el('span', { className: 'upset-impact-count', text: String(count) })
      ]);
      var likeBtn = actions.querySelector('[data-act="like"]');
      if (likeBtn && likeBtn.parentNode) likeBtn.parentNode.insertBefore(btn, likeBtn.nextSibling);
      else actions.appendChild(btn);
    });
  }

  function refreshVoteButtons() {
    var uid = liveUid();
    document.querySelectorAll('[data-upset-vote]').forEach(function (btn) {
      var id = btn.getAttribute('data-post-id');
      var countEl = btn.querySelector('.upset-impact-count');
      var count = voteCounts[id] || 0;
      if (countEl) countEl.textContent = String(count);
      var on = !!(uid && myVotes[id]);
      btn.classList.toggle('is-on', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

  function applyFeed() {
    var feed = document.getElementById('thoughts-feed');
    if (!feed) return;
    applying = true;
    decoratePosts();
    var articles = collectArticles();
    var visible = [];
    articles.forEach(function (article) {
      var rec = articleRecord(article);
      var ok = postMatches(rec, state.vertical, state.sub) && !isModeratedPost(rec, rec.id);
      article.classList.toggle('upset-hidden', !ok);
      if (ok) visible.push(article);
    });
    var empty = document.getElementById('upset-empty-note');
    if (!visible.length && articles.length) {
      if (!empty) {
        empty = el('div', { id: 'upset-empty-note', className: 'upset-empty-note' });
        feed.appendChild(empty);
      }
      empty.hidden = false;
      empty.textContent = 'No upsets in this filter yet. Post one, or switch verticals.';
    } else if (empty) {
      empty.hidden = true;
    }
    if (state.sort === 'impactful' && visible.length > 1) {
      visible.sort(function (a, b) {
        var ca = voteCounts[a.getAttribute('data-post-id')] || 0;
        var cb = voteCounts[b.getAttribute('data-post-id')] || 0;
        if (cb !== ca) return cb - ca;
        var ra = articleRecord(a);
        var rb = articleRecord(b);
        return (rb.ms || 0) - (ra.ms || 0);
      });
      var current = [];
      for (var ci = 0; ci < feed.children.length; ci++) {
        var node = feed.children[ci];
        if (node.nodeType === 1 && node.matches('article.post:not(.post-reply)') && !node.classList.contains('upset-hidden')) {
          current.push(node);
        }
      }
      var needReorder = current.length !== visible.length;
      if (!needReorder) {
        for (var vi = 0; vi < visible.length; vi++) {
          if (current[vi] !== visible[vi]) { needReorder = true; break; }
        }
      }
      if (needReorder) {
        visible.forEach(function (article) { feed.appendChild(article); });
        var more = feed.querySelector('.nest-more, [data-nest-more], .subx-more');
        if (more) feed.appendChild(more);
        if (empty) feed.appendChild(empty);
      }
    }
    refreshVoteButtons();
    applying = false;
  }

  function scopeLabel() {
    if (state.vertical === 'politics') {
      if (state.sub === 'usa') return 'USA Politics';
      if (state.sub === 'international') return 'International Politics';
      return 'Politics';
    }
    if (state.vertical === 'sports') {
      var hit = (SUBS.sports || []).filter(function (s) { return s.id === state.sub; })[0];
      if (hit && hit.id.indexOf('all-') !== 0) return hit.label + ' upsets';
      return 'Sports';
    }
    return 'All verticals';
  }

  function rankedPosts() {
    var articles = collectArticles();
    var rows = [];
    var seen = {};
    function add(rec) {
      if (!rec || !rec.id || seen[rec.id]) return;
      if (isModeratedPost(rec, rec.id)) return;
      if (!postMatches(rec, state.vertical, state.sub)) return;
      seen[rec.id] = true;
      rows.push({
        id: rec.id,
        text: rec.text || 'Untitled upset',
        count: voteCounts[rec.id] || 0
      });
    }
    articles.forEach(function (article) { add(articleRecord(article)); });
    Object.keys(postCache).forEach(function (id) { add(postCache[id]); });
    rows.sort(function (a, b) {
      if (b.count !== a.count) return b.count - a.count;
      return String(a.id).localeCompare(String(b.id));
    });
    return rows.filter(function (r) { return r.count > 0; }).slice(0, 5);
  }

  function renderLeaderboard() {
    var host = document.getElementById('news-feed') || document.getElementById('right-panel');
    if (!host) return;
    var card = document.getElementById('upset-leaderboard');
    if (!card) {
      card = el('div', { id: 'upset-leaderboard', className: 'upset-leaderboard' });
      if (host.id === 'news-feed' && host.firstChild) host.insertBefore(card, host.firstChild);
      else if (host.id === 'news-feed') host.appendChild(card);
      else {
        var body = host.querySelector('.right-panel-body') || host;
        body.insertBefore(card, body.firstChild);
      }
      card.addEventListener('click', function (e) {
        var btn = e.target.closest('[data-upset-jump]');
        if (!btn) return;
        e.preventDefault();
        jumpToPost(btn.getAttribute('data-upset-jump'));
      });
    }
    while (card.firstChild) card.removeChild(card.firstChild);
    card.appendChild(el('div', { className: 'upset-leaderboard-kicker', text: 'Most Impactful Upsets' }));
    card.appendChild(el('div', { className: 'upset-leaderboard-title', text: scopeLabel() }));
    var rows = rankedPosts();
    if (!rows.length) {
      card.appendChild(el('p', { className: 'upset-leaderboard-empty', text: 'No votes in this view yet.' }));
      return;
    }
    var list = el('ol', { className: 'upset-leaderboard-list' });
    rows.forEach(function (row, i) {
      var item = el('li');
      var btn = el('button', { type: 'button', className: 'upset-leaderboard-item', 'data-upset-jump': row.id });
      btn.appendChild(el('span', { className: 'upset-leaderboard-rank', text: String(i + 1) }));
      var copy = el('span', { className: 'upset-leaderboard-copy' });
      var snippet = String(row.text || '').replace(/\s+/g, ' ').trim();
      if (snippet.length > 90) snippet = snippet.slice(0, 87) + '...';
      copy.appendChild(el('span', { className: 'upset-leaderboard-text', text: snippet }));
      copy.appendChild(el('span', { className: 'upset-leaderboard-meta', text: row.count + (row.count === 1 ? ' vote' : ' votes') }));
      btn.appendChild(copy);
      item.appendChild(btn);
      list.appendChild(item);
    });
    card.appendChild(list);
  }

  function jumpToPost(id) {
    var article = document.querySelector('article.post[data-post-id="' + cssEscape(id) + '"]');
    if (!article) return;
    article.classList.remove('upset-hidden');
    article.classList.add('upset-highlight');
    try { article.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) { article.scrollIntoView(true); }
    setTimeout(function () { article.classList.remove('upset-highlight'); }, 2400);
  }

  function cssEscape(id) {
    if (global.CSS && CSS.escape) return CSS.escape(id);
    return String(id).replace(/[^a-zA-Z0-9_-]/g, '\\$&');
  }

  function onFeedClick(e) {
    var btn = e.target.closest('[data-upset-vote]');
    if (!btn) return;
    e.preventDefault();
    e.stopPropagation();
    toggleVote(btn.getAttribute('data-post-id'));
  }

  function toggleVote(postId) {
    if (!postId) return;
    if (!liveUid()) {
      statusMsg('Sign in to vote on the most impactful upset.');
      openSignIn();
      return;
    }
    if (!isVerified()) {
      statusMsg('Verify your email before voting. Check your inbox, then refresh.');
      return;
    }
    var db = fbDb();
    var uid = liveUid();
    if (!db || demoMode) {
      if (myVotes[postId]) {
        delete myVotes[postId];
        voteCounts[postId] = Math.max(0, (voteCounts[postId] || 1) - 1);
      } else {
        myVotes[postId] = true;
        voteCounts[postId] = (voteCounts[postId] || 0) + 1;
      }
      refreshVoteButtons();
      applyFeed();
      renderLeaderboard();
      if (!demoMode) statusMsg('Voting goes live after the room Firestore rules are published.');
      return;
    }
    var ref = db.collection('sites').doc(SITE_ID).collection(VOTE_COL).doc(voteIdFor(uid, postId));
    var already = !!myVotes[postId];
    var op = already
      ? ref.delete()
      : ref.set({
          siteId: SITE_ID,
          postId: postId,
          uid: uid,
          createdAt: firebase.firestore.FieldValue.serverTimestamp()
        });
    op.catch(function (err) {
      var code = (err && err.code) || '';
      if (code === 'permission-denied') {
        statusMsg('Voting goes live after the room Firestore rules are published.');
      } else {
        statusMsg((err && err.message) ? ('Vote: ' + err.message) : 'Could not save that vote.');
      }
    });
  }

  function recFromData(data, id) {
    return {
      id: id,
      text: data.text || '',
      title: data.title || '',
      name: data.authorName || data.name || '',
      nestSlug: data.nestSlug || '',
      topicIds: Array.isArray(data.topicIds) ? data.topicIds.slice() : [],
      vertical: data.vertical,
      subCategory: data.subCategory,
      authorUid: data.authorUid || '',
      parentId: data.parentId || '',
      hidden: data.hidden,
      removed: data.removed,
      deleted: data.deleted,
      status: data.status,
      ms: data.createdAt && data.createdAt.toMillis ? data.createdAt.toMillis() : (data.ms || 0),
      likes: data.likeCount || (data.likes && typeof data.likes === 'object' ? Object.keys(data.likes).length : 0)
    };
  }

  function rememberPost(data, id, into) {
    var target = into || postCache;
    if (!data || (data.siteId && data.siteId !== SITE_ID)) return null;
    if (isModeratedPost(data, id)) {
      delete target[id];
      if (target !== postCache) delete postCache[id];
      return null;
    }
    var rec = recFromData(data, id);
    target[id] = rec;
    return rec;
  }

  function listenData() {
    var db = fbDb();
    if (!db || demoMode) return;
    if (voteUnsub) { try { voteUnsub(); } catch (e) {} voteUnsub = null; }
    if (postUnsub) { try { postUnsub(); } catch (e2) {} postUnsub = null; }
    if (hidesUnsub) { try { hidesUnsub(); } catch (eH) {} hidesUnsub = null; }
    try {
      hidesUnsub = db.collection('hides').where('siteId', '==', SITE_ID).onSnapshot(function (snap) {
        var next = {};
        snap.forEach(function (d) {
          var row = d.data() || {};
          if (row.postId) next[row.postId] = true;
        });
        hiddenIds = next;
        evictModeratedCache();
        applyFeed();
        renderLeaderboard();
      }, function (err) { console.warn('upset-fork hides', err); });
    } catch (eHides) { console.warn('upset-fork hides listen', eHides); }
    try {
      postUnsub = db.collection('posts').where('siteId', '==', SITE_ID).limit(300).onSnapshot(function (snap) {
        var next = {};
        snap.docChanges().forEach(function (change) {
          if (change.type === 'removed') {
            delete postCache[change.doc.id];
            return;
          }
          rememberPost(change.doc.data() || {}, change.doc.id, next);
        });
        snap.forEach(function (doc) {
          rememberPost(doc.data() || {}, doc.id, next);
        });
        postCache = next;
        evictModeratedCache();
        applyFeed();
        renderLeaderboard();
      }, function (err) { console.warn('upset-fork posts', err); });
    } catch (e3) { console.warn('upset-fork posts listen', e3); }
    try {
      voteUnsub = db.collection('sites').doc(SITE_ID).collection(VOTE_COL).onSnapshot(function (snap) {
        var counts = {};
        var mine = {};
        var uid = liveUid();
        snap.forEach(function (doc) {
          var d = doc.data() || {};
          var postId = d.postId;
          if (!postId) return;
          counts[postId] = (counts[postId] || 0) + 1;
          if (uid && d.uid === uid) mine[postId] = true;
        });
        voteCounts = counts;
        myVotes = mine;
        applyFeed();
        renderLeaderboard();
      }, function (err) { console.warn('upset-fork votes', err); });
    } catch (e4) { console.warn('upset-fork votes listen', e4); }
  }

  function patchWrites() {
    if (!global.firebase || !firebase.firestore) return;
    if (patchWrites.done) return;
    var proto = firebase.firestore.WriteBatch && firebase.firestore.WriteBatch.prototype;
    var docProto = firebase.firestore.DocumentReference && firebase.firestore.DocumentReference.prototype;
    function decorate(data) {
      if (!data || data.siteId !== SITE_ID) return data;
      if (data.parentId) return data;
      if (!(hasOwn(data, 'authorUid') && (hasOwn(data, 'text') || hasOwn(data, 'poll') || hasOwn(data, 'imageUrl')))) return data;
      var ids = topicIdsForSelection(state.vertical, state.sub);
      if (!ids.length) return data;
      var current = Array.isArray(data.topicIds) ? data.topicIds.slice() : [];
      data.topicIds = unique(current.concat(ids));
      return data;
    }
    if (proto && !proto.__upsetForkSet) {
      var batchSet = proto.set;
      proto.set = function (ref, data, opts) {
        if (data && typeof data === 'object') decorate(data);
        return batchSet.call(this, ref, data, opts);
      };
      proto.__upsetForkSet = true;
    }
    if (docProto && !docProto.__upsetForkSet) {
      var docSet = docProto.set;
      docProto.set = function (data, opts) {
        if (data && typeof data === 'object') decorate(data);
        return docSet.call(this, data, opts);
      };
      docProto.__upsetForkSet = true;
    }
    patchWrites.done = true;
  }

  function observe() {
    var feed = document.getElementById('thoughts-feed');
    var rail = document.getElementById('news-feed') || document.getElementById('right-panel');
    if (feed && !feed.__upsetObs) {
      var feedTimer = 0;
      var mo = new MutationObserver(function () {
        if (applying) return;
        if (feedTimer) return;
        feedTimer = setTimeout(function () {
          feedTimer = 0;
          applyFeed();
          renderLeaderboard();
        }, 50);
      });
      mo.observe(feed, { childList: true, subtree: true });
      feed.__upsetObs = mo;
      feed.addEventListener('click', onFeedClick, true);
    }
    if (rail && !rail.__upsetObs) {
      var railTimer = 0;
      var mo2 = new MutationObserver(function () {
        if (railTimer) return;
        railTimer = setTimeout(function () {
          railTimer = 0;
          if (!document.getElementById('upset-leaderboard') || !rail.contains(document.getElementById('upset-leaderboard'))) {
            renderLeaderboard();
          }
        }, 50);
      });
      mo2.observe(rail, { childList: true, subtree: false });
      rail.__upsetObs = mo2;
    }
  }

  function useDemo(payload) {
    if (!demoAllowed()) return api;
    demoMode = true;
    if (voteUnsub) { try { voteUnsub(); } catch (e) {} voteUnsub = null; }
    if (postUnsub) { try { postUnsub(); } catch (e2) {} postUnsub = null; }
    if (hidesUnsub) { try { hidesUnsub(); } catch (e3) {} hidesUnsub = null; }
    postCache = {};
    voteCounts = {};
    myVotes = {};
    var posts = (payload && payload.posts) || [];
    var votes = (payload && payload.votes) || {};
    var feed = document.getElementById('thoughts-feed');
    if (feed) {
      while (feed.firstChild) feed.removeChild(feed.firstChild);
      posts.forEach(function (p) {
        rememberPost(p, p.id);
        voteCounts[p.id] = typeof votes[p.id] === 'number' ? votes[p.id] : ((votes[p.id] && votes[p.id].count) || p.impactCount || 0);
        if (votes[p.id] && votes[p.id].mine) myVotes[p.id] = true;
        feed.appendChild(demoArticle(p, voteCounts[p.id], !!myVotes[p.id]));
      });
    } else {
      posts.forEach(function (p) {
        rememberPost(p, p.id);
        voteCounts[p.id] = typeof votes[p.id] === 'number' ? votes[p.id] : ((votes[p.id] && votes[p.id].count) || 0);
        if (votes[p.id] && votes[p.id].mine) myVotes[p.id] = true;
      });
    }
    applyFeed();
    renderLeaderboard();
    return api;
  }

  function demoArticle(p, count, mine) {
    var article = el('article', { className: 'post', 'data-post-id': p.id });
    article.appendChild(el('div', { className: 'post-avatar', text: (p.name || 'U').slice(0, 2).toUpperCase() }));
    var body = el('div', { className: 'post-body' });
    var meta = el('div', { className: 'post-meta' }, [
      el('span', { className: 'post-name', text: p.name || 'Member' }),
      el('span', { className: 'post-handle', text: '@' + (p.handle || 'guest') }),
      el('span', { className: 'post-time', text: p.hours != null ? ('· ' + p.hours + 'h') : '· now' })
    ]);
    body.appendChild(meta);
    if (p.text) body.appendChild(el('p', { className: 'post-text', text: p.text }));
    var actions = el('div', { className: 'post-actions' }, [
      el('button', { type: 'button', className: 'post-action', 'data-act': 'reply', text: 'Reply · 0' }),
      el('button', { type: 'button', className: 'post-action', 'data-act': 'like', text: 'Like · ' + (p.likes || 0) }),
      el('button', { type: 'button', className: 'post-action', 'data-act': 'share', text: 'Share' })
    ]);
    body.appendChild(actions);
    article.appendChild(body);
    return article;
  }

  function boot() {
    if (!document.getElementById('page-thoughts')) return;
    loadState();
    ensureChrome();
    ensureComposer();
    syncChrome();
    patchWrites();
    observe();
    applyFeed();
    renderLeaderboard();
    listenData();
    if (!boot.__scrollCue) {
      boot.__scrollCue = 1;
      window.addEventListener('resize', syncScrollCues);
    }
    syncScrollCues();
    if (global.firebase && firebase.auth) {
      try {
        firebase.auth().onAuthStateChanged(function () {
          refreshVoteButtons();
          listenData();
        });
      } catch (e) {}
    } else if (!bootTimer) {
      bootTimer = setInterval(function () {
        patchWrites();
        if (fbDb()) {
          clearInterval(bootTimer);
          bootTimer = 0;
          listenData();
        }
      }, 400);
    }
  }

  var api = {
    classifyPost: classifyPost,
    postMatches: postMatches,
    topicIdsForSelection: topicIdsForSelection,
    voteIdFor: voteIdFor,
    VERTICALS: VERTICALS,
    SUBS: SUBS,
    NEST_MAP: NEST_MAP,
    setVertical: setVertical,
    setSub: setSub,
    setSort: setSort,
    getState: function () { return { vertical: state.vertical, sub: state.sub, sort: state.sort }; }
  };
  if (demoAllowed()) api.useDemo = useDemo;
  global.UpsetFork = api;

  if (global.document) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }
})(typeof window !== 'undefined' ? window : this);
