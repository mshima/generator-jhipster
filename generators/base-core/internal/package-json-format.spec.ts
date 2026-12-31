/**
 * Copyright 2013-2027 the original author or authors from the JHipster project.
 *
 * This file is part of the JHipster project, see https://www.jhipster.tech/
 * for more information.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *      https://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */
import { before, describe, expect, it } from 'expect-node';

import BaseCoreGenerator from '../index.ts';

import { createPackageJsonFormat, sanitizePackageJsonScriptValue } from './package-json-format.ts';

import { defaultHelpers as helpers, result } from '#testing';

describe('generator - base-core - package-json-format', () => {
  describe('sanitizePackageJsonScriptValue', () => {
    it('should remove the characters that close a literal or a command', () => {
      expect(sanitizePackageJsonScriptValue('a"b\'c`d\\e;f|g&h$i<j>k(l)m\r\nn')).toBe('abcdefghijklmn');
    });

    it('should remove the dashes of an option', () => {
      expect(sanitizePackageJsonScriptValue('x --node-options=--require=./x.js')).toBe('x node-options=--require=./x.js');
      expect(sanitizePackageJsonScriptValue('--yes')).toBe('yes');
    });

    it('should keep a folder and a command with spaces', () => {
      expect(sanitizePackageJsonScriptValue('packages/web-app_1.0/')).toBe('packages/web-app_1.0/');
      expect(sanitizePackageJsonScriptValue('docker push')).toBe('docker push');
    });
  });

  it('should tell the file of an invalid json', () => {
    const { parse } = createPackageJsonFormat(() => content => content);
    expect(() => parse({ path: '/app/package.json', contents: Buffer.from('{') })).toThrow(
      /Could not parse JSON in file: \/app\/package\.json/,
    );
  });

  describe('with a configuration value a shell runs', () => {
    before(async () => {
      class PackageJsonGenerator extends BaseCoreGenerator {
        async [BaseCoreGenerator.WRITING]() {
          const { clientRootDir, jhiPrefix } = this.config.getAll() as { clientRootDir: string; jhiPrefix: string };
          this.packageJson.merge({
            description: `uses ${clientRootDir}`,
            scripts: { merged: `npm --prefix ${clientRootDir} test && echo "done"` },
          });
          this.packageJson.createStorage('scripts').set('stored', `cd ${clientRootDir}`);
          this.packageJson.createStorage<Record<string, string>>('config').createProxy().prefix = jhiPrefix;
          this.createStorage('client/package.json').set('scripts', { client: `cd ${clientRootDir}` });
          this.mergeDestinationJson('merged/package.json', { scripts: { json: `cd ${clientRootDir}` } });
          this.mergeDestinationJson('merged/other.json', { scripts: { json: `cd ${clientRootDir}` } });
        }
      }

      await helpers
        .run(PackageJsonGenerator as any, { namespace: 'jhipster:package-json' })
        .withJHipsterConfig({ clientRootDir: 'we;b/', jhiPrefix: '80$(id)' });
    });

    it('should sanitize the value in the scripts and in the config only', () => {
      result.assertJsonFileContent('package.json', {
        description: 'uses we;b/',
        scripts: { merged: 'npm --prefix web/ test && echo "done"', stored: 'cd web/' },
        config: { prefix: '80id' },
      });
    });

    it('should sanitize the package.json of other folders and no other json', () => {
      result.assertJsonFileContent('client/package.json', { scripts: { client: 'cd web/' } });
      result.assertJsonFileContent('merged/package.json', { scripts: { json: 'cd web/' } });
      result.assertJsonFileContent('merged/other.json', { scripts: { json: 'cd we;b/' } });
    });
  });
});
