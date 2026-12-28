import React, { useEffect, useState } from 'react';
import { usePluginData } from '@docusaurus/useGlobalData';
import { useDocsVersion } from '@docusaurus/plugin-content-docs/client';
import { useHistory, useLocation } from '@docusaurus/router';

import { getProductNameById } from '../../utils/getProductNameById';
import { buildRows, releaseLine, upgradePointText } from './compatibility';
import type { CompatibilityData, Platform, ReleaseWindow } from './compatibility';

const PLUGIN_NAME = 'docusaurus-plugin-compatibility';

/** The query parameter that carries the reader's platform, so a filtered page can be linked. */
export const PLATFORM_PARAM = 'platform';

/** Marks a platform's section in the page, so a link into a hidden section can find its owner. */
const SECTION_ATTRIBUTE = 'data-compatibility-platform';

/**
 * A release number in a table cell.
 *
 * Outlined rather than filled, so it reads the same on a plain row and on a highlighted
 * upgrade point, in both colour modes.
 */
const RELEASE_CHIP: React.CSSProperties = {
  border: '1px solid var(--ifm-color-emphasis-500)',
  borderRadius: '999px',
  padding: '0 0.5rem',
  fontSize: '0.875em',
  fontWeight: 600,
  whiteSpace: 'nowrap',
};

const useCompatibilityData = () => usePluginData(PLUGIN_NAME) as CompatibilityData;

function findPlatform(data: CompatibilityData, id: string): Platform {
  const platform = data.platforms.find((candidate) => candidate.id === id);
  if (!platform) throw new Error(`[${PLUGIN_NAME}] No platform with id "${id}" in data/compatibility.yaml.`);
  return platform;
}

interface CompatibilityTableProps extends ReleaseWindow {
  /** A platform id from data/compatibility.yaml. */
  platform: string;
  /**
   * Which releases the table covers.
   *
   * "all", the default, shows every release in the data file from the floor up. The page is then
   * the same in every docs version. "page" stops at the release line of the docs version the page
   * belongs to, so each version shows its own view. `from` and `through` override either end.
   */
  scope?: 'all' | 'page';
  /**
   * For a platform that follows another, render the followed platform's table.
   * Off by default: the page says in prose that the platform tracks upstream.
   */
  inherit?: boolean;
}

/**
 * One platform's compatibility table, with a row per platform or Kubernetes version.
 *
 * Each row lists the releases that support that version. A row is highlighted as an upgrade
 * point when it is the last version a release supports, with the releases to upgrade to.
 */
export const CompatibilityTable: React.FC<CompatibilityTableProps> = ({
  platform: platformId,
  scope = 'all',
  from,
  through,
  inherit = false,
}) => {
  const data = useCompatibilityData();
  const { pluginId, version } = useDocsVersion();

  const named = findPlatform(data, platformId);
  if (named.follows && !inherit) return null;
  const platform = named.follows ? findPlatform(data, named.follows) : named;

  // The unversioned Next tree has no release line, so "page" scope falls back to everything.
  const pageRelease = scope === 'page' ? (releaseLine(version) ?? undefined) : undefined;
  const rows = buildRows(data, platform, { from, through: through ?? pageRelease });
  if (!rows.length) return null;

  const axis = platform.axis as string;
  const product = getProductNameById(pluginId) ?? 'Calico Enterprise';
  const showKubernetes = rows.some((row) => row.kubernetes);

  return (
    <table>
      <thead>
        <tr>
          <th scope='col'>{axis}</th>
          {showKubernetes && <th scope='col'>Kubernetes</th>}
          <th
            scope='col'
            style={{ minWidth: '11rem' }}
          >
            {product} releases
          </th>
          <th scope='col'>Before you go further</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr
            key={row.version}
            style={row.upgradePoints.length ? { backgroundColor: 'var(--ifm-color-emphasis-200)' } : undefined}
          >
            <th scope='row'>{row.version}</th>
            {showKubernetes && <td>{row.kubernetes}</td>}
            <td>
              <span style={{ display: 'inline-flex', flexWrap: 'wrap', gap: '0.25rem' }}>
                {row.releases.map((release) => (
                  <span
                    key={release}
                    style={RELEASE_CHIP}
                  >
                    {release}
                  </span>
                ))}
              </span>
            </td>
            <td>
              {row.upgradePoints.map((point) => (
                <div key={point.from}>
                  <strong>Upgrade point.</strong> {upgradePointText(point, row.version, axis, product)}
                </div>
              ))}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
};

/**
 * The reader's platform, read from the URL, and a way to change it.
 *
 * The URL is the only state, so the picker and every section agree without a provider, and a
 * filtered page can be bookmarked or linked. The value is read after mount, not during render:
 * the server renders every section, and matching that on first paint avoids a hydration mismatch.
 */
function useSelectedPlatform(): [string | null, (id: string | null, keepHash?: boolean) => void] {
  const data = useCompatibilityData();
  const location = useLocation();
  const history = useHistory();
  const [selected, setSelected] = useState<string | null>(null);

  useEffect(() => {
    const requested = new URLSearchParams(location.search).get(PLATFORM_PARAM);
    const known = data.platforms.some((platform) => platform.id === requested);
    setSelected(known ? requested : null);
  }, [location.search, data]);

  const select = (id: string | null, keepHash = false) => {
    const params = new URLSearchParams(location.search);
    if (id) params.set(PLATFORM_PARAM, id);
    else params.delete(PLATFORM_PARAM);
    history.replace({ ...location, search: params.toString(), hash: keepHash ? location.hash : '' });
  };

  return [selected, select];
}

/**
 * A select that narrows the page to one platform.
 *
 * With nothing chosen, every platform shows. That is what search engines, the Markdown version
 * of the page, and readers without JavaScript get, so no data is hidden from them.
 */
export const PlatformPicker: React.FC = () => {
  const data = useCompatibilityData();
  const location = useLocation();
  const [selected, select] = useSelectedPlatform();

  // A link or table-of-contents entry can point into a section the picker has hidden.
  // Switch to that section's platform, or the link would appear to do nothing.
  useEffect(() => {
    if (!selected || !location.hash) return;
    const target = document.getElementById(decodeURIComponent(location.hash.slice(1)));
    const owner = target?.closest(`[${SECTION_ATTRIBUTE}]`)?.getAttribute(SECTION_ATTRIBUTE);
    if (!target || !owner || owner === selected) return;

    select(owner, true);
    requestAnimationFrame(() => target.scrollIntoView());
  }, [location.hash, selected]);

  return (
    <p>
      <label htmlFor='compatibility-platform'>
        <strong>Platform</strong>
      </label>
      <br />
      <select
        id='compatibility-platform'
        value={selected ?? ''}
        onChange={(event) => select(event.target.value || null)}
        style={{ minHeight: '2.75rem', minWidth: '16rem', padding: '0 0.75rem', font: 'inherit' }}
      >
        <option value=''>All platforms</option>
        {data.platforms.map((platform) => (
          <option
            key={platform.id}
            value={platform.id}
          >
            {platform.name}
          </option>
        ))}
      </select>
    </p>
  );
};

/** Wraps one platform's heading, prose, and table, and hides them when another platform is chosen. */
export const PlatformSection: React.FC<{ platform: string; children: React.ReactNode }> = ({ platform, children }) => {
  const [selected] = useSelectedPlatform();

  return (
    <div
      {...{ [SECTION_ATTRIBUTE]: platform }}
      hidden={selected !== null && selected !== platform}
    >
      {children}
    </div>
  );
};

export default CompatibilityTable;
