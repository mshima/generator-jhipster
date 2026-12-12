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
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';

/** The cores of the machine by kind: the efficiency cores are 0 when the machine has cores of one kind only. */
export type MachineCores = { performance: number; efficiency: number };

/** Reads the cores of the machine, by the system. */
export type CoresReader = {
  platform: NodeJS.Platform;
  /** All the cores the process may use. */
  parallelism: () => number;
  /** The value of a sysctl of macOS. */
  sysctl: (name: string) => string;
  /** The content of a file of Linux. */
  readFile: (path: string) => string;
};

const systemReader: CoresReader = {
  platform: process.platform,
  parallelism: availableParallelism,
  sysctl: name => execFileSync('sysctl', ['-n', name], { encoding: 'utf8' }),
  readFile: path => readFileSync(path, 'utf8'),
};

/** Counts the cpus of a list of Linux, like `0-7,12,14-15`. */
export const countCpuList = (list: string): number =>
  list
    .trim()
    .split(',')
    .filter(Boolean)
    .reduce((count, range) => {
      const [first, last = first] = range.split('-').map(Number);
      return count + last - first + 1;
    }, 0);

/**
 * The performance and efficiency cores of the machine: by the levels of macOS on Apple silicon, by the core and atom
 * cpus of Linux on Intel hybrid processors. A machine whose kinds are not known has its cores as performance ones.
 */
export const detectMachineCores = (reader: CoresReader = systemReader): MachineCores => {
  let cores: MachineCores | undefined;
  try {
    if (reader.platform === 'darwin' && Number(reader.sysctl('hw.nperflevels')) > 1) {
      cores = {
        performance: Number(reader.sysctl('hw.perflevel0.logicalcpu')),
        efficiency: Number(reader.sysctl('hw.perflevel1.logicalcpu')),
      };
    } else if (reader.platform === 'linux') {
      cores = {
        performance: countCpuList(reader.readFile('/sys/devices/cpu_core/cpus')),
        efficiency: countCpuList(reader.readFile('/sys/devices/cpu_atom/cpus')),
      };
    }
  } catch {
    // The kinds of the cores are not known.
  }
  if (cores && Number.isInteger(cores.performance) && cores.performance > 0 && Number.isInteger(cores.efficiency)) {
    return cores;
  }
  return { performance: reader.parallelism(), efficiency: 0 };
};

/** The cores a generation keeps for itself on a machine of one kind of cores: one generating, one for the file system. */
const GENERATION_CORES = 2;

/**
 * The threads the formatters share: the performance cores, the generation and the file system running on the
 * efficiency cores meanwhile. A machine of one kind of cores keeps two of them for the generation, one thread at least.
 */
export const formatterThreadsOf = ({ performance, efficiency }: MachineCores): number =>
  Math.max(1, efficiency > 0 ? performance : performance - GENERATION_CORES);
