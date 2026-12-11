const releases = require('./releases.json');
const componentImage = require('../../src/components/utils/componentImage');

const variables = {
  releaseTitle: 'v3.24.0-3.0',
  helmPre: 'v3.24.0-3.0'.includes('-') ? ' --devel' : '',
  prodname: 'Calico Enterprise',
  myloname: 'Mylo',
  myloRelease: 'v0.9.0-ea',
  myloVersion: '0.9.0',
  myloChart: 'calico-mcp-operator',
  myloBinary: 'calico-mcp',
  myloImage: 'calico-mcp',
  myloServer: 'calico-mcp',
  myloStatus: 'mcp-server',
  myloDexClient: 'calico-mcp',
  prodnamedash: 'calico-enterprise',
  version: 'v3.24',
  openSourceVersion: releases[0].calico.minor_version.slice(1),
  baseUrl: '/calico-enterprise/3.24',
  filesUrl: 'https://downloads.tigera.io/ee/v3.24.0-3.0',
  rhelPkgUrl: 'https://downloads.tigera.io/ee/rpms/' + releases[0].title.slice(0, 5),
  debPkgUrl: 'https://downloads.tigera.io/ee/debs/' + releases[0].title.slice(0, 5),
  tutorialFilesURL: 'https://docs.tigera.io/files',
  tmpScriptsURL: 'https://docs.tigera.io/calico-enterprise/3.24',
  windowsScriptsURL: 'https://raw.githubusercontent.com/kubernetes-sigs/sig-windows-tools/master/hostprocess',
  prodnameWindows: 'Calico Enterprise for Windows',
  downloadsurl: 'https://downloads.tigera.io',
  nodecontainer: 'node',
  noderunning: 'calico-node',
  rootDirWindows: 'C:\\TigeraCalico',
  registry: 'quay.io/',
  envoyVersion: '1.8.3',
  chart_version_name: 'v3.24.0-3.0',
  tigeraOperator: releases[0]['tigera-operator'],
  dikastesVersion: releases[0].components.dikastes.version,
  releases,
  imageNames: {
    node: 'tigera/node',
    kubeControllers: 'tigera/kube-controllers',
  },
  componentImage: {
    cnxNode: componentImage('node', releases[0]),
    calicoq: componentImage('calicoq', releases[0]),
  },
};

// The release version without the leading "v", for example 3.23.4. Used where a
// package version or name can't have the "v" prefix, such as the VKS Carvel package.
variables.releaseVersion = variables.releaseTitle.replace(/^v/, '');

module.exports = variables;
