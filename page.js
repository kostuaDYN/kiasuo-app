'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Settings from './Settings';
import { KIASUO_SITE, cleanToken, fetchWeek, jwtExp, looksLikeJwt, readCache, writeCache } from './lib';

const DAY = 864e5;
const pad = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const dt = s => new Date(s + 'T00:00:00');
const fmt = (d, o) => d.toLocaleDateString('ru', o);
const wd = s => fmt(dt(s), { weekday: 'short' });
const dl = s => fmt(dt(s), { day: 'numeric', month: 'long' });
const mondayOf = d => { const m = new Date(d.getFullYear(), d.getMonth(), d.getDate()); m.setDate(m.getDate() - ((m.getDay() + 6) % 7)); return m; };
const addDays = (d, n) => { const m = new Date(d); m.setDate(m.getDate() + n); return m; };

// Номер недели по ISO 8601 (как в параметре week у КИАСУО)
function isoWeek(d) {
  const t = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  t.setDate(t.getDate() - ((t.getDay() + 6) % 7) + 3);
  const year = t.getFullYear();
  const j = new Date(year, 0, 4);
  const week = 1 + Math.round(((t - j) / DAY - 3 + ((j.getDay() + 6) % 7)) / 7);
  return { week, year };
}

const val = v => { const n = String(v).split('/').map(Number).filter(x => !isNaN(x)); return n.length ? n.reduce((a, b) => a + b) / n.length : null; };
const cls = v => { const n = typeof v === 'number' ? v : val(v); return n == null ? 'mx' : n >= 4.5 ? 'm5' : n >= 3.5 ? 'm4' : n >= 2.5 ? 'm3' : 'm2'; };
const slotsOf = l => (l.slots || []).filter(s => s && s.mark);
const toW = s => ({ v: s.mark.value, w: +s.mark.weight || 1 });
const wavg = ms => { let s = 0, w = 0; ms.forEach(m => { const n = val(m.v); if (n != null) { s += n * m.w; w += m.w; } }); return w ? s / w : null; };
const f1 = n => (n == null ? '—' : String(Math.round(n * 100) / 100).replace('.', ','));
const real = h => h && (h.text || '').trim() && !/^без задания$/i.test(h.text.trim());
const hasStuff = h => real(h) || (h.files || []).length || (h.links || []).length;

function Mark({ s, sub }) {
  return (
    <div className={`mk ${cls(s.mark.value)}`} title={`${s.text}, вес ${s.mark.weight}`}>
      <b>{s.mark.value}</b><small>{sub ?? s.short_text}</small>
    </div>
  );
}

function Chips({ h }) {
  const f = h.files || [], k = (h.links || []).filter(x => /^https?:\/\//i.test(x.url));
  if (!f.length && !k.length) return null;
  return (
    <div className="chips">
      {f.map((x, i) => <span className="chip" key={'f' + i}>{x.title}</span>)}
      {k.map((x, i) => <a className="chip" key={'l' + i} href={x.url} target="_blank" rel="noopener noreferrer">{x.title || 'Ссылка'}</a>)}
    </div>
  );
}

function Lesson({ l, H }) {
  const h = H[l.created_homework_id];
  return (
    <article className="lesson">
      <div className="t"><b>{l.from}</b><span>{l.to}</span></div>
      <div className="card" style={{ '--c': l.color || '#888' }}>
        <header>
          <div><h3>{l.subject}</h3><p className="tch">{l.teacher}, урок {l.lesson_number}</p></div>
          <div className="marks">{slotsOf(l).map((s, i) => <Mark key={i} s={s} />)}</div>
        </header>
        {l.theme && l.theme !== 'не указана' && <p className="theme">{l.theme}</p>}
        {h && (hasStuff(h)
          ? <div className="hw"><h4>Домашнее задание, проверят {dl(h.check_at)}</h4>{real(h) && <p>{h.text.trim()}</p>}<Chips h={h} /></div>
          : <div className="hw none"><h4>Домашнее задание</h4><p>Без задания</p></div>)}
      </div>
    </article>
  );
}

const fmtAt = ms => new Date(ms).toLocaleString('ru', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });

export default function Page() {
  const [ready, setReady] = useState(false);
  const [token, setToken] = useState('');
  const [sid, setSid] = useState('901266');
  const [open, setOpen] = useState(false);
  const [mon, setMon] = useState(null);
  const [data, setData] = useState(null);
  const [at, setAt] = useState(null);
  const [loading, setLoading] = useState(false);
  const [problem, setProblem] = useState('');
  const [notice, setNotice] = useState('');
  const [view, setView] = useState('days');
  const [sel, setSel] = useState(null);
  const [done, setDone] = useState({});
  const reqId = useRef(0);

  // старт: токен из #token=... (и сразу чистим адресную строку), иначе из localStorage
  useEffect(() => {
    let t = '', i = '901266', fromHash = false;
    try {
      t = localStorage.getItem('kiasuo.token') || '';
      i = localStorage.getItem('kiasuo.id') || i;
      setDone(JSON.parse(localStorage.getItem('kiasuo.done') || '{}'));
      const p = new URLSearchParams(window.location.hash.slice(1));
      if (p.has('token')) {
        const ht = cleanToken(p.get('token') || '');
        if (looksLikeJwt(ht)) { t = ht; fromHash = true; localStorage.setItem('kiasuo.token', t); }
        const hid = (p.get('id') || '').trim();
        if (/^\d+$/.test(hid)) { i = hid; localStorage.setItem('kiasuo.id', i); }
        history.replaceState(null, '', window.location.pathname + window.location.search);
      }
    } catch {}
    setToken(t); setSid(i); setOpen(!t);
    if (fromHash) { setNotice('Токен получен из ссылки и сохранён.'); setTimeout(() => setNotice(''), 4000); }
    setMon(mondayOf(new Date()));
    setReady(true);
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
  }, []);

  // сначала показываем кэш недели, потом пробуем обновить с сервера
  const load = useCallback(async () => {
    if (!ready || !mon) return;
    const my = ++reqId.current;
    const { week, year } = isoWeek(mon);
    const cached = readCache(sid, year, week);
    setData(cached ? cached.data : null);
    setAt(cached ? cached.at : null);
    setProblem(''); setLoading(false);
    if (!token) { setProblem('Токен не задан.'); return; }
    const exp = jwtExp(token);
    if (exp && exp * 1000 < Date.now()) { setProblem('Токен устарел.'); return; }
    setLoading(true);
    const r = await fetchWeek(token, sid, week, year);
    if (my !== reqId.current) return;
    setLoading(false);
    if (r.data) { setData(r.data); setAt(Date.now()); writeCache(sid, year, week, r.data); }
    else setProblem(r.error || 'Не удалось обновить данные.');
  }, [ready, mon, token, sid]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const f = () => { if (document.visibilityState === 'visible') load(); };
    document.addEventListener('visibilitychange', f);
    return () => document.removeEventListener('visibilitychange', f);
  }, [load]);

  const lessons = data?.schedule || [];
  const H = {};
  (data?.homeworks || []).forEach(h => { H[h.id] = h; });
  const ds = [...new Set(lessons.map(l => l.lesson_date))].sort();

  useEffect(() => {
    const today = iso(new Date());
    setSel(s => (ds.includes(s) ? s : ds.includes(today) ? today : ds[0] || null));
  }, [data]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = (t, i) => {
    try { localStorage.setItem('kiasuo.token', t); localStorage.setItem('kiasuo.id', i); } catch {}
    setToken(t); setSid(i); setOpen(false);
  };
  const toggle = id => setDone(p => {
    const n = { ...p, [id]: !p[id] };
    try { localStorage.setItem('kiasuo.done', JSON.stringify(n)); } catch {}
    return n;
  });

  const today = iso(new Date());
  const wk = mon ? isoWeek(mon) : null;
  const allMarks = lessons.flatMap(slotsOf).map(toW);
  const openTasks = (data?.homeworks || []).filter(h => real(h) && h.check_at >= today && !done[h.id]).length;

  let body = null;
  if (data && !lessons.length) body = <p className="empty">На этой неделе уроков нет.</p>;
  else if (data) body = (
    <>
      <div className="stats">
        <div className="stat"><b>{f1(wavg(allMarks))}</b><span>средний балл за неделю с учётом весов</span></div>
        <div className="stat"><b>{allMarks.length}</b><span>оценок</span></div>
        <div className="stat"><b>{openTasks}</b><span>заданий впереди</span></div>
      </div>
      <div className="views" role="tablist">
        {[['days', 'Уроки'], ['hw', 'Домашка'], ['marks', 'Оценки']].map(([k, n]) => (
          <button key={k} role="tab" aria-selected={view === k} onClick={() => setView(k)}>{n}</button>
        ))}
      </div>
      {view === 'days' && (
        <>
          <div className="days" role="tablist">
            {ds.map(d => {
              const a = wavg(lessons.filter(l => l.lesson_date === d).flatMap(slotsOf).map(toW));
              return (
                <button key={d} className="day" role="tab" aria-selected={d === sel} onClick={() => setSel(d)}>
                  <small>{wd(d)}</small><b>{dt(d).getDate()}</b><i>{a ? f1(a) : ''}</i>
                </button>
              );
            })}
          </div>
          {sel && <h2 className="dh">{fmt(dt(sel), { weekday: 'long', day: 'numeric', month: 'long' })}</h2>}
          {lessons.filter(l => l.lesson_date === sel).map(l => <Lesson key={l.lesson_event_id} l={l} H={H} />)}
        </>
      )}
      {view === 'hw' && <Homework data={data} lessons={lessons} today={today} done={done} toggle={toggle} />}
      {view === 'marks' && <Marks lessons={lessons} />}
    </>
  );
  else if (!problem) body = <p className="empty">Загружаю…</p>;

  return (
    <div className="wrap">
      <div className="top">
        <div>
          <h1>Мой дневник</h1>
          <p className="sub">{at ? `Обновлено ${fmtAt(at)}` : 'Данные берутся с сервера КИАСУО'}</p>
        </div>
        <div className="acts">
          <button className="btn" onClick={load} disabled={loading}>{loading ? 'Загружаю…' : 'Обновить'}</button>
          <button className="btn" onClick={() => setOpen(o => !o)}>Настройки</button>
        </div>
      </div>

      {notice && <div className="ok" role="status">{notice}</div>}
      {open && <Settings token={token} sid={sid} onSave={save} />}

      {problem && (
        <div className="banner" role="status">
          <div>
            <b>{at ? `Показаны сохранённые данные от ${fmtAt(at)}` : 'Сохранённых данных за эту неделю нет'}</b>
            <span>{problem}</span>
          </div>
          <button className="btn" onClick={() => window.open(KIASUO_SITE, '_blank', 'noopener')}>Обновить данные</button>
        </div>
      )}

      {mon && (
        <div className="wk">
          <button className="arrow" aria-label="Предыдущая неделя" onClick={() => setMon(m => addDays(m, -7))}>‹</button>
          <div className="mid">
            <b>Неделя {wk.week}</b>
            <span className="sub">{fmt(mon, { day: 'numeric', month: 'short' })} – {fmt(addDays(mon, 6), { day: 'numeric', month: 'short' })}, {wk.year}</span>
          </div>
          <button className="arrow" aria-label="Следующая неделя" onClick={() => setMon(m => addDays(m, 7))}>›</button>
        </div>
      )}
      {mon && iso(mon) !== iso(mondayOf(new Date())) && (
        <p style={{ textAlign: 'center', marginTop: -6, marginBottom: 14 }}>
          <button className="btn" onClick={() => setMon(mondayOf(new Date()))}>К текущей неделе</button>
        </p>
      )}

      {body}
    </div>
  );
}

function Homework({ data, lessons, today, done, toggle }) {
  const by = {};
  lessons.forEach(l => { if (l.created_homework_id) by[l.created_homework_id] = l; });
  const items = (data.homeworks || []).filter(hasStuff).sort((a, b) => a.check_at.localeCompare(b.check_at));
  if (!items.length) return <p className="empty">Домашки пока нет</p>;
  const g = {};
  items.forEach(h => (g[h.check_at] = g[h.check_at] || []).push(h));
  return Object.keys(g).map(d => (
    <section key={d}>
      <h2 className="grp">{dl(d)}<small>{d < today ? 'прошло' : d === today ? 'сегодня' : 'впереди'}</small></h2>
      {g[d].map(h => {
        const l = by[h.id] || {};
        return (
          <label key={h.id} className={`task ${done[h.id] ? 'done' : ''}`} style={{ '--c': l.color || '#888' }}>
            <input type="checkbox" checked={!!done[h.id]} onChange={() => toggle(h.id)} />
            <div><h3>{l.subject || 'Предмет не указан'}</h3>{real(h) && <p>{h.text.trim()}</p>}<Chips h={h} /></div>
          </label>
        );
      })}
    </section>
  ));
}

function Marks({ lessons }) {
  const S = {};
  lessons.forEach(l => slotsOf(l).forEach(s => {
    (S[l.subject] = S[l.subject] || { c: l.color, m: [] }).m.push({ ...toW(s), s, d: l.lesson_date });
  }));
  const names = Object.keys(S).sort();
  if (!names.length) return <p className="empty">Оценок за эту неделю нет</p>;
  return names.map(n => {
    const a = wavg(S[n].m);
    return (
      <div className="subj" key={n} style={{ '--c': S[n].c || '#888' }}>
        <header><h3>{n}</h3><span className={`avg ${a == null ? 'mx' : cls(a)}`}>{f1(a)}</span></header>
        <div className="row">{S[n].m.map((x, i) => <Mark key={i} s={x.s} sub={`${wd(x.d)}, ${dt(x.d).getDate()}`} />)}</div>
      </div>
    );
  });
}
