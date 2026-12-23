import {
  buildRows,
  compareVersions,
  defaultFloor,
  expandRange,
  joinWithOr,
  releaseLine,
  shiftMinor,
  upgradePointText,
  visibleReleases,
} from '../compatibility';
import type { CompatibilityData, Platform } from '../compatibility';

const kubeadm: Platform = {
  id: 'kubeadm',
  name: 'Kubernetes-kubeadm',
  axis: 'Kubernetes',
  releases: {
    '3.23': { min: '1.34', max: '1.36' },
    '3.22': { min: '1.31', max: '1.35' },
    '3.21': { min: '1.31', max: '1.33' },
    '3.20': { min: '1.29', max: '1.31' },
    '3.19': { min: '1.28', max: '1.30' },
  },
};

// 3.20 and 3.21 share no version, so there is no supported way off 3.20.
const kops: Platform = {
  id: 'kops',
  name: 'kOps on AWS',
  axis: 'Kubernetes',
  releases: {
    '3.21': { min: '1.31', max: '1.32' },
    '3.20': { min: '1.29', max: '1.30' },
  },
};

const mke: Platform = {
  id: 'mke',
  name: 'MKE',
  axis: 'MKE',
  releases: {
    '3.23': [{ version: '3.9', kubernetes: '1.34' }],
    '3.22': [
      { version: '3.9', kubernetes: '1.34' },
      { version: '3.8', kubernetes: '1.31' },
    ],
    '3.21': [{ version: '3.8', kubernetes: '1.31' }],
  },
};

const data: CompatibilityData = {
  max_minor_skip: 2,
  oldest_supported: '3.22',
  platforms: [kubeadm, kops, mke],
};

const row = (platform: Platform, version: string) =>
  buildRows(data, platform).find((candidate) => candidate.version === version)!;

describe('version helpers', () => {
  it('compares versions as numbers, not text', () => {
    expect(compareVersions('1.9', '1.10')).toBeLessThan(0);
    expect(compareVersions('4.2.2', '4.1.2')).toBeGreaterThan(0);
    expect(compareVersions('1.31', '1.31')).toBe(0);
    expect(compareVersions('1.31', '1.31.1')).toBeLessThan(0);
  });

  it('reads the release line from a docs version', () => {
    expect(releaseLine('3.24-3')).toBe('3.24');
    expect(releaseLine('3.23')).toBe('3.23');
    expect(releaseLine('current')).toBeNull();
  });

  it('shifts a release line by minors', () => {
    expect(shiftMinor('3.22', -2)).toBe('3.20');
  });

  it('expands a range into every version', () => {
    expect(expandRange({ min: '1.34', max: '1.36' })).toEqual(['1.34', '1.35', '1.36']);
    expect(expandRange({ min: '1.9', max: '1.10' })).toEqual(['1.9', '1.10']);
    expect(expandRange({ min: '7', max: '8' })).toEqual(['7', '8']);
  });

  it('refuses a range it cannot expand', () => {
    expect(() => expandRange({ min: '1.36', max: '1.34' })).toThrow();
    expect(() => expandRange({ min: '1.36', max: '2.1' })).toThrow();
  });

  it('joins a list with or', () => {
    expect(joinWithOr(['3.21'])).toBe('3.21');
    expect(joinWithOr(['3.21', '3.22'])).toBe('3.21 or 3.22');
    expect(joinWithOr(['3.21', '3.22', '3.23'])).toBe('3.21, 3.22, or 3.23');
  });
});

describe('visibleReleases', () => {
  it('starts max_minor_skip releases before the oldest supported one', () => {
    expect(defaultFloor(data)).toBe('3.20');
    expect(visibleReleases(data, kubeadm)).toEqual(['3.20', '3.21', '3.22', '3.23']);
  });

  it('honours an explicit window', () => {
    expect(visibleReleases(data, kubeadm, { through: '3.22' })).toEqual(['3.20', '3.21', '3.22']);
    expect(visibleReleases(data, kubeadm, { from: '3.19', through: '3.20' })).toEqual(['3.19', '3.20']);
  });

  it('is empty for a platform with no releases', () => {
    expect(visibleReleases(data, { id: 'aks', name: 'AKS', follows: 'kubeadm' })).toEqual([]);
  });
});

describe('buildRows', () => {
  it('has one row per supported version, oldest first', () => {
    expect(buildRows(data, kubeadm).map((candidate) => candidate.version)).toEqual([
      '1.29',
      '1.30',
      '1.31',
      '1.32',
      '1.33',
      '1.34',
      '1.35',
      '1.36',
    ]);
  });

  it('lists the releases that support each version', () => {
    expect(row(kubeadm, '1.29').releases).toEqual(['3.20']);
    expect(row(kubeadm, '1.31').releases).toEqual(['3.20', '3.21', '3.22']);
    expect(row(kubeadm, '1.36').releases).toEqual(['3.23']);
  });

  it('marks the last version a release supports, with the releases in reach', () => {
    expect(row(kubeadm, '1.31').upgradePoints).toEqual([{ from: '3.20', to: ['3.21', '3.22'], next: '1.32' }]);
    expect(row(kubeadm, '1.33').upgradePoints).toEqual([{ from: '3.21', to: ['3.22'], next: '1.34' }]);
    expect(row(kubeadm, '1.35').upgradePoints).toEqual([{ from: '3.22', to: ['3.23'], next: '1.36' }]);
  });

  it('leaves other rows and the newest release unmarked', () => {
    expect(row(kubeadm, '1.30').upgradePoints).toEqual([]);
    expect(row(kubeadm, '1.36').upgradePoints).toEqual([]);
  });

  it('does not offer a release beyond max_minor_skip', () => {
    const wide: Platform = {
      ...kubeadm,
      releases: { ...kubeadm.releases, '3.23': { min: '1.31', max: '1.36' } },
    };
    expect(row(wide, '1.31').upgradePoints[0].to).toEqual(['3.21', '3.22']);
  });

  it('says so when no release in reach shares the version', () => {
    expect(buildRows(data, kops, { from: '3.20' })[1]).toEqual({
      version: '1.30',
      kubernetes: null,
      releases: ['3.20'],
      upgradePoints: [{ from: '3.20', to: [], next: '1.31' }],
    });
  });

  it('carries the Kubernetes version for a platform with its own versions', () => {
    expect(buildRows(data, mke, { from: '3.21' })).toEqual([
      {
        version: '3.8',
        kubernetes: '1.31',
        releases: ['3.21', '3.22'],
        upgradePoints: [{ from: '3.21', to: ['3.22'], next: '3.9' }],
      },
      { version: '3.9', kubernetes: '1.34', releases: ['3.22', '3.23'], upgradePoints: [] },
    ]);
  });

  it('respects the window when it looks for releases to upgrade to', () => {
    const rows = buildRows(data, kubeadm, { through: '3.21' });
    expect(rows.find((candidate) => candidate.version === '1.31')!.upgradePoints).toEqual([
      { from: '3.20', to: ['3.21'], next: '1.32' },
    ]);
  });
});

describe('upgradePointText', () => {
  it('names the releases to upgrade to', () => {
    expect(
      upgradePointText({ from: '3.20', to: ['3.21', '3.22'], next: '1.32' }, '1.31', 'Kubernetes', 'Calico Enterprise')
    ).toBe('Last Kubernetes version for 3.20. Upgrade Calico Enterprise to 3.21 or 3.22 before Kubernetes 1.32.');
  });

  it('says when there is nowhere to go', () => {
    expect(upgradePointText({ from: '3.20', to: [], next: '1.31' }, '1.30', 'Kubernetes', 'Calico Enterprise')).toBe(
      'Last Kubernetes version for 3.20. No release you can upgrade to supports Kubernetes 1.30.'
    );
  });
});
