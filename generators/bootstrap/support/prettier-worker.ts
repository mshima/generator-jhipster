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

import { join } from 'node:path';

import { type Options, clearConfigCache, format, resolveConfig } from 'prettier';
import prettierPluginJava from 'prettier-plugin-java';
import prettierPluginPackagejson from 'prettier-plugin-packagejson';
// @ts-expect-error No types available
import * as prettierPluginProperties from 'prettier-plugin-properties';

import { addLineNumbers } from '../internal/transform-utils.ts';

const formatFile = async ({
  relativeFilePath,
  filePath,
  fileContents,
  configRoot,
  prettierOptions,
  prettierPackageJson,
  prettierJava,
  prettierProperties,
}: {
  relativeFilePath: string;
  filePath: string;
  fileContents: string;
  /** Folder with the prettier config files not committed to disk yet, resolve the config from it instead of the disk. */
  configRoot?: string;
  prettierOptions?: Record<string, unknown>;
  prettierPackageJson?: boolean;
  prettierJava?: boolean;
  prettierProperties?: boolean;
}): Promise<{ result: string } | { errorMessage: string }> => {
  try {
    const resolvedDestinationFileOptions = await resolveConfig(configRoot ? join(configRoot, relativeFilePath) : relativeFilePath);
    const fileOptions: Options = {
      // Config from disk
      ...resolvedDestinationFileOptions,
      plugins: [],
      // for better errors
      filepath: relativeFilePath,
      ...prettierOptions,
    };
    if (prettierPackageJson && filePath.endsWith('package.json')) {
      fileOptions.plugins!.push(prettierPluginPackagejson);
    }
    if (prettierJava && filePath.endsWith('.java')) {
      fileOptions.plugins!.push(prettierPluginJava);
    }
    if (prettierProperties && filePath.endsWith('.properties')) {
      fileOptions.plugins!.push(prettierPluginProperties);
    }
    return { result: await format(fileContents, fileOptions) };
  } catch (error) {
    let errorMessage: string;
    if (fileContents) {
      errorMessage = `Error parsing file ${relativeFilePath}: ${error}

At: ${addLineNumbers(fileContents)}`;
    } else {
      errorMessage = `Unknown prettier error: ${error}`;
    }
    return { errorMessage };
  }
};

export type PrettierFormatTask = Parameters<typeof formatFile>[0] & {
  /** The commit of the task, unique in the process. */
  commit: number;
};

/** The commit the config cache of this thread was filled for: a thread of the pool formats the files of several commits. */
let cachedCommit: number | undefined;

/** A task of the transform: the config files read for another commit may have changed since, they are read again. */
export default async ({ commit, ...task }: PrettierFormatTask): Promise<Awaited<ReturnType<typeof formatFile>>> => {
  if (commit !== cachedCommit) {
    await clearConfigCache();
    cachedCommit = commit;
  }
  return formatFile(task);
};
