'use strict';
const fs = require('fs');
const vm = require('vm');
const path = require('path');

exports.load = (file, mocks = {}, platform = process.platform, env = {}) => {
  if (mocks.vscode) {
    mocks.vscode = Object.assign({ workspace: { getConfiguration: () => ({ get: (key, fallback) => fallback }) } }, mocks.vscode);
  }
  const module = { exports: {} };
  const filename = path.resolve(__dirname, '../out', file + '.js');
  const sandbox = {
    module, exports: module.exports, console: mocks.console || console, Buffer,
    // Keep results independent of whether the tests themselves run inside WSL.
    process: { platform, env: Object.assign({}, process.env, { WSL_DISTRO_NAME: '' }, env) },
    require: name => Object.prototype.hasOwnProperty.call(mocks, name) ? mocks[name] : require(name.startsWith('.') ? path.resolve(path.dirname(filename), name) : name)
  };
  vm.runInNewContext(fs.readFileSync(filename, 'utf8'), sandbox, { filename });
  return module.exports;
};
