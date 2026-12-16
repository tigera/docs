// Variables for the shared Mylo pages in this directory.
// Mylo has its own release stream, so these values don't change with the
// Calico Enterprise version whose sidebar shows the pages.
const variables = {
  prodname: 'Calico Enterprise',
  myloname: 'Mylo',
  myloRelease: 'v1.0.0',
  // Calico Enterprise minor versions this Mylo release supports.
  myloCompat: '3.22, 3.23, and 3.24',
  myloDownloads: 'https://downloads.tigera.io/ee/mylo',
  myloChartOci: 'oci://quay.io/tigera/charts/mylo',
};

module.exports = variables;
