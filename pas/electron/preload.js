const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('__SINGULARITY_ELECTRON__', {
  platform: process.platform,
  arch: process.arch,
});
