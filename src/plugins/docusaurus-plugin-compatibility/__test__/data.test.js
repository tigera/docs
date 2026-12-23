import fs from 'fs';
import path from 'path';

import { parse } from 'yaml';

import compatibilityPlugin, { validate } from '../index';
import { buildRows } from '../../../components/CompatibilityTable/compatibility';

const ROOT = path.resolve(__dirname, '../../../..');
const PAGE = 'getting-started/compatibility.mdx';

const load = () => parse(fs.readFileSync(path.join(ROOT, 'data/compatibility.yaml'), 'utf8'));

const valid = () => ({
  max_minor_skip: 2,
  oldest_supported: '3.22',
  platforms: [
    { id: 'kubeadm', name: 'Kubernetes-kubeadm', axis: 'Kubernetes', releases: { 3.23: { min: '1.34', max: '1.36' } } },
    { id: 'aks', name: 'AKS', follows: 'kubeadm' },
    { id: 'mke', name: 'MKE', axis: 'MKE', releases: { 3.23: [{ version: '3.9', kubernetes: '1.34' }] } },
  ],
});

/** The valid fixture with one change applied. */
const broken = (change) => {
  const data = valid();
  change(data);
  return data;
};

describe('data/compatibility.yaml', () => {
  it('passes the check the build runs', () => {
    expect(() => validate(load())).not.toThrow();
  });

  it('builds a table for every platform with releases', () => {
    const data = load();
    for (const platform of data.platforms.filter((candidate) => candidate.releases)) {
      expect(buildRows(data, platform, { from: '0.0' }).length).toBeGreaterThan(0);
    }
  });

  // The page wraps each platform in <PlatformSection platform="id">. A section with no data
  // entry fails the build, but a data entry with no section would only be a dead picker option.
  it('has a section on the page for every platform, and the other way round', () => {
    const page = fs.readFileSync(path.join(ROOT, 'calico-enterprise', PAGE), 'utf8');
    const sections = [...page.matchAll(/<PlatformSection platform="([^"]+)">/g)].map((match) => match[1]);
    expect(sections).toEqual(load().platforms.map((platform) => platform.id));
  });

  // One page serves every published version. When a version needs its own page, give its
  // tables a scope or a window, then drop that tree from this check.
  it('is rendered by the same page in every version tree', () => {
    const next = fs.readFileSync(path.join(ROOT, 'calico-enterprise', PAGE), 'utf8');
    const versions = JSON.parse(fs.readFileSync(path.join(ROOT, 'calico-enterprise_versions.json'), 'utf8'));
    for (const version of versions) {
      const tree = path.join(ROOT, 'calico-enterprise_versioned_docs', `version-${version}`, PAGE);
      expect({ version, same: fs.readFileSync(tree, 'utf8') === next }).toEqual({ version, same: true });
    }
  });
});

describe('validate', () => {
  it('accepts a well-formed file', () => {
    expect(validate(valid())).toEqual(valid());
  });

  it.each([
    ['no platforms list', () => ({}), /no top-level "platforms"/],
    ['nothing at all', () => null, /no top-level "platforms"/],
    ['a bad skip', () => broken((data) => (data.max_minor_skip = 0)), /max_minor_skip/],
    ['an unquoted release line', () => broken((data) => (data.oldest_supported = 3.22)), /oldest_supported/],
    ['a platform with no name', () => broken((data) => delete data.platforms[0].name), /"id" and a "name"/],
    ['a repeated id', () => broken((data) => (data.platforms[1].id = 'kubeadm')), /used twice/],
    ['follows and releases together', () => broken((data) => (data.platforms[0].follows = 'mke')), /not both/],
    ['neither follows nor releases', () => broken((data) => delete data.platforms[1].follows), /not both/],
    ['following nothing', () => broken((data) => (data.platforms[1].follows = 'nope')), /not a platform id/],
    ['releases with no axis', () => broken((data) => delete data.platforms[0].axis), /needs an "axis"/],
    [
      'a suffixed release key',
      () => broken((data) => (data.platforms[0].releases = { '3.23-2': { min: '1.34', max: '1.36' } })),
      /must be a release line/,
    ],
    ['an empty list', () => broken((data) => (data.platforms[2].releases['3.23'] = [])), /at least one item/],
    [
      'a list item with no version',
      () => broken((data) => (data.platforms[2].releases['3.23'] = [{ kubernetes: '1.34' }])),
      /at least one item/,
    ],
    [
      'a range with an unquoted end',
      () => broken((data) => (data.platforms[0].releases['3.23'] = { min: 1.34, max: '1.36' })),
      /quoted "min" and "max"/,
    ],
  ])('rejects %s', (_name, make, message) => {
    expect(() => validate(make())).toThrow(message);
  });
});

describe('the plugin', () => {
  it('loads the data file and publishes it as global data', async () => {
    const plugin = compatibilityPlugin({ siteDir: ROOT });
    expect(plugin.getPathsToWatch()).toEqual([path.join(ROOT, 'data/compatibility.yaml')]);

    const content = await plugin.loadContent();
    const setGlobalData = jest.fn();
    await plugin.contentLoaded({ content, actions: { setGlobalData } });

    expect(setGlobalData).toHaveBeenCalledWith(load());
  });
});
