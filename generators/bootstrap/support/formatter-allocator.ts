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
import { detectMachineCores, formatterThreadsOf } from './formatter-cores.ts';

/** The threads the formatters of the process share by default, by the cores of the machine (see formatterThreadsOf). */
export const DEFAULT_FORMATTER_THREADS = formatterThreadsOf(detectMachineCores());

/** How long a formatter thread beyond the one a pool keeps waits for a task before ending. */
export const FORMATTER_IDLE_TIMEOUT = 30_000;

/** The share of the formatter threads a formatter of a commit gets, adjusted while the formatters of the process change. */
export type FormatterSlot = {
  /** Runs the task once the slot has a free thread. */
  run<T>(task: () => Promise<T>): Promise<T>;
  /** The tasks the slot runs at once now. */
  readonly concurrency: number;
  /** Gives the threads of the slot to the other formatters: its formatter has no more files. Called again, does nothing. */
  release(): void;
};

export type FormatterAllocator = {
  /** The threads shared by the registered formatters. */
  readonly threads: number;
  /** Registers a formatter; the threads left after one for each formatter go to the formatters of the highest priority. */
  register(priority: number): FormatterSlot;
};

type Slot = FormatterSlot & { priority: number; setConcurrency(concurrency: number): void };

/**
 * Shares threads between the formatters of the commits running. Each formatter gets one thread, and the threads left
 * go to the formatters of the highest priority, the first of a commit (eslint, whose files go to prettier next). A
 * formatter that ends gives its threads to the ones still running, like prettier taking the threads of eslint once
 * eslint has no more files. The tasks of a formatter beyond its share wait.
 */
export const createFormatterAllocator = (threads: number): FormatterAllocator => {
  if (!Number.isInteger(threads) || threads < 1) {
    throw new Error(`The formatter threads must be a positive integer, got ${threads}`);
  }
  const slots = new Set<Slot>();

  const rebalance = () => {
    const active = [...slots];
    const highest = Math.max(...active.map(slot => slot.priority));
    const first = active.filter(slot => slot.priority === highest);
    // The threads left after one for each formatter, split between the formatters of the highest priority, the
    // threads of the division to the ones registered first.
    const left = Math.max(0, threads - active.length);
    for (const slot of active) {
      const index = first.indexOf(slot);
      const extra = index < 0 ? 0 : Math.floor(left / first.length) + (index < left % first.length ? 1 : 0);
      slot.setConcurrency(1 + extra);
    }
  };

  return {
    threads,
    register(priority: number): FormatterSlot {
      let concurrency = 1;
      let running = 0;
      const waiting: (() => void)[] = [];
      const next = () => {
        while (running < concurrency && waiting.length > 0) {
          running++;
          waiting.shift()!();
        }
      };
      const slot: Slot = {
        priority,
        get concurrency() {
          return concurrency;
        },
        setConcurrency(value: number) {
          concurrency = value;
          next();
        },
        async run<T>(task: () => Promise<T>): Promise<T> {
          await new Promise<void>(resolve => {
            waiting.push(resolve);
            next();
          });
          try {
            return await task();
          } finally {
            running--;
            next();
          }
        },
        release() {
          if (slots.delete(slot) && slots.size > 0) {
            rebalance();
          }
        },
      };
      slots.add(slot);
      rebalance();
      return slot;
    },
  };
};

const allocators = new Map<number, FormatterAllocator>();

/** The allocator of the process for a number of threads: the commits of the process share its threads. */
export const getFormatterAllocator = (threads: number = DEFAULT_FORMATTER_THREADS): FormatterAllocator => {
  let allocator = allocators.get(threads);
  if (!allocator) {
    allocator = createFormatterAllocator(threads);
    allocators.set(threads, allocator);
  }
  return allocator;
};
