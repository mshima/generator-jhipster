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
import { type Storage, createStorage } from '@yeoman/storage';

import type CoreGenerator from '../../../../base-core/index.ts';
import { type PomFile, createPomFormat } from '../internal/pom-format.ts';
import type { MavenPomContent } from '../types.ts';

export type PomStorage = Storage<PomFile, MavenPomContent>;

/** The format of the `pom.xml` of the folder, one for its generators: their storages share the file by it. */
export const getPomFormat = (generator: CoreGenerator): ReturnType<typeof createPomFormat> =>
  generator.getContextData('jhipster:pomFormat', {
    factory: () => createPomFormat(content => generator.filterBuildScriptContent('pom.xml', content)),
  });

/** A storage of the `pom.xml`: `merge()` takes a maven definition, and writes the file. */
export const createPomStorage = (generator: CoreGenerator): PomStorage =>
  createStorage<PomFile, MavenPomContent>(generator.fs, generator.destinationPath('pom.xml'), { format: getPomFormat(generator) });
