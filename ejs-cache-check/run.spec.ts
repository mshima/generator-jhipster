import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { describe, it } from 'node:test';

import { defaultHelpers as helpers, entitiesWithRelationships, entitiesServerSamples, runResult } from '#testing';

const configs: Record<string, Record<string, unknown>> = {
  angular: { clientFramework: 'angular', enableTranslation: true, nativeLanguage: 'en', languages: ['en', 'fr'] },
  react: { clientFramework: 'react', authenticationType: 'oauth2', buildTool: 'gradle' },
  vue: { clientFramework: 'vue', databaseType: 'mongodb', enableTranslation: true, nativeLanguage: 'en', languages: ['en', 'pt-br'] },
  gateway: { applicationType: 'gateway', clientFramework: 'angular', reactive: true, prodDatabaseType: 'postgresql' },
};
const entities = [...entitiesWithRelationships, ...entitiesServerSamples.filter(e => !entitiesWithRelationships.some(r => r.name === e.name))];
const rounds = Number(process.env.ROUNDS ?? 1);
const out = process.env.OUT!;

describe('ejs cache check', () => {
  it('generates', async () => {
    const result: { times: Record<string, number[]>; files: Record<string, Record<string, string>> } = { times: {}, files: {} };
    for (let round = 0; round < rounds; round++) {
      for (const [name, config] of Object.entries(configs)) {
        const start = performance.now();
        await helpers.runJHipster('app').withJHipsterConfig(config, entities);
        const time = performance.now() - start;
        (result.times[name] ??= []).push(time);
        if (round === 0) {
          const files: Record<string, string> = {};
          for (const [file, { contents }] of Object.entries(runResult.getSnapshot())) {
            if (contents !== null && contents !== undefined) files[file] = createHash('sha256').update(contents).digest('hex');
          }
          result.files[name] = files;
        }
      }
    }
    (result as any).cache = (globalThis as any).__ejsCache; (result as any).fs = (runResult.generator as any).fs.constructor.name;
    writeFileSync(out, JSON.stringify(result));
  });
});
