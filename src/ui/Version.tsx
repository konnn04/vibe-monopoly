import React, { useState } from 'react';
import changelog from '../changelog.json';
import { LocalizedText } from '../packages/game-core/types';
import { Sheet, useT } from './shared';

const releases: { version: string; date: string; notes: LocalizedText[] }[] = changelog.releases;

/** The version in the bottom corner. Opens the list of what each version added. */
export function VersionTag({ playing }: { playing: boolean }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={`version ${playing ? 'playing' : ''}`} title={t('whatsNew')} aria-label={`${t('whatsNew')}, v${releases[0].version}`} onClick={() => setOpen(true)}>
        v{releases[0].version}
      </button>
      {open && (
        <Sheet title={t('whatsNew')} onClose={() => setOpen(false)}>
          <div className="releases">
            {releases.slice(0, 20).map((r) => (
              <section key={r.version}>
                <h3>v{r.version} <time dateTime={r.date}>{new Date(`${r.date}T00:00`).toLocaleDateString(t.lang)}</time></h3>
                <ul>{r.notes.map((n, i) => <li key={i}>{t.text(n)}</li>)}</ul>
              </section>
            ))}
          </div>
        </Sheet>
      )}
    </>
  );
}
