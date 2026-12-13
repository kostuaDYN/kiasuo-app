export const KIASUO_SITE = 'https://kiasuo.ru';
const UPSTREAM = 'https://diaryapi.kiasuo.ru/diary/api/schedule';

export const cleanToken = t => String(t || '').replace(/\s+/g, ' ').trim().replace(/^authorization:\s*/i, '').replace(/^bearer\s+/i, '').replace(/\s+/g, '');
export const looksLikeJwt = t => /^[\w-]{8,}\.[\w-]{8,}\.[\w-]{8,}$/.test(t);

export function jwtExp(t) {
  try {
    const s = t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(s + '===='.slice(s.length % 4 || 4))).exp || null;
  } catch { return null; }
}

// ---- офлайн-кэш: по одной записи на неделю, храним последние 20 ----
const ck = (id, y, w) => `kiasuo.c.${id}.${y}.${w}`;
export function readCache(id, y, w) {
  try { return JSON.parse(localStorage.getItem(ck(id, y, w))); } catch { return null; }
}
export function writeCache(id, y, w, data) {
  try {
    localStorage.setItem(ck(id, y, w), JSON.stringify({ at: Date.now(), data }));
    const keys = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith('kiasuo.c.')) keys.push(k);
    }
    if (keys.length > 20) {
      keys.map(k => { let at = 0; try { at = JSON.parse(localStorage.getItem(k)).at; } catch {} return { k, at }; })
        .sort((a, b) => a.at - b.at).slice(0, keys.length - 20).forEach(x => localStorage.removeItem(x.k));
    }
  } catch {}
}

// ---- запрос недели: сначала через наш сервер, при отказе КИАСУО пробуем напрямую из браузера ----
export async function fetchWeek(token, id, week, year) {
  const q = `id=${encodeURIComponent(id)}&week=${week}&year=${year}`;
  let msg = '', rejected = false;
  try {
    const r = await fetch(`/api/schedule?${q}`, { headers: { 'x-diary-token': token }, cache: 'no-store' });
    const j = await r.json().catch(() => ({}));
    if (r.ok) return { data: j };
    msg = j.error || `Ошибка ${r.status}.`;
    rejected = !!j.rejected;
  } catch {
    return { error: 'Нет связи с сервером приложения.' };
  }
  if (!rejected) return { error: msg };
  try {
    const r = await fetch(`${UPSTREAM}?${q}`, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' }, cache: 'no-store' });
    if (r.ok) return { data: await r.json() };
    if (r.status === 401 || r.status === 403) return { error: 'КИАСУО не принял токен: он устарел или недействителен.' };
    return { error: `КИАСУО ответил ошибкой ${r.status}.` };
  } catch {
    return { error: 'КИАСУО отклонил запрос с сервера (токен, скорее всего, привязан к другому IP), а прямой запрос из браузера заблокирован политикой CORS.' };
  }
}

// ---- букмарклет: ищет JWT в localStorage, sessionStorage и cookie, открывает наш сайт с #token=... ----
export function buildBookmarklet(origin) {
  const code = `(function(){var T=${JSON.stringify(origin + '/')},R=/eyJ[\\w-]{8,}\\.[\\w-]{8,}\\.[\\w-]{8,}/g,f={};
function a(s){try{(String(s).match(R)||[]).forEach(function(t){f[t]=1})}catch(e){}}
[localStorage,sessionStorage].forEach(function(S){try{for(var i=0;i<S.length;i++){var k=S.key(i);a(k);a(S.getItem(k))}}catch(e){}});
a(document.cookie);try{a(decodeURIComponent(document.cookie))}catch(e){}
function p(t){try{var s=t.split('.')[1].replace(/-/g,'+').replace(/_/g,'/');return JSON.parse(atob(s+'===='.slice(s.length%4||4)))}catch(e){return{}}}
var n=Date.now(),L=Object.keys(f).map(function(t){var q=p(t);return{t:t,e:(q.exp||0)*1000,d:q.scp==='diary_user'?1:0}}).sort(function(x,y){return(y.e>n)-(x.e>n)||y.d-x.d||y.e-x.e});
if(!L.length){alert('Токен не найден в localStorage, sessionStorage и cookie. Войди в дневник и попробуй ещё раз.');return}
if(L[0].e&&L[0].e<n){alert('Токен найден, но уже просрочен. Обнови страницу или войди заново и нажми закладку снова.');return}
location.href=T+String.fromCharCode(35)+'token='+encodeURIComponent(L[0].t)})()`;
  return 'javascript:' + encodeURIComponent(code);
}
