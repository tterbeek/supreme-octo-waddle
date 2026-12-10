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
function formatWholeDistance(amount: number, units: UnitSystem) {
 return `${amount.toFixed(0)} ${units === 'imperial' ? 'mi' : 'km'}`;
}

export function formatWholeMoveMilesEquivalent(virtualKm: number | string, units: UnitSystem) {
 const amount = units === 'imperial' ? virtualKmToMoveMiles(virtualKm) : Number(virtualKm);
 return formatWholeDistance(amount, units);
}

/** Activity-card RPC values are already expressed in MoveMarks. */
export function formatMoveMilesCount(value: number | string, units: UnitSystem) {
 const amount = units === 'imperial' ? Number(value) : moveMilesToVirtualKm(value);
 return formatWholeDistance(amount, units);
}

export function challengeDistance(value:number|string,units:UnitSystem){
 return Number(value)/(units==='imperial'?1.609344:1);
}
export function virtualQuantity(value:number|string,units:UnitSystem){
 return challengeDistance(value,units).toLocaleString(undefined,{maximumFractionDigits:1});
}
