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
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

import type { VinylMemFsEditorFile } from 'mem-fs-editor';
import { setModifiedFileState } from 'mem-fs-editor/state';
import { transform } from 'p-transform';
import File from 'vinyl';

import { createESLintTransform } from './eslint-transform.ts';
import { createPrettierTransform } from './prettier-support.ts';

const createFile = (dir: string, name: string, contents: string): VinylMemFsEditorFile => {
  const file = new File({ cwd: dir, base: dir, path: join(dir, name), contents: Buffer.from(contents) }) as unknown as VinylMemFsEditorFile;
  setModifiedFileState(file);
  return file;
};

const commit = async (file: VinylMemFsEditorFile, formatter: NodeJS.ReadWriteStream) => {
  await pipeline(
    Readable.from([file]),
    formatter,
    transform(() => undefined),
  );
  return file.contents!.toString();
};

describe('generator - bootstrap - formatter pools', () => {
  const unusedImport = "import { Foo } from 'bar';\nexport const foo = 'bar';\n";
  let dirs: string[];

  before(() => {
    dirs = [mkdtempSync(join(tmpdir(), 'jhi-pools-')), mkdtempSync(join(tmpdir(), 'jhi-pools-'))];
  });

  after(() => {
    for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
  });

  it('lints the files of each commit in its own destination', async () => {
    for (const dir of dirs) {
      const file = createFile(dir, 'foo.ts', unusedImport);
      expect(await commit(file, await createESLintTransform({ cwd: dir }))).toBe("export const foo = 'bar';\n");
    }
  });

  it('formats with the config files of each commit', async () => {
    const [dir] = dirs;
    const cwd = process.cwd();
    process.chdir(dir);
    try {
      writeFileSync(join(dir, '.prettierrc'), JSON.stringify({ singleQuote: false }));
      expect(await commit(createFile(dir, 'a.ts', "const a = 'x';\n"), await createPrettierTransform.call(undefined as any))).toBe(
        'const a = "x";\n',
      );
      writeFileSync(join(dir, '.prettierrc'), JSON.stringify({ singleQuote: true }));
      expect(await commit(createFile(dir, 'a.ts', 'const a = "x";\n'), await createPrettierTransform.call(undefined as any))).toBe(
        "const a = 'x';\n",
      );
    } finally {
      process.chdir(cwd);
    }
  });

  it('formats with the config files of each commit on every thread of the pool', async () => {
    const [dir] = dirs;
    const cwd = process.cwd();
    // Prettier alone in the commit gets the three threads, each one formatting files of both commits.
    const commitAll = async (contents: string) => {
      const files = Array.from({ length: 12 }, (_, index) => createFile(dir, `many-${index}.ts`, contents));
      await pipeline(
        Readable.from(files),
        await createPrettierTransform.call(undefined as any, { formatterThreads: 3 }),
        transform(() => undefined),
      );
      return files.map(file => file.contents!.toString());
    };
    process.chdir(dir);
    try {
      writeFileSync(join(dir, '.prettierrc'), JSON.stringify({ singleQuote: false }));
      expect(new Set(await commitAll("const a = 'x';\n"))).toEqual(new Set(['const a = "x";\n']));
      writeFileSync(join(dir, '.prettierrc'), JSON.stringify({ singleQuote: true }));
      expect(new Set(await commitAll('const a = "x";\n'))).toEqual(new Set(["const a = 'x';\n"]));
    } finally {
      process.chdir(cwd);
    }
  });

  it('formats no JSON file already formatted in a worker', async () => {
    const [dir] = dirs;
    const cwd = process.cwd();
    // threads of no other spec: a pool of its own, started by the first file sent to a worker.
    const formatterThreads = 7;
    const formatted = '{\n  "a": {\n    "b": "c"\n  }\n}\n';
    let created = 0;
    const onWorker = () => created++;
    process.chdir(dir);
    process.on('worker', onWorker);
    try {
      writeFileSync(join(dir, '.prettierrc'), JSON.stringify({}));
      const files = [createFile(dir, 'a.json', formatted), createFile(dir, 'b.json', formatted)];
      await pipeline(
        Readable.from(files),
        await createPrettierTransform.call(undefined as any, { formatterThreads }),
        transform(() => undefined),
      );
      expect(files.map(file => file.contents!.toString())).toEqual([formatted, formatted]);
      expect(created).toBe(0);
      const unformatted = createFile(dir, 'c.json', '{"a": [1]}');
      expect(await commit(unformatted, await createPrettierTransform.call(undefined as any, { formatterThreads }))).toBe('{ "a": [1] }\n');
      expect(created).toBe(1);
    } finally {
      process.off('worker', onWorker);
      process.chdir(cwd);
    }
  });

  it('starts no worker for a next commit of the process', async () => {
    const [dir] = dirs;
    await commit(createFile(dir, 'b.ts', unusedImport), await createESLintTransform({ cwd: dir }));
    let created = 0;
    const onWorker = () => created++;
    process.on('worker', onWorker);
    try {
      await commit(createFile(dir, 'c.ts', unusedImport), await createESLintTransform({ cwd: dir }));
    } finally {
      process.off('worker', onWorker);
    }
    expect(created).toBe(0);
  });
});
