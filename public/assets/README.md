# Sounds and pictures

Copy your file into the right folder with the right name, then reload the page. No code needed.

<!-- auto:summary -->
| Folder | Replaced with your files |
|---|---|
| [audio](audio/README.md) | 0/34 |
| [images](images/README.md) | 0/60 |
<!-- /auto:summary -->

## How to replace one

1. Open the README in [audio](audio/README.md) or [images](images/README.md) and find the name you want to replace.
2. Give your file the same name, for example `dice-roll.mp3`.
3. Copy it into the same folder. You can leave the default file there: yours always wins, even with a different extension.
4. Reload the game.

While `pnpm dev` is running, these tables update by themselves. Otherwise run `pnpm assets`.

To go back to the default, delete your file. If you overwrote a default file, delete it and run `pnpm assets:restore`.

On a server the files are part of the build, so commit your files and deploy again.

> Do not edit the text between two `auto` lines. It is rewritten on every update.
