import { describe, expect, it, vi } from 'vitest';
const { rpc, from } = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn() }));
vi.mock('../supabaseClient', () => ({ supabase: { rpc, from } }));
vi.mock('./activityLocation.service', () => ({ attachLocationTagsToActivities: async (rows: unknown[]) => rows }));
import { fetchFeedPage, fetchCalendarActivities } from './activities.service';

describe('Journal route loading', () => {
  it('loads routes for manual preset activities as well as imports', async () => {
    rpc.mockResolvedValue({ data: [
      { id: 'manual', entry_kind: 'activity', source: 'manual' },
      { id: 'import', entry_kind: 'activity', source: 'polar' },
      { id: 'note', entry_kind: 'journal_entry' },
    ], error: null });
    const include = vi.fn().mockResolvedValue({ data: [
      { id: 'manual', route_polyline: 'preset-route', import_status: 'ready' },
      { id: 'import', route_polyline: 'import-route', import_status: 'ready' },
    ], error: null });
    const select = vi.fn().mockReturnValue({ in: include });
    from.mockReturnValue({ select });
    const result = await fetchFeedPage(20);
    expect(include).toHaveBeenCalledWith('id', ['manual', 'import']);
    expect(select.mock.calls[0][0]).not.toContain('cycling_mode_override');
    expect(result.data).toHaveLength(3);
    expect(result.error).toBeNull();
    expect(result.data[0]).toMatchObject({ source: 'manual', route_polyline: 'preset-route' });
    expect(result.data[1]).toMatchObject({ source: 'polar', route_polyline: 'import-route' });
    expect(result.data[2].entry_kind).toBe('journal_entry');
  });
});

it('loads complete Calendar months beyond the default limit with stable ownership and ordering',async()=>{
  const records=Array.from({length:1001},(_,i)=>({id:String(i)}));
  const q={select:vi.fn().mockReturnThis(),eq:vi.fn().mockReturnThis(),gte:vi.fn().mockReturnThis(),lt:vi.fn().mockReturnThis(),order:vi.fn().mockReturnThis(),range:vi.fn(async(start:number,end:number)=>({data:records.slice(start,end+1),error:null}))};
  from.mockReturnValue(q);
  const result=await fetchCalendarActivities('owner','2024-10-01','2024-11-01');
  expect(result.data).toHaveLength(1001);expect(q.range.mock.calls).toEqual([[0,499],[500,999],[1000,1499]]);
  expect(q.eq).toHaveBeenCalledWith('user_id','owner');expect(q.order).toHaveBeenCalledWith('id',{ascending:true});
});

it("starts MoveMiles while import status is pending and counts locked rows in the page", async () => {
  let finishStatus!: (result: { data: []; error: null }) => void;
  const status = new Promise(resolve => { finishStatus = resolve; });
  rpc.mockImplementation(async (name: string) => name === "get_journal_feed_page_v2" ? {
    data: [
      { id: "import", entry_kind: "activity", source: "polar" },
      { id: "manual", entry_kind: "activity", source: "manual" },
    ],
    error: null,
  } : { data: [{ activity_id: "manual", move_miles: 2 }], error: null });
  from.mockReturnValue({ select: () => ({ in: () => status }) });
  const result = fetchFeedPage(2);
  await vi.waitFor(() => expect(rpc).toHaveBeenCalledWith("activity_move_miles_cards", { p_activity_ids: ["import", "manual"] }));
  finishStatus({ data: [], error: null });
  expect(await result).toMatchObject({
    data: [{ id: "manual", move_miles: 2 }],
    error: null,
    pageKeys: ["activity:import", "activity:manual"],
  });
});

it("distinguishes a failed core read from an empty page", async () => {
  rpc.mockResolvedValueOnce({ data: null, error: { message: "Offline" } });
  expect(await fetchFeedPage(20)).toMatchObject({ data: [], error: { message: "Offline" }, pageKeys: [] });
  rpc.mockResolvedValueOnce({ data: [], error: null });
  expect(await fetchFeedPage(20)).toMatchObject({ data: [], error: null, pageKeys: [] });
});

it("fails the whole page when import status could not be read", async () => {
  rpc.mockResolvedValueOnce({
    data: [{ id: "import", entry_kind: "activity", source: "strava" }],
    error: null,
  });
  const failure = { message: "Status unavailable" };
  from.mockReturnValue({ select: () => ({ in: async () => ({ data: null, error: failure }) }) });
  expect(await fetchFeedPage(20)).toMatchObject({ data: [], error: failure });
});
