import type { SettingsSchema } from '@divbelt/core';

export const APP_ID = 'app';

/** App-wide settings; the main process stores them and the settings page renders them. */
export const APP_SETTINGS: SettingsSchema = {
  sections: [
    {
      id: 'economy',
      title: 'Prices',
      fields: [
        {
          type: 'string',
          key: 'league',
          label: 'League',
          hint: 'Empty uses the current challenge league',
          default: '',
        },
        {
          type: 'select',
          key: 'baseCurrency',
          label: 'Show prices in',
          hint: 'Automatic uses divine orbs, or exalted orbs below one divine',
          default: 'auto',
          options: [
            { value: 'auto', label: 'Automatic' },
            { value: 'divine', label: 'Divine orbs' },
            { value: 'exalted', label: 'Exalted orbs' },
            { value: 'chaos', label: 'Chaos orbs' },
          ],
        },
      ],
    },
    {
      id: 'game',
      title: 'Game',
      fields: [
        {
          type: 'path',
          key: 'clientLogPath',
          label: 'Client.txt',
          hint: 'Empty finds it in the Steam and standalone install folders',
          default: '',
        },
        { type: 'boolean', key: 'includeHideouts', label: 'Count hideouts as zones', default: false },
        {
          type: 'boolean',
          key: 'hotkeysOnlyInGame',
          label: 'Hotkeys work only while the game has focus',
          default: true,
        },
      ],
    },
    {
      id: 'window',
      title: 'Window',
      fields: [
        {
          type: 'boolean',
          key: 'closeToTray',
          label: 'Closing the window keeps the app in the tray',
          default: true,
        },
        { type: 'boolean', key: 'checkUpdates', label: 'Check for updates', default: true },
      ],
    },
    {
      id: 'debug',
      title: 'Debug',
      fields: [
        {
          type: 'boolean',
          key: 'debugMode',
          label: 'Debug mode',
          hint: 'For testing without the game: while no game window is found, the overlay covers the main screen and hotkeys work in every window',
          default: false,
        },
      ],
    },
  ],
};
