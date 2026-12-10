import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { describe, it } from 'node:test';

import { defaultHelpers as helpers, entitiesWithRelationships, entitiesServerSamples, runResult } from '#testing';

const samplesDir = '.blueprint/generate-sample/templates/test-integration';
const jdlSamples = Object.fromEntries(
  readdirSync(`${samplesDir}/jdl-samples`).map(dir => {
    const file = readdirSync(`${samplesDir}/jdl-samples/${dir}`).find(f => f.endsWith('.jdl'))!;
    return [dir, readFileSync(`${samplesDir}/jdl-samples/${dir}/${file}`, 'utf8')];
  }),
);
jdlSamples['jdl-default+entities'] = ['jdl-default/app.jdl', 'jdl-entities/entities.jdl']
  .map(f => readFileSync(`${samplesDir}/samples/${f}`, 'utf8'))
  .join('\n');
const entities = [...entitiesWithRelationships, ...entitiesServerSamples.filter(e => !entitiesWithRelationships.some(r => r.name === e.name))];
const configs: Record<string, Record<string, unknown>> = {
  'es-gatling-cypress-gradle': { searchEngine: 'elasticsearch', testFrameworks: ['gatling', 'cypress'], buildTool: 'gradle' },
  'react-playwright': { clientFramework: 'react', testFrameworks: ['playwright'], cacheProvider: 'ehcache', enableHibernateCache: true },
  'graalvm-openapi': { graalvmSupport: true, enableSwaggerCodegen: true, buildTool: 'gradle', clientFramework: 'vue' },
};
const rounds = Number(process.env.ROUNDS ?? 1);
const out = process.env.OUT!;

const snapshotHashes = () => {
  const files: Record<string, string> = {};
  for (const [file, { contents }] of Object.entries(runResult.getSnapshot())) {
    if (contents !== null && contents !== undefined) files[file] = createHash('sha256').update(contents).digest('hex');
  }
  return files;
};

describe('ejs cache check 2', () => {
  it('generates', async () => {
    const result: any = { times: {}, files: {} };
    const apps: Record<string, { config: any; entities: any[] }> = {};
    for (const [name, jdl] of Object.entries(jdlSamples)) {
      await helpers.runJDL(jdl).withOptions({ jsonOnly: true });
      const snapshot = runResult.getSnapshot();
      for (const [file, { contents }] of Object.entries(snapshot)) {
        const match = /^(?:(.*)\/)?\.yo-rc\.json$/.exec(file);
        if (!match || !contents) continue;
        const folder = match[1] ?? '';
        const config = JSON.parse(contents)['generator-jhipster'];
        if (!config || config.deploymentType || !config.baseName) continue;
        const prefix = folder ? `${folder}/.jhipster/` : '.jhipster/';
        const entities = Object.entries(snapshot)
          .filter(([f, { contents: c }]) => f.startsWith(prefix) && f.endsWith('.json') && c)
          .map(([, { contents: c }]) => JSON.parse(c!));
        apps[`${name}/${folder || config.baseName}`] = { config, entities };
      }
    }
    const runs: Record<string, () => Promise<unknown>> = {
      ...Object.fromEntries(Object.entries(apps).map(([name, { config, entities }]) => [`jdl:${name}`, async () => helpers.runJHipster('app').withJHipsterConfig(config, entities).withOptions({ experimental: true })])),
      ...Object.fromEntries(
        Object.entries(configs).map(([name, config]) => [`app:${name}`, async () => helpers.runJHipster('app').withJHipsterConfig(config, entities)]),
      ),
      'generate-blueprint-js': async () =>
        helpers.runJHipster('generate-blueprint').withOptions({ allGenerators: true, javascriptBlueprint: true, skipInstall: true }),
      workspaces: async () =>
        helpers
          .runJHipster('workspaces')
          .withOptions({ workspaces: true, monorepository: true, workspacesFolders: ['gateway', 'mobile'] })
          .withJHipsterConfig({ baseName: 'workspaces' })
          .withFiles({ 'mobile/package.json': { name: 'mobile' }, 'gateway/.yo-rc.json': { 'generator-jhipster': { baseName: 'gateway', applicationType: 'gateway' } } }),
      'generate-blueprint': async () =>
        helpers.runJHipster('generate-blueprint').withOptions({ allGenerators: true, standalone: true, skipInstall: true }),
    };
    for (let round = 0; round < rounds; round++) {
      for (const [name, jdl] of Object.entries(jdlSamples)) {
        const start = performance.now();
        await helpers.runJDL(jdl).withOptions({ jsonOnly: true });
        (result.times[`jdl-json:${name}`] ??= []).push(performance.now() - start);
        if (round === 0) result.files[`jdl-json:${name}`] = snapshotHashes();
      }
      for (const [name, run] of Object.entries(runs)) {
        const start = performance.now();
        await run();
        (result.times[name] ??= []).push(performance.now() - start);
        if (round === 0) result.files[name] = snapshotHashes();
      }
    }
    result.rendered = [...((globalThis as any).__rendered ?? [])];
    result.fs = (runResult.generator as any).fs.constructor.name;
    writeFileSync(out, JSON.stringify(result));
  });
});
