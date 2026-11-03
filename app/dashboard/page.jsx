import {loadData,loadKnowledge} from '../../lib/server-data.mjs';
import Dashboard from '../../components/Dashboard';
export const runtime='nodejs';
export default function Page(){return <Dashboard data={JSON.parse(JSON.stringify(loadData()))} knowledge={loadKnowledge()}/>;}
