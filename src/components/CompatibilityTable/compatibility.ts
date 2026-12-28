/**
 * Row derivation for the Support and compatibility tables.
 *
 * data/compatibility.yaml records, per platform, which versions each release line supports.
 * A reader planning an upgrade asks the opposite question: "I'm on this Kubernetes version,
 * so which releases support it, and when do I have to upgrade?" The functions here turn the
 * file around to answer that, one row per platform or Kubernetes version.
 *
 * This is pure so the rules can be tested without rendering.
 */

/** A contiguous range of versions, such as Kubernetes 1.34 to 1.36. */
export interface RangeEntry {
  min: string;
  max: string;
}

/** One version of a platform that has its own version numbers, such as MKE 3.9. */
export interface ListedVersion {
  version: string;
  /** The Kubernetes version that platform version ships, as display text. */
  kubernetes?: string;
}

export type ReleaseEntry = RangeEntry | ListedVersion[];

export interface Platform {
  id: string;
  name: string;
  /** What the versions are: "Kubernetes", "OpenShift", "MKE". */
  axis?: string;
  /** The id of a platform whose versions this one tracks. */
  follows?: string;
  releases?: Record<string, ReleaseEntry>;
}

export interface CompatibilityData {
  max_minor_skip: number;
  oldest_supported: string;
  platforms: Platform[];
}

/** The releases a table covers. Both ends are inclusive, and both are optional. */
export interface ReleaseWindow {
  from?: string;
  through?: string;
}

/** The last version a release supports, and where the reader can go from there. */
export interface UpgradePoint {
  /** The release that stops here. */
  from: string;
  /** Releases within reach that also support this version, oldest first. Can be empty. */
  to: string[];
  /** The next version in the table, which `from` does not support. */
  next: string;
}

export interface Row {
  version: string;
  kubernetes: string | null;
  /** Releases that support this version, oldest first. */
  releases: string[];
  upgradePoints: UpgradePoint[];
}

/** Compare dotted versions numerically rather than as text, so 1.9 sorts below 1.10. */
export function compareVersions(a: string, b: string): number {
  const left = a.split('.').map(Number);
  const right = b.split('.').map(Number);
  for (let index = 0; index < Math.max(left.length, right.length); index += 1) {
    const difference = (left[index] ?? 0) - (right[index] ?? 0);
    if (difference) return difference;
  }
  return 0;
}

/**
 * The release line a docs version belongs to, or null if it has none.
 *
 * Enterprise docs versions carry a Docusaurus suffix, so 3.24-1 and 3.24-3 are both line 3.24.
 * The unversioned `current` version has no release line.
 */
export function releaseLine(docsVersion: string): string | null {
  return /^(\d+\.\d+)/.exec(docsVersion)?.[1] ?? null;
}

/** A release line moved by a number of minors: ("3.22", -2) is "3.20". */
export function shiftMinor(release: string, by: number): string {
  const [major, minor] = release.split('.').map(Number);
  return `${major}.${minor + by}`;
}

/** How many minors `to` is ahead of `from`, or null across a major version. */
function minorsAhead(from: string, to: string): number | null {
  const [fromMajor, fromMinor] = from.split('.').map(Number);
  const [toMajor, toMinor] = to.split('.').map(Number);
  return fromMajor === toMajor ? toMinor - fromMinor : null;
}

/** Every version in a range: ("1.34", "1.36") is 1.34, 1.35, 1.36. */
export function expandRange({ min, max }: RangeEntry): string[] {
  const start = min.split('.');
  const end = max.split('.');
  const prefix = start.slice(0, -1).join('.');
  const first = Number(start[start.length - 1]);
  const last = Number(end[end.length - 1]);

  if (prefix !== end.slice(0, -1).join('.') || !(first <= last)) {
    throw new Error(`Can't expand the range ${min} to ${max}. Both ends need the same major version.`);
  }

  return Array.from({ length: last - first + 1 }, (_, index) =>
    prefix ? `${prefix}.${first + index}` : `${first + index}`
  );
}

function lastOf<T>(items: T[]): T {
  return items[items.length - 1];
}

/** The versions one release supports, oldest first. */
function supportedVersions(entry: ReleaseEntry): string[] {
  const versions = Array.isArray(entry) ? entry.map((item) => item.version) : expandRange(entry);
  return [...versions].sort(compareVersions);
}

/** The oldest release a table shows unless the page asks for something else. */
export function defaultFloor(data: CompatibilityData): string {
  return shiftMinor(data.oldest_supported, -data.max_minor_skip);
}

/**
 * The releases a platform's table covers, oldest first.
 *
 * With no window, that is every release in the file from the floor up, which is what lets one
 * page serve every published docs version. A page that renders per version passes `through`.
 */
export function visibleReleases(
  data: CompatibilityData,
  platform: Platform,
  { from = defaultFloor(data), through }: ReleaseWindow = {}
): string[] {
  return Object.keys(platform.releases ?? {})
    .filter((release) => compareVersions(release, from) >= 0)
    .filter((release) => !through || compareVersions(release, through) <= 0)
    .sort(compareVersions);
}

/**
 * The rows of one platform's table: one per supported version, oldest first.
 *
 * A row is an upgrade point for a release when it is the last version that release supports
 * and the table goes on past it. The reader has to leave that release before going further.
 * The releases they can leave for are the ones no more than `max_minor_skip` minors ahead that
 * also support this version, because both sides of an upgrade have to be supported.
 *
 * The newest release in the window never gets an upgrade point. There's nothing to upgrade to.
 */
export function buildRows(data: CompatibilityData, platform: Platform, window?: ReleaseWindow): Row[] {
  const releases = visibleReleases(data, platform, window);
  const supported = new Map(releases.map((release) => [release, supportedVersions(platform.releases![release])]));
  const newest = lastOf(releases);

  const kubernetes = new Map<string, string>();
  for (const release of releases) {
    const entry = platform.releases![release];
    if (!Array.isArray(entry)) continue;
    for (const item of entry) {
      if (item.kubernetes && !kubernetes.has(item.version)) kubernetes.set(item.version, item.kubernetes);
    }
  }

  const versions = [...new Set([...supported.values()].flat())].sort(compareVersions);

  return versions.map((version, index) => {
    const supporting = releases.filter((release) => supported.get(release)!.includes(version));
    const next = versions[index + 1];

    const upgradePoints = !next
      ? []
      : supporting
          .filter((release) => release !== newest && lastOf(supported.get(release)!) === version)
          .map((release) => ({
            from: release,
            to: supporting.filter((candidate) => {
              const ahead = minorsAhead(release, candidate);
              return ahead !== null && ahead >= 1 && ahead <= data.max_minor_skip;
            }),
            next,
          }));

    return { version, kubernetes: kubernetes.get(version) ?? null, releases: supporting, upgradePoints };
  });
}

/** "3.21", "3.21 or 3.22", "3.21, 3.22, or 3.23". */
export function joinWithOr(items: string[]): string {
  if (items.length <= 2) return items.join(' or ');
  return `${items.slice(0, -1).join(', ')}, or ${items[items.length - 1]}`;
}

/** The sentence a reader sees at an upgrade point. */
export function upgradePointText(point: UpgradePoint, version: string, axis: string, product: string): string {
  const stop = `Last ${axis} version for ${point.from}.`;
  return point.to.length
    ? `${stop} Upgrade ${product} to ${joinWithOr(point.to)} before ${axis} ${point.next}.`
    : `${stop} No release you can upgrade to supports ${axis} ${version}.`;
}
