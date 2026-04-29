import db from '../db';

const BASE = 'https://skylab-api.rocketseat.com.br';

function getToken(): string | null {
  const row = db.prepare('SELECT meta_value FROM meta WHERE meta_key = ?').get('bearer_token') as { meta_value: string } | undefined;
  return row?.meta_value ?? null;
}

function saveToken(token: string) {
  db.prepare(`
    INSERT INTO meta (meta_key, meta_value, updated_at)
    VALUES ('bearer_token', ?, CURRENT_TIMESTAMP)
    ON CONFLICT(meta_key) DO UPDATE SET meta_value = excluded.meta_value, updated_at = CURRENT_TIMESTAMP
  `).run(token);
}

async function apiFetch(path: string, token: string): Promise<Response> {
  return fetch(`${BASE}${path}`, {
    headers: {
      authorization: `Bearer ${token}`,
      'content-type': 'application/json',
      origin: 'https://app.rocketseat.com.br',
      referer: 'https://app.rocketseat.com.br/',
    },
  });
}

async function login(email: string, password: string): Promise<string> {
  const res = await fetch(`${BASE}/sessions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) throw new Error(`Login falhou: ${res.status} ${await res.text()}`);
  const data = (await res.json()) as { token?: string; data?: { token?: string } };
  const token = data.token ?? data.data?.token;
  if (!token) throw new Error('Token não encontrado na resposta de login');
  return token;
}

export async function validateOrRefreshToken(email: string, password: string, currentToken: string | null): Promise<string> {
  if (currentToken) {
    const res = await apiFetch('/account', currentToken);
    if (res.ok) { console.log('[auth] token válido'); return currentToken; }
    console.log('[auth] token inválido, renovando...');
  }
  const newToken = await login(email, password);
  saveToken(newToken);
  console.log('[auth] novo token salvo');
  return newToken;
}

// Converte título para slug seguindo o padrão do Rocketseat
function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

async function getNextSlug(currentSlug: string, journeySlug: string, token: string): Promise<string | null> {
  const res = await apiFetch(`/journey-nodes/${currentSlug}/next-node?journey_slug=${journeySlug}`, token);
  if (!res.ok) return null;
  const data = (await res.json()) as { slug?: string };
  return data.slug ?? null;
}

// Coleta slugs de todos os módulos do curso.
// Estratégia 1: sala slug da URL → verifica + traversal next-node para frente e prev-node para trás
// Estratégia 2: slugifica títulos do endpoint de progresso e verifica cada um via API
async function collectModuleSlugs(journeySlug: string, token: string, salaSlug?: string): Promise<string[]> {

  if (salaSlug) {
    const verify = await apiFetch(`/journey-nodes/${salaSlug}`, token);
    if (verify.ok) {
      console.log(`[modules] sala slug da URL verificado: "${salaSlug}"`);
      const slugs = [salaSlug];

      // Tenta ir para trás (endpoint pode não existir, não é problema)
      let prev = salaSlug;
      for (let i = 0; i < 100; i++) {
        const res = await apiFetch(`/journey-nodes/${prev}/prev-node?journey_slug=${journeySlug}`, token);
        if (!res.ok) break;
        const data = (await res.json()) as { slug?: string };
        if (!data.slug) break;
        slugs.unshift(data.slug);
        prev = data.slug;
      }

      // Vai para frente com next-node
      let current = salaSlug;
      for (let i = 0; i < 100; i++) {
        const next = await getNextSlug(current, journeySlug, token);
        if (!next) break;
        slugs.push(next);
        current = next;
      }

      console.log(`[modules] estratégia 1 → ${slugs.length} módulos`);
      return slugs;
    }
  }

  // Estratégia 2: slugify dos títulos do endpoint de progresso
  console.log('[modules] estratégia 2: slugify via progress endpoint');
  const progressRes = await apiFetch(`/v2/journeys/${journeySlug}/progress/temp`, token);
  if (!progressRes.ok) {
    console.warn(`[modules] progress falhou: ${progressRes.status}`);
    return [];
  }

  const progressData = (await progressRes.json()) as Record<string, unknown>;
  const rawNodes = (progressData.nodes as unknown[]) ?? [];
  const moduleNodes = (rawNodes as Array<{ title?: string; type?: string }>)
    .filter((n) => n.type === 'group' || n.type === 'milestone' || n.type === 'cluster' || !n.type);

  console.log(`[modules] ${moduleNodes.length} módulos no progress, tentando slugify...`);

  const verified: string[] = [];
  for (const node of moduleNodes) {
    if (!node.title) continue;
    const guessed = slugify(node.title);
    const res = await apiFetch(`/journey-nodes/${guessed}`, token);
    if (res.ok) {
      verified.push(guessed);
      console.log(`[modules] ✓ "${node.title}" → "${guessed}"`);
    } else {
      console.warn(`[modules] ✗ "${node.title}" → "${guessed}" (${res.status})`);
    }
  }

  return verified;
}

export interface Lesson {
  rs_lesson_id: string;
  title: string;
  slug: string;
  type: string;
  duration: number;
  order_index: number;
  module_title: string;
  module_slug: string;
  group_title: string;
}

export interface CourseInfo {
  journey_id: string;
  title: string;
  slug: string;
  thumbnail_url: string | null;
  description: string | null;
  is_certificable: boolean;
  content_type: string | null;
  total_modules: number;
  lessons: Lesson[];
}

export async function fetchCourse(journeySlug: string, salaSlug?: string): Promise<CourseInfo> {
  const token = getToken();
  if (!token) throw new Error('Token não configurado. Configure email/senha nas configurações.');

  console.log(`[fetch] jornada: ${journeySlug}${salaSlug ? ` | sala: ${salaSlug}` : ''}`);

  const moduleSlugs = await collectModuleSlugs(journeySlug, token, salaSlug);
  console.log(`[fetch] módulos: ${moduleSlugs.length} →`, moduleSlugs);

  if (moduleSlugs.length === 0) {
    throw new Error(`Nenhum módulo encontrado para "${journeySlug}". Tente uma URL com /sala/{modulo}.`);
  }

  // Busca info da jornada no primeiro módulo
  const firstNodeRes = await apiFetch(`/journey-nodes/${moduleSlugs[0]}`, token);
  const firstNodeData = firstNodeRes.ok ? (await firstNodeRes.json()) as Record<string, unknown> : {};
  const journeyInfo = (firstNodeData.journey as Record<string, unknown> | undefined) ?? {};

  const journeyId: string = (journeyInfo.id as string) ?? '';
  const journeyTitle: string = (journeyInfo.title as string) ?? journeySlug;
  const thumbnailUrl: string | null = (journeyInfo.icon_url as string) ?? null;
  const isCertificable: boolean = (journeyInfo.is_certificable as boolean) ?? false;
  const contentType: string | null = (journeyInfo.content_type as string) ?? null;
  const description: string | null = (firstNodeData.description as string) ?? null;

  const lessons: Lesson[] = [];
  let moduleOrder = 0;

  // Reutiliza resposta já carregada para o primeiro módulo
  const nodeDataCache = new Map<string, Record<string, unknown>>();
  nodeDataCache.set(moduleSlugs[0], firstNodeData);

  for (const moduleSlug of moduleSlugs) {
    let nodeData = nodeDataCache.get(moduleSlug);
    if (!nodeData) {
      const res = await apiFetch(`/journey-nodes/${moduleSlug}`, token);
      if (!res.ok) { console.warn(`[fetch] "${moduleSlug}" falhou: ${res.status}`); moduleOrder++; continue; }
      nodeData = await res.json() as Record<string, unknown>;
    }

    type LessonEntry = {
      id?: string; type?: string;
      last?: { id?: string; title?: string; slug?: string; type?: string; duration?: number };
      pivot?: { order?: number };
    };
    type GroupEntry = { title?: string; slug?: string; lessons?: LessonEntry[]; pivot?: { order?: number } };

    const group = nodeData.group as GroupEntry | undefined;
    const cluster = nodeData.cluster as { title?: string; slug?: string; groups?: GroupEntry[] } | undefined;

    // Normaliza: curso regular usa group.lessons; formação usa cluster.groups[].lessons
    const groupList: Array<{ title: string; lessons: LessonEntry[] }> = [];
    if (group?.lessons) {
      groupList.push({ title: group.title ?? '', lessons: group.lessons as LessonEntry[] });
    } else if (cluster?.groups?.length) {
      for (const g of cluster.groups) {
        if (g.lessons?.length) groupList.push({ title: g.title ?? '', lessons: g.lessons });
      }
    }

    const totalAulas = groupList.reduce((s, g) => s + g.lessons.length, 0);
    console.log(`[fetch] "${moduleSlug}" → ${totalAulas} aulas (${groupList.length} grupos)`);
    if (groupList.length === 0) { moduleOrder++; continue; }

    for (const grp of groupList) {
      for (const entry of grp.lessons) {
        const last = entry.last;
        if (!last?.id) continue;
        lessons.push({
          rs_lesson_id: last.id,
          title: last.title ?? '',
          slug: last.slug ?? '',
          type: entry.type ?? last.type ?? 'video',
          duration: last.duration ?? 0,
          order_index: moduleOrder * 1000 + (entry.pivot?.order ?? 0),
          module_title: (nodeData.title as string) ?? moduleSlug,
          module_slug: (nodeData.slug as string) ?? moduleSlug,
          group_title: grp.title,
        });
      }
    }
    moduleOrder++;
  }

  console.log(`[fetch] total: ${lessons.length} aulas`);

  return {
    journey_id: journeyId,
    title: journeyTitle,
    slug: journeySlug,
    thumbnail_url: thumbnailUrl,
    description,
    is_certificable: isCertificable,
    content_type: contentType,
    total_modules: moduleSlugs.length,
    lessons,
  };
}
