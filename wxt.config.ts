import { defineConfig } from 'wxt';
import preact from '@preact/preset-vite';

const icons = {
  16: 'icon/16.png',
  32: 'icon/32.png',
  48: 'icon/48.png',
  128: 'icon/128.png',
};

export default defineConfig({
  manifest: {
    name: '__MSG_extName__',
    description: '__MSG_extDescription__',
    default_locale: 'en',
    permissions: ['storage'],
    icons,
    action: {
      default_icon: icons,
    },
  },
  vite: () => ({
    plugins: [preact()],
  }),
});
