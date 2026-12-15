import { readFileSync } from 'node:fs';
import { brandForTheme, normalizeBrand } from './brand.mjs';

const pack = file => readFileSync(new URL(`../../plugin/skills/cleantake/assets/brands/cleantake/${file}`, import.meta.url), 'utf8');
const placement = pack('README.md').split('\n\n')[1];
const looks = { light: JSON.parse(pack('look-light.json')), dark: JSON.parse(pack('look-dark.json')) };

export const isCleanTake = context => context.repository?.toLowerCase() === 'remotely-works/cleantake';

export function filmBrand(repository, theme, brand) {
  if (brand || !isCleanTake({ repository }) || theme !== 'light') return brandForTheme(brand, theme);
  return normalizeBrand({ brand: { tokens: { titleUnderline: looks.light.color.accent } } });
}

export function filmStyle(context, theme) {
  if (!isCleanTake(context)) return null;
  const { color, mood } = looks[theme];
  return {
    directions: `${placement} Theme: ${mood}. Roobert SemiBold for titles, Inter for body, Geist Mono for technical text. Only use lime in the supplied icon, the light title underline and small markers.`,
    colors: { ground: color.ground, surface2: color.deep, ink: color.ink, muted: color.mute, border: color.line, accent: color.accent2 },
  };
}
