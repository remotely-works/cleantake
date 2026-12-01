import { readFileSync } from 'node:fs';

export default JSON.parse(readFileSync(new URL('./edit/shot-plan.json', import.meta.url), 'utf8'));
