import fs from 'node:fs';
import path from 'node:path';
import {DatabaseSync} from 'node:sqlite';
let cached;
let database;
export function loadDatabase() {
  if (!database) database = new DatabaseSync(path.join(process.cwd(),'public/data/meridian.db'), {readOnly:true});
  return database;
}
export function loadData() {
  if(!cached) {
    cached=JSON.parse(fs.readFileSync(path.join(process.cwd(),'data/demo.json'),'utf8'));
    const db=loadDatabase();
    cached.monthly=db.prepare('SELECT * FROM workforce_monthly ORDER BY month, team_id').all();
    cached.surveys=db.prepare('SELECT * FROM survey_waves ORDER BY month, team_id').all();
    cached.comments=db.prepare('SELECT * FROM employee_comments ORDER BY month, comment_id').all();
    cached.interventions=db.prepare('SELECT * FROM interventions ORDER BY start_date, id').all();
  }
  return cached;
}
export function loadKnowledge() {return JSON.parse(fs.readFileSync(path.join(process.cwd(),'data/knowledge.json'),'utf8'));}
// Passage vectors from scripts/build-embeddings.mjs; empty until built, which keeps the analyst on keyword retrieval.
let vectors;
export function loadEmbeddings() {
  if(!vectors){const file=path.join(process.cwd(),'data/knowledge.embeddings.json');vectors=fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')).vectors:{};}
  return vectors;
}
