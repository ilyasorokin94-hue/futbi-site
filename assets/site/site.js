/* ФУТБИ: поведение страницы. Подключается с defer, настройки (телефон, чаты, документы, метрика) лежат в index.html → window.FB_CFG.
   Без этого файла страница остаётся читаемой: тексты, цены, ссылки меню и телефон есть в разметке. */
(() => {
  'use strict';
  const CFG = window.FB_CFG || {};
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const goal = n => { try { if (window.ym && CFG.metrika) ym(+CFG.metrika, 'reachGoal', n); } catch (e) { /* счётчик не мешает сайту */ } };
  const setLabel = (btn, text) => { (btn.querySelector('.lbl') || btn).textContent = text; };
  const digits = v => v.replace(/\D/g, '');

  /* одна перерисовка на кадр для всего, что зависит от прокрутки */
  const frame = fn => { let on = false; return () => { if (!on) { on = true; requestAnimationFrame(() => { on = false; fn(); }); } }; };
  /* fn вызывается при прокрутке, только пока блок рядом с экраном */
  function whileNear(el, fn) {
    const run = frame(fn); let near = false;
    new IntersectionObserver(es => { near = es[es.length - 1].isIntersecting; if (near) run(); }, {rootMargin: '50% 0px'}).observe(el);
    addEventListener('scroll', () => { if (near) run(); }, {passive: true});
  }

  /* ===== Группы: единственное место с расписанием и ценами для скриптов =====
     Те же цифры в разметке index.html: раздел «Цены», вопросы, schema.org. Меняете здесь, поменяйте и там. */
  const O = {days: 'Пн, Ср, Пт', price: '15 000', per: '1 250', week: 3};
  const GROUPS = {
    '4-6':   {age: '4–6', stage: 'Мяч и пространство', focus: 'я и мяч', days: 'Вт, Чт', price: '12 000', per: '1 500', week: 2, dur: 60,
              tasks: ['Цветные ворота', 'Перейди реку', 'Открытые ворота', 'Футбольный фестиваль']},
    '7-8':   {...O, age: '7–8', stage: 'Мяч и соперник', focus: 'я, мяч, соперник', dur: 60,
              tasks: ['Сохрани владение', 'Выиграй 1 на 1', 'Два против одного', 'Открой линию передачи']},
    '9-10':  {...O, age: '9–10', stage: 'Партнёр и выбор', focus: 'решение и взаимодействие', dur: 70,
              tasks: ['Посмотри до получения', 'Выход из-под давления', 'Давление и подстраховка', 'Создай преимущество']},
    '11-12': {...O, age: '11–12', stage: 'Групповые взаимодействия', wait: true}
  };
  const daysText = g => g.days.replace(/, ([^,]*)$/, ' и $1');

  /* ===== Настройки: чаты, документы, реквизиты ===== */
  ['wa', 'tg', 'max'].forEach(k => $$('.ms-' + k).forEach(a => {
    if (!CFG[k]) return;
    a.href = CFG[k]; a.target = '_blank'; a.rel = 'noopener'; a.addEventListener('click', () => goal('msg'));
  }));
  $$('[data-doc]').forEach(a => {
    const url = CFG[a.dataset.doc], part = a.closest('li, [data-doc-part]');
    if (url) { a.href = url; a.target = '_blank'; a.rel = 'noopener'; } else if (part) part.hidden = true;
  });
  $$('[data-req]').forEach(el => { if (CFG.req) { el.textContent = CFG.req; el.hidden = false; } });
  document.addEventListener('click', e => { if (e.target.closest('a[href^="tel:"]')) goal('call'); });

  /* ===== Шапка и меню ===== */
  (() => {
    const stage = $('[data-stage]'), menu = $('[data-menu]', stage), burger = $('[data-toggle]', stage);
    const onScroll = frame(() => stage.classList.toggle('is-scrolled', scrollY > 30));
    addEventListener('scroll', onScroll, {passive: true}); onScroll();
    const set = on => {
      stage.classList.toggle('menu-on', on); menu.inert = !on;
      burger.setAttribute('aria-expanded', on); burger.setAttribute('aria-label', on ? 'Закрыть меню' : 'Меню');
      document.documentElement.style.overflow = on ? 'hidden' : '';
      if (on) setTimeout(() => $('a', menu).focus({preventScroll: true}), 60); else burger.focus({preventScroll: true});
    };
    burger.addEventListener('click', () => set(!stage.classList.contains('menu-on')));
    /* меню закрывается раньше, чем сработает ссылка или окно записи */
    menu.addEventListener('click', e => { if (e.target.closest('a, button')) set(false); }, true);
    stage.addEventListener('keydown', e => { if (e.key === 'Escape' && stage.classList.contains('menu-on')) set(false); });
    matchMedia('(min-width:1101px)').addEventListener('change', e => { if (e.matches && stage.classList.contains('menu-on')) set(false); });

    const links = $$('.hd-nav a', stage);
    const io = new IntersectionObserver(es => es.forEach(e => {
      if (e.isIntersecting) links.forEach(a => { if (a.hash === '#' + e.target.id) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
    }), {rootMargin: '-45% 0px -50% 0px'});
    links.forEach(a => { const s = $(a.hash); if (s) io.observe(s); });
  })();

  /* ===== Телефон: маска +7 (999) 123-45-67, символы маски стираются вместе с цифрой ===== */
  function maskPhone(inp) {
    let prev = '';
    const fmt = d => {
      if (!d) return '';
      if (d[0] === '8') d = '7' + d.slice(1);
      if (d[0] !== '7') d = '7' + d;
      if (d.length > 11 && d[1] === '8') d = '7' + d.slice(2);
      d = d.slice(0, 11);
      return '+7' + (d.length > 1 ? ' (' + d.slice(1, 4) : '') + (d.length >= 4 ? ')' : '') + (d.length > 4 ? ' ' + d.slice(4, 7) : '')
        + (d.length > 7 ? '-' + d.slice(7, 9) : '') + (d.length > 9 ? '-' + d.slice(9, 11) : '');
    };
    inp.addEventListener('input', e => {
      let d = digits(inp.value);
      const del = (e.inputType || '').startsWith('delete');
      if (del && d === prev && d) d = d.slice(0, -1);
      inp.value = del && d.length <= 1 ? '' : fmt(d);
      prev = digits(inp.value);
    });
    inp.addEventListener('blur', () => { if (digits(inp.value).length <= 1) { inp.value = ''; prev = ''; } });
  }

  /* ===== Отправка заявки: {ok} или {ok:false, error}. Ответа ждём не дольше 25 секунд ===== */
  async function send(data) {
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 25000);
    try {
      const r = await fetch(CFG.lead, {method: 'POST', signal: stop.signal, headers: {'Content-Type': 'text/plain;charset=utf-8'},
        body: JSON.stringify({...data, page: location.href, source: 'futbi-site', _t: Math.round(performance.now())})});
      const j = await r.json().catch(() => ({}));
      if (r.ok && j.success === true) { goal('lead'); return {ok: true}; }
      return {ok: false, error: r.status === 429 ? 'many' : j.error === 'phone' ? 'phone' : 'net'};
    } catch (e) { return {ok: false, error: 'net'}; } finally { clearTimeout(timer); }
  }
  const FAIL = {
    net: 'Заявка не отправилась: похоже, пропала связь. Нажмите кнопку ещё раз или позвоните нам:',
    many: 'Мы уже получили от вас несколько заявок. Если что-то срочное, позвоните:',
    phone: 'Проверьте номер телефона и отправьте ещё раз или позвоните нам:'
  };
  /* ошибка появляется над кнопкой, всё введённое остаётся на месте */
  function showFail(box, error) { box.hidden = !error; if (error) $('span', box).textContent = FAIL[error]; }
  async function submit(btn, box, data) {
    showFail(box); btn.disabled = true; btn.classList.add('busy');
    const res = await send(data);
    btn.disabled = false; btn.classList.remove('busy');
    if (!res.ok) { showFail(box, res.error); btn.focus({preventScroll: true}); }
    return res.ok;
  }

  /* ===== Первый экран: возраст подставляется в подсказку и в окно записи ===== */
  $$('[data-agepick]').forEach(group => {
    const sec = group.closest('section'), out = $('[data-ageout]', sec), cta = $('[data-quiz]', sec), btns = $$('[data-age]', group);
    btns.forEach(btn => btn.addEventListener('click', () => {
      const key = btn.dataset.age, g = GROUPS[key];
      const text = {stage: g.stage, days: daysText(g), time: g.wait ? 'набор по наполняемости' : 'время подберём при записи', dur: g.wait ? 'позовём первыми' : g.dur + ' минут'};
      btns.forEach(b => b.setAttribute('aria-pressed', b === btn));
      cta.dataset.quiz = key; out.classList.add('has');
      $$('[data-k]', out).forEach(el => { el.textContent = text[el.dataset.k]; if (!calm) { el.classList.remove('flip'); void el.offsetWidth; el.classList.add('flip'); } });
    }));
  });

  /* ===== Метод: стопка карточек. Карточка прилипает, когда докручена до низа, следующая наезжает сверху ===== */
  (() => {
    const sec = $('#method'), cards = $$('.ms-c', sec), steps = $$('.ms-loop li', sec);
    let tops = [], phone = false, vh = innerHeight;
    function measure() {
      phone = innerWidth <= 760; vh = innerHeight;
      const hs = cards.map(c => c.offsetHeight), wide = innerWidth > 960;
      /* телефон: точку прилипания считает CSS от --h, чтобы панель Safari не дёргала карточки */
      cards.forEach((c, i) => { c.style.setProperty('--h', hs[i] + 'px'); c.style.top = phone ? '' : Math.min((wide ? 118 : 84) + i * (wide ? 16 : 10), vh - hs[i] - 16) + 'px'; });
      tops = cards.map(c => parseFloat(getComputedStyle(c).top) || 0);
      cards.forEach((c, i) => { c.style.transformOrigin = phone ? `50% ${Math.round(vh / 2 - tops[i])}px` : ''; });
      update();
    }
    function update() {
      const y = cards.map(c => c.getBoundingClientRect().top);
      let active = 0; y.forEach((t, i) => { if (t < vh * .55) active = i; });
      if (!calm) cards.forEach((c, i) => {
        const next = y[i + 1];
        const p = next === undefined ? 0 : Math.min(1, Math.max(0, phone ? 1 - (next - 80) / (vh - 96) : 1 - (next - tops[i + 1]) / (vh * .7)));
        c.style.transform = p ? `scale(${(1 - p * .07).toFixed(4)})` : ''; c.style.setProperty('--dim', (p * .55).toFixed(3));
      });
      const cur = active >= 1 ? Math.min(active - 1, 3) : -1;
      steps.forEach((li, i) => { li.classList.toggle('on', i === cur); li.classList.toggle('done', i < cur); });
    }
    const re = frame(measure);
    new ResizeObserver(re).observe($('.ms-stack', sec)); addEventListener('resize', re);
    whileNear(sec, update);
    /* полосы карты развития дорастают при появлении */
    if (!calm) {
      const bars = $$('.ms-bar i', sec); bars.forEach(b => b.style.setProperty('--g', 0));
      new IntersectionObserver((es, io) => { if (es.some(e => e.isIntersecting)) { io.disconnect(); bars.forEach((b, k) => setTimeout(() => b.style.setProperty('--g', 1), k * 90)); } }, {threshold: .4}).observe($('.ms-bars', sec));
    }
  })();

  /* ===== Группы: билет по возрасту ===== */
  (() => {
    const tabs = $$('.gd-seg [data-g]'), ticket = $('#gd-ticket'), cta = $('#gd-cta');
    const field = (t, d) => `<div><dt>${t}</dt><dd>${d}</dd></div>`;
    function fill(key) {
      const g = GROUPS[key];
      $('#gd-age').innerHTML = `${g.age}<small>лет</small>`; $('#gd-stage').textContent = g.stage;
      cta.dataset.quiz = key;
      if (g.wait) {
        $('#gd-fields').innerHTML = field('Статус', 'Лист ожидания') + field('Старт', 'По набору');
        $('#gd-prog').textContent = `Группу ${g.age} лет собираем по наполняемости: ${g.days}, ${g.price} ₽ в месяц. Оставьте контакт, позовём первыми.`;
        $('#gd-k').textContent = 'Место в группе'; $('#gd-sum').textContent = 'Бронь'; $('#gd-per').textContent = 'Без оплаты, просто оставьте контакт';
        setLabel(cta, 'Оставить контакт');
      } else {
        $('#gd-fields').innerHTML = field('Дни', g.days) + field('Время', 'подберём') + field('Занятие', g.dur + ' мин') + field('Группа', 'до 10 детей');
        $('#gd-prog').innerHTML = `<b>Первый месяц:</b> ${g.tasks.map(t => `«${t}»`).join(', ')}. Акцент этапа: ${g.focus}.`;
        $('#gd-k').textContent = 'В месяц'; $('#gd-sum').textContent = g.price + ' ₽'; $('#gd-per').textContent = `${g.week} тренировки в неделю, ≈ ${g.per} ₽ за занятие, первая бесплатно`;
        setLabel(cta, 'Записаться в эту группу');
      }
    }
    function show(tab) {
      tabs.forEach(t => { t.setAttribute('aria-selected', t === tab); t.tabIndex = t === tab ? 0 : -1; });
      cta.dataset.quiz = tab.dataset.g; // сразу: кнопку могут нажать раньше, чем сменится билет
      if (calm) return fill(tab.dataset.g);
      ticket.classList.add('out'); setTimeout(() => { fill(tab.dataset.g); ticket.classList.remove('out'); }, 220);
    }
    tabs.forEach((t, i) => {
      t.addEventListener('click', () => show(t));
      t.addEventListener('keydown', e => {
        const n = tabs.length, j = {ArrowRight: (i + 1) % n, ArrowDown: (i + 1) % n, ArrowLeft: (i - 1 + n) % n, ArrowUp: (i - 1 + n) % n, Home: 0, End: n - 1}[e.key];
        if (j !== undefined) { e.preventDefault(); tabs[j].focus(); show(tabs[j]); }
      });
    });
  })();

  /* ===== Родителям: карточка прогресса переворачивается ===== */
  (() => {
    const card = $('#pa-card'), btn = $('#pa-flip');
    btn.addEventListener('click', () => {
      const on = card.classList.toggle('flip');
      btn.setAttribute('aria-pressed', on); $('.pa-front', card).setAttribute('aria-hidden', on); $('.pa-back', card).setAttribute('aria-hidden', !on);
      setLabel(btn, on ? 'Показать лицевую сторону' : 'Перевернуть карточку');
    });
  })();

  /* ===== Вопросы тренерам: на телефоне ответы раскрываются по нажатию, первый открыт ===== */
  (() => {
    const mq = matchMedia('(max-width:760px)'), qs = $$('.v-coaches-b__qa .q');
    const set = (q, open) => { q.setAttribute('aria-expanded', open); q.nextElementSibling.classList.toggle('shut', !open); };
    const mode = () => qs.forEach((q, i) => {
      if (mq.matches) { q.setAttribute('role', 'button'); q.tabIndex = 0; set(q, i === 0); }
      else { ['role', 'tabindex', 'aria-expanded'].forEach(a => q.removeAttribute(a)); q.nextElementSibling.classList.remove('shut'); }
    });
    qs.forEach(q => {
      q.addEventListener('click', () => { if (mq.matches) set(q, q.getAttribute('aria-expanded') !== 'true'); });
      q.addEventListener('keydown', e => { if (mq.matches && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); q.click(); } });
    });
    mode(); mq.addEventListener('change', mode);
  })();

  /* ===== Путь ребёнка: мяч идёт за прокруткой ===== */
  (() => {
    const field = $('#vpc-field'), ball = $('#vpc-ball'), stops = $$('.v-path-c__st', field);
    whileNear(field, () => {
      /* сначала все замеры, потом запись */
      const r = field.getBoundingClientRect(), run = ball.parentElement.clientHeight - ball.offsetHeight, half = ball.offsetHeight / 2;
      const at = stops.map(s => s.getBoundingClientRect().top), p = Math.min(1, Math.max(0, (innerHeight * .55 - r.top) / r.height));
      ball.style.transform = `translateY(${(p * run).toFixed(1)}px)`;
      ball.firstElementChild.style.transform = `rotate(${Math.round(p * 900)}deg)`;
      stops.forEach((s, i) => s.classList.toggle('on', r.top + 2 + p * run + half >= at[i] - 40));
    });
  })();

  /* ===== Где занимаемся: стрелка на текущий месяц (ноябрь–март зал, апрель–октябрь поле) ===== */
  (() => {
    const month = new Date().getMonth(), hall = [10, 11, 0, 1, 2].includes(month);
    $('.v-where-e__dial .nd').style.transform = `rotate(${month * 30 + 15}deg)`;
    $$('.v-where-e__dial .ml').forEach((t, i) => t.classList.toggle('cur', i === month));
    $('#vwe-now').textContent = hall ? 'зал' : 'поле'; $('#vwe-sub').textContent = hall ? 'школа №2200' : 'поле школы №2200';
  })();

  /* ===== Цены: переключатель возраста в чеке ===== */
  (() => {
    const sec = $('#prices'), chips = $$('.sw .chip', sec);
    chips.forEach(btn => btn.addEventListener('click', () => {
      chips.forEach(b => b.setAttribute('aria-pressed', b === btn));
      $$('.rc-b', sec).forEach(b => { b.hidden = b.dataset.a !== btn.dataset.a; if (!b.hidden && !calm) { b.classList.remove('pr-in'); void b.offsetWidth; b.classList.add('pr-in'); } });
    }));
  })();

  /* ===== Форма «Перезвоните мне» ===== */
  $$('form[data-sf]').forEach(form => {
    const els = $$('[data-f]', form), by = n => $(`[data-f="${n}"]`, form), ok = $('[data-ok]', form), pick = {};
    const RULES = {name: el => !!el.value.trim(), phone: el => digits(el.value).length === 11, consent: el => el.checked};
    let tried = false;
    const check = el => { const good = RULES[el.dataset.f](el); el.closest('.fld').classList.toggle('invalid', !good); el.setAttribute('aria-invalid', !good); return good; };
    maskPhone(by('phone'));
    els.forEach(el => ['input', 'change', 'blur'].forEach(ev => el.addEventListener(ev, () => { if (tried) check(el); })));
    ['age', 'when'].forEach(key => { const chips = $$(`[data-${key}]`, form);
      chips.forEach(c => c.addEventListener('click', () => {
        const on = c.getAttribute('aria-pressed') !== 'true';
        chips.forEach(x => x.setAttribute('aria-pressed', x === c && on)); pick[key] = on ? c.dataset[key] : '';
      })); });
    form.addEventListener('submit', async e => {
      e.preventDefault(); tried = true;
      const bad = els.filter(el => !check(el)); if (bad.length) return bad[0].focus();
      const name = by('name').value.trim();
      if (!await submit($('[data-submit]', form), $('[data-err]', form), {name, phone: by('phone').value, age: pick.age || '', when: pick.when || '', _hp: $('[data-hp]', form).value})) return;
      $('[data-name]', ok).textContent = ', ' + name;
      $('[data-fields]', form).hidden = true; ok.hidden = false; $('h3', ok).focus();
    });
  });

  /* ===== Окно записи: возраст → время → контакт. Открывает любая кнопка с data-quiz (значение — возраст, если он уже известен) ===== */
  (() => {
    const quiz = $('#quiz'), phone = $('#qPhone'), name = $('#qName'), consent = $('#qConsent'), err = $('[data-err]', quiz);
    const state = {age: null, slot: ''}; let step = 1, opener = null;
    const next = n => $(`[data-step="${n}"] [data-next]`, quiz);
    const rest = () => $$('body > *').filter(el => el !== quiz && el.tagName !== 'SCRIPT');
    const slotsFor = g => g.wait ? [['Набор по наполняемости', 'позовём, когда соберётся группа']] : ['до 17:00', 'после 17:00', 'подойдёт любое'].map(t => [daysText(g), t]);
    function show(n) {
      step = n;
      $$('.mstep', quiz).forEach(s => s.classList.toggle('on', +s.dataset.step === n));
      $$('.mprog i', quiz).forEach((p, i) => p.classList.toggle('on', i < n));
      setTimeout(() => { const on = $('.mstep.on', quiz), f = $('.chip.on, .slot.on', on) || $('.chip, .slot, input, h3', on); (f || $('.mx', quiz)).focus(); }, 30);
    }
    function pickAge(key) {
      const g = GROUPS[key]; state.age = key; state.slot = '';
      $$('[data-qa]', quiz).forEach(c => { const on = c.dataset.qa === key; c.classList.toggle('on', on); c.setAttribute('aria-pressed', on); });
      next(1).disabled = !key; next(2).disabled = true;
      $('#qSlots').innerHTML = !g ? '' : slotsFor(g).map(s => `<button type="button" class="slot" aria-pressed="false"><b>${s[0]}</b><span>${s[1]}</span></button>`).join('');
      if (g) $$('.slot', quiz).forEach((el, i, all) => el.addEventListener('click', () => {
        all.forEach(x => { x.classList.toggle('on', x === el); x.setAttribute('aria-pressed', x === el); });
        state.slot = slotsFor(g)[i].join(', '); next(2).disabled = false;
      }));
    }
    $$('[data-qa]', quiz).forEach(c => c.addEventListener('click', () => pickAge(c.dataset.qa)));
    function open(btn) {
      opener = btn.closest('[data-menu]') ? $('[data-toggle]') : btn; goal('quiz'); showFail(err);
      const key = GROUPS[btn.dataset.quiz] ? btn.dataset.quiz : null; pickAge(key); show(key ? 2 : 1);
      quiz.classList.add('on'); document.documentElement.style.overflow = 'hidden'; rest().forEach(el => { el.inert = true; });
    }
    function close() {
      if (!quiz.classList.contains('on')) return;
      quiz.classList.remove('on'); document.documentElement.style.overflow = ''; rest().forEach(el => { el.inert = false; });
      if (opener) opener.focus({preventScroll: true});
    }
    document.addEventListener('click', e => { const b = e.target.closest('[data-quiz]'); if (b) { e.preventDefault(); open(b); } });
    $('[data-close]', quiz).addEventListener('click', close);
    quiz.addEventListener('click', e => { if (e.target === quiz) close(); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
    quiz.addEventListener('keydown', e => {
      if (e.key !== 'Tab') return;
      const f = $$('.mx, .mstep.on button:not([disabled]), .mstep.on input, .mstep.on a', quiz), a = f[0], z = f[f.length - 1];
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
    });
    $$('[data-next]', quiz).forEach(b => b.addEventListener('click', () => show(step + 1)));
    $$('[data-back]', quiz).forEach(b => b.addEventListener('click', () => show(step - 1)));

    maskPhone(phone);
    const RULES = [[name, () => !!name.value.trim()], [phone, () => digits(phone.value).length === 11], [consent, () => consent.checked]];
    const mark = ([el, good]) => { const ok = good(); el.closest('label').classList.toggle('invalid', !ok); el.setAttribute('aria-invalid', !ok); return ok; };
    RULES.forEach(r => r[0].addEventListener('input', () => { if (r[0].closest('.invalid')) mark(r); }));
    async function finish() {
      const bad = RULES.filter(r => !mark(r)); if (bad.length) return bad[0][0].focus();
      const g = GROUPS[state.age], who = name.value.trim();
      if (!await submit($('#qSend'), err, {name: who, phone: phone.value, age: g.age, slot: state.slot, _hp: $('[data-hp]', quiz).value})) return;
      const b = document.createElement('b'); b.textContent = (g.wait ? g.age + ' лет' : `${g.age} лет, ${state.slot}`).replace(/(\d)–(\d+) /, '$1\u2060–\u2060$2\u00a0');
      $('#qRes').replaceChildren(g.wait ? `${who}, записали вас в группу ` : `${who}, подбираем группу: `, b,
        g.wait ? '. Позовём, как только соберётся команда.' : '. Перезвоним в рабочее время, предложим точное время и подтвердим пробную тренировку.');
      $('#qDone').textContent = g.wait ? 'Вы в списке группы' : 'Ура! До встречи на поле'; $('#qKit').hidden = g.wait;
      show(4);
    }
    $('#qSend').addEventListener('click', finish);
    [name, phone].forEach(el => el.addEventListener('keydown', e => { if (e.key === 'Enter' && !$('#qSend').disabled) finish(); }));
  })();

  /* ===== Появление при прокрутке ===== */
  (() => {
    const balls = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('roll'); balls.unobserve(e.target); } }), {threshold: .6});
    $$('.btn-neon').forEach(b => balls.observe(b));
    if (calm) return;
    const touch = matchMedia('(max-width: 960px), (hover: none)').matches;
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('mo-in'); io.unobserve(e.target); } }),
      touch ? {rootMargin: '0px 0px 15% 0px'} : {threshold: .18, rootMargin: '0px 0px -6% 0px'});
    /* заголовок разбивается на слова, каждое выезжает снизу */
    const split = el => { let n = 0;
      const walk = node => [...node.childNodes].forEach(ch => {
        if (ch.nodeType === 1 && !/^(BR|SVG|IMG)$/i.test(ch.tagName)) return walk(ch);
        if (ch.nodeType !== 3) return;
        ch.replaceWith(...ch.textContent.split(/([ \n\r\t]+)/).filter(Boolean).map(w => {
          if (!w.trim() && !w.includes('\u00a0')) return w;
          const o = document.createElement('span'), i = document.createElement('span');
          o.className = 'mw'; i.className = 'mwi'; i.style.setProperty('--d', (n++ * .045).toFixed(3) + 's'); i.textContent = w; o.append(i); return o;
        }));
      }); walk(el); };
    /* всё ниже первого экрана; сам первый экран анимируется в CSS, чтобы не мигал при загрузке */
    const below = $$('main section:not(#hero)');
    below.forEach(s => {
      $$('h2', s).forEach(h => { if (!h.classList.contains('motto')) split(h); h.classList.add('mo'); io.observe(h); });
      $$('.lead, h2 + p', s).forEach(p => { p.classList.add('mo-up'); io.observe(p); });
      $$('picture img', s).forEach(img => { if (img.complete && img.naturalWidth) return; img.classList.add('fi'); const done = () => img.classList.add('fi-in'); img.addEventListener('load', done, {once: true}); img.addEventListener('error', done, {once: true}); });
    });
    $$('footer .motto').forEach(m => { m.classList.add('mo'); io.observe(m); });
  })();
})();
