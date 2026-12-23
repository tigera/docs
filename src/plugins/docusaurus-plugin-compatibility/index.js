/**
 * docusaurus-plugin-compatibility
 *
 * Reads data/compatibility.yaml once per build and exposes it as plugin global data, so the
 * Support and compatibility page renders its tables from one data file instead of from
 * Markdown tables that are re-typed in every version tree.
 *
 * The data is global rather than per docs version on purpose: one file serves every published
 * version. A page that wants a narrower view asks the component for one, so nothing here has to
 * change if the page later renders per version.
 */

import fs from 'fs/promises';
import path from 'path';
import { parse } from 'yaml';

export const PLUGIN_NAME = 'docusaurus-plugin-compatibility';

const DATA_FILE = 'data/compatibility.yaml';

const RELEASE_LINE = /^\d+\.\d+$/;

function fail(message) {
  throw new Error(`[${PLUGIN_NAME}] ${DATA_FILE}: ${message}`);
}

/**
 * Checks the shape of the parsed data file and returns it.
 *
 * A mistake here would otherwise surface as a wrong or missing table on a published page, so
 * the build stops instead. Exported so a unit test can run the same check on the real file.
 */
export function validate(data) {
  if (!data || !Array.isArray(data.platforms)) fail('has no top-level "platforms" list.');
  if (!Number.isInteger(data.max_minor_skip) || data.max_minor_skip < 1) {
    fail('"max_minor_skip" must be a whole number of 1 or more.');
  }
  if (typeof data.oldest_supported !== 'string' || !RELEASE_LINE.test(data.oldest_supported)) {
    fail('"oldest_supported" must be a quoted release line, such as "3.22".');
  }

  const ids = new Set();
  for (const platform of data.platforms) {
    if (!platform.id || !platform.name) fail('every platform needs an "id" and a "name".');
    if (ids.has(platform.id)) fail(`platform id "${platform.id}" is used twice.`);
    ids.add(platform.id);
  }

  for (const platform of data.platforms) {
    const hasFollows = platform.follows !== undefined;
    const hasReleases = platform.releases !== undefined;
    if (hasFollows === hasReleases) {
      fail(`platform "${platform.id}" needs either "follows" or "releases", not both.`);
    }

    if (hasFollows) {
      if (!ids.has(platform.follows)) {
        fail(`platform "${platform.id}" follows "${platform.follows}", which is not a platform id.`);
      }
      continue;
    }

    if (!platform.axis) fail(`platform "${platform.id}" has releases, so it needs an "axis".`);

    for (const [release, entry] of Object.entries(platform.releases)) {
      const where = `platform "${platform.id}", release "${release}"`;
      if (!RELEASE_LINE.test(release)) fail(`${where}: the key must be a release line, such as "3.24".`);

      if (Array.isArray(entry)) {
        if (!entry.length || entry.some((item) => typeof item?.version !== 'string')) {
          fail(`${where}: a list needs at least one item, each with a quoted "version".`);
        }
      } else if (typeof entry?.min !== 'string' || typeof entry?.max !== 'string') {
        fail(`${where}: use a range with quoted "min" and "max", or a list of versions.`);
      }
    }
  }

  return data;
}

export default function compatibilityPlugin(context) {
  const dataPath = path.join(context.siteDir, DATA_FILE);

  return {
    name: PLUGIN_NAME,

    // Reload the site when the data file changes, so editing a range during `yarn start`
    // updates the tables without a restart.
    getPathsToWatch() {
      return [dataPath];
    },

    async loadContent() {
      const source = await fs.readFile(dataPath, 'utf8');
      return validate(parse(source));
    },

    async contentLoaded({ content, actions }) {
      actions.setGlobalData(content);
    },
  };
}
