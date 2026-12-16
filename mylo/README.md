# Mylo pages

Mylo ships on its own release stream, apart from Calico Enterprise.
Its pages live here once, and a Calico Enterprise version shows them through thin stub pages.

- Each `.mdx` file here is a partial: no front matter and no H1.
  The stub page in a version tree holds the front matter, and Docusaurus renders its `title` as the H1.
- `$[var]` tokens resolve from `mylo/variables.js`, not from the version that shows the page.
- Write links as relative URLs without a file extension, such as `./connect` or `../operations/cnx/configure-identity-provider`.
  They resolve against the page that shows the partial, and the build checks them.
- `src/plugins/docusaurus-plugin-mylo` compiles this directory with the site's remark plugins.

To show the pages in another version, copy `calico-enterprise_versioned_docs/version-3.24-3/mylo/` and the Mylo sidebar category into that version.
