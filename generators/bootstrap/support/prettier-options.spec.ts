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

import { after, before, describe, expect, it } from 'expect-node';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { format } from 'prettier';

import { createPrettierOptionsResolver, isFormattedJson, prettierErrorMessage } from './prettier-options.ts';

describe('generator - bootstrap - prettier options', () => {
  let dir: string;

  before(() => {
    dir = mkdtempSync(join(tmpdir(), 'jhi-prettier-options-'));
    mkdirSync(join(dir, 'src'));
  });

  after(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  describe('createPrettierOptionsResolver', () => {
    it('applies the overrides of the config file by file', async () => {
      writeFileSync(join(dir, '.prettierrc'), JSON.stringify({ tabWidth: 2, overrides: [{ files: '*.java', options: { tabWidth: 4 } }] }));
      const resolve = createPrettierOptionsResolver();
      expect((await resolve(join(dir, 'src', 'a.ts')))?.tabWidth).toBe(2);
      expect((await resolve(join(dir, 'src', 'A.java')))?.tabWidth).toBe(4);
    });

    it('looks the config file of a folder up once', async () => {
      const folder = mkdtempSync(join(dir, 'once-'));
      writeFileSync(join(dir, '.prettierrc'), JSON.stringify({ tabWidth: 2 }));
      const resolve = createPrettierOptionsResolver();
      expect((await resolve(join(folder, 'a.ts')))?.tabWidth).toBe(2);
      writeFileSync(join(folder, '.prettierrc'), JSON.stringify({ tabWidth: 8 }));
      expect((await resolve(join(folder, 'b.ts')))?.tabWidth).toBe(2);
      expect((await createPrettierOptionsResolver()(join(folder, 'b.ts')))?.tabWidth).toBe(8);
    });

    it('reads the config files again for a next commit', async () => {
      writeFileSync(join(dir, '.prettierrc'), JSON.stringify({ singleQuote: false }));
      expect((await createPrettierOptionsResolver()(join(dir, 'src', 'a.ts')))?.singleQuote).toBe(false);
      writeFileSync(join(dir, '.prettierrc'), JSON.stringify({ singleQuote: true }));
      expect((await createPrettierOptionsResolver()(join(dir, 'src', 'a.ts')))?.singleQuote).toBe(true);
    });

    it('gives null without config file', async () => {
      const lonely = mkdtempSync(join(tmpdir(), 'jhi-prettier-no-config-'));
      try {
        expect(await createPrettierOptionsResolver()(join(lonely, 'a.ts'))).toBe(null);
      } finally {
        rmSync(lonely, { recursive: true, force: true });
      }
    });
  });

  describe('isFormattedJson', () => {
    const json = '{\n  "a": "b",\n  "c": {\n    "d": 1\n  },\n  "e": {}\n}\n';

    it('is true for the content JSON.stringify gives, which prettier leaves as is', async () => {
      expect(await isFormattedJson('/app/i18n/en/global.json', json, {})).toBe(true);
      expect(await format(json, { filepath: '/app/i18n/en/global.json' })).toBe(json);
    });

    it('follows the indentation of the options', async () => {
      const tabs = '{\n\t"a": "b"\n}\n';
      expect(await isFormattedJson('/app/a.json', tabs, { useTabs: true })).toBe(true);
      expect(await isFormattedJson('/app/a.json', tabs, {})).toBe(false);
      expect(await isFormattedJson('/app/a.json', '{\n    "a": "b"\n}\n', { tabWidth: 4 })).toBe(true);
    });

    it('is false for a content prettier may change', async () => {
      expect(await isFormattedJson('/app/a.json', '{\n  "a": [\n    1\n  ]\n}\n', {})).toBe(false);
      expect(await format('{\n  "a": [\n    1\n  ]\n}\n', { filepath: '/app/a.json' })).toBe('{\n  "a": [1]\n}\n');
      expect(await isFormattedJson('/app/a.json', '{"a": "b"}\n', {})).toBe(false);
      expect(await isFormattedJson('/app/a.json', '{\r\n  "a": "b"\r\n}\r\n', {})).toBe(false);
      expect(await isFormattedJson('/app/a.json', '{\n  "a": "b"\n}', {})).toBe(false);
      expect(await isFormattedJson('/app/a.json', '{\n  "a": \n}\n', {})).toBe(false);
    });

    it('is false for the files of another parser, plugin or line ending', async () => {
      expect(await isFormattedJson('/app/a.ts', json, {})).toBe(false);
      expect(await isFormattedJson('/app/package.json', json, {})).toBe(false);
      expect(await isFormattedJson('/app/a.json', json, { parser: 'json5' })).toBe(false);
      expect(await isFormattedJson('/app/a.json', json, { plugins: ['plugin'] })).toBe(false);
      expect(await isFormattedJson('/app/a.json', json, { endOfLine: 'crlf' })).toBe(false);
      expect(await isFormattedJson('/app/a.json', json, { parser: 'json', endOfLine: 'auto' })).toBe(true);
    });
  });

  it('tells the file and the lines of a content prettier could not format', () => {
    expect(prettierErrorMessage('a.json', '{', new Error('bad'))).toBe('Error parsing file a.json: Error: bad\n\nAt: 1: {');
    expect(prettierErrorMessage('a.json', '', new Error('bad'))).toBe('Unknown prettier error: Error: bad');
  });
});
