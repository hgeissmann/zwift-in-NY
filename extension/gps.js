;(() => {
  const { index, search, contains, distance } = globalThis.NycPlaces
  const meters = (n) => (n < 1000 ? Math.round(n) + ' m' : (n / 1000).toFixed(1) + ' km')
  const icons = {
    left: 'M20 20v-6a5 5 0 0 0-5-5H4m6-6L4 9l6 6',
    right: 'M4 20v-6a5 5 0 0 1 5-5h11m-6-6 6 6-6 6',
    straight: 'M12 21V3M4 11l8-8 8 8',
    uturn: 'M19 21V9a7 7 0 0 0-14 0v7m-4-4 4 5 5-5',
    arrive: 'm4 12 5 5L20 6',
    locate: 'M12 22S4 14 4 9a8 8 0 1 1 16 0c0 5-8 13-8 13Zm0-10a3 3 0 1 0 0-6 3 3 0 1 0 0 6Z',
    search: 'M11 18a7.5 7.5 0 1 1 0-15 7.5 7.5 0 1 1 0 15Zm5.5-2 5 5',
    close: 'M6 6l12 12M6 18 18 6',
    expand: 'M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5',
    map: 'm2 6 7-3 6 3 7-3v15l-7 3-6-3-7 3zm7-3v15m6-12v15',
    fold: 'm6 15 6-6 6 6',
    arrow: 'm9 6 6 6-6 6',
    plus: 'M5 12h14M12 5v14',
    minus: 'M5 12h14',
  }
  const svg = (name) =>
    `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.15" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[name]}"/></svg>`
  const button = (id, label, icon) =>
    `<button id="${id}" title="${label}" aria-label="${label}">${svg(icon)}</button>`
  const template = `
  <style>
    #gps{--green:#c0fa86;--paper:#eff9f6;--deep:#0f2323;position:fixed;top:max(14px,env(safe-area-inset-top));
      left:max(15px,env(safe-area-inset-left));width:clamp(246px,23vw,314px);color:var(--paper);
      font:600 13px/1.26 system-ui;letter-spacing:normal;white-space:normal;
      font-variant-numeric:tabular-nums;line-height:1.28;z-index:-1}
    #gps button{display:flex;align-items:center;justify-content:center;flex:none;color:inherit;
      background:transparent;padding:0;width:31px;height:31px;border-radius:10px}
    #gps svg{width:18px;height:18px;flex:none}
    #gps button:hover,#gps button:focus-visible{background:#ffffff1a;filter:none}
    #gps #gpsShow,#gpsPanel{background:rgba(10,28,28,.94);border:1px solid #ffffff36;
      box-shadow:0 6px 24px #0519193b;backdrop-filter:blur(8px);border-radius:17px}
    #gps #gpsShow{width:auto;padding:0 14px;gap:7px;height:38px;color:var(--green)}
    #gps:has(#gpsPanel[hidden]){width:auto}
    #gpsPanel{overflow:hidden}
    #gpsHeader,#gpsFooter,#gpsQuery{display:flex;gap:10px;align-items:center;padding:9px 10px 9px 13px}
    #gpsHeader{min-height:60px}
    #gpsBadge{display:grid;place-items:center;flex:none;width:32px;height:38px;color:var(--green)}
    #gpsBadge svg{width:24px;height:24px;stroke-width:2}
    #gpsPanel[data-route] #gpsBadge{width:42px;height:42px;border-radius:12px;background:var(--green);color:#152f25}
    #gpsPanel[data-route] #gpsBadge svg{width:30px;height:30px;stroke-width:2.6}
    #gpsCopy{min-width:0;flex:1}
    #gpsHeadline,#gpsDetail,#gpsDestination,#gpsResults span,#gpsResults small{
      display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}
    #gpsHeadline{font-size:17px;letter-spacing:-.4px;line-height:1.24;font-weight:730}
    #gpsDetail{color:#c1d3d0;font-size:12px;margin-top:2px;font-weight:550}
    #gpsPanel[data-route] #gpsHeadline{font-size:20px;line-height:1.1}
    #gpsPanel[data-route] #gpsDetail{font-weight:620;font-size:13px;color:var(--paper)}
    #gps #gpsMin{background:#ffffff10}
    #gpsView{position:relative;background:#233736;isolation:isolate;overflow:hidden}
    #gpsCanvas{display:block;width:100%;height:clamp(155px,21vh,215px)}
    #gpsHeading,#gpsTools{position:absolute;top:9px;background:#0b1e20e8!important;box-shadow:0 1px 5px #0004}
    #gps #gpsHeading{left:9px;font-size:11px;width:32px;height:32px;border-radius:50%;border:1px solid #ffffff45}
    #gpsNeedle{position:absolute;inset:0}
    #gpsNeedle:after{content:'';position:absolute;left:11px;top:-3px;border:4px solid transparent;
      border-top:none;border-bottom:7px solid #ffab73}
    #gpsTools{right:8px;display:grid;border-radius:10px;padding:2px;gap:1px}
    #gpsTools button{width:29px;height:29px;border-radius:8px}
    #gpsTools button[aria-pressed=true],#gpsHeading[aria-pressed=true]{color:var(--green)}
    #gpsTools button:disabled{opacity:.42;cursor:default}
    #gpsCredit{position:absolute;bottom:0;right:0;font:500 9px/1.45 system-ui;color:#e3efec;
      background:#0e2021c9;padding:2px 6px;border-radius:4px 0 0}
    #gpsLoading{position:absolute;inset:0;display:grid;place-items:center;color:#c8dfd8;background:#183331}
    #gps #gpsSearch{width:100%;justify-content:flex-start;gap:10px;padding:0 15px;height:44px;
      color:var(--green);font-weight:670;font-size:14px;border-radius:0}
    #gps #gpsSearch svg:last-child{margin-left:auto}
    #gpsFooter{padding:7px 10px 7px 14px;gap:8px;min-height:45px}
    #gpsFooter>svg{color:#ffb678}
    #gpsDestination{flex:1}
    #gpsRemaining{color:var(--green);flex:none}
    #gps #gpsEnd{background:#ffffff13}
    #gpsQuery{border-bottom:1px solid #ffffff24}
    #gpsInput{display:block;flex:1;min-width:0;border:0;background:#ffffff0d;outline:none;
      color:var(--paper);font:500 14px/1.45 system-ui;padding:9px 11px;border-radius:9px}
    #gpsInput:focus{box-shadow:inset 0 0 0 1px var(--green)}
    #gpsInput::placeholder{color:#b4c6bf}
    #gpsLegend{font-size:10px;color:var(--green);text-transform:uppercase;letter-spacing:1px;
      font-weight:740;padding:13px 15px 7px}
    #gpsResults{max-height:min(350px,calc(100dvh - 195px));overflow:auto;
      overscroll-behavior:contain;scrollbar-width:thin;padding:0 6px 6px}
    #gps #gpsResults button{width:100%;height:49px;gap:9px;padding:4px 8px;text-align:left}
    #gpsResults button>span{flex:1}
    #gpsResults small{font-size:11px;line-height:1.55;color:#b1c8c0;font-weight:490}
    #gpsResults svg{color:var(--green);width:16px}
    #gpsResults p{margin:8px;padding-bottom:7px;color:#c5d5d1}
    @media(max-width:1170px){
      #gpsCredit{max-width:calc(100% - 65px);text-align:right;font-size:8px;line-height:1.13}
    }
    @media(max-width:1070px){
      #gps{top:auto;bottom:clamp(88px,15vh,130px);width:230px;left:10px}
      #gpsCanvas{height:142px}
      #gps #gpsResults{max-height:min(230px,calc(100dvh - 380px))}
      #gpsHeader{min-height:50px;padding:6px 7px;gap:6px}
      #gps #gpsSearch{height:38px}
    }
    @media(max-width:680px),(max-height:590px){
      #gps{top:auto;bottom:10px;width:min(238px,calc(100vw - 20px))}
      #gpsCanvas{height:clamp(105px,23vh,142px)}
      #gps #gpsResults{max-height:max(72px,min(216px,calc(100dvh - 340px)))}
      #gpsHeader{min-height:46px;padding:5px 6px;gap:6px}
      #gpsPanel[data-route] #gpsBadge{width:33px;height:34px}
      #gpsPanel[data-route] #gpsHeadline{font-size:17px}
      #gps #gpsSearch,#gpsFooter{height:36px;min-height:36px}
    }
  </style>
  <div id="gps" role="region" aria-label="In-game GPS" hidden>
    <button id="gpsShow" hidden title="Show GPS">${svg('map')}GPS</button>
    <div id="gpsPanel">
      <div id="gpsRide">
        <div id="gpsHeader">
          <div id="gpsBadge">${svg('locate')}</div>
          <div id="gpsCopy"><div id="gpsHeadline"></div><div id="gpsDetail"></div></div>
          ${button('gpsMin', 'Minimize GPS', 'fold')}
        </div>
        <div id="gpsView">
          <canvas id="gpsCanvas" aria-label="Nearby streets and riding direction" role="img"></canvas>
          <div id="gpsLoading" hidden>Waiting for streets…</div>
          <button id="gpsHeading" title="Toggle north up" aria-label="North up" aria-pressed="false">N<span id="gpsNeedle"></span></button>
          <div id="gpsTools">
            ${button('gpsPlus', 'Zoom in', 'plus')}${button('gpsMinus', 'Zoom out', 'minus')}
            ${button('gpsFit', 'Route overview', 'expand')}
          </div>
          <span id="gpsCredit">© OpenStreetMap contributors · Overture</span>
        </div>
        <button id="gpsSearch">${svg('search')}Where to?${svg('arrow')}</button>
        <div id="gpsFooter" hidden>${svg('locate')}<span id="gpsDestination"></span>
          <span id="gpsRemaining"></span>${button('gpsEnd', 'End navigation', 'close')}
        </div>
      </div>
      <div id="gpsPicker" hidden>
        <div id="gpsQuery"><input id="gpsInput" type="text" aria-label="Find a destination" placeholder="Place, street or station" maxlength="80" autocomplete="off" spellcheck="false">
          ${button('gpsClose', 'Close search', 'close')}</div>
        <div id="gpsLegend"></div>
        <div id="gpsResults"></div>
      </div>
    </div>
  </div>`
  globalThis.NycGps = function (root, checkContext) {
    const wrapper = document.createElement('div')
    wrapper.innerHTML = template
    root.append(wrapper)
    const get = (id) => wrapper.querySelector('#gps' + id)
    const gps = get(''),
      panel = get('Panel'),
      picker = get('Picker'),
      input = get('Input'),
      results = get('Results')
    const set = (id, content) => {
      const el = get(id)
      if (el.textContent !== content) el.textContent = content
    }
    const empty = { places: [], districts: [], edges: [] }
    const zoom = [0.24, 0.39, 0.61, 0.92, 1.4]
    const options = { north: false, overview: false, zoom: zoom[2] }
    let point,
      map,
      nav,
      view,
      chosen,
      challenge,
      stations = [],
      entries = [],
      pending,
      arrival,
      timeout
    let folded = false,
      stopped = false,
      lastDraw,
      zoomIndex = 2
    const request = (on) => window.dispatchEvent(new CustomEvent('ziny-gps', { detail: on }))
    const target = () => challenge || chosen
    // Keep the game's full city map accessible without displaying two minimaps.
    const nativeStyle = document.createElement('style')
    nativeStyle.textContent = `
      .here[data-ziny-map] .dial{width:50px!important;height:38px!important;display:grid!important;
        place-items:center;background:#0d2222d9!important;border:1px solid #ffffff3d!important;
        color:white!important;border-radius:12px!important;font:650 13px system-ui!important}
      .here[data-ziny-map] .dial>*{visibility:hidden!important;position:absolute!important}
      .here[data-ziny-map] .dial::after{content:"Map";position:static!important}
      @media(max-width:680px),(max-height:590px){.here[data-ziny-map]{visibility:hidden!important}}
    `
    document.head.append(nativeStyle)
    function compact(on) {
      const here = document.querySelector('.here')
      if (here?.querySelector('button.dial')) here.toggleAttribute('data-ziny-map', on)
    }

    function directions(info, dest) {
      const turn = info?.turn || (dest ? 'direct' : 'locate')
      let title =
        info?.street ||
        document.querySelector('.here .line b')?.textContent?.slice(0, 90) ||
        'On the bike'
      let note = map?.districts.find((d) => contains(d.points, point))?.name || 'Bike Around NYC'
      if (dest) {
        title = info?.distance < 6 ? 'Now' : meters(info?.distance ?? distance(point, dest))
        note = info?.nextStreet || (turn === 'straight' ? dest.name : 'Next intersection')
        if (turn === 'uturn') note = 'Make a U-turn'
        if (turn === 'arrive') {
          title = 'Arrived'
          note = dest.name
        }
        if (turn === 'direct') {
          note = 'Direct bearing'
          title = meters(distance(point, dest))
        }
      }
      const badge = get('Badge')
      if (badge.dataset.turn !== turn) {
        badge.dataset.turn = turn
        badge.innerHTML = svg(turn === 'direct' ? 'straight' : turn)
        badge.setAttribute(
          'aria-label',
          {
            left: 'Turn left',
            right: 'Turn right',
            straight: 'Continue',
            uturn: 'U-turn',
            arrive: 'Arrived',
            direct: 'Direct bearing',
            locate: 'Current street',
          }[turn],
        )
      }
      badge.firstElementChild.style.transform =
        turn === 'direct'
          ? 'rotate(' + (Math.atan2(dest.x - point.x, point.z - dest.z) - point.yaw) + 'rad)'
          : ''
      set('Headline', title)
      set('Detail', note)
      get('Copy').title = title + ' · ' + note
      get('Search').hidden = !!dest
      get('Footer').hidden = !dest
      panel.toggleAttribute('data-route', !!dest)
      get('End').hidden = !!challenge
      set('Destination', dest?.name || '')
      get('Destination').title = dest?.name || ''
      set(
        'Remaining',
        dest && !info?.arrived ? meters(info?.remaining ?? distance(point, dest)) : '',
      )
      get('Fit').hidden = !dest || !view || !!info?.arrived
      if (info?.arrived) options.overview = false
    }

    function draw() {
      pending = null
      gps.hidden = !point
      compact(!!point && !folded && !!view)
      if (!point || folded || !picker.hidden || document.hidden) return
      const dest = target()
      if (
        lastDraw &&
        lastDraw.dest === dest &&
        distance(lastDraw, point) < 0.15 &&
        Math.abs(lastDraw.yaw - point.yaw) < 0.002
      )
        return
      const info = arrival || nav?.guide(point, dest)
      if (chosen && info?.arrived) arrival = info
      directions(info, dest)
      get('Loading').hidden = !!view
      get('Heading').hidden = get('Tools').hidden = get('Credit').hidden = !view
      if (view) {
        const angle = view.draw(point, dest, info, options)
        get('Needle').style.transform = 'rotate(' + -angle + 'rad)'
      }
      get('Heading').setAttribute('aria-pressed', String(options.north || options.overview))
      get('Fit').setAttribute('aria-pressed', String(options.overview))
      get('Plus').disabled = zoomIndex === zoom.length - 1 && !options.overview
      get('Minus').disabled = zoomIndex === 0 && !options.overview
      lastDraw = { x: point.x, z: point.z, yaw: point.yaw, dest }
    }
    function redraw(force = true) {
      if (stopped) return
      if (force) lastDraw = null
      if (!pending) pending = requestAnimationFrame(draw)
    }
    function resize() {
      redraw()
    }
    function fold(value) {
      folded = value
      panel.hidden = value
      get('Show').hidden = !value
      redraw()
    }
    get('Min').onclick = () => fold(true)
    get('Show').onclick = () => fold(false)
    get('Heading').onclick = () => {
      options.north = options.overview ? false : !options.north
      options.overview = false
      redraw()
    }
    get('Fit').onclick = () => {
      options.overview = !options.overview
      redraw()
    }
    function changeZoom(delta) {
      if (!options.overview) zoomIndex = Math.max(0, Math.min(zoom.length - 1, zoomIndex + delta))
      options.zoom = zoom[zoomIndex]
      options.overview = false
      redraw()
    }
    get('Plus').onclick = () => changeZoom(1)
    get('Minus').onclick = () => changeZoom(-1)
    get('End').onclick = () => {
      arrival = chosen = null
      options.overview = false
      redraw()
    }
    function closePicker() {
      picker.hidden = true
      get('Ride').hidden = false
      input.value = ''
      results.replaceChildren()
      redraw()
    }
    function renderResults() {
      if (!point || picker.hidden) return
      const matches = search(entries, input.value, point)
      set(
        'Legend',
        input.value.trim() ? 'Matches · Direct distance' : 'Explore NYC · Direct distance',
      )
      results.replaceChildren()
      results.scrollTop = 0
      if (!matches.length) {
        const p = document.createElement('p')
        p.textContent = 'No match. Try a street name or an intersection.'
        results.append(p)
      }
      for (const row of matches) {
        const item = document.createElement('button')
        item.innerHTML = svg('locate') + '<span><span></span><small></small></span><small></small>'
        item.querySelector('span span').textContent = row.name
        item.querySelector('span small').textContent = row.kind
        item.lastChild.textContent = meters(distance(point, row))
        item.title = row.name + ' · Straight-line distance'
        item.onclick = () => {
          if (challenge) return
          arrival = null
          const { name, x, z, y, kind } = row
          chosen = { name, x, z, y, area: kind === 'Neighborhood' || kind === 'Landmark' }
          options.overview = false
          closePicker()
        }
        results.append(item)
      }
    }
    get('Search').onclick = () => {
      if (challenge) return
      picker.hidden = false
      get('Ride').hidden = true
      renderResults()
      input.focus()
    }
    input.oninput = renderResults
    get('Close').onclick = closePicker
    // Do not let typing a place name steer, open the game map or pause the game.
    function keyboard(e) {
      if (picker.hidden || !picker.contains(root.activeElement)) return
      e.stopImmediatePropagation()
      if (e.type !== 'keydown' || e.isComposing) return
      if (e.key === 'Escape') {
        e.preventDefault()
        closePicker()
      }
      if (e.key === 'Enter' && root.activeElement === input) {
        e.preventDefault()
        results.querySelector('button')?.click()
      }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault()
        const current = root.activeElement
        if (current === input) results.querySelector('button')?.focus()
        else if (current.parentElement === results) {
          if (e.key === 'ArrowUp') (current.previousElementSibling ?? input).focus()
          else current.nextElementSibling?.focus()
        }
      }
    }
    function outside(e) {
      if (!picker.hidden && !e.composedPath().includes(gps)) closePicker()
    }
    function buildIndex() {
      entries = index(map || empty, stations)
      renderResults()
      redraw()
    }
    function streets(e) {
      if (map) return
      const data = globalThis.NycStreets.parse(e.detail)
      if (!data) return
      map = data
      nav = new globalThis.NycNavigator(map.nodes, map.edges)
      view = new globalThis.NycMap(get('Canvas'), map, nav)
      buildIndex()
    }
    function stops(e) {
      if (stations.length) return
      stations = globalThis.NycTerrain.stations(e.detail)
      if (stations.length) buildIndex()
    }
    function stale() {
      point = null
      gps.hidden = true
      compact(false)
      lastDraw = null
      if (!picker.hidden) closePicker()
    }
    function position(e) {
      if (!checkContext()) return
      const p = globalThis.NycTerrain.extract(e.detail)
      clearTimeout(timeout)
      if (!p?.riding || p.paused) return stale()
      point = p
      timeout = setTimeout(stale, 1800)
      redraw(false)
    }
    const handlers = {
      'ziny-stops': stops,
      'ziny-state': position,
      'ziny-map': streets,
      keydown: keyboard,
      keyup: keyboard,
      keypress: keyboard,
      pointerdown: outside,
      resize,
    }
    function dispose() {
      if (stopped) return
      stopped = true
      for (const [name, fn] of Object.entries(handlers)) window.removeEventListener(name, fn, true)
      clearTimeout(timeout)
      cancelAnimationFrame(pending)
      request(false)
      compact(false)
      nativeStyle.remove()
      wrapper.remove()
      entries = stations = []
      point = view = map = nav = chosen = challenge = lastDraw = null
    }
    for (const [name, fn] of Object.entries(handlers)) window.addEventListener(name, fn, true)
    request(true)
    return {
      guiding: () => !stopped && !folded && !!point && !!view && !!challenge,
      follow(next) {
        if (stopped || challenge === next) return
        challenge = next
        if (next) {
          arrival = chosen = null
          closePicker()
          fold(false)
        }
        options.overview = false
        redraw()
      },
      dispose,
    }
  }
})()
