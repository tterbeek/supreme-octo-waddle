import { beforeEach, describe, expect, it, vi } from 'vitest';
const {rpc,from}=vi.hoisted(()=>({rpc:vi.fn(),from:vi.fn()}));
vi.mock('../supabaseClient',()=>({supabase:{rpc,from}}));
import {replaceActivityEquipment} from './equipment.service';
const missing={code:'PGRST202',message:'Function missing'};
function olderSchema(previous:string[]=[],insertError:unknown=null,status='ready'){
 rpc.mockResolvedValue({error:missing});
 const maybeSingle=vi.fn().mockResolvedValue({data:{id:'activity',import_status:status},error:null});
 const insert=vi.fn().mockResolvedValue({error:insertError});
 const remove=vi.fn().mockResolvedValue({error:null});
 from.mockImplementation((table:string)=> table==='activities'
  ? {select:()=>({eq:()=>({maybeSingle})})}
  : {select:()=>({eq:async()=>({data:previous.map(equipment_id=>({equipment_id})),error:null})}),insert,delete:()=>({eq:()=>({in:remove})})});
 return {insert,remove};
}
describe('activity equipment compatibility',()=>{
 beforeEach(()=>{rpc.mockReset();from.mockReset();});
 it('uses the atomic RPC when present',async()=>{
  rpc.mockResolvedValue({error:null});
  expect(await replaceActivityEquipment('activity',['shoe','shoe'])).toEqual({error:null});
  expect(rpc).toHaveBeenCalledWith('set_activity_equipment',{p_activity:'activity',p_ids:['shoe']});
  expect(from).not.toHaveBeenCalled();
 });
 it('preserves existing links and adds only missing selections on older schemas',async()=>{
  const {insert,remove}=olderSchema(['keep','old']);
  expect(await replaceActivityEquipment('activity',['keep','new'])).toEqual({error:null});
  expect(insert).toHaveBeenCalledWith([{activity_id:'activity',equipment_id:'new'}]);
  expect(remove).toHaveBeenCalledWith('equipment_id',['old']);
  expect(insert.mock.invocationCallOrder[0]).toBeLessThan(remove.mock.invocationCallOrder[0]);
 });
 it('does not erase prior selections if an addition is rejected',async()=>{
  const denied={code:'42501',message:'Denied'};
  const {remove}=olderSchema(['old'],denied);
  expect((await replaceActivityEquipment('activity',['foreign'])).error).toBe(denied);
  expect(remove).not.toHaveBeenCalled();
 });
 it('does not fall back on an RPC authorization or network error',async()=>{
  for(const code of ['42501','P0001','FETCH_ERROR']){
   rpc.mockResolvedValue({error:{code}});
   expect((await replaceActivityEquipment('activity',[])).error).toEqual({code});
  }
  expect(from).not.toHaveBeenCalled();
 });
 it('rejects unfinished imports on older schemas',async()=>{
  const {insert,remove}=olderSchema([],null,'processing');
  expect((await replaceActivityEquipment('activity',['shoe'])).error?.message).toBe('Activity unavailable');
  expect(insert).not.toHaveBeenCalled();expect(remove).not.toHaveBeenCalled();
 });
 it('allows clearing the selection without inserting anything',async()=>{
  const {insert,remove}=olderSchema(['old']);
  expect(await replaceActivityEquipment('activity',[])).toEqual({error:null});
  expect(insert).not.toHaveBeenCalled();expect(remove).toHaveBeenCalledWith('equipment_id',['old']);
 });
});
