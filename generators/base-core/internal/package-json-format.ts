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
import type { MergeFormat } from '@yeoman/format-editor';
import merge from 'lodash-es/merge.js';

type PackageJson = Record<string | number, any>;

/** The name of the build script filter of the scripts of the `package.json` files. */
export const PACKAGE_JSON_SCRIPTS_FILTER = 'packageJsonScripts';

/**
 * Removes what makes a shell run a value: the characters that close a literal or a command, and the dashes of an option of
 * the command, like the `--node-options` of npm. A space alone splits the value and runs nothing.
 */
export const sanitizePackageJsonScriptValue = (value: string): string =>
  value.replaceAll(/["'`\\;|&$<>()\r\n]/g, '').replaceAll(/(^|\s)-+/g, '$1');

const filterEntries = (entries: unknown, filterContent: (content: string) => string): unknown =>
  entries && typeof entries === 'object' ?
    Object.fromEntries(
      Object.entries(entries).map(([key, value]) => [filterContent(key), typeof value === 'string' ? filterContent(value) : value]),
    )
  : entries;

/**
 * The format of the `package.json` files, for the format editor of the generators and the storages: the values of the
 * configuration are filtered in the scripts, commands of a shell, and in the `config`, which the scripts expand.
 */
export const createPackageJsonFormat = (getContentFilter: () => (content: string) => string) =>
  ({
    parse({ path, contents }) {
      try {
        return JSON.parse(contents.toString());
      } catch (error) {
        throw new Error(`Could not parse JSON in file: ${path}. Detail: ${(error as Error).message}`, { cause: error });
      }
    },
    empty: () => ({}),
    mergeValue: (current, value) => merge(current, value),
    stringify(value) {
      const filterContent = getContentFilter();
      const filtered = { ...value };
      for (const key of ['scripts', 'config'].filter(name => name in filtered)) {
        filtered[key] = filterEntries(filtered[key], filterContent);
      }
      return `${JSON.stringify(filtered, null, 2)}\n`;
    },
  }) satisfies MergeFormat<PackageJson, undefined>;
