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
import { isFileStateModified } from 'mem-fs-editor/state';
import { Minimatch } from 'minimatch';
import { passthrough } from 'p-transform';
import { Piscina } from 'piscina';

import { isDistFolder } from '../../../lib/index.ts';
import type BaseGenerator from '../../base-core/index.ts';
import { addLineNumbers } from '../internal/transform-utils.ts';

import type eslintWorker from './eslint-worker.ts';
import { DEFAULT_FORMATTER_THREADS, FORMATTER_IDLE_TIMEOUT, getFormatterAllocator } from './formatter-allocator.ts';

type PoolOptions = Exclude<ConstructorParameters<typeof Piscina>[0], undefined>;

const useTsFile = !isDistFolder();

/** eslint is the first formatter of a commit: it gets the threads left first. */
const ESLINT_PRIORITY = 2;

/**
 * The pools of the process, by formatter threads, created at the first file to lint: its workers import eslint and its
 * configs once, not at each commit, and Piscina unrefs them when idle, so they don't keep the process alive. A worker
 * keys its ESLint instance by the destination, extensions and config of the commit. A pool keeps two threads; the ones
 * it starts beyond them, when the allocator gives eslint more threads, end after a while idle.
 */
const eslintPools = new Map<number, Piscina<Parameters<typeof eslintWorker>[0], ReturnType<typeof eslintWorker>>>();

export const createESLintTransform = async function (
  this: BaseGenerator | void,
  transformOptions: {
    ignoreErrors?: boolean;
    poolOptions?: PoolOptions;
    /** The threads the formatters of the process share (see getFormatterAllocator). */
    formatterThreads?: number;
  } & Partial<Parameters<typeof eslintWorker>[0]> = {},
) {
  const {
    extensions = 'js,cjs,mjs,ts,cts,mts,jsx,tsx,java',
    ignoreErrors,
    cwd,
    poolOptions,
    recreateEslint,
    formatterThreads = DEFAULT_FORMATTER_THREADS,
  } = transformOptions;
  const minimatch = new Minimatch(`**/*.{${extensions}}`, { dot: true });

  const workerModule = new URL(`./eslint-worker.${useTsFile ? 'ts' : 'js'}`, import.meta.url);
  // Custom pool options get a pool of the commit.
  let pool: Piscina<Parameters<typeof eslintWorker>[0], ReturnType<typeof eslintWorker>> | undefined;
  const slot = getFormatterAllocator(formatterThreads).register(ESLINT_PRIORITY);
  const getPool = () => {
    let shared = eslintPools.get(formatterThreads);
    if (!shared) {
      shared = new Piscina({
        minThreads: 1,
        maxThreads: formatterThreads,
        idleTimeout: FORMATTER_IDLE_TIMEOUT,
        filename: workerModule.href,
      });
      eslintPools.set(formatterThreads, shared);
    }
    return shared;
  };

  const stream = passthrough(
    async file => {
      if (!minimatch.match(file.path) || !isFileStateModified(file)) {
        return;
      }
      const fileContents = file.contents.toString();
      pool ??= poolOptions ? new Piscina({ maxThreads: 2, idleTimeout: 100, filename: workerModule.href, ...poolOptions }) : getPool();
      const result = await slot.run(() =>
        pool!.run({
          cwd,
          filePath: file.path,
          fileContents,
          extensions,
          recreateEslint,
        } satisfies Parameters<typeof eslintWorker>[0]),
      );
      if ('result' in result) {
        file.contents = Buffer.from(result.result);
      }
      if ('error' in result) {
        const errorMessage = `Error parsing file ${file.relative}: ${result.error} at ${addLineNumbers(fileContents)}`;
        if (!ignoreErrors) {
          throw new Error(errorMessage);
        }

        this?.log?.warn?.(errorMessage);
      }
    },
    async () => {
      // No more files: the threads of eslint go to the formatters still running, like prettier of this commit.
      slot.release();
      if (poolOptions) {
        await pool?.destroy();
      }
    },
  );
  // A commit that fails gives its threads back too.
  stream.once('close', () => slot.release());
  return stream;
};
