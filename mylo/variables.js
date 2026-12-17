// Values for the shared Mylo pages in this directory. The pages import this
// module, so each value lives in one place. Mylo has its own release stream,
// so these values don't change with the Calico Enterprise version that shows
// the pages.
const mylo = {
  release: 'v1.0.0',
  // Calico Enterprise minor versions this Mylo release supports.
  compat: '3.22, 3.23, and 3.24',
  downloads: 'https://downloads.tigera.io/ee/mylo',
  chart: 'oci://quay.io/tigera/charts/mylo',
};

export default mylo;
