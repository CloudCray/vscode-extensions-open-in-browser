import { open, defaultBrowser, standardizedBrowserName, browserItems } from './util';
import * as vscode from 'vscode';
import { resourcePath } from './wsl';

function currentPageUri () {
  return vscode.window.activeTextEditor
      && vscode.window.activeTextEditor.document
      && vscode.window.activeTextEditor.document.uri;
}

/** 
 * open default browser
 * if you have specified browser in configuration file, 
 * the browser you specified will work.
 * else the system default browser will work.
 */
export const openDefault = (path: any): void => {
  let uri;
  if (path) {
    uri = resourcePath(path, process.platform);
  } else {
    const _path = currentPageUri();
    uri = _path && resourcePath(_path, process.platform);
  }
  const browser = standardizedBrowserName(defaultBrowser());
  open(uri, browser);
};

/** 
 * open specify browser
 */
export const openBySpecify = (path: any): void => {
  vscode.window.showQuickPick(
    browserItems()
  ).then(item => {
    if (!item) {
      return;
    }
    let uri;
    if (path) {
      uri = resourcePath(path, process.platform);
    } else {
      const _path = currentPageUri();
      uri = _path && resourcePath(_path, process.platform);
    }
    open(uri, item.standardName);
  });
};
