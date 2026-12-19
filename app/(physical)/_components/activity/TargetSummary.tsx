import type {BlockTargets, PlannedSet} from "@/lib/physical/types";
import {PlannedSets} from "./PlannedSets";
const labels={distanceKm:"km",durationSec:"s",repetitions:"sprintova",sprintDistanceM:"m po sprintu",sprintDurationSec:"s po sprintu",restSec:"s pauze",setCount:"serija",reps:"ponavljanja"};
export function TargetSummary({targets,sets}:{targets:BlockTargets;sets?:PlannedSet[]}){
 if(sets?.length)return <div className="space-y-1"><p className="text-xs font-medium text-muted-foreground">Planirane serije</p><PlannedSets sets={sets}/></div>;
 const entries=Object.entries(targets) as [keyof BlockTargets,{min:number;max:number}][];
 if(!entries.length)return null;
 return <p className="rounded-lg bg-primary/5 px-3 py-2 text-xs text-muted-foreground"><span className="font-medium text-foreground">Cilj: </span>{entries.map(([key,r])=>`${r.min===r.max?r.min:`${r.min}–${r.max}`} ${labels[key]}`).join(" · ")}</p>;
}
