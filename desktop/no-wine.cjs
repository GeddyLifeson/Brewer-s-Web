// Lets the Windows installer be built on Linux without Wine. electron-builder can read the uninstaller
// straight out of the installer, but only does so on newer Macs; this turns that same path on here.
//   node -r ./no-wine.cjs node_modules/electron-builder/cli.js --win --publish never
const where = require.resolve('app-builder-lib/out/util/macosVersion.js', { paths: [require('path').join(__dirname, 'node_modules/electron-builder'), __dirname] })
require(where)
const real = require.cache[where].exports
require.cache[where].exports = new Proxy({}, { get: (_, k) => (k === 'isMacOsCatalina' ? () => true : real[k]) })
