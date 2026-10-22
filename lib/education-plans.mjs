// Recognize original demo metadata only. Never rewrite free-form staff notes.
const legacySites=['North','Capitol','Riverbend','Lakeside','Westbridge','South'];
const legacyUnits=['Emergency','Medical-Surgical','Critical Care','Outpatient','Patient Access','Laboratory'];
const defaultTitles={
  'Shift recognition routine':'Staff recognition routine',
  'Resource and handoff review':'Resource and coordination review',
};
export function educationPlans(plans,teams,seeds={}) {
  return plans.map(plan=>{
    const index=Number(plan.teamId.slice(1))-1;
    const oldName=index===36?'Westbridge Infusion':`${legacySites[Math.floor(index/6)]} ${legacyUnits[index%6]}`;
    const team=teams.find(t=>t.id===plan.teamId);
    if(!team||plan.teamName!==oldName)return plan;
    return {...plan,teamName:team.name,title:defaultTitles[plan.title]||plan.title,
      // Rebase original demo examples against the education dataset, not hospital metrics.
      ...(seeds[plan.id]?{baseline:seeds[plan.id].baseline}:{}),
    };
  });
}
