import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { CIRCLE_FILTER, SOCIAL_UPDATED_EVENT } from '../config/social';
import { CIRCLE_ACCESS_UPDATED_EVENT } from '../services/circle.service';
import { attachMoveMiles } from '../services/moveMiles.service';
import { socialFeedPage, socialHome, socialChallenges, type SocialActivity, type SocialChange, type SocialHome, type Challenge } from '../services/social.service';
import { useFeedAnchor } from './useFeedAnchor';

const pageSize = 30;

function isAccessDenied(failure: unknown) {
  const error = failure as {code?: string; message?: string};
  return ['42501', 'PGRST301', 'PGRST302', 'PGRST303'].includes(error.code ?? '') ||
    /denied|forbidden|not authorized|unauthenticated|not authenticated|membership/i.test(error.message ?? '');
}

async function readRange(audience: string | undefined, pages: number) {
  const rows = new Map<string, SocialActivity>();
  let page = await socialFeedPage(audience);
  for (let index = 0; ; index++) {
    for (const row of page) rows.set(row.id, row);
    if (page.length < pageSize || index + 1 >= pages) break;
    page = await socialFeedPage(audience, page.at(-1));
  }
  return { rows: [...rows.values()], more: page.length === pageSize, cursor: page.at(-1) };
}

async function enrich(rows: SocialActivity[]) {
  // The existing authorized RPC accepts at most 100 IDs per call.
  const chunks = [];
  for (let index = 0; index < rows.length; index += 100) {
    chunks.push(attachMoveMiles(rows.slice(index, index + 100)));
  }
  return (await Promise.all(chunks)).flat();
}

// The owner mounts a new instance for every viewer and audience.
export function useSocialFeed(audience: string | undefined, publishHome: (home: SocialHome) => void) {
  const [snapshot, setSnapshot] = useState<{rows: SocialActivity[]; more: boolean}>();
  const [challengeSets, setChallengeSets] = useState<Record<string, Challenge[]>>({});
  const [challengeError, setChallengeError] = useState(false);
  const [phase, setPhase] = useState<'initial' | 'ready' | 'refreshing' | 'appending'>('initial');
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const [accessRevision, setAccessRevision] = useState(0);
  const state = useRef({
    active: false, generation: 0, running: false, appending: false, queued: false, pages: 1,
    cursor: undefined as SocialActivity | undefined, rows: [] as SocialActivity[],
  }).current;
  const captureAnchor = useFeedAnchor('data-social-row');

  const clearDenied = useCallback(() => {
    captureAnchor();
    state.rows = [];
    state.cursor = undefined;
    setSnapshot(undefined);
    setChallengeSets({});
    setAccessRevision(value => value + 1);
  }, [captureAnchor, state]);

  const refresh = useCallback(async (changed = false) => {
    if (!state.active) return;
    if (state.running) { if (changed || state.appending) state.queued = true; return; }
    state.running = true;
    const generation = state.generation;
    const current = () => state.active && state.generation === generation;
    setPhase(previous => previous === 'initial' ? previous : 'refreshing');
    setError('');
    try {
      const feedRequest = readRange(audience, state.pages);
      const homeRequest = socialHome();
      const challengeRequest = homeRequest.then(async home => {
        const ids = [...new Set(home.enabled ? home.audiences
          .filter(item => item.community_id && (!audience || item.id === audience))
          .map(item => item.community_id!) : [])];
        return Promise.all(ids.map(async id => {
          try { return { id, items: await socialChallenges(id) }; }
          catch { return { id, items: null }; }
        }));
      }).catch(() => []);
      // Re-read every loaded cursor page through the authorized endpoint until
      // there is a cheaper server-side access check. Discard missing rows before enrichment.
      const [home, page] = await Promise.all([homeRequest, feedRequest]);
      if (!current()) return;
      const allowed = home.enabled && (!audience || audience === CIRCLE_FILTER || home.audiences.some(item => item.id === audience));
      const rows = allowed ? page.rows : [];
      captureAnchor();
      publishHome(home);
      setChallengeSets(previous => Object.fromEntries(Object.entries(previous)
        .filter(([id]) => home.enabled && home.audiences.some(item => item.community_id === id))));
      state.cursor = allowed ? page.cursor : undefined;
      const oldMetrics = new Map(state.rows.map(row => [row.id, row.move_miles]));
      state.rows = rows.map(row => ({ ...row, move_miles: oldMetrics.get(row.id) }));
      const more = allowed && page.more;
      const authorizedRows = state.rows;
      setSnapshot(previous => previous && { rows: authorizedRows, more });
      setRevision(value => value + 1);
      const [enhanced, challenges] = await Promise.all([enrich(rows), challengeRequest]);
      if (!current()) return;
      captureAnchor();
      state.rows = enhanced;
      setSnapshot({ rows: enhanced, more });
      setChallengeSets(Object.fromEntries(challenges.map(({id,items}) => [id, items ?? []])));
      setChallengeError(challenges.some(item => item.items === null));
      setPhase('ready');
    } catch (failure) {
      if (!current()) return;
      const message = (failure as Error).message;
      if (isAccessDenied(failure)) clearDenied();
      setError(message);
      setPhase('ready');
    } finally {
      state.running = false;
      if (state.active && state.queued) {
        state.queued = false;
        void refresh();
      }
    }
  }, [audience, captureAnchor, clearDenied, publishHome, state]);

  const loadMore = async () => {
    if (state.running || !state.cursor || !snapshot?.more) return;
    state.running = true;
    state.appending = true;
    const generation = state.generation;
    setPhase('appending');
    setError('');
    try {
      const page = await socialFeedPage(audience, state.cursor);
      const rows = await enrich(page);
      if (!state.active || state.generation !== generation) return;
      const ids = new Set(state.rows.map(row => row.id));
      state.rows = [...state.rows, ...rows.filter(row => !ids.has(row.id))];
      state.cursor = page.at(-1);
      state.pages++;
      setSnapshot({ rows: state.rows, more: page.length === pageSize });
    } catch (failure) {
      if (state.active && state.generation === generation) {
        if (isAccessDenied(failure)) clearDenied();
        setError((failure as Error).message);
      }
    } finally {
      state.running = false;
      state.appending = false;
      if (state.active && state.generation === generation) setPhase('ready');
      if (state.active && state.queued) {
        state.queued = false;
        void refresh();
      }
    }
  };

  useLayoutEffect(() => {
    state.active = true;
    return () => { state.active = false; state.generation++; };
  }, [state]);

  useEffect(() => {
    const changed = (event: Event) => {
      const change = (event as CustomEvent<SocialChange>).detail;
      if (change?.name === 'social_discussion' && change.action !== 'block') return;
      const block = change?.kind === 'block' || change?.action === 'block';
      const reset = event.type === CIRCLE_ACCESS_UPDATED_EVENT || change?.name === 'social_map_consent' ||
        (change?.name === 'social_community' && ['leave', 'delete'].includes(change.action ?? ''));
      const target = change?.name === 'social_activity' || change?.name === 'social_remove_community_activity' ? change.activity : undefined;
      if (reset || target || block) {
        state.generation++;
        const blockedAuthor = block ? change?.blockedAuthor : undefined;
        captureAnchor();
        state.rows = state.rows.filter(row => !reset && (!block || (blockedAuthor && row.author_id !== blockedAuthor)) && row.id !== target);
        setSnapshot(previous => previous && { ...previous, rows: state.rows });
        if (reset) setChallengeSets({});
        setAccessRevision(value => value + 1);
      }
      void refresh(true);
    };
    const check = () => { if (document.visibilityState === 'visible') void refresh(); };
    void refresh(true);
    const timer = window.setInterval(check, 30_000);
    window.addEventListener(SOCIAL_UPDATED_EVENT, changed);
    window.addEventListener(CIRCLE_ACCESS_UPDATED_EVENT, changed);
    window.addEventListener('online', check);
    document.addEventListener('visibilitychange', check);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener(SOCIAL_UPDATED_EVENT, changed);
      window.removeEventListener(CIRCLE_ACCESS_UPDATED_EVENT, changed);
      window.removeEventListener('online', check);
      document.removeEventListener('visibilitychange', check);
    };
  }, [captureAnchor, refresh, state]);

  const retry = useCallback(() => refresh(), [refresh]);
  return { snapshot, phase, error, challengeSets, challengeError, revision, accessRevision, refresh: retry, loadMore };
}
