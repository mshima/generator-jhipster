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

import assert from 'node:assert/strict';

import { passthrough } from '@yeoman/transform';
import { isFileStateModified } from 'mem-fs-editor/state';

import { JavaSimpleApplicationGenerator } from '../../generator.ts';

import { MAVEN } from './constants.ts';
import files from './files.ts';
import { type PomStorage, createPomStorage, sortPomFile } from './support/index.ts';
import type { MavenProperty } from './types.ts';

export default class MavenGenerator extends JavaSimpleApplicationGenerator {
  pomStorage!: PomStorage;
  sortMavenPom!: boolean;

  async beforeQueue() {
    if (!this.fromBlueprint) {
      await this.composeWithBlueprints();
    }

    if (!this.delegateToBlueprint) {
      await this.dependsOnBootstrap('java');
    }
  }

  get initializing() {
    return this.asInitializingTaskGroup({
      pomStorage() {
        this.pomStorage = createPomStorage(this);
      },
    });
  }

  get [JavaSimpleApplicationGenerator.INITIALIZING]() {
    return this.initializing;
  }

  get configuring() {
    return this.asConfiguringTaskGroup({
      configure() {
        if (this.jhipsterConfigWithDefaults.buildTool !== MAVEN) {
          this.config.defaults({
            buildTool: MAVEN,
          });
        }
      },
    });
  }

  get [JavaSimpleApplicationGenerator.CONFIGURING]() {
    return this.configuring;
  }

  get preparing() {
    return this.asPreparingTaskGroup({
      verify({ application }) {
        assert.equal(application.buildTool, MAVEN);
      },
      addSourceNeedles({ application, source }) {
        const { javaProperties } = application;
        source.mergeMavenPomContent = content => this.pomStorage.merge(content);
        source.addMavenAnnotationProcessor = annotationProcessors =>
          this.pomStorage.merge({ annotationProcessors: [annotationProcessors].flat() });
        source.addMavenDependency = dependencies => this.pomStorage.merge({ dependencies: [dependencies].flat() });
        source.addMavenDependencyManagement = dependencyManagement =>
          this.pomStorage.merge({ dependencyManagement: [dependencyManagement].flat() });
        source.addMavenDistributionManagement = distributionManagement =>
          this.pomStorage.merge({ distributionManagement: [distributionManagement].flat() });
        source.addMavenPlugin = plugins => this.pomStorage.merge({ plugins: [plugins].flat() });
        source.addMavenPluginManagement = pluginManagement => this.pomStorage.merge({ pluginManagement: [pluginManagement].flat() });
        source.addMavenPluginRepository = pluginRepositories => this.pomStorage.merge({ pluginRepositories: [pluginRepositories].flat() });
        source.addMavenProfile = profiles => this.pomStorage.merge({ profiles: [profiles].flat() });
        const setJavaProperties = (properties: MavenProperty[]) => {
          for (const { property, value } of properties) {
            javaProperties[property] = value!;
          }
        };
        source.addMavenProperty = properties => {
          setJavaProperties([properties].flat());
          this.pomStorage.merge({ properties: [properties].flat() });
        };
        source.addMavenRepository = repositories => this.pomStorage.merge({ repositories: [repositories].flat() });

        source.addMavenDefinition = definition => {
          setJavaProperties(definition.properties ?? []);
          this.pomStorage.merge(definition);
        };
      },
    });
  }

  get [JavaSimpleApplicationGenerator.PREPARING]() {
    return this.preparing;
  }

  get default() {
    return this.asDefaultTaskGroup({
      queueTranslateTransform() {
        if (this.sortMavenPom) {
          this.queueTransformStream(
            {
              name: 'sorting pom.xml file',
              filter: file => isFileStateModified(file) && file.path === this.destinationPath('pom.xml'),
              refresh: false,
            },
            passthrough(file => {
              file.contents = Buffer.from(sortPomFile(file.contents.toString()));
            }),
          );
        }
      },
    });
  }

  get [JavaSimpleApplicationGenerator.DEFAULT]() {
    return this.default;
  }

  get writing() {
    return this.asWritingTaskGroup({
      cleanup({ control }) {
        if (control.isJhipsterVersionLessThan('7.7.1')) {
          this.removeFile('.mvn/wrapper/MavenWrapperDownloader.java');
        }
      },
      async writeFiles({ application }) {
        await this.writeFiles({ sections: files, context: application });
      },
    });
  }

  get [JavaSimpleApplicationGenerator.WRITING]() {
    return this.writing;
  }
}
