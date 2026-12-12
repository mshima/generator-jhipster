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

import { type Options, format } from 'prettier';
import prettierPluginJava from 'prettier-plugin-java';
import prettierPluginPackagejson from 'prettier-plugin-packagejson';
// @ts-expect-error No types available
import * as prettierPluginProperties from 'prettier-plugin-properties';

import { prettierErrorMessage } from './prettier-options.ts';

export type PrettierFormatTask = {
  relativeFilePath: string;
  filePath: string;
  fileContents: string;
  /** The options of the file, its config resolved by the main thread (see createPrettierOptionsResolver). */
  options: Options;
  prettierPackageJson?: boolean;
  prettierJava?: boolean;
  prettierProperties?: boolean;
};

/** Formats a file with the options the main thread resolved, adding the plugins of its kind. */
export default async ({
  relativeFilePath,
  filePath,
  fileContents,
  options,
  prettierPackageJson,
  prettierJava,
  prettierProperties,
}: PrettierFormatTask): Promise<{ result: string } | { errorMessage: string }> => {
  try {
    const fileOptions: Options = { ...options, plugins: [...(options.plugins ?? [])] };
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
    return { errorMessage: prettierErrorMessage(relativeFilePath, fileContents, error) };
  }
};
