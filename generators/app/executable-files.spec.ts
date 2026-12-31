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

import { defaultHelpers as helpers, result } from '#testing';

/** A folder that closes a string of a JavaScript file, and one of a JSON file, and adds code. No option declares it, nor checks it. */
const TEMPORARY_DIR = `x'+probe('id')+'", "builder": "./probe/`;

const EXECUTABLE_FILES =
  /(?:\.config\.(?:ts|mjs|cjs|js)(?:\.jhi.*)?|\.lintstagedrc\.cjs|angular\.json|devcontainer\.json|build-plugins\/[^/]+|\/scripts\/[^/]+\.js)$/;

const getExecutableFiles = () =>
  Object.entries(result.getSnapshot())
    .filter(([file]) => EXECUTABLE_FILES.test(file) && !file.includes('/webapp/'))
    .map(([file, { contents }]) => [file, contents!] as const);

describe('generator - app - executable files', () => {
  for (const clientFramework of ['angular', 'react', 'vue'] as const) {
    describe(`with ${clientFramework} and configuration values that close a string`, () => {
      before(async () => {
        await helpers.runJHipster('app').withJHipsterConfig({
          clientFramework,
          temporaryDir: TEMPORARY_DIR,
          jhiPrefixDashed: `x'+probe('id')+'`,
          databaseType: 'no',
          cacheProvider: 'no',
          enableHibernateCache: false,
          testFrameworks: ['cypress', 'playwright'],
        } as any);
      });

      it('should write no value that adds code', () => {
        const files = getExecutableFiles();
        const names = files.map(([file]) => file);
        expect(names).toEqual(expect.arrayContaining(['.lintstagedrc.cjs', '.devcontainer/devcontainer.json', 'cypress.config.ts']));
        const isUnsafe = (file: string, contents: string) =>
          file.endsWith('.json') ? /"builder": "\.\/probe/.test(contents) : contents.includes('probe(');
        expect(files.filter(([file, contents]) => isUnsafe(file, contents)).map(([file]) => file)).toEqual([]);
      });
    });
  }

  describe('with a secret key that has a line break', () => {
    before(async () => {
      await helpers.runJHipster('app').withJHipsterConfig({
        jwtSecretKey: 'secret\ninclude:\n  - probe.yml\nx-end: y',
        applicationType: 'gateway',
        authenticationType: 'jwt',
        clientFramework: 'no',
        skipClient: true,
        databaseType: 'no',
        messageBroker: 'kafka',
        serviceDiscoveryType: 'no',
      } as any);
    });

    it('should not add a key to the docker compose files', () => {
      const files = Object.entries(result.getSnapshot('**/src/main/docker/*.yml'));
      expect(files.length).toBeGreaterThan(5);
      expect(files.filter(([, { contents }]) => /^include:/m.test(contents!)).map(([file]) => file)).toEqual([]);
    });
  });
});
