# Mylo pages

Mylo ships on its own release stream, apart from Calico Enterprise.
Its pages live here once, and a Calico Enterprise version shows them through thin stub pages.

- Each `.mdx` file here is a partial: no front matter and no H1.
  The stub page in a version tree holds the front matter, and Docusaurus renders its `title` as the H1.
- Write the product names as plain text: Mylo, Calico Enterprise.
  Don't use `$[var]` tokens here. Docusaurus compiles this directory without the site's remark plugins, so a token would reach the page as literal text.
- Values that change with a Mylo release live in `variables.js`. Import it and use the values in JSX:
  - In prose: `{mylo.release}`.
  - In inline code: ``<code>{`quay.io/tigera/mylo:${mylo.release}`}</code>``.
  - In a code block: ``<CodeBlock language="bash">{`helm install mylo ${mylo.chart} --version ${mylo.release} -n tigera-operator`}</CodeBlock>``, with `import CodeBlock from '@theme/CodeBlock';`.
- Write links as relative URLs without a file extension, such as `./connect` or `../operations/cnx/configure-identity-provider`.
  They resolve against the page that shows the partial, and the build checks them.

To show the pages in another version, copy `calico-enterprise_versioned_docs/version-3.24-3/mylo/` and the Mylo sidebar category into that version.
