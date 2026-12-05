import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Json3 } from '../../../src/captions/types';

const DIR = resolve(process.cwd(), 'tests/fixtures/captions');

export const CAPTION_FIXTURES = [
  'iG9CE55wbtY.manual.json',
  'UF8uR6Z6KLc.manual.json',
  'iG9CE55wbtY.asr.json',
  '68w4SCbKwLo.asr.json',
  'M_RcV4WSc3k.asr.json',
  'wqoTe3CLV_0.asr.json',
  'f2FlKi3GNvQ.manual.json',
] as const;

export type CaptionFixture = (typeof CAPTION_FIXTURES)[number];

export function loadCaptionFixture(name: CaptionFixture): Json3 {
  return JSON.parse(readFileSync(resolve(DIR, name), 'utf8')) as Json3;
}
