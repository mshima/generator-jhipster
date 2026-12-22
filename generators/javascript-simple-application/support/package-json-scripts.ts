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
import { basename, relative } from 'node:path';

import { createFileTransform } from '@yeoman/conflicter/commit';
import type { MemFsEditorFile } from 'mem-fs-editor';
import { isFilePending, isFileStateDeleted } from 'mem-fs-editor/state';

import { sanitizeShellValue } from '../../base-core/support/index.ts';
import type { CommitTransformOptions } from '../../base-core/types.d.ts';

/** A string of the configuration a shell does not read as plain text, by the path of its property. */
export type ShellUnsafeValue = { property: string; value: string };

/**
 * The strings of a configuration that a shell does not read as plain text: the ones with a character that closes a literal or
 * a command, at any depth.
 */
export const findShellUnsafeValues = (config: unknown, property = ''): ShellUnsafeValue[] => {
  if (typeof config === 'string') {
    return sanitizeShellValue(config) === config ? [] : [{ property, value: config }];
  }
  if (Array.isArray(config)) {
    return config.flatMap((item, index) => findShellUnsafeValues(item, `${property}[${index}]`));
  }
  if (config && typeof config === 'object') {
    return Object.entries(config).flatMap(([key, value]) => findShellUnsafeValues(value, property ? `${property}.${key}` : key));
  }
  return [];
};

/**
 * The scripts of a `package.json` that embed one of the values, with the property of the value: a script is a command of a
 * shell, so such a value would end the command the script is written for and start another.
 */
export const findScriptsWithUnsafeValues = (
  packageJson: { scripts?: Record<string, unknown> },
  unsafeValues: ShellUnsafeValue[],
): { script: string; property: string }[] =>
  Object.entries(packageJson?.scripts ?? {}).flatMap(([script, command]) =>
    unsafeValues
      .filter(({ value }) => typeof command === 'string' && command.includes(value))
      .map(({ property }) => ({ script, property })),
  );

/**
 * Refuses the `package.json` files being written whose scripts embed a string of the configuration that a shell does not read
 * as plain text, however the script was written: by a template, by a storage or by a blueprint.
 */
export const createPackageJsonScriptsCheckTransform = ({
  config,
  destinationPath,
  fileTransformOptions,
}: Pick<CommitTransformOptions, 'fileTransformOptions'> & {
  /** The folder of the project: the files outside it are not checked. */
  destinationPath: string;
  /** The configuration to look for values, read when a `package.json` is written. */
  config: () => unknown;
}) =>
  createFileTransform<MemFsEditorFile>(
    'package-json-scripts-check',
    file => {
      const unsafeValues = findShellUnsafeValues(config());
      if (unsafeValues.length === 0 || !file.contents) {
        return;
      }
      let packageJson;
      try {
        packageJson = JSON.parse(file.contents.toString());
      } catch {
        return;
      }
      const [found] = findScriptsWithUnsafeValues(packageJson, unsafeValues);
      if (found) {
        throw new Error(
          `The script '${found.script}' of ${relative(destinationPath, file.path)} embeds the value of the '${found.property}' configuration, which has characters a shell reads as a command. Change the value of the configuration.`,
        );
      }
    },
    {
      ...fileTransformOptions,
      modifiedOnly: false,
      filter: file =>
        isFilePending(file) &&
        !isFileStateDeleted(file) &&
        basename(file.path) === 'package.json' &&
        !relative(destinationPath, file.path).startsWith('..'),
    },
  );
