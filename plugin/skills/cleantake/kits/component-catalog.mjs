import catalog from './components.json' with { type: 'json' };
import { motionComponents } from './components.js';

export const components = catalog.components.map(item => ({
  ...item,
  categoryLabel: catalog.categories[item.category],
  source: item.directory ? `${catalog.source}/${item.directory}/${item.id}` : null,
  usage: motionComponents[item.id]?.usage ?? null,
}));

export function searchMotion(items, query) {
  const terms = query.toLowerCase().trim().split(/\s+/);
  return items.filter(item => {
    const text = [item.id, item.title, item.category, item.categoryLabel, item.description, ...item.tags, item.note, item.usage].join(' ').toLowerCase();
    return terms.every(term => text.includes(term));
  });
}

export function listMotion(items, args) {
  const native = args.includes('--native');
  const query = args.filter(arg => arg !== '--native').join(' ');
  const matches = searchMotion(items, query).filter(item => !native || item.usage);
  for (const item of matches) {
    const action = item.usage ? `data-nf="${item.id}" · ${item.usage}` : `${item.id} · reference only · ${item.description}`;
    console.log(`[${item.categoryLabel}] ${action}`);
    if (item.note) console.log(`  Original preview: ${item.note}`);
    if (matches.length === 1 && item.source) console.log(`  Original reference: ${item.source}`);
  }
  if (!matches.length) console.log('No matches. Try fewer words.');
}

if (import.meta.main) listMotion(components, process.argv.slice(2));
