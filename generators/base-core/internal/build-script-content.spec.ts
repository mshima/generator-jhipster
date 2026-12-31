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
import { describe, expect, it } from 'expect-node';

import { createContentFilter } from './build-script-content.ts';

const sanitize = (value: string) => value.replaceAll(/[<>]/g, '');

describe('generator - base-core - build-script-content', () => {
  it('should keep a content without a value the filter changes', () => {
    expect(createContentFilter({ baseName: 'app' }, sanitize)('<a>app</a>')).toBe('<a>app</a>');
  });

  it('should sanitize only the value in the content, whatever its case', () => {
    expect(createContentFilter({ baseName: 'App</a><b>' }, sanitize)('<a>app</a><b></a>')).toBe('<a>app/ab</a>');
  });

  it('should sanitize the values of nested objects and arrays', () => {
    const filter = createContentFilter({ apps: { one: { name: '1<x>' } }, languages: ['en', '2<y>'], port: 8080, none: null }, sanitize);
    expect(filter('<a>1<x>2<y></a>')).toBe('<a>1x2y</a>');
  });

  it('should sanitize the longest value first', () => {
    expect(createContentFilter({ one: '<x', two: 'a<x>b' }, sanitize)('a<x>b')).toBe('axb');
  });
});
