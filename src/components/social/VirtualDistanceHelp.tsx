import { type ContributionCalculation } from '../../../supabase/functions/_shared/journeyDistance';
import { formatMoveMilesEquivalent, virtualQuantity } from '../../lib/virtualDistance';
import { useUnitSystem } from '../../contexts/UnitContext';
import MoveMarksIcon from '../MoveMarksIcon';

export function contributionExplanation(c:ContributionCalculation,unit:'metric'|'imperial'){
 const allowance=formatMoveMilesEquivalent(1,unit);
 if(c.explanationCode==='participation_already_counted')return "Included in today's participation contribution.";
 if(c.basis==='invalid')return 'Not counted because a recorded measurement is invalid.';
 if(c.basis==='participation')return `Movement without usable measurements adds ${allowance} of virtual progress to MoveMarks per person per day, alongside any measured movement.`;
 if(c.basis==='recorded_distance')return `Based on ${virtualQuantity(c.recordedDistanceKm??0,unit)} recorded ${unit==='imperial'?'miles':'km'}, this activity adds ${formatMoveMilesEquivalent(c.rawJourneyKm,unit)} of virtual progress to MoveMarks. Your pace and effort rating do not change this contribution.`;
 const minutes=Number(c.durationMinutesUsed).toLocaleString(undefined,{maximumFractionDigits:1});
 return `Based on ${minutes} logged minutes with no supported distance, this activity adds ${formatMoveMilesEquivalent(c.rawJourneyKm,unit)} of virtual progress to MoveMarks.`;
}
export default function VirtualDistanceHelp(){
 const {unitSystem}=useUnitSystem();
 const allowance=formatMoveMilesEquivalent(1,unitSystem);const runExample=formatMoveMilesEquivalent(11.25,unitSystem);
 return <details className="space-y-2 text-sm">
  <summary className="inline-flex min-h-11 items-center gap-1 py-3 text-movenotes-primary cursor-pointer"><MoveMarksIcon size={16}/>How activities contribute MoveMarks</summary>
  <p>MoveMarks bring different kinds of movement together for a shared Community challenge. They describe virtual progress, not the physical distance travelled.</p>
  <ul className="list-disc pl-5 space-y-2">
   <li>A 5 km run adds about {runExample} of virtual progress to MoveMarks, however quickly you finish.</li>
   <li>When distance is unavailable, logged time can contribute instead.</li>
   <li>Movement without usable time or distance adds {allowance} MoveMark per person per day, alongside measured movement.</li>
  </ul>
  <p>Effort ratings do not change your contribution. Electric bikes contribute less than conventional cycling. Your Journal keeps its original measurements.</p>
  <p>Only activities that match this challenge and are shared with this Community count. This is a shared adventure, not a fitness score.</p>
  <details className="space-y-2">
   <summary className="min-h-11 py-3 text-movenotes-primary cursor-pointer">What goes into the total</summary>
   <p>We use recorded distance where supported, then recorded time when distance is unavailable. Some activities without either measurement still contribute a small daily amount.</p>
   <p>The existing activity conversion and equipment rules are applied consistently. They do not change recorded activity data.</p>
   <p>Private notes, feelings, GPS and photos are not used in this calculation.</p>
  </details>
 </details>;
}
