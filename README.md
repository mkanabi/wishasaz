<div align="center">

<img src="img/icons/icon-192.png" width="96" height="96" alt="">

# وشەساز · Wishasaz

**A daily five-letter word game in Kurdish (Sorani).**

یارییەکی ڕۆژانەی وشەدۆزینەوە بە زمانی شیرینی کوردی

### [▶ Play now at wishasaz.web.app](https://wishasaz.web.app)

<img src="img/readme/preview.webp" alt="Screenshots of Wishasaz: the how-to-play dialog, a game in progress, and the stats screen" width="900">

</div>

## How to play

Guess the hidden five-letter Kurdish word in six tries. After each guess the tiles change colour:

| Colour | Meaning |
| --- | --- |
| 🟩 Green | The letter is in the word, in the right place. |
| 🟨 Yellow | The letter is in the word, in a different place. |
| ⬛ Grey | The letter is not in the word. |

Every guess must be a real word from the dictionary.

### چۆنیەتی یاری کردن

وشە نهێنییەکە لە ٦ هەوڵدا بدۆزەرەوە. دوای هەر هەوڵێک ڕەنگی پیتەکان دەگۆڕێت: سەوز واتە پیتەکە لە شوێنی ڕاستی خۆیدایە، زەرد واتە پیتەکە لە وشەکەدا هەیە بەڵام لە شوێنێکی تردا، خۆڵەمێشی واتە پیتەکە لە وشەکەدا نییە.

## Features

- **Daily word.** Everyone gets the same word each day, with a new one at midnight in your own time zone. Your progress is saved, so you can come back to an unfinished game.
- **Free play.** Play as many rounds as you like at five difficulty levels, from common words up to rare ones.
- **Stats and streaks.** See games played, win rate, your current and best streak, and how many guesses your wins took.
- **Spoiler-free sharing.** Share your result as coloured squares, the way Wordle does, without giving away the word.
- **Smart hints.** After your second guess you can reveal one letter you haven't found yet. You get one hint in the daily game, and more in free play.
- **Use your phone's keyboard.** Switch from the on-screen keyboard to your phone's own Kurdish keyboard.
- **Install as an app.** Add it to your home screen on Android, iPhone or desktop. It works offline after the first visit.
- **Colour-blind mode.** Use orange and blue instead of green and yellow.
- **Looks up meanings.** After a game, open the word's meaning in the [Vejin](https://lex.vejin.net) Kurdish dictionary.

## Run it locally

The game is plain HTML, CSS and JavaScript, with no build step. It loads its word lists over HTTP, so opening `index.html` straight from disk won't work. Serve the folder instead:

```sh
python -m http.server 8000
```

Then open <http://localhost:8000>. The VS Code *Live Server* extension works too.

The offline cache (service worker) only turns on over HTTPS, so it stays out of your way while you develop locally.

## Deploy

The game is live in two places. Both update from this repository.

| Where | Address | How it updates |
| --- | --- | --- |
| Firebase Hosting (main) | <https://wishasaz.web.app> | Run `firebase deploy --only hosting` |
| GitHub Pages (mirror) | <https://mkanabi.github.io/wishasaz/> | Automatically on every push to `main` |

When you change any file the game caches, raise `CACHE_VERSION` in [sw.js](sw.js) so returning players get the new version.

## Word lists

All words live in [dic/](dic/), one per line, in UTF-8:

| File | Contents |
| --- | --- |
| `1.txt` to `5.txt` | Answer words for free-play levels 1 (easiest) to 5 (hardest) |
| `dictionary.txt` | Every word accepted as a guess. Every answer word must also be here. |

The daily word is drawn from levels 1 to 4 in a fixed shuffled order, counting from day #1 on 13 December 2026.

> [!IMPORTANT]
> Only **add** new words to the **end** of `1.txt` to `4.txt`. Editing, sorting or deleting lines changes which word falls on which day, and players would see the daily puzzle change in the middle of the day.

The game treats these letters as the same, so either spelling works: ھ and ه; ي, ى and ی; ك and ک. Tatweel (ـ) is ignored.

## Project structure

```text
index.html       The page and all of its dialogs
style.css        All styles
script/app.js    Game logic: daily word, scoring, hints, stats, sharing, install prompt
sw.js            Service worker for offline play
manifest.json    Install-as-app settings
dic/             Word lists
img/, audio/     Logo, icons and sounds
fonts/           IRAN Bold font (third-party, see License)
firebase.json    Firebase Hosting settings
```

## License

- **Code** (HTML, CSS, JavaScript and configuration): [MIT License](LICENSE).
- **Word lists, logo, images and sounds:** © Mohammed Kanabi, all rights reserved. Please don't reuse them without permission.
- **Font:** *IRAN Bold* is © fontiran.com and is not covered by this repository's license.

Inspired by *Wordle*. Wishasaz has no connection to Wordle or The New York Times.

Made by Mohammed Kanabi.
