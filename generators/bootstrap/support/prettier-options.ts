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
import { basename, dirname } from 'node:path';

import { type Options, clearConfigCache, getSupportInfo, resolveConfig, resolveConfigFile } from 'prettier';

import { addLineNumbers } from '../internal/transform-utils.ts';

/** The message of a file prettier could not format, its config not resolved or its content not parsed. */
export const prettierErrorMessage = (relativeFilePath: string, fileContents: string, error: unknown): string =>
  fileContents ?
    `Error parsing file ${relativeFilePath}: ${error}

At: ${addLineNumbers(fileContents)}`
  : `Unknown prettier error: ${error}`;

/**
 * Resolves the prettier options of the files of a commit on the main thread, for the workers to format with them: the
 * config file of a folder is looked up once, not once by file and by thread. The config files read before the commit
 * are read again, they may have changed since.
 * @returns the options of a file from its config, null without config file.
 */
export const createPrettierOptionsResolver = () => {
  let cleared: Promise<void> | undefined;
  const configFiles = new Map<string, Promise<string | null>>();
  return async (filePath: string): Promise<Options | null> => {
    await (cleared ??= clearConfigCache());
    const folder = dirname(filePath);
    let configFile = configFiles.get(folder);
    if (!configFile) {
      configFile = resolveConfigFile(filePath);
      configFiles.set(folder, configFile);
    }
    const config = await configFile;
    // The overrides of the config file still apply by file.
    return config ? resolveConfig(filePath, { config }) : null;
  };
};

/** The names of the .json files prettier formats with another parser, like package.json with json-stringify. */
let otherJsonParserFileNames: Promise<Set<string>> | undefined;
const getOtherJsonParserFileNames = () =>
  (otherJsonParserFileNames ??= getSupportInfo().then(
    ({ languages }) =>
      new Set(languages.filter(language => !language.parsers.includes('json')).flatMap(language => language.filenames ?? [])),
  ));

/**
 * Whether prettier would leave a JSON file as it is, saving its formatting: its content is the one JSON.stringify
 * gives with the indentation of its options, without arrays, which prettier may print on one line.
 */
export const isFormattedJson = async (filePath: string, fileContents: string, options: Options): Promise<boolean> => {
  if (
    !filePath.endsWith('.json') ||
    (options.parser !== undefined && options.parser !== 'json') ||
    (options.endOfLine !== undefined && options.endOfLine !== 'lf' && options.endOfLine !== 'auto') ||
    (options.plugins?.length ?? 0) > 0 ||
    fileContents.includes('[') ||
    fileContents.includes('\r') ||
    (await getOtherJsonParserFileNames()).has(basename(filePath))
  ) {
    return false;
  }
  const indent = options.useTabs ? '\t' : ' '.repeat(options.tabWidth ?? 2);
  try {
    return `${JSON.stringify(JSON.parse(fileContents), null, indent)}\n` === fileContents;
  } catch {
    return false;
  }
};
