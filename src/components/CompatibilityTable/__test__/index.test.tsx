import { act, fireEvent, render, screen } from '@testing-library/react';

import { CompatibilityTable, PlatformPicker, PlatformSection } from '../index';
import type { CompatibilityData } from '../compatibility';

const data: CompatibilityData = {
  max_minor_skip: 2,
  oldest_supported: '3.22',
  platforms: [
    { id: 'aks', name: 'AKS', follows: 'kubeadm' },
    {
      id: 'kubeadm',
      name: 'Kubernetes-kubeadm',
      axis: 'Kubernetes',
      releases: {
        '3.23': { min: '1.34', max: '1.36' },
        '3.22': { min: '1.31', max: '1.35' },
        '3.21': { min: '1.31', max: '1.33' },
        '3.20': { min: '1.29', max: '1.31' },
      },
    },
    {
      id: 'mke',
      name: 'MKE',
      axis: 'MKE',
      releases: {
        '3.23': [{ version: '3.9', kubernetes: '1.34' }],
        '3.22': [{ version: '3.8', kubernetes: '1.31' }],
      },
    },
    { id: 'old', name: 'Old', axis: 'Kubernetes', releases: { '3.18': { min: '1.27', max: '1.28' } } },
  ],
};

const docsVersion = { pluginId: 'calico-enterprise', version: '3.22-2' };
const location = { pathname: '/compatibility', search: '', hash: '' };
const replace = jest.fn((next: typeof location) => Object.assign(location, next));

// These modules are aliases that only exist inside a Docusaurus build, so they are mocked
// virtually. The factories close over the fixtures rather than reading them.
jest.mock('@docusaurus/useGlobalData', () => ({ usePluginData: () => data }), { virtual: true });
jest.mock('@docusaurus/plugin-content-docs/client', () => ({ useDocsVersion: () => docsVersion }), {
  virtual: true,
});
jest.mock('@docusaurus/router', () => ({ useLocation: () => ({ ...location }), useHistory: () => ({ replace }) }), {
  virtual: true,
});

const headers = () => screen.getAllByRole('columnheader').map((cell) => cell.textContent);
const rowHeaders = () => screen.getAllByRole('rowheader').map((cell) => cell.textContent);

beforeEach(() => {
  Object.assign(location, { search: '', hash: '' });
  Object.assign(docsVersion, { pluginId: 'calico-enterprise', version: '3.22-2' });
  replace.mockClear();
});

describe('<CompatibilityTable/>', () => {
  it('renders a row per version with the releases that support it', () => {
    render(<CompatibilityTable platform='kubeadm' />);

    expect(headers()).toEqual(['Kubernetes', 'Calico Enterprise releases', 'Before you go further']);
    expect(rowHeaders()).toEqual(['1.29', '1.30', '1.31', '1.32', '1.33', '1.34', '1.35', '1.36']);
    expect(screen.getByRole('row', { name: /^1\.36/ })).toHaveTextContent('3.23');
  });

  it('writes out the upgrade point', () => {
    render(<CompatibilityTable platform='kubeadm' />);

    expect(screen.getByRole('row', { name: /^1\.31/ })).toHaveTextContent(
      'Upgrade point. Last Kubernetes version for 3.20. Upgrade Calico Enterprise to 3.21 or 3.22 before Kubernetes 1.32.'
    );
    expect(screen.getByRole('row', { name: /^1\.30/ })).not.toHaveTextContent('Upgrade point');
  });

  it('adds a Kubernetes column for a platform with its own versions', () => {
    render(<CompatibilityTable platform='mke' />);

    expect(headers()).toEqual(['MKE', 'Kubernetes', 'Calico Enterprise releases', 'Before you go further']);
    expect(screen.getByRole('row', { name: /^3\.9/ })).toHaveTextContent('1.34');
  });

  it('shows every release by default, whatever docs version the page is in', () => {
    render(<CompatibilityTable platform='kubeadm' />);
    expect(rowHeaders()).toContain('1.36');
  });

  it('stops at the page release line when scoped to the page', () => {
    render(
      <CompatibilityTable
        platform='kubeadm'
        scope='page'
      />
    );
    expect(rowHeaders()).toEqual(['1.29', '1.30', '1.31', '1.32', '1.33', '1.34', '1.35']);
  });

  it('falls back to every release when the page has no release line', () => {
    docsVersion.version = 'current';
    render(
      <CompatibilityTable
        platform='kubeadm'
        scope='page'
      />
    );
    expect(rowHeaders()).toContain('1.36');
  });

  it('lets the page set the window itself', () => {
    render(
      <CompatibilityTable
        platform='kubeadm'
        from='3.21'
        through='3.21'
      />
    );
    expect(rowHeaders()).toEqual(['1.31', '1.32', '1.33']);
  });

  it('renders nothing for a platform that follows another', () => {
    const { container } = render(<CompatibilityTable platform='aks' />);
    expect(container).toBeEmptyDOMElement();
  });

  it('renders the followed platform on request', () => {
    render(
      <CompatibilityTable
        platform='aks'
        inherit
      />
    );
    expect(rowHeaders()).toContain('1.29');
  });

  it('renders nothing when no release is in the window', () => {
    const { container } = render(<CompatibilityTable platform='old' />);
    expect(container).toBeEmptyDOMElement();
  });

  it('falls back to a product name outside a known docs plugin', () => {
    docsVersion.pluginId = 'default';
    render(<CompatibilityTable platform='kubeadm' />);
    expect(headers()).toContain('Calico Enterprise releases');
  });

  it('fails on a platform id that is not in the data file', () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => render(<CompatibilityTable platform='nope' />)).toThrow(/No platform with id "nope"/);
    jest.restoreAllMocks();
  });
});

describe('<PlatformPicker/> and <PlatformSection/>', () => {
  const page = () =>
    render(
      <>
        <PlatformPicker />
        <PlatformSection platform='kubeadm'>
          <h2 id='kubernetes-kubeadm'>Kubernetes-kubeadm</h2>
        </PlatformSection>
        <PlatformSection platform='mke'>
          <h2 id='mke'>MKE</h2>
        </PlatformSection>
      </>
    );

  const section = (id: string) => document.getElementById(id)!.parentElement!;

  it('lists every platform and shows them all by default', () => {
    page();

    const options = screen.getAllByRole('option').map((option) => option.textContent);
    expect(options).toEqual(['All platforms', 'AKS', 'Kubernetes-kubeadm', 'MKE', 'Old']);
    expect(section('kubernetes-kubeadm')).not.toHaveAttribute('hidden');
    expect(section('mke')).not.toHaveAttribute('hidden');
  });

  it('shows only the platform named in the URL', () => {
    location.search = '?platform=mke';
    page();

    expect(screen.getByRole('combobox')).toHaveValue('mke');
    expect(section('kubernetes-kubeadm')).toHaveAttribute('hidden');
    expect(section('mke')).not.toHaveAttribute('hidden');
  });

  it('ignores a platform the data file does not have', () => {
    location.search = '?platform=nope';
    page();

    expect(screen.getByRole('combobox')).toHaveValue('');
    expect(section('mke')).not.toHaveAttribute('hidden');
  });

  it('puts the choice in the URL and drops a stale anchor', () => {
    location.hash = '#mke';
    page();

    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'kubeadm' } });
    expect(replace).toHaveBeenLastCalledWith(expect.objectContaining({ search: 'platform=kubeadm', hash: '' }));

    fireEvent.change(screen.getByRole('combobox'), { target: { value: '' } });
    expect(replace).toHaveBeenLastCalledWith(expect.objectContaining({ search: '' }));
  });

  it('switches platform when a link points into a hidden section', () => {
    const scrollIntoView = jest.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    jest.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
      callback(0);
      return 0;
    });

    location.search = '?platform=mke';
    location.hash = '#kubernetes-kubeadm';
    act(() => {
      page();
    });

    expect(replace).toHaveBeenCalledWith(
      expect.objectContaining({ search: 'platform=kubeadm', hash: '#kubernetes-kubeadm' })
    );
    expect(scrollIntoView).toHaveBeenCalled();
    jest.restoreAllMocks();
  });

  it('leaves the platform alone when the link is already visible', () => {
    location.search = '?platform=mke';
    location.hash = '#mke';
    page();

    expect(replace).not.toHaveBeenCalled();
  });
});
