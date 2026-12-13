export const dynamic = 'force-dynamic';

const UPSTREAM = 'https://diaryapi.kiasuo.ru/diary/api/schedule';

const fail = (error, status) => Response.json({ error }, { status });

export async function GET(req) {
  const p = new URL(req.url).searchParams;
  const id = Number(p.get('id'));
  const week = Number(p.get('week'));
  const year = Number(p.get('year'));
  if (![id, week, year].every(Number.isInteger) || week < 1 || week > 53 || year < 2000 || year > 2100 || id < 1) {
    return fail('Неверные параметры id, week или year.', 400);
  }

  const token = (req.headers.get('x-diary-token') || '')
    .replace(/\s+/g, ' ').trim()
    .replace(/^authorization:\s*/i, '')
    .replace(/^bearer\s+/i, '')
    .replace(/\s+/g, '');
  if (!token) return fail('Нет токена. Вставь его в настройках.', 401);

  let r;
  try {
    r = await fetch(`${UPSTREAM}?id=${id}&week=${week}&year=${year}`, {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
      cache: 'no-store',
    });
  } catch {
    return fail('Не удалось связаться с diaryapi.kiasuo.ru.', 502);
  }

  if (r.status === 401 || r.status === 403) {
    return Response.json({ error: 'КИАСУО не принял запрос с сервера: токен просрочен или привязан к другому IP.', rejected: true }, { status: 401 });
  }
  if (!r.ok) return fail(`Сервер КИАСУО ответил ошибкой ${r.status}.`, 502);

  try {
    const json = await r.json();
    return Response.json(json, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return fail('КИАСУО вернул не JSON.', 502);
  }
}
