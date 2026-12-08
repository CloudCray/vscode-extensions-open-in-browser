const assert = require('assert');
const { load } = require('./helpers');

const env = { WSL_DISTRO_NAME: 'Ubuntu' };
const powershell = '/mnt/c/Windows/System32/WindowsPowerShell/v1.0/powershell.exe';

const windowsSide = async () => {
  const calls = [];
  const wsl = load('wsl', {}, 'win32');
  const vscode = {
    workspace: { getConfiguration: () => ({ default: '', get: (key, fallback) => fallback }) },
    window: { showQuickPick: items => Promise.resolve(items.find(item => item.standardName === 'msedge')) },
    Uri: { file: path => ({ toString: () => 'uri:' + path }) }
  };
  const util = load('util', {
    './config': load('config', {}, 'win32'), './wsl': wsl, vscode,
    './windows': { openWindows: (target, browser) => { calls.push([target, browser]); return Promise.resolve(); } }
  }, 'win32');
  const index = load('index', { './util': util, './wsl': wsl, vscode }, 'win32');
  const remote = (authority, path) => ({ scheme: 'vscode-remote', authority, path, fsPath: path.replace(/\//g, '\\') });
  const report = remote('wsl+Ubuntu', '/home/username/report.html');
  const share = '\\\\wsl.localhost\\Ubuntu\\home\\username\\report.html';
  index.openDefault(report);
  vscode.window.activeTextEditor = { document: { uri: report } };
  index.openDefault(undefined);
  index.openDefault(remote('wsl+Ubuntu', '/mnt/c/Users/me/a.html'));
  index.openDefault(remote('ssh-remote+host', '/home/a.html'));
  index.openDefault({ scheme: 'file', authority: '', path: '/c:/a.html', fsPath: 'c:\\a.html' });
  index.openBySpecify(report);
  await new Promise(resolve => setImmediate(resolve));
  assert.deepStrictEqual(calls, [
    [share, 'explorer.exe'], [share, 'explorer.exe'], ['C:\\Users\\me\\a.html', ''],
    ['\\home\\a.html', ''], ['c:\\a.html', ''], ['uri:' + share, 'msedge']
  ]);
};

module.exports = async () => {
  await windowsSide();
  const calls = [];
  const errors = [];
  let failure = null;
  const wsl = load('wsl', {
    child_process: { execFile: (command, [flag, value], done) => {
      assert.strictEqual(command, 'wslpath');
      const drive = /^\/mnt\/c\/(.*)$/.exec(value);
      const result = flag === '-u' ? powershell
        : drive ? 'C:\\' + drive[1].replace(/\//g, '\\')
          : '\\\\wsl.localhost\\Ubuntu' + value.replace(/\//g, '\\');
      done(failure, result + '\n');
    } },
    fs: { promises: { access: path => path.includes('missing')
      ? Promise.reject(new Error('ENOENT')) : Promise.resolve() } },
    './windows': { openWindows: (target, browser, args, shell) => {
      calls.push([target, browser, Array.from(args), shell]);
      return Promise.resolve();
    } }
  }, 'linux', env);

  assert.strictEqual(wsl.isWsl('linux', env), true);
  assert.strictEqual(wsl.isWsl('linux', {}), false);
  assert.strictEqual(wsl.isWsl('win32', env), false);
  assert.strictEqual(wsl.windowsFileUrl('\\\\wsl$\\Ubuntu\\home\\a.html'), 'file://wsl$/Ubuntu/home/a.html');

  const config = load('config', { './wsl': wsl }, 'linux', env);
  const util = load('util', {
    './config': config, './wsl': wsl,
    opn: () => assert.fail('opn must not be used in WSL'),
    console: { error: () => undefined },
    vscode: {
      workspace: { getConfiguration: () => ({ get: (key, fallback) =>
        key === 'arguments' ? { chrome: ['--incognito'] } : fallback }) },
      window: { showErrorMessage: message => errors.push(message) }
    }
  }, 'linux', env);

  // Windows browser names are used, and Canary cannot be located from WSL.
  assert.strictEqual(util.standardizedBrowserName('chrome'), 'chrome');
  assert.strictEqual(util.standardizedBrowserName('edge'), 'msedge');
  assert.strictEqual(util.standardizedBrowserName('canary'), '');
  const windowsChrome = 'C:\\Apps\\chrome.exe';
  assert.strictEqual(util.standardizedBrowserName(windowsChrome), windowsChrome);

  await util.open('/home/username/report.html', 'chrome');
  await util.open('/home/me/a b#1%.html', 'msedge');
  await util.open('/mnt/c/Users/me/a.html', '/mnt/c/Apps/chrome.exe');
  await util.open('/home/me/a.html');
  assert.deepStrictEqual(calls, [
    ['file://wsl.localhost/Ubuntu/home/username/report.html', 'chrome', ['--incognito'], powershell],
    ['file://wsl.localhost/Ubuntu/home/me/a%20b%231%25.html', 'msedge', [], powershell],
    ['file:///C:/Users/me/a.html', windowsChrome, [], powershell],
    ['\\\\wsl.localhost\\Ubuntu\\home\\me\\a.html', 'explorer.exe', [], powershell]
  ]);
  assert.deepStrictEqual(errors, []);

  await util.open('/home/me/missing.html');
  assert.strictEqual(calls.length, 4);
  assert.strictEqual(errors.length, 1);

  failure = new Error('wslpath failed');
  await util.open('/home/me/a.html', 'chrome');
  assert.strictEqual(calls.length, 4);
  assert.strictEqual(errors.length, 2);
};
