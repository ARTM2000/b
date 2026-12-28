#!/usr/bin/env bash
set -eu
cd "$(dirname "$0")/../docs"
rm -f index.html 404.html data.json sitemap.xml feed.xml l/index.html blog/*.html
