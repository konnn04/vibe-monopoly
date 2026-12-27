import { createRoot } from 'react-dom/client';
import '@fontsource/baloo-2/600.css';
import '@fontsource/baloo-2/700.css';
import '@fontsource/baloo-2/800.css';
import '@fontsource/be-vietnam-pro/500.css';
import '@fontsource/be-vietnam-pro/600.css';
import '@fontsource/be-vietnam-pro/700.css';
import '@fontsource/be-vietnam-pro/800.css';
import { loadManifest } from './game/assets';
import { BOOT_LIMIT, preload } from './game/boot';
import { startDiscord } from './game/discord';
import { settings } from './game/settings';
import { translate } from './i18n';
import './index.css';
import { App } from './ui/App';

void startDiscord();

async function open(): Promise<void> {
  const screen = document.getElementById('boot');
  const bar = screen?.querySelector<HTMLElement>('.boot-bar i');
  const note = screen?.querySelector('p');
  const say = (key: 'bootLoading' | 'bootSlow') => { if (note) note.textContent = translate(settings.get().language, key); };
  say('bootLoading');
  await Promise.race([loadManifest(), new Promise((r) => setTimeout(r, BOOT_LIMIT - 2000 - performance.now()))]);
  // The title screen gets ready behind the loading screen.
  createRoot(document.getElementById('root')!).render(<App />);
  await preload((share, slow) => {
    if (bar) bar.style.transform = `translateX(${share * 100 - 100}%)`;
    if (slow) say('bootSlow');
  });
  await new Promise((r) => setTimeout(r, 300));
  screen?.classList.add('gone');
  setTimeout(() => screen?.remove(), 500);
}
void open();
