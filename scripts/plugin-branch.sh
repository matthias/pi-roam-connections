#!/bin/sh
# Puts the plugin alone on the branch `plugin`, without a package.json: Pi runs npm for any source that has one, and Pi
# Roam's Mac app has no npm. The plugin needs no packages besides Pi's own.
set -eu
cd "$(dirname "$0")/.."
version=$(node -p "require('./package.json').version")
tree=$(git ls-tree HEAD:plugins/connections | awk '$4 != "test"' | git mktree)
if git fetch --quiet --depth=1 origin refs/heads/plugin 2>/dev/null; then
	commit=$(git commit-tree "$tree" -p "$(git rev-parse FETCH_HEAD)" -m "Connections $version")
else
	commit=$(git commit-tree "$tree" -m "Connections $version")
fi
git push --quiet origin "$commit:refs/heads/plugin"
