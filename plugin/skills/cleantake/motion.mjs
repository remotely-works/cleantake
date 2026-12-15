import { pathToFileURL } from 'node:url';
import { join } from 'node:path';
import { installNanoframes } from '../../nanoframes.mjs';
import packs from './motion-packs.json' with { type: 'json' };

const { components, listMotion } = await import(pathToFileURL(join(installNanoframes(), 'kits/component-catalog.mjs')));
export { components, packs };

export function packComponents(name) {
  if (!Object.hasOwn(packs, name)) throw new Error(`Choose a motion pack: ${Object.keys(packs).join(', ')}.`);
  return packs[name].ids.map(id => {
    const item = components.find(component => component.id === id);
    if (!item) throw new Error(`Unknown Nanoframes component in ${name}: ${id}`);
    return item;
  });
}

export function motionBrief() {
  const product = packComponents('product');
  const native = product.filter(item => item.usage);
  return [
    `Default PR motion pack: Product. ${packs.product.direction}`,
    'Use data-nf only for native components. Choose the simplest move that demonstrates this action:',
    ...native.map(item => `data-nf="${item.id}" — ${item.usage}`),
    'For a different visual, design it directly in HTML and CSS. These are references only, not data-nf values:',
    ...product.filter(item => !item.usage && item.category === 'product-ui').map(item => `${item.title}: ${item.description}`),
  ].join('\n');
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const at = args.indexOf('--pack');
  const name = at === -1 ? null : args.splice(at, 2)[1];
  const items = name === null ? components : packComponents(name);
  if (name) console.log(`${name}: ${packs[name].direction}`);
  listMotion(items, args);
}
