/**
 * Copyright 2013-2026 the original author or authors from the JHipster project.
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
import { describe, expect, it } from 'expect-node';

import { findScriptsWithUnsafeValues, findShellUnsafeValues } from './package-json-scripts.ts';

describe('javascript-simple-application - support - package-json-scripts', () => {
  describe('findShellUnsafeValues', () => {
    it('should return nothing for plain values', () => {
      expect(
        findShellUnsafeValues({ baseName: 'jhipster', clientRootDir: 'packages/web-app_1.0/', serverPort: 8080, skipClient: true }),
      ).toEqual([]);
    });

    it('should return nothing for a nullish configuration', () => {
      expect(findShellUnsafeValues(undefined)).toEqual([]);
      expect(findShellUnsafeValues(null)).toEqual([]);
    });

    for (const character of ['"', "'", '`', '\\', ';', '|', '&', '$', '<', '>', '(', ')', '\r', '\n']) {
      it(`should return a value with ${JSON.stringify(character)}`, () => {
        const value = `x${character}y/`;
        expect(findShellUnsafeValues({ baseName: 'jhipster', clientRootDir: value })).toEqual([{ property: 'clientRootDir', value }]);
      });
    }

    it('should return the values of nested objects and arrays with the path of their property', () => {
      expect(
        findShellUnsafeValues({
          applications: { gateway: { devServerPort: '9000;id' } },
          languages: ['en', 'pt$(id)'],
        }),
      ).toEqual([
        { property: 'applications.gateway.devServerPort', value: '9000;id' },
        { property: 'languages[1]', value: 'pt$(id)' },
      ]);
    });
  });

  describe('findScriptsWithUnsafeValues', () => {
    const unsafeValues = [{ property: 'clientRootDir', value: 'x;id;#/' }];

    it('should return nothing without scripts', () => {
      expect(findScriptsWithUnsafeValues({}, unsafeValues)).toEqual([]);
    });

    it('should return nothing for scripts that do not embed the value', () => {
      expect(findScriptsWithUnsafeValues({ scripts: { test: 'npm run lint && npm run -w x/ test; echo done' } }, unsafeValues)).toEqual([]);
    });

    it('should ignore the scripts that are not a string', () => {
      expect(findScriptsWithUnsafeValues({ scripts: { test: ['x;id;#/'] } }, unsafeValues)).toEqual([]);
    });

    it('should return the scripts that embed the value with its property', () => {
      expect(
        findScriptsWithUnsafeValues(
          { scripts: { lint: 'eslint .', 'webapp:build': 'npm run -w x;id;#/ webapp:build', test: 'npm run -w x;id;#/ test' } },
          unsafeValues,
        ),
      ).toEqual([
        { script: 'webapp:build', property: 'clientRootDir' },
        { script: 'test', property: 'clientRootDir' },
      ]);
    });

    it('should not look at the other properties of the package.json', () => {
      expect(findScriptsWithUnsafeValues({ description: 'x;id;#/', scripts: { lint: 'eslint .' } } as any, unsafeValues)).toEqual([]);
    });
  });
});
