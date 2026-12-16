# Support and compatibility data

How the Calico Enterprise Support and compatibility page gets its tables, and what to update at release time.

## How it fits together

- **`data/compatibility.yaml`** is the record.
  It holds, for each platform, the versions that each release line supports.
- **`getting-started/compatibility.mdx`** holds the headings and prose, and places one `<CompatibilityTable>` per platform.
  The file is the same in the unreleased tree and in every version tree.
- **The component** turns the data around for the reader.
  Each table has a row per platform or Kubernetes version, with the releases that support it.
  It marks the last version that each release supports as an upgrade point.

One data file serves every published version.
A change to it shows on every version's page at the next build.

## Update the data for a release

Add the release line to each platform it supports.

```yaml
  - id: kubeadm
    name: Kubernetes-kubeadm
    axis: Kubernetes
    releases:
      "3.25": { min: "1.36", max: "1.38" }
```

- Use a range for a platform that is versioned by Kubernetes or OpenShift version.
- Use a list for a platform with its own version numbers, such as `[{ version: "3.9", kubernetes: "1.34" }]`.
- Quote every version. YAML reads an unquoted `1.30` as the number 1.3.
- Use the release line, such as `"3.25"`, without the `-1` or `-2` suffix that Docusaurus adds.
- To extend a range in a patch release, change `max` on the existing entry.

When the oldest release with supported docs changes, update `oldest_supported`.
The tables start `max_minor_skip` releases before it.

## Add a platform

1. Add an entry to `data/compatibility.yaml`, with an `id` that never changes afterwards.
   The `id` is the value of the page's `?platform=` query parameter.
1. Add a `<PlatformSection platform="id">` to the page in the unreleased tree, in the same position as in the data file.
1. Copy the page to every Calico Enterprise version tree.

`yarn test:components` fails when the page and the data file list different platforms, or when a version tree has a different page.

## Show a different view in one version

The page is the same everywhere because every table shows every release in the data file.
To make a version's page stop at its own release, set `scope="page"` on its tables.
To set the releases yourself, use `from` and `through`.

```mdx
<CompatibilityTable platform="kubeadm" scope="page" />
<CompatibilityTable platform="kubeadm" from="3.21" through="3.23" />
```

A version tree whose page differs from the unreleased tree has to come out of the same-page check in `src/plugins/docusaurus-plugin-compatibility/__test__/data.test.js`.
