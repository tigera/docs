#!/usr/bin/env bash
# Fails if any component image in a releases.json file has no namespace,
# such as "eck-operator" instead of "tigera/eck-operator".
# The docs build image paths as <registry><image>, so a missing namespace
# gives a broken pull command such as quay.io/eck-operator.
set -euo pipefail

cd "$(dirname "$0")/.."

status=0
for file in calico-cloud/releases.json calico-enterprise/releases.json calico-enterprise_versioned_docs/*/releases.json; do
  bad=$(jq -r '.[] | .title as $t | (.components // {}) | to_entries[]
    | select(.value.image != null and (.value.image | contains("/") | not))
    | "\($t): \(.key) has image \"\(.value.image)\""' "$file")
  if [[ -n "$bad" ]]; then
    echo "::error file=$file::Image names without a namespace"
    echo "$bad" | sed "s|^|  $file: |"
    status=1
  fi
done

if [[ $status -eq 0 ]]; then
  echo "All component images have a namespace."
fi
exit $status
