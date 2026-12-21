'use strict';
/**
 * Empaquetage d'AWAN ordinateur (Electron Forge, J9 phase 1).
 * Préalable : `npm run desktop:web` à la racine (remplit desktop/web).
 * Fuses : verrous d'Electron gravés dans l'exécutable (doc Electron, « Fuses »).
 */
const { FusesPlugin } = require('@electron-forge/plugin-fuses');
const { FuseV1Options, FuseVersion } = require('@electron/fuses');

/** Seuls ces fichiers partent dans le logiciel. */
const KEEP = /^\/(package\.json|main\.cjs|preload\.cjs|kvStore\.cjs|ipc\.cjs|security\.cjs|syncServer\.cjs|web(\/.*)?)?$/;

module.exports = {
  packagerConfig: {
    name: 'AWAN',
    executableName: 'awan',
    asar: true,
    // La racine arrive comme chemin vide : à garder.
    ignore: (file) => Boolean(file) && !KEEP.test(String(file).replace(/\\/g, '/')),
    win32metadata: { CompanyName: 'AWAN', FileDescription: 'AWAN', ProductName: 'AWAN' },
  },
  makers: [
    { name: '@electron-forge/maker-squirrel', platforms: ['win32'], config: { name: 'awan', setupExe: 'AWAN-Setup.exe' } },
    { name: '@electron-forge/maker-zip', platforms: ['win32'] },
  ],
  plugins: [
    new FusesPlugin({
      version: FuseVersion.V1,
      [FuseV1Options.RunAsNode]: false,
      [FuseV1Options.EnableCookieEncryption]: true,
      [FuseV1Options.EnableNodeOptionsEnvironmentVariable]: false,
      [FuseV1Options.EnableNodeCliInspectArguments]: false,
      [FuseV1Options.EnableEmbeddedAsarIntegrityValidation]: true,
      [FuseV1Options.OnlyLoadAppFromAsar]: true,
      [FuseV1Options.GrantFileProtocolExtraPrivileges]: false,
    }),
  ],
};
