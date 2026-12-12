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
import { describe, expect, it } from 'expect-node';

import { type CoresReader, countCpuList, detectMachineCores, formatterThreadsOf } from './formatter-cores.ts';

const reader = ({
  platform,
  sysctl = {},
  files = {},
}: {
  platform: NodeJS.Platform;
  sysctl?: Record<string, string>;
  files?: Record<string, string>;
}): CoresReader => ({
  platform,
  parallelism: () => 8,
  sysctl: name => {
    if (!(name in sysctl)) throw new Error(`unknown oid '${name}'`);
    return `${sysctl[name]}\n`;
  },
  readFile: path => {
    if (!(path in files)) throw new Error(`ENOENT: ${path}`);
    return `${files[path]}\n`;
  },
});

describe('generator - bootstrap - formatter cores', () => {
  it('counts the cpus of a list of Linux', () => {
    expect(countCpuList('0-7,12,14-15\n')).toBe(11);
    expect(countCpuList('')).toBe(0);
  });

  it('reads the performance and efficiency cores of Apple silicon', () => {
    const cores = detectMachineCores(
      reader({ platform: 'darwin', sysctl: { 'hw.nperflevels': '2', 'hw.perflevel0.logicalcpu': '6', 'hw.perflevel1.logicalcpu': '2' } }),
    );
    expect(cores).toEqual({ performance: 6, efficiency: 2 });
  });

  it('takes the cores of a Mac of one level as performance ones', () => {
    expect(detectMachineCores(reader({ platform: 'darwin', sysctl: { 'hw.nperflevels': '1' } }))).toEqual({
      performance: 8,
      efficiency: 0,
    });
    expect(detectMachineCores(reader({ platform: 'darwin' }))).toEqual({ performance: 8, efficiency: 0 });
  });

  it('reads the core and atom cpus of an Intel hybrid processor on Linux', () => {
    const cores = detectMachineCores(
      reader({ platform: 'linux', files: { '/sys/devices/cpu_core/cpus': '0-11', '/sys/devices/cpu_atom/cpus': '12-19' } }),
    );
    expect(cores).toEqual({ performance: 12, efficiency: 8 });
  });

  it('takes the cores of a Linux machine of one kind as performance ones', () => {
    expect(detectMachineCores(reader({ platform: 'linux' }))).toEqual({ performance: 8, efficiency: 0 });
  });

  it('takes the cores as performance ones when the levels are not numbers', () => {
    expect(
      detectMachineCores(
        reader({ platform: 'darwin', sysctl: { 'hw.nperflevels': '2', 'hw.perflevel0.logicalcpu': '', 'hw.perflevel1.logicalcpu': 'x' } }),
      ),
    ).toEqual({ performance: 8, efficiency: 0 });
  });

  it('takes the cores of other systems as performance ones', () => {
    expect(detectMachineCores(reader({ platform: 'win32' }))).toEqual({ performance: 8, efficiency: 0 });
  });

  it('gives the formatters the performance cores of a machine with efficiency cores', () => {
    expect(formatterThreadsOf({ performance: 4, efficiency: 4 })).toBe(4);
  });

  it('keeps two cores of a machine of one kind for the generation, one thread at least', () => {
    expect(formatterThreadsOf({ performance: 8, efficiency: 0 })).toBe(6);
    expect(formatterThreadsOf({ performance: 2, efficiency: 0 })).toBe(1);
  });
});
