/* Колесо подарков: крутить можно раз в день (сутки по Москве).
   Что выпало, решает скрипт Google (action "spin") — сайт только крутит колесо и показывает приз.
   Шансы и скидки — в скрипте (WHEEL_PRIZES), правила для покупателя — в index.html. */
(function wheel() {
  const box = $("#wheel");
  if (!box) return;

  // секторы по часовой стрелке от указателя: треть — вещи, две трети — промокоды
  const SECTORS = ["tee", "promo", "promo", "hoodie", "promo", "promo", "jeans", "promo", "promo",
                   "tee", "promo", "promo", "hoodie", "promo", "promo", "jeans", "promo", "promo"];
  const LABEL = { tee: "Футболка", hoodie: "Худи", jeans: "Джинсы", promo: "Промокод" };
  const N = SECTORS.length, STEP = 360 / N;
  const RIM = 474, HUB = 172, ICON_R = 392, LABEL_R = 266;
  const SPEED = .72;                     // градусов за миллисекунду — два оборота в секунду
  const KEY = "ga_spin";

  /* ---------- рисунок ---------- */
  const pt = (r, deg) => {
    const a = deg * Math.PI / 180;
    return `${(r * Math.sin(a)).toFixed(2)} ${(-r * Math.cos(a)).toFixed(2)}`;
  };
  const wedge = (() => {
    const a = -STEP / 2, b = STEP / 2;
    return `M${pt(HUB, a)}L${pt(RIM, a)}A${RIM} ${RIM} 0 0 1 ${pt(RIM, b)}L${pt(HUB, b)}A${HUB} ${HUB} 0 0 0 ${pt(HUB, a)}Z`;
  })();

  // значки в рамке 100×100 с центром в 0,0
  const ICONS = {
    tee: `<path d="M-17-36Q0-26 17-36L40-27 50-5 35 1 31-9 31 38-31 38-31-9-35 1-50-5-40-27Z"/>
      <path class="d" d="M-17-36Q0-16 17-36M-31-9Q-33-18-38-25M31-9Q33-18 38-25"/>`,
    hoodie: `<path d="M-15-30-35-22Q-45-10-48 31L-37 33-31 2-31 42 31 42 31 2 37 33 48 31Q45-10 35-22L15-30Z"/>
      <path d="M-15-30Q-21-50 0-50 21-50 15-30Q8-20 0-20-8-20-15-30Z"/>
      <path class="d" d="M-9-31Q0-40 9-31M-5-21-6-8M5-21 6-8M-18 14H18L22 30H-22Z"/>`,
    jeans: `<path d="M-25-46H25L31 46H8L0-12-8 46H-31Z"/>
      <path class="d" d="M-26-37H26M0-37V-12M-23-37Q-19-25-28-23M23-37Q19-25 28-23M-15-46V-37M15-46V-37"/>`,
    promo: `<path d="M-40-26H40Q45-26 45-21V-8A8 8 0 0 0 45 8V21Q45 26 40 26H-40Q-45 26-45 21V8A8 8 0 0 0-45-8V-21Q-45-26-40-26Z"/>
      <path class="d" d="M24-20V20" stroke-dasharray="5 5"/>
      <path class="d" d="M3-14-17 14"/><circle class="d" cx="-14" cy="-10" r="5"/><circle class="d" cx="0" cy="10" r="5"/>`
  };

  function discSVG() {
    const sectors = SECTORS.map((s, i) => `<g class="wsec" data-sec="${i}" transform="rotate(${(i * STEP).toFixed(3)})">
      <path class="ws" d="${wedge}"/>
      <g class="wi" transform="translate(0 ${-ICON_R}) scale(${s === "promo" ? .92 : .9})">${ICONS[s]}</g>
      <text class="wl" transform="translate(0 ${-LABEL_R}) rotate(-90)" text-anchor="middle" dominant-baseline="central">${esc(LABEL[s])}</text>
    </g>`).join("");
    return `<svg viewBox="-530 -530 1060 1060" aria-hidden="true">
      <circle r="500" class="wrim"/>
      <circle r="${RIM}" class="wrim-in"/>
      ${sectors}
    </svg>`;
  }

  const stage = $("#wheelStage");
  stage.insertAdjacentHTML("afterbegin", `<div class="wheel-disc" id="wheelDisc">${discSVG()}</div>`);
  const disc = $("#wheelDisc"), ptr = $("#wheelPtr"), btn = $("#wheelGo"), hub = $("#wheelHub");
  const note = $("#wheelNote"), card = $("#wheelWin");

  /* ---------- состояние ---------- */
  const wid = (() => {
    let w = store.get("ga_wid", "");
    if (typeof w !== "string" || !/^[a-f0-9]{16,40}$/.test(w)) {
      const a = new Uint8Array(12);
      crypto.getRandomValues(a);
      w = [...a].map(b => b.toString(16).padStart(2, "0")).join("");
      store.set("ga_wid", w);
    }
    return w;
  })();
  const winOk = w => w && typeof w.code === "string" && (w.kind === "item" ? !!w.type : w.value > 0) && w.until > 0;
  let state = store.get(KEY, null);
  if (!state || !winOk(state.win)) state = null;
  let angle = 0, spinning = false, lastSec = -1, lastTick = 0, msg = "", msgBad = false, timer = 0;

  const ready = () => !state || Date.now() >= state.next;
  const giftName = t => (GIFTS[t] || [CATEGORIES[t] || t])[0];
  const giftAcc = t => (GIFTS[t] || [0, (CATEGORIES[t] || t).toLowerCase()])[1];
  const prizeText = w => w.kind === "item" ? `${giftName(w.type)} в подарок` : `Промокод −${w.kind === "pct" ? w.value + "%" : rub(w.value)}`;
  const dateText = t => new Date(t - 1000).toLocaleDateString("ru-RU", { day: "numeric", month: "long", timeZone: "Europe/Moscow" });
  const clock = ms => {
    const s = Math.max(0, Math.ceil(ms / 1000));
    return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map(n => String(n).padStart(2, "0")).join(":");
  };

  /* ---------- вращение ---------- */
  const secAt = a => Math.floor((((-a % 360) + 360 + STEP / 2) % 360) / STEP);
  function paint() {
    disc.style.transform = `rotate(${angle.toFixed(2)}deg)`;
    const sec = secAt(angle);
    if (sec !== lastSec) {
      lastSec = sec;
      // указатель цепляется за границу сектора
      const now = performance.now();
      if (spinning && now - lastTick > 45 && ptr.animate) {
        lastTick = now;
        ptr.animate([{ transform: "rotate(-18deg)" }, { transform: "rotate(0deg)" }], { duration: 150, easing: "ease-out" });
      }
    }
  }
  function mark(i) {
    $$(".wsec", disc).forEach(g => g.classList.toggle("on", +g.dataset.sec === i));
  }
  // сектор под приз: вещь — её раздел, иначе любой промокод
  function sectorFor(w, random) {
    const want = w.kind === "item" && SECTORS.includes(w.type) ? w.type : "promo";
    const list = SECTORS.map((s, i) => s === want ? i : -1).filter(i => i >= 0);
    return random ? list[Math.floor(Math.random() * list.length)] : list[0];
  }
  // угол колеса, при котором сектор i стоит под указателем; jitter — не ровно по центру
  const angleFor = (i, jitter) => (((-(i * STEP + jitter)) % 360) + 360) % 360;

  function spin() {
    if (spinning || !ready()) return;
    spinning = true;
    msg = "";
    mark(-1);
    render();
    let result = null;
    api({ action: "spin", wid }).then(r => { result = { r }; }, err => { result = { err }; });

    let phase = "go", vel = 0, last = performance.now();
    const t0 = last;
    let a0 = 0, dist = 0, dur = 0, tStop = 0, sec = -1;
    const frame = now => {
      const dt = Math.min(50, now - last);
      last = now;
      if (phase === "go") {
        vel = Math.min(SPEED, vel + SPEED * dt / 450);
        angle += vel * dt;
        if (result && now - t0 > 900 && vel >= SPEED) {
          const win = winOf(result);
          sec = win ? sectorFor(win, true) : -1;
          const target = sec >= 0 ? angleFor(sec, (Math.random() * 2 - 1) * STEP * .32) : Math.random() * 360;
          a0 = angle;
          dist = 360 * (sec >= 0 ? 3 : 1) + (((target - a0) % 360) + 360) % 360;
          // плавная остановка: начальная скорость кубической кривой совпадает с текущей
          dur = 3 * dist / SPEED;
          tStop = now;
          phase = "stop";
        }
      } else {
        const s = Math.min(1, (now - tStop) / dur);
        angle = a0 + dist * (1 - Math.pow(1 - s, 3));
        if (s >= 1) { paint(); return finish(result, sec); }
      }
      paint();
      requestAnimationFrame(frame);
    };
    if (!reducedMotion) return requestAnimationFrame(frame);
    // без анимации: ждём ответ и сразу ставим колесо на приз
    (function wait() {
      if (!result) return setTimeout(wait, 100);
      const win = winOf(result);
      sec = win ? sectorFor(win, true) : -1;
      if (sec >= 0) angle = angleFor(sec, 0);
      paint();
      finish(result, sec);
    })();
  }

  // приз из ответа скрипта: новый или тот, что уже выпал сегодня
  function winOf(res) {
    if (res.r && winOk(res.r.win)) return res.r.win;
    const d = res.err && res.err.data;
    return d && d.error === "spun" && winOk(d.win) ? d.win : null;
  }

  function finish(res, sec) {
    spinning = false;
    const win = winOf(res);
    const data = res.r || (res.err && res.err.data) || {};
    if (win) {
      state = { next: Number(data.next) || nextMidnight(), win, sec };
      store.set(KEY, state);
      mark(sec);
      msg = data.error === "spun" ? "Сегодня колесо уже крутили — вот ваш приз." : "";
      msgBad = false;
      render();
      // сначала даём увидеть, где остановилось колесо, потом показываем приз
      setTimeout(() => card.scrollIntoView({ block: "nearest", behavior: reducedMotion ? "auto" : "smooth" }), reducedMotion ? 0 : 900);
      return;
    }
    const err = data.error;
    msgBad = true;
    msg = err === "busy" ? "Колесо сейчас крутят слишком многие. Попробуйте через минуту."
      : err ? "Колесо пока не работает. Загляните чуть позже."
      : "Не получилось связаться с сервером. Проверьте интернет и попробуйте ещё раз.";
    render();
  }

  // полночь по Москве — запасной вариант, если скрипт не прислал время
  function nextMidnight() {
    const MSK = 3 * 3600e3, DAY = 864e5;
    return (Math.floor((Date.now() + MSK) / DAY) + 1) * DAY - MSK;
  }

  /* ---------- приз и кнопки ---------- */
  function cardHTML(w) {
    const applied = promo && promo.code === w.code;
    const item = w.kind === "item";
    return `<p class="micro">Ваш приз</p>
      <h3>${esc(prizeText(w))}</h3>
      <div class="win-code"><b>${esc(w.code)}</b><button class="linkbtn" type="button" data-win-copy>Скопировать</button></div>
      <p>${item
        ? `Добавьте в корзину ${esc(giftAcc(w.type))} любой модели и оформите заказ с этим промокодом: одна вещь будет бесплатной, оплатите только доставку ${rub(DELIVERY)}.`
        : "Скидка на товары в заказе."} Промокод одноразовый, действует до ${esc(dateText(w.until))} включительно.</p>
      <button class="btn full" type="button" data-win-use${applied && !item ? " disabled" : ""}>${item ? `Выбрать ${esc(giftAcc(w.type))}` : applied ? "Промокод применён" : "Применить к заказу"}</button>`;
  }

  function render() {
    const ok = ready();
    btn.disabled = hub.disabled = spinning || !ok;
    btn.textContent = spinning ? "Крутится…" : "Крутить колесо";
    const showWin = state && state.win.until > Date.now();
    card.hidden = !showWin;
    if (showWin) card.innerHTML = cardHTML(state.win);
    note.classList.toggle("bad", msgBad && !!msg);
    note.textContent = msg || (spinning ? "" : ok ? "Одна попытка в день" : `Следующая попытка через ${clock(state.next - Date.now())}`);
    clearInterval(timer);
    if (!ok && !spinning) timer = setInterval(() => {
      if (ready()) { msg = ""; mark(-1); return render(); }
      if (!msg) note.textContent = `Следующая попытка через ${clock(state.next - Date.now())}`;
    }, 1000);
  }

  btn.addEventListener("click", spin);
  hub.addEventListener("click", spin);
  card.addEventListener("click", e => {
    const w = state && state.win;
    if (!w) return;
    const copy = e.target.closest("[data-win-copy]");
    if (copy) {
      const done = () => { copy.textContent = "Скопировано"; setTimeout(() => { copy.textContent = "Скопировать"; }, 1600); };
      if (navigator.clipboard) navigator.clipboard.writeText(w.code).then(done, () => {});
      return;
    }
    if (!e.target.closest("[data-win-use]")) return;
    if (w.kind === "item") {
      setPromo({ code: w.code, kind: "item", value: 0, type: w.type });
      setFilter(CATEGORIES[w.type] ? w.type : "all");
      $("#catalog").scrollIntoView({ block: "start" });
      toast(`Промокод применён: добавьте в корзину ${giftAcc(w.type)}`);
      return;
    }
    setPromo({ code: w.code, kind: w.kind, value: w.value });
    toast(`Промокод ${w.code} применён`);
    render();
  });

  // сегодняшний приз: колесо стоит на нём, как его оставили
  if (state && !ready()) {
    const first = sectorFor(state.win, false);
    const sec = Number.isInteger(state.sec) && SECTORS[state.sec] === SECTORS[first] ? state.sec : first;
    angle = angleFor(sec, 0);
    mark(sec);
  }
  paint();
  render();
})();
