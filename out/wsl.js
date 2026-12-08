"use strict";
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.openFromWsl = exports.isWslShare = exports.resourcePath = exports.windowsFileUrl = exports.isWsl = void 0;
const child_process_1 = require("child_process");
const fs_1 = require("fs");
const windows_1 = require("./windows");
const POWERSHELL = 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe';
/**
 * WSL sets WSL_DISTRO_NAME for processes it starts, including the VS Code
 * server. Containers and SSH sessions do not inherit it, which is intended:
 * their browser is not necessarily on this Windows host.
 */
const isWsl = (platform, env) => platform === 'linux' && !!env.WSL_DISTRO_NAME;
exports.isWsl = isWsl;
/** wslpath knows the distro name, the UNC host and custom drive mount points. */
const wslpath = (flag, value) => new Promise((resolve, reject) => {
    (0, child_process_1.execFile)('wslpath', [flag, value], (error, stdout) => error ? reject(error) : resolve(stdout.replace(/\r?\n$/, '')));
});
/**
 * \\wsl.localhost\Ubuntu\home\me\a.html -> file://wsl.localhost/Ubuntu/home/me/a.html
 * C:\Users\me\a.html -> file:///C:/Users/me/a.html
 * The host is kept literal because older releases use wsl$, which must not be encoded.
 */
const windowsFileUrl = (value) => {
    const unc = value.startsWith('\\\\');
    const [head, ...rest] = (unc ? value.slice(2) : value).split('\\');
    return (unc ? 'file://' : 'file:///') + [head, ...rest.map(encodeURIComponent)].join('/');
};
exports.windowsFileUrl = windowsFileUrl;
/**
 * VS Code runs this extension on the Windows side of a WSL window by default
 * (product.json pins it to "ui"), where files are vscode-remote://wsl+<distro>/...
 * resources and fsPath is not a usable Windows path.
 */
const resourcePath = (uri, platform) => {
    const distro = platform === 'win32' && uri.scheme === 'vscode-remote' && /^wsl\+(.+)$/i.exec(uri.authority);
    if (!distro) {
        return uri.fsPath;
    }
    // Windows drives are not reachable through the \\wsl.localhost share.
    const drive = /^\/mnt\/([a-z])\/(.*)$/.exec(uri.path);
    return (drive ? `${drive[1].toUpperCase()}:/${drive[2]}` : `//wsl.localhost/${distro[1]}${uri.path}`)
        .replace(/\//g, '\\');
};
exports.resourcePath = resourcePath;
const isWslShare = (path) => /^\\\\wsl(\.localhost|\$)\\/i.test(path);
exports.isWslShare = isWslShare;
/** Open a file that lives in WSL with an application on the Windows host. */
const openFromWsl = (path_1, browser_1, ...args_1) => __awaiter(void 0, [path_1, browser_1, ...args_1], void 0, function* (path, browser, args = []) {
    // Explorer reports no launch errors and opens a folder window for a missing file.
    yield fs_1.promises.access(path);
    const target = yield wslpath('-w', path);
    // Allow /mnt/c/.../browser.exe as well as C:\...\browser.exe.
    const application = browser.startsWith('/') ? yield wslpath('-w', browser) : browser;
    const powershell = yield wslpath('-u', POWERSHELL);
    // Start-Process can fail with "Element not found" when it resolves the file
    // association of a \\wsl.localhost path. Explorer opens the same path correctly.
    return application
        ? (0, windows_1.openWindows)((0, exports.windowsFileUrl)(target), application, args, powershell)
        : (0, windows_1.openWindows)(target, 'explorer.exe', [], powershell);
});
exports.openFromWsl = openFromWsl;
//# sourceMappingURL=wsl.js.map