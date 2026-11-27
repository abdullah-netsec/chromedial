const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('chromedialNative', {
  runtime: 'electron',
  platform: process.platform,
});
