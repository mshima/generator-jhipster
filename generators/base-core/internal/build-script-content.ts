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
import { escapeRegExp } from '../../../lib/utils/string-utils.ts';

const findStrings = (config: unknown): string[] => {
  if (typeof config === 'string') return [config];
  return config && typeof config === 'object' ? Object.values(config).flatMap(findStrings) : [];
};

/**
 * Sanitizes the values of the configuration in a content written to a build script without a template, however the content
 * was composed: the values the filter keeps as they are, and the rest of the content, are not changed.
 * The case is ignored: a content may have a value in lower case.
 */
export const createContentFilter = (config: unknown, sanitize: (value: string) => string): ((content: string) => string) => {
  const values = [...new Set(findStrings(config))].filter(value => sanitize(value) !== value).sort((a, b) => b.length - a.length);
  if (values.length === 0) {
    return content => content;
  }
  const pattern = new RegExp(values.map(escapeRegExp).join('|'), 'gi');
  return content => content.replaceAll(pattern, value => sanitize(value));
};
