import {loadData,loadDatabase} from '../../../lib/server-data.mjs';
export const runtime='nodejs';
export async function GET(){
  const d=loadData();
  const records=loadDatabase().prepare('SELECT COUNT(*) AS total FROM workforce_monthly').get().total;
  return Response.json({status:'ok',organization:d.organization.name,teams:d.teams.length,operatingRecords:records,period:[d.organization.start_month,d.organization.end_month],analyst:process.env.OPENAI_API_KEY?'ai-enabled':'key-needed',storage:'Read-only SQLite; action plans saved in this browser'});
}
