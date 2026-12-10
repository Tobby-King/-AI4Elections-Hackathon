#!/bin/sh
# Run after any change to src/lib/normalize.ts.
set -e
cd "$(dirname "$0")/.."
../node_modules/.bin/esbuild tools/phone-rules.mjs --bundle --format=iife --target=safari17 --charset=ascii --outfile=Shared/phone-rules.js
