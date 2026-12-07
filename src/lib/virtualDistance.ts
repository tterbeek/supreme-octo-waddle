import type { UnitSystem } from './units';
export { targetToKm } from '../../supabase/functions/_shared/journeyDistance';
const KM_PER_MOVE_MILE = 1.609344;
export function virtualKmToMoveMiles(value:number|string){return Number(value)/KM_PER_MOVE_MILE;}
export function moveMilesToVirtualKm(value:number|string){return Number(value)*KM_PER_MOVE_MILE;}
export function formatMoveMilesEquivalent(value:number|string,units:UnitSystem){
 const canonical=Number(value);
 const amount=units==='imperial'?virtualKmToMoveMiles(canonical):canonical;
 return `${amount.toLocaleString(undefined,{maximumFractionDigits:1})} ${units==='imperial'?'mi':'km'}`;
}
/** Activity-card RPC values are MoveMiles; convert that branded count into the viewer's preferred distance unit. */
export function formatMoveMilesCount(value:number|string,units:UnitSystem){
 return formatMoveMilesEquivalent(moveMilesToVirtualKm(value),units);
}
export function challengeDistance(value:number|string,units:UnitSystem){
 return Number(value)/(units==='imperial'?1.609344:1);
}
export function virtualQuantity(value:number|string,units:UnitSystem){
 return challengeDistance(value,units).toLocaleString(undefined,{maximumFractionDigits:1});
}
