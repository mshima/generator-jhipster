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
import type { MergeFormat } from '@yeoman/format-editor';
import get from 'lodash-es/get.js';
import merge from 'lodash-es/merge.js';
import set from 'lodash-es/set.js';

import type {
  MavenAnnotationProcessor,
  MavenArtifact,
  MavenDependency,
  MavenDistributionManagement,
  MavenPlugin,
  MavenPomContent,
  MavenPomRepository,
  MavenProperty,
  MavenRepository,
} from '../types.ts';

import { type MavenProjectLike, formatPomFirstLevel } from './pom-sort.ts';
import { parseXml, stringifyXml } from './xml-format.ts';

export type PomFile = { project: Record<string, any> };

const artifactEquals = (a: MavenArtifact, b: MavenArtifact) => a.groupId === b.groupId && a.artifactId === b.artifactId;

const dependencyEquals = (a: MavenDependency, b: MavenDependency) => artifactEquals(a, b) && a.scope === b.scope && a.type === b.type;

const idEquals = (a: { id: string }, b: { id: string }) => a.id === b.id;

const ensureChildIsArray = (node: Record<string, any>, childPath: string): any[] => {
  let dependencyArray = get(node, childPath);
  if (!dependencyArray) {
    dependencyArray = [];
    set(node, childPath, dependencyArray);
  } else if (!Array.isArray(dependencyArray)) {
    // Convert to array
    dependencyArray = [dependencyArray];
    set(node, childPath, dependencyArray);
  }
  return dependencyArray;
};

function appendOrReplace<T>(array: T[], item: T, equals: (a: T, b: T) => boolean) {
  const dependencyIndex = array.findIndex(existing => equals(existing, item));
  if (dependencyIndex === -1) {
    array.push(item);
  } else {
    array[dependencyIndex] = item;
  }
}

function appendOrGet<T>(array: T[], item: T, equals: (a: T, b: T) => boolean) {
  const child = array.find(existing => equals(existing, item));
  if (child) {
    return child;
  }
  array.push(item);
  return item;
}

const ensureProfile = (project: Record<string, any>, profileId: string) => {
  const profileArray = ensureChildIsArray(project, 'profiles.profile');
  return appendOrGet(profileArray, { id: profileId }, idEquals);
};

const ensureChildPath = (node: Record<string, any>, childPath: string): Record<string, any> => {
  let child = get(node, childPath);
  if (child) return child;
  child = {};
  set(node, childPath, child);
  return child;
};

const ensureChild = (current: Record<string, any>, ...childPath: (string | ((node: any) => Record<string, any>))[]) => {
  for (const node of childPath) {
    if (typeof node === 'string') {
      current = ensureChildPath(current, node);
    } else if (typeof node === 'function') {
      current = node(current);
    } else {
      throw new TypeError(`Path section not supported ${node}`);
    }
    if (!current) {
      return undefined;
    }
  }
  return current;
};

const reorderArtifact = <Artifact extends MavenArtifact = MavenArtifact>({
  groupId,
  artifactId,
  inProfile,
  version,
  ...rest
}: Artifact): Artifact => ({ inProfile, groupId, artifactId, version, ...rest }) as Artifact;

const reorderDependency = <Dependency extends MavenDependency = MavenDependency>({
  groupId,
  artifactId,
  inProfile,
  version,
  type,
  scope,
  classifier,
  ...rest
}: Dependency): Dependency => ({ inProfile, groupId, artifactId, version, type, scope, classifier, ...rest }) as Dependency;

const emptyPomFile = `<?xml version="1.0" encoding="UTF-8"?>
<project xmlns="http://maven.apache.org/POM/4.0.0" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
    xsi:schemaLocation="http://maven.apache.org/POM/4.0.0 http://maven.apache.org/xsd/maven-4.0.0.xsd">
    <modelVersion>4.0.0</modelVersion>
</project>
`;

const getNode = ({ project }: PomFile, { profile, nodePath }: { profile?: string; nodePath?: string } = {}): Record<string, any> => {
  const node = profile ? ensureProfile(project, profile) : project;
  return nodePath ? ensureChild(node, nodePath)! : node;
};

const addProperty = (pom: PomFile, { inProfile, property, value = null }: MavenProperty) => {
  getNode(pom, { nodePath: 'properties', profile: inProfile })[property] = value;
};

const addDependency = (node: MavenProjectLike, dependency: MavenDependency) =>
  appendOrReplace(ensureChildIsArray(node, 'dependencies.dependency'), dependency, dependencyEquals);

const addPlugin = (node: MavenProjectLike, plugin: MavenPlugin) =>
  appendOrReplace(ensureChildIsArray(node, 'plugins.plugin'), plugin, artifactEquals);

const addDistributionManagement = (
  pom: PomFile,
  { inProfile, snapshotsId, snapshotsUrl, releasesId, releasesUrl }: MavenDistributionManagement,
) => {
  getNode(pom, { profile: inProfile }).distributionManagement = {
    snapshotRepository: { id: snapshotsId, url: snapshotsUrl },
    repository: { id: releasesId, url: releasesUrl },
  };
};

const addRepository = (
  pom: PomFile,
  repositoryPath: string,
  { inProfile, releasesEnabled, snapshotsEnabled, ...repository }: MavenRepository,
) => {
  const releases = releasesEnabled === undefined ? undefined : { enabled: releasesEnabled };
  const snapshots = snapshotsEnabled === undefined ? undefined : { enabled: snapshotsEnabled };
  const repositories = ensureChildIsArray(getNode(pom, { profile: inProfile }), repositoryPath);
  appendOrReplace<MavenPomRepository>(repositories, { ...repository, releases, snapshots }, idEquals);
};

const addAnnotationProcessor = (pom: PomFile, { inProfile, ...artifact }: MavenAnnotationProcessor) => {
  const plugins = ensureChildIsArray(getNode(pom, { profile: inProfile }), 'build.pluginManagement.plugins.plugin');
  const compilerPlugin = appendOrGet(plugins, { groupId: 'org.apache.maven.plugins', artifactId: 'maven-compiler-plugin' }, artifactEquals);
  const paths = ensureChildIsArray(ensureChildPath(compilerPlugin, 'configuration.annotationProcessorPaths'), 'path');
  appendOrReplace(paths, reorderArtifact(artifact), artifactEquals);
};

/**
 * The format of the `pom.xml`, for the format editor and the storages: a definition is merged into the project, each item
 * added, or replacing the one with its id.
 * The xml of a definition is filtered before it is parsed, so a value of the configuration cannot add an element to it: the
 * other values are written escaped.
 */
export const createPomFormat = (filterContent: (content: string) => string) =>
  ({
    parse: ({ contents }) => parseXml(contents.toString()) as PomFile,
    empty: () => parseXml(emptyPomFile) as PomFile,
    stringify: pom => formatPomFirstLevel(stringifyXml(pom)),
    mergeValue(pom, { project, ...definition }) {
      const withContent = <const T extends object>(item: T, content?: string): T =>
        content ? { ...item, ...parseXml(filterContent(content)) } : item;

      if (project) {
        merge(pom, { project });
      }
      // The profiles are added first, as the other items may be of one.
      for (const { content, ...profile } of definition.profiles ?? []) {
        appendOrReplace(ensureChildIsArray(pom.project, 'profiles.profile'), withContent(profile, content), idEquals);
      }
      // The annotation processors may depend on the plugin management.
      for (const { inProfile, additionalContent, ...plugin } of definition.pluginManagement ?? []) {
        addPlugin(
          getNode(pom, { profile: inProfile, nodePath: 'build.pluginManagement' }),
          withContent(reorderArtifact(plugin), additionalContent),
        );
      }
      for (const { inProfile, additionalContent, ...dependency } of definition.dependencies ?? []) {
        addDependency(getNode(pom, { profile: inProfile }), withContent(reorderDependency(dependency), additionalContent));
      }
      for (const { inProfile, additionalContent, ...dependency } of definition.dependencyManagement ?? []) {
        addDependency(
          getNode(pom, { profile: inProfile, nodePath: 'dependencyManagement' }),
          withContent(reorderDependency(dependency), additionalContent),
        );
      }
      for (const distributionManagement of definition.distributionManagement ?? []) {
        addDistributionManagement(pom, distributionManagement);
      }
      for (const { inProfile, additionalContent, ...plugin } of definition.plugins ?? []) {
        addPlugin(getNode(pom, { profile: inProfile, nodePath: 'build' }), withContent(reorderArtifact(plugin), additionalContent));
      }
      for (const repository of definition.pluginRepositories ?? []) {
        addRepository(pom, 'pluginRepositories.pluginRepository', repository);
      }
      for (const property of definition.properties ?? []) {
        addProperty(pom, property);
      }
      for (const repository of definition.repositories ?? []) {
        addRepository(pom, 'repositories.repository', repository);
      }
      for (const artifact of definition.annotationProcessors ?? []) {
        addAnnotationProcessor(pom, artifact);
      }
      return pom;
    },
  }) satisfies MergeFormat<PomFile, undefined, MavenPomContent>;
