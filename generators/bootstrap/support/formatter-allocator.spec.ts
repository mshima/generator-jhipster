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

import { createFormatterAllocator } from './formatter-allocator.ts';

/** A task that runs until it is ended, counting the tasks running. */
const createTasks = () => {
  let running = 0;
  const ends: (() => void)[] = [];
  return {
    get running() {
      return running;
    },
    task: () =>
      new Promise<void>(resolve => {
        running++;
        ends.push(() => {
          running--;
          resolve();
        });
      }),
    endAll: () => {
      for (const end of ends.splice(0)) end();
    },
  };
};

/** Lets the slots start the tasks they can. */
const settle = () => new Promise(resolve => setImmediate(resolve));

describe('generator - bootstrap - formatter allocator', () => {
  it('refuses threads that are not a positive integer', () => {
    expect(() => createFormatterAllocator(0)).toThrow('The formatter threads must be a positive integer, got 0');
    expect(() => createFormatterAllocator(1.5)).toThrow('The formatter threads must be a positive integer, got 1.5');
  });

  it('gives all the threads to a formatter alone', () => {
    const slot = createFormatterAllocator(3).register(1);
    expect(slot.concurrency).toBe(3);
  });

  it('gives the threads left after one for each formatter to the highest priority', () => {
    const allocator = createFormatterAllocator(6);
    const eslint = allocator.register(2);
    const prettier = allocator.register(1);
    expect([eslint.concurrency, prettier.concurrency]).toEqual([5, 1]);
  });

  it('gives the threads left to the highest priority whatever the order of registration', () => {
    const allocator = createFormatterAllocator(6);
    const prettier = allocator.register(1);
    const eslint = allocator.register(2);
    expect([eslint.concurrency, prettier.concurrency]).toEqual([5, 1]);
  });

  it('splits the threads left between the formatters of the highest priority, the first registered first', () => {
    const allocator = createFormatterAllocator(7);
    const slots = [allocator.register(2), allocator.register(1), allocator.register(2), allocator.register(1)];
    expect(slots.map(slot => slot.concurrency)).toEqual([3, 1, 2, 1]);
    slots[1].release();
    expect([slots[0], slots[2], slots[3]].map(slot => slot.concurrency)).toEqual([3, 3, 1]);
  });

  it('gives each formatter one thread at least', () => {
    const allocator = createFormatterAllocator(3);
    const slots = [allocator.register(2), allocator.register(1), allocator.register(2), allocator.register(1)];
    expect(slots.map(slot => slot.concurrency)).toEqual([1, 1, 1, 1]);
  });

  it('gives the threads of a released formatter to the others', () => {
    const allocator = createFormatterAllocator(3);
    const eslint = allocator.register(2);
    const prettier = allocator.register(1);
    expect(prettier.concurrency).toBe(1);
    eslint.release();
    expect(prettier.concurrency).toBe(3);
  });

  it('releases a formatter once', () => {
    const allocator = createFormatterAllocator(3);
    const eslint = allocator.register(2);
    const prettier = allocator.register(1);
    const other = allocator.register(1);
    eslint.release();
    other.release();
    other.release();
    expect(prettier.concurrency).toBe(3);
  });

  it('runs at once as many tasks as the threads of the formatter', async () => {
    const allocator = createFormatterAllocator(3);
    allocator.register(2);
    const prettier = allocator.register(1);
    const tasks = createTasks();
    const runs = [prettier.run(tasks.task), prettier.run(tasks.task), prettier.run(tasks.task)];
    await settle();
    expect(tasks.running).toBe(1);
    tasks.endAll();
    await settle();
    expect(tasks.running).toBe(1);
    tasks.endAll();
    await settle();
    tasks.endAll();
    await Promise.all(runs);
  });

  it('starts the waiting tasks when it gets the threads of a released formatter', async () => {
    const allocator = createFormatterAllocator(3);
    const eslint = allocator.register(2);
    const prettier = allocator.register(1);
    const tasks = createTasks();
    const runs = [prettier.run(tasks.task), prettier.run(tasks.task), prettier.run(tasks.task)];
    await settle();
    expect(tasks.running).toBe(1);
    eslint.release();
    await settle();
    expect(tasks.running).toBe(3);
    tasks.endAll();
    await Promise.all(runs);
  });

  it('returns the result of the task', async () => {
    const slot = createFormatterAllocator(1).register(1);
    expect(await slot.run(async () => 'formatted')).toBe('formatted');
  });

  it('frees the thread of a task that fails', async () => {
    const slot = createFormatterAllocator(1).register(1);
    await expect(slot.run(async () => Promise.reject(new Error('failed')))).rejects.toThrow('failed');
    expect(await slot.run(async () => 'next')).toBe('next');
  });
});
