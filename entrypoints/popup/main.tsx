import { browser } from '#imports';
import { render } from 'preact';
import { Popup } from '../../src/popup/Popup';

render(
  <Popup openTab={(url) => void browser.tabs.create({ url })} now={() => Date.now()} />,
  document.getElementById('app')!,
);
