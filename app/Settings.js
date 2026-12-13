'use client';
import { useEffect, useState } from 'react';
import { buildBookmarklet, cleanToken } from './lib';

async function copy(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch {}
  try {
    const t = document.createElement('textarea');
    t.value = text; t.style.position = 'fixed'; t.style.opacity = '0';
    document.body.appendChild(t); t.select();
    const ok = document.execCommand('copy'); t.remove(); return ok;
  } catch { return false; }
}

export default function Settings({ token, sid, onSave }) {
  const [t, setT] = useState(token);
  const [i, setI] = useState(sid);
  const [msg, setMsg] = useState('');
  const [code, setCode] = useState('');
  useEffect(() => { setCode(buildBookmarklet(window.location.origin)); }, []);
  const flash = m => { setMsg(m); setTimeout(() => setMsg(''), 3000); };

  const paste = async () => {
    try { setT(cleanToken(await navigator.clipboard.readText())); flash('Вставлено из буфера. Нажми «Сохранить».'); }
    catch { flash('Браузер не дал доступ к буферу. Вставь вручную в поле.'); }
  };

  return (
    <section className="panel">
      <label htmlFor="tok">Токен (Bearer …)</label>
      <input id="tok" type="password" autoComplete="off" spellCheck="false" value={t} onChange={e => setT(e.target.value)} placeholder="Вставь токен целиком" />
      <label htmlFor="sid">ID ученика</label>
      <input id="sid" inputMode="numeric" value={i} onChange={e => setI(e.target.value)} />
      <div className="acts">
        <button className="btn" onClick={() => onSave(cleanToken(t), i.trim() || '901266')}>Сохранить</button>
        <button className="btn" onClick={paste}>Вставить из буфера</button>
        {token && <button className="btn" onClick={async () => flash((await copy(token)) ? 'Токен скопирован.' : 'Не удалось скопировать.')}>Скопировать токен</button>}
      </div>
      <p className="msg" role="status">{msg}</p>

      <details open>
        <summary>Умная закладка для Safari (iPhone и Mac)</summary>
        <ol>
          <li>Нажми «Скопировать код закладки».</li>
          <li>В Safari добавь в закладки любую страницу и назови её «Токен в дневник». На iPhone: Поделиться → Добавить закладку. На Mac: Закладки → Добавить закладку.</li>
          <li>Открой список закладок. На iPhone долгое нажатие на новую закладку → Править, на Mac правый клик → Изменить адрес. Замени адрес на скопированный код и сохрани.</li>
          <li>Открой <b>dnevnik.kiasuo.ru</b>, войди в дневник и выбери закладку «Токен в дневник». Тебя перекинет сюда уже с токеном.</li>
        </ol>
        <button className="btn" onClick={async () => flash((await copy(code)) ? 'Код закладки скопирован.' : 'Не удалось скопировать. Выдели код ниже вручную.')}>Скопировать код закладки</button>
        <textarea readOnly value={code} aria-label="Код закладки" onFocus={e => e.target.select()} />
        <p className="sub">Закладка ищет токен в localStorage, sessionStorage и cookie. Если КИАСУО прячет его в защищённой cookie (HttpOnly), закладка его не увидит, тогда вставляй токен вручную.</p>
        <p className="sub" style={{ marginTop: 8 }}><b>Иконка на экране «Домой».</b> У неё отдельное хранилище, токен из Safari туда не попадает. В Safari нажми «Скопировать токен», а в приложении с иконки нажми «Вставить из буфера» и «Сохранить».</p>
      </details>
    </section>
  );
}
