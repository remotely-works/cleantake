import { getObject } from './storage.mjs';

export type Motion = {
  id: string; title: string; category: string; description: string; tags: string[];
  packs: string[]; usage: string | null; note?: string; source: string; preview?: string;
  previewKind?: 'native' | 'illustration' | 'original';
};

export type MotionIndex = { revision: string; directions: Record<string, string>; entries: Motion[] };

export async function motionIndex(): Promise<MotionIndex | null> {
  try {
    const bytes = await getObject('references/motion/index.json');
    return JSON.parse(bytes.toString('utf8'));
  } catch (error) {
    if (error.code === 'ENOENT' || error.name === 'NoSuchKey' || error.$metadata?.httpStatusCode === 404) return null;
    throw error;
  }
}
