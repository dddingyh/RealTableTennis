#!/bin/sh
# Rebuild vendor/three/extras.js. Needs network; run only when upgrading: sh tools/vendor.sh
set -e; R=$(cd "$(dirname "$0")/.." && pwd); T=$(mktemp -d); cp "$R/tools/vendor_entry.js" "$T/"; cd "$T"; npm init -y >/dev/null; npm i three@0.170.0 @pixiv/three-vrm@3.7.0 esbuild >/dev/null
cat > b.mjs <<'J'
import { build } from 'esbuild';
await build({ entryPoints: ['vendor_entry.js'], bundle: true, format: 'esm', minify: true, legalComments: 'none', outfile: 'out.js', plugins: [{ name: 'core', setup(b) { b.onResolve({ filter: /^three$/ }, () => ({ path: './three.module.min.js', external: true })); } }] });
J
node b.mjs; cp out.js "$R/vendor/three/extras.js"; cp node_modules/@pixiv/three-vrm/LICENSE "$R/vendor/three/LICENSE.three-vrm"
