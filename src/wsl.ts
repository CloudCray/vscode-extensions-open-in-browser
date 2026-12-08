import { execFile } from 'child_process';
import { promises as fs } from 'fs';
import { openWindows } from './windows';

const POWERSHELL = 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe';

/**
 * WSL sets WSL_DISTRO_NAME for processes it starts, including the VS Code
 * server. Containers and SSH sessions do not inherit it, which is intended:
 * their browser is not necessarily on this Windows host.
 */
export const isWsl = (platform: string, env: { [name: string]: string | undefined }): boolean =>
  platform === 'linux' && !!env.WSL_DISTRO_NAME;

/** wslpath knows the distro name, the UNC host and custom drive mount points. */
const wslpath = (flag: '-w' | '-u', value: string): Promise<string> =>
  new Promise((resolve, reject) => {
    execFile('wslpath', [flag, value], (error, stdout) =>
      error ? reject(error) : resolve(stdout.replace(/\r?\n$/, '')));
  });

/**
 * \\wsl.localhost\Ubuntu\home\me\a.html -> file://wsl.localhost/Ubuntu/home/me/a.html
 * C:\Users\me\a.html -> file:///C:/Users/me/a.html
 * The host is kept literal because older releases use wsl$, which must not be encoded.
 */
export const windowsFileUrl = (value: string): string => {
  const unc = value.startsWith('\\\\');
  const [head, ...rest] = (unc ? value.slice(2) : value).split('\\');
  return (unc ? 'file://' : 'file:///') + [head, ...rest.map(encodeURIComponent)].join('/');
};

/**
 * VS Code runs this extension on the Windows side of a WSL window by default
 * (product.json pins it to "ui"), where files are vscode-remote://wsl+<distro>/...
 * resources and fsPath is not a usable Windows path.
 */
export const resourcePath = (uri: { scheme: string; authority: string; path: string; fsPath: string }, platform: string): string => {
  const distro = platform === 'win32' && uri.scheme === 'vscode-remote' && /^wsl\+(.+)$/i.exec(uri.authority);
  if (!distro) {
    return uri.fsPath;
  }
  // Windows drives are not reachable through the \\wsl.localhost share.
  const drive = /^\/mnt\/([a-z])\/(.*)$/.exec(uri.path);
  return (drive ? `${drive[1].toUpperCase()}:/${drive[2]}` : `//wsl.localhost/${distro[1]}${uri.path}`)
    .replace(/\//g, '\\');
};

export const isWslShare = (path: string): boolean => /^\\\\wsl(\.localhost|\$)\\/i.test(path);

/** Open a file that lives in WSL with an application on the Windows host. */
export const openFromWsl = async (path: string, browser: string, args: string[] = []): Promise<void> => {
  // Explorer reports no launch errors and opens a folder window for a missing file.
  await fs.access(path);
  const target = await wslpath('-w', path);
  // Allow /mnt/c/.../browser.exe as well as C:\...\browser.exe.
  const application = browser.startsWith('/') ? await wslpath('-w', browser) : browser;
  const powershell = await wslpath('-u', POWERSHELL);
  // Start-Process can fail with "Element not found" when it resolves the file
  // association of a \\wsl.localhost path. Explorer opens the same path correctly.
  return application
    ? openWindows(windowsFileUrl(target), application, args, powershell)
    : openWindows(target, 'explorer.exe', [], powershell);
};
