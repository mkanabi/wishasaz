'use strict';

/* ------------------------------------------------------------------ *
 * Constants
 * ------------------------------------------------------------------ */

const WORD_LENGTH = 5;
const MAX_ROWS = 6;
const HINT_FROM_ROW = 2; // hints unlock after two guesses
const FLIP_DELAY = 500;

// On-screen keyboard, in display order. 'هـ' is shown for the letter 'ه'.
const KEYS = [
	'پ', 'ۆ', 'ئ', 'ێ', 'ی', 'ت', 'ر', 'ڕ', 'ە', 'و', 'ق',
	'ل', 'ڵ', 'ک', 'ژ', 'هـ', 'گ', 'غ', 'ف', 'د', 'س', 'ش',
	'ا', 'م', 'ن', 'ب', 'ڤ', 'چ', 'ج', 'خ', 'ز', 'ح', 'ع',
];

const keyToLetter = (key) => (key === 'هـ' ? 'ه' : key);
const letterToLabel = (letter) => (letter === 'ه' ? 'هـ' : letter);

const VALID_LETTERS = new Set(KEYS.map(keyToLetter));

// Look-alike characters typed by Arabic/Persian keyboard layouts.
const CHAR_NORMALIZATION = {
	'ھ': 'ه', // U+06BE heh doachashmee
	'ي': 'ی', // Arabic yeh
	'ى': 'ی', // alef maksura
	'ك': 'ک', // Arabic kaf
};

const normalizeChar = (ch) => CHAR_NORMALIZATION[ch] || ch;
const normalizeWord = (word) => [...word.trim().replace(/ـ/g, '')].map(normalizeChar).join('');

const MESSAGES = {
	notInDictionary: 'ئەم وشەیە لە فەرهەنگدا نییە',
	tryAnother: 'وشەیەکی تر هەڵبژێرە',
	win: 'نایابە',
	loadError: 'نەتوانرا وشەکان باربکرێن، تکایە پەڕەکە نوێ بکەرەوە',
	noTipYet: 'لەدوای دوو هەوڵدان دەتوانیت یارمەتی وەربگریت.',
	hintRuleDaily: 'لە وشەی ڕۆژانەدا تەنها یەک جار دەتوانیت یارمەتی وەربگریت.',
	hintRuleFree: 'لە یاری ئازاددا هەر چەند جارێک بتەوێت دەتوانیت یارمەتی وەربگریت.',
	hintHow: 'هەر یارمەتییەک یەک پیتی وشەکە کە هێشتا نەتدۆزیوەتەوە لە شوێنی خۆیدا نیشان دەدات.',
	hintDailyUsed: 'یارمەتی ئەمڕۆت بەکارهێناوە.',
	hintNoMore: 'زۆر نزیکیت! یارمەتی زیاتر نییە.',
};

const MILESTONES = {
	2: 'سێیەم یاری! بەهیوای بەختێکی باش',
	8: 'هەشتەم یاری! زۆر سوپاس!',
	50: 'پیرۆزە! زیاتر لە پەنجا یاریت تەواو کرد!',
	100: 'پیرۆزە!زیاتر لە سەد یاریت تەواو کرد!',
	500: 'پیرۆزە!زیاتر لە پێنچ سەد یاریت تەواو کرد!',
};

const ORDINALS = ['یەکەم', 'دووەم', 'سێیەم', 'چوارەم', 'پێنجەم', 'شەشەم'];

const TEXT = {
	daily: 'وشەی ڕۆژانە',
	freePlay: 'یاری ئازاد',
	level: 'ئاستی',
	copied: 'ئەنجامەکە کۆپی کرا',
	imageCopied: 'وێنەکە کۆپی کرا',
	imageSaved: 'وێنەکە پاشەکەوت کرا',
	dailyTitle: 'وشەی ڕۆژانە',
};

const INSTALL_REMIND_MS = 14 * 864e5; // ask again 14 days after "later"
const DEVICE_SENTINEL = '_'; // kept in the hidden input so Backspace always registers

// Daily puzzle: #1 is 13 Dec 2026 (player's local date). The daily word comes
// from levels 1-4 in a fixed shuffled order. NOTE: editing those lists changes
// the order, so only append new words to the END of dic/1-4.txt.
const DAILY_EPOCH = Date.UTC(2026, 11, 13);
const DAILY_LEVELS = ['1', '2', '3', '4'];
const DAILY_SEED = 20261213;

const KURDISH_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const toKurdishDigits = (value) => String(value).replace(/\d/g, (d) => KURDISH_DIGITS[d]);

/* ------------------------------------------------------------------ *
 * DOM references
 * ------------------------------------------------------------------ */

const $ = (selector) => document.querySelector(selector);

const body = document.body;
const game = $('.game');
const board = $('#board');
const keyboard = $('#key');
const messageDisplay = $('.message');
const control = $('.control');
const popup = $('.popup');
const about = $('.about');
const level = $('.level');
const tip = $('#tip');
const tipText = $('#tip-text');
const dropdown = $('.dropdown');
const menuToggle = $('#menu-toggle');
const musicToggle = $('#toggleMusic');
const sfxToggle = $('#toggleSfx');
const deviceInput = $('#device-input');
const kbButton = $('#kb-btn');
const backdrop = $('#backdrop');
const installDialog = $('.install');
const colorblindToggle = $('#toggleColorblind');
const statsModal = $('.stats');
const modeLabel = $('#mode-label');
const backgroundMusic = $('#background-music');
const ratingInputs = document.querySelectorAll('input[name="star-radio"]');

/* ------------------------------------------------------------------ *
 * Persistent storage (localStorage, migrating old cookies)
 * ------------------------------------------------------------------ */

function readCookie(name) {
	const match = document.cookie.split('; ').find((c) => c.startsWith(name + '='));
	return match ? decodeURIComponent(match.slice(name.length + 1)) : null;
}

function writeCookie(name, value, days = 365) {
	const expires = new Date(Date.now() + days * 864e5).toUTCString();
	document.cookie = `${name}=${encodeURIComponent(value)}; expires=${expires}; path=/; SameSite=Lax`;
}

function deleteCookie(name) {
	document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`;
}

const store = {
	get(key) {
		try {
			const value = localStorage.getItem(key);
			if (value !== null) return value;
			const legacy = readCookie(key);
			if (legacy !== null) {
				localStorage.setItem(key, legacy);
				deleteCookie(key);
			}
			return legacy;
		} catch {
			return readCookie(key); // storage blocked: fall back to cookies
		}
	},
	set(key, value) {
		try {
			localStorage.setItem(key, String(value));
		} catch {
			writeCookie(key, String(value));
		}
	},
};

const getGameCounter = () => parseInt(store.get('gameCounter'), 10) || 0;
const incrementGameCounter = () => store.set('gameCounter', getGameCounter() + 1);

/* ------------------------------------------------------------------ *
 * Audio and haptics
 * ------------------------------------------------------------------ */

function playSound(id, volume) {
	const audio = document.getElementById(id);
	if (!audio) return;
	if (volume !== undefined) audio.volume = volume;
	audio.currentTime = 0;
	const playing = audio.play();
	if (playing) playing.catch(() => { /* autoplay blocked or muted: ignore */ });
}

const sounds = {
	success: () => playSound('success-audio'),
	lose: () => playSound('lose-audio'),
	flip: () => playSound('flip-audio', 0.1),
	green: () => playSound('green-audio', 0.05),
	again: () => playSound('again-audio', 0.2),
	click: () => playSound('click-audio', 0.08),
	button: () => playSound('button-audio', 0.08),
	tip: () => playSound('tip-audio', 0.1),
	noTip: () => playSound('notip-audio', 0.1),
};

function playBackgroundMusic() {
	if (!musicToggle.checked) return;
	backgroundMusic.muted = false;
	backgroundMusic.volume = 0.15;
	const playing = backgroundMusic.play();
	if (playing) playing.catch(() => {});
}

function applySfxSettings() {
	document.querySelectorAll('audio').forEach((audio) => {
		if (audio !== backgroundMusic) audio.muted = !sfxToggle.checked;
	});
}

function haptic() {
	if (navigator.vibrate) {
		navigator.vibrate(50);
	} else if (window.TapticEngine) {
		window.TapticEngine.impact();
	}
}

/* ------------------------------------------------------------------ *
 * Word lists
 * ------------------------------------------------------------------ */

const listCache = new Map();

function loadList(name) {
	if (!listCache.has(name)) {
		const request = fetch(`dic/${name}.txt`)
			.then((response) => {
				if (!response.ok) throw new Error(`Failed to load dic/${name}.txt (${response.status})`);
				return response.text();
			})
			.then((text) => text.split(/\r?\n/).map(normalizeWord).filter((w) => w.length === WORD_LENGTH));
		request.catch(() => listCache.delete(name)); // allow a retry later
		listCache.set(name, request);
	}
	return listCache.get(name);
}

let dictionaryPromise = null;

function getDictionary() {
	if (!dictionaryPromise) {
		dictionaryPromise = loadList('dictionary').then((words) => new Set(words));
		dictionaryPromise.catch(() => { dictionaryPromise = null; });
	}
	return dictionaryPromise;
}

function getSelectedLevel() {
	const checked = document.querySelector('input[name="star-radio"]:checked');
	return checked ? checked.value : '1';
}

let secretWord = null;
let wordPromise = null;
let wordRequestId = 0;

function pickNewWord() {
	const requestId = ++wordRequestId;
	secretWord = null;
	wordPromise = loadList(getSelectedLevel()).then((words) => {
		if (words.length === 0) throw new Error('Word list is empty');
		const word = words[Math.floor(Math.random() * words.length)];
		if (requestId === wordRequestId) secretWord = word;
		return word;
	});
	wordPromise.catch((error) => console.error('Error fetching random word:', error));
	return wordPromise;
}

/* ------------------------------------------------------------------ *
 * Daily puzzle
 * ------------------------------------------------------------------ */

function todayIndex(now = new Date()) {
	const localDate = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
	return Math.max(0, Math.round((localDate - DAILY_EPOCH) / 864e5));
}

function seededRandom(seed) {
	// mulberry32
	return () => {
		seed = (seed + 0x6D2B79F5) | 0;
		let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

let dailyListPromise = null;

function getDailyList() {
	if (!dailyListPromise) {
		dailyListPromise = Promise.all(DAILY_LEVELS.map(loadList)).then((lists) => {
			const words = [...new Set(lists.flat())];
			const random = seededRandom(DAILY_SEED);
			for (let i = words.length - 1; i > 0; i--) {
				const j = Math.floor(random() * (i + 1));
				[words[i], words[j]] = [words[j], words[i]];
			}
			return words;
		});
		dailyListPromise.catch(() => { dailyListPromise = null; });
	}
	return dailyListPromise;
}

const getDailyWord = (day) => getDailyList().then((words) => words[day % words.length]);

function loadDailyProgress(day) {
	try {
		const saved = JSON.parse(store.get('daily'));
		if (saved && saved.day === day && Array.isArray(saved.guesses)) return saved;
	} catch { /* corrupt or missing */ }
	return { day, guesses: [], finished: false, won: false, hintUsed: false, hints: [] };
}

function saveDailyProgress() {
	if (state.mode !== 'daily') return;
	store.set('daily', JSON.stringify({
		day: state.day,
		guesses: state.submitted,
		finished: state.isGameOver,
		won: state.isGameWon,
		hintUsed: state.hintUsed,
		hints: state.hints,
	}));
}

/* ------------------------------------------------------------------ *
 * Statistics
 * ------------------------------------------------------------------ */

const defaultStats = () => ({
	played: 0,
	wins: 0,
	dist: Array(MAX_ROWS).fill(0),
	streak: 0,
	maxStreak: 0,
	lastDailyWin: null,
});

function loadStats() {
	try {
		const saved = JSON.parse(store.get('stats'));
		if (saved && Array.isArray(saved.dist) && saved.dist.length === MAX_ROWS) {
			return { ...defaultStats(), ...saved };
		}
	} catch { /* corrupt or missing */ }
	return defaultStats();
}

let lastResult = null; // { won, row } of the most recent finished game

function recordGame(won, row, daily, day) {
	const stats = loadStats();
	stats.played++;
	if (won) {
		stats.wins++;
		stats.dist[row]++;
	}
	if (daily) {
		if (won) {
			stats.streak = stats.lastDailyWin === day - 1 ? stats.streak + 1 : 1;
			stats.lastDailyWin = day;
			stats.maxStreak = Math.max(stats.maxStreak, stats.streak);
		} else {
			stats.streak = 0;
		}
	}
	store.set('stats', JSON.stringify(stats));
	lastResult = { won, row };
}

/* ------------------------------------------------------------------ *
 * Game state
 * ------------------------------------------------------------------ */

const state = {
	gameId: 0,
	mode: 'free', // 'daily' | 'free'
	day: 0,
	submitted: [], // words guessed so far this game
	hintUsed: false,
	hints: [], // positions revealed by hints
	row: 0,
	tile: 0,
	guesses: [],
	isGameOver: false,
	isGameWon: false,
	isChecking: false,
};

let inputEnabled = false;
const pendingTimers = new Set();

function later(fn, ms) {
	const id = setTimeout(() => {
		pendingTimers.delete(id);
		fn();
	}, ms);
	pendingTimers.add(id);
	return id;
}

function clearPendingTimers() {
	pendingTimers.forEach(clearTimeout);
	pendingTimers.clear();
}

const getTile = (row, index) => document.getElementById(`guessRow-${row}-tile-${index}`);

function buildBoard() {
	for (let row = 0; row < MAX_ROWS; row++) {
		const rowElement = document.createElement('div');
		rowElement.id = 'guessRow' + row;
		for (let index = 0; index < WORD_LENGTH; index++) {
			const tile = document.createElement('div');
			tile.id = `guessRow-${row}-tile-${index}`;
			tile.classList.add('tile');
			rowElement.append(tile);
		}
		board.append(rowElement);
	}
}

function buildKeyboard() {
	KEYS.forEach((key) => {
		const button = document.createElement('button');
		button.type = 'button';
		button.textContent = key;
		button.dataset.letter = keyToLetter(key);
		button.addEventListener('click', () => {
			sounds.button();
			haptic();
			if (inputEnabled) addLetter(keyToLetter(key));
		});
		keyboard.append(button);
	});
}

function resetBoardState() {
	state.gameId++;
	state.row = 0;
	state.tile = 0;
	state.guesses = Array.from({ length: MAX_ROWS }, () => Array(WORD_LENGTH).fill(''));
	state.submitted = [];
	state.hintUsed = false;
	state.hints = [];
	state.isGameOver = false;
	state.isGameWon = false;
	state.isChecking = false;
}

/* ------------------------------------------------------------------ *
 * Input
 * ------------------------------------------------------------------ */

function addLetter(letter) {
	if (state.isGameOver || state.isChecking) return;
	letter = normalizeChar(letter);
	if (!VALID_LETTERS.has(letter)) return;
	if (state.tile >= WORD_LENGTH || state.row >= MAX_ROWS) return;

	const tile = getTile(state.row, state.tile);
	tile.textContent = letterToLabel(letter);
	tile.setAttribute('data', letter);
	state.guesses[state.row][state.tile] = letter;
	state.tile++;
}

function deleteLetter() {
	haptic();
	sounds.button();
	if (state.isGameOver || state.isChecking || state.tile === 0) return;

	state.tile--;
	const tile = getTile(state.row, state.tile);
	tile.textContent = '';
	tile.setAttribute('data', '');
	state.guesses[state.row][state.tile] = '';
}

function handleKeyDown(event) {
	if (event.ctrlKey || event.metaKey || event.altKey) return;
	if (event.key === 'Escape' && openModals.size > 0) {
		closeTopModal();
		return;
	}
	// Letters typed into the hidden phone-keyboard input arrive via its input event.
	const fromDeviceInput = event.target === deviceInput;

	if (event.key === 'Enter') {
		if (!inputEnabled) return; // let Enter activate buttons in open dialogs
		// Stops a focused button from also being "clicked" by Enter.
		event.preventDefault();
		if (event.repeat) return;
		checkRow();
	} else if (event.key === 'Backspace') {
		if (!inputEnabled) return;
		event.preventDefault();
		deleteLetter();
	} else if (inputEnabled && event.key.length === 1 && !fromDeviceInput) {
		addLetter(event.key);
	}
}

/* ------------------------------------------------------------------ *
 * Scoring and reveal
 * ------------------------------------------------------------------ */

// Wordle-style scoring that handles repeated letters correctly.
function scoreGuess(guess, word) {
	const guessLetters = [...guess];
	const wordLetters = [...word];
	const colors = Array(WORD_LENGTH).fill('grey');
	const remaining = {};

	wordLetters.forEach((letter, i) => {
		if (guessLetters[i] === letter) {
			colors[i] = 'green';
		} else {
			remaining[letter] = (remaining[letter] || 0) + 1;
		}
	});

	guessLetters.forEach((letter, i) => {
		if (colors[i] !== 'green' && remaining[letter] > 0) {
			colors[i] = 'yellow';
			remaining[letter]--;
		}
	});

	return colors;
}

const COLOR_RANK = { grey: 1, yellow: 2, green: 3 };

function colorKey(letter, color) {
	const button = keyboard.querySelector(`[data-letter="${letter}"]`);
	if (!button) return;
	const current = button.dataset.state;
	if (current && COLOR_RANK[current] >= COLOR_RANK[color]) return; // never downgrade
	button.classList.remove('grey', 'yellow', 'green');
	button.classList.add(color);
	button.dataset.state = color;
}

function revealRow(row, colors, isWinningRow) {
	colors.forEach((color, index) => {
		later(() => {
			const tile = getTile(row, index);
			sounds.flip();
			tile.classList.add('flip', color);
			colorKey(tile.getAttribute('data'), color);
			if (color === 'green' && !isWinningRow) sounds.green();
		}, FLIP_DELAY * index);
	});
}

/* ------------------------------------------------------------------ *
 * Turn handling
 * ------------------------------------------------------------------ */

async function checkRow() {
	sounds.button();
	haptic();
	if (state.isGameOver || state.isChecking || state.tile < WORD_LENGTH) return;

	state.isChecking = true;
	const gameId = state.gameId;
	try {
		const [word, dictionary] = await Promise.all([wordPromise, getDictionary()]);
		if (gameId !== state.gameId) return; // a new game started meanwhile

		const guess = state.guesses[state.row].join('');
		if (!dictionary.has(guess)) {
			showMessage(MESSAGES.notInDictionary);
			shakeRow(state.row);
			return;
		}

		const isWin = guess === word;
		state.submitted.push(guess);
		revealRow(state.row, scoreGuess(guess, word), isWin);

		if (isWin) {
			finishGame(true, word);
		} else if (state.row < MAX_ROWS - 1) {
			state.row++;
			state.tile = 0;
			showMessage(MESSAGES.tryAnother);
		} else {
			finishGame(false, word);
		}
		saveDailyProgress();
	} catch (error) {
		console.error(error);
		showMessage(MESSAGES.loadError);
	} finally {
		if (gameId === state.gameId) state.isChecking = false;
	}
}

function finishGame(won, word) {
	incrementGameCounter();
	recordGame(won, state.row, state.mode === 'daily', state.day);
	state.isGameOver = true;
	state.isGameWon = won;
	inputEnabled = false;
	blurDeviceInput();
	game.classList.add('disabled-div');
	control.style.pointerEvents = 'auto';
	backgroundMusic.pause();

	const isDaily = state.mode === 'daily';
	const resultDiv = createResultDiv(won, word, state.row);
	body.appendChild(resultDiv);
	let dismissed = false;
	const dismiss = () => {
		if (dismissed) return;
		dismissed = true;
		resultDiv.remove();
		if (isDaily) showStats();
	};
	if (isDaily) later(updateModeLabel, 100);
	resultDiv.addEventListener('click', dismiss);
	later(dismiss, 7000);

	if (won) {
		showMessage(MESSAGES.win);
		later(sounds.success, 200);
	} else {
		sounds.lose();
		later(sounds.lose, 1000);
	}

	later(showEndButtons, 2500);
}

function createResultDiv(won, word, row) {
	const div = document.createElement('div');
	div.classList.add('winner');
	if (!won) div.classList.add('lost');

	const header = document.createElement('h3');
	const bold = (text) => {
		const span = document.createElement('span');
		span.classList.add('bold');
		span.textContent = text;
		return span;
	};

	if (won) {
		header.append(
			'پیرۆزە! توانیت بە ', bold(ORDINALS[row] || String(row + 1)),
			' هەڵهێنان براوە بیت! وشەکە بریتیی بوو لە ', bold(word),
		);
	} else {
		header.append('یارییەکە کۆتایی هات وشەکە بریتی بوو لە ', bold(word));
	}

	div.appendChild(header);
	return div;
}

function showEndButtons() {
	control.replaceChildren();

	const again = document.createElement('button');
	again.type = 'button';
	again.className = 'playagain';
	again.textContent = state.mode === 'daily' ? TEXT.freePlay : 'دووبارە یاری بکە';
	again.addEventListener('click', () => newGame());

	const meaning = document.createElement('button');
	meaning.type = 'button';
	meaning.className = 'seemeaning';
	meaning.textContent = 'مانای وشەکە ببینە';
	meaning.addEventListener('click', seeMeaning);

	control.append(again, meaning);
	control.style.pointerEvents = 'auto';
	game.classList.add('is-over'); // end buttons replace the input controls
}

function seeMeaning() {
	sounds.button();
	if (!secretWord) return;
	const url = 'https://lex.vejin.net/ck/search?t=' + encodeURIComponent(secretWord);
	window.open(url, '_blank', 'noopener');
}

/* ------------------------------------------------------------------ *
 * New game
 * ------------------------------------------------------------------ */

function animateLogo() {
	const title = document.getElementById('title');
	title.classList.remove('logo-animation');
	void title.offsetWidth; // restart the animation
	title.classList.add('logo-animation');
}

function clearBoard() {
	for (let row = 0; row < MAX_ROWS; row++) {
		for (let index = 0; index < WORD_LENGTH; index++) {
			const tile = getTile(row, index);
			tile.textContent = '';
			tile.setAttribute('data', '');
			tile.classList.remove('flip', 'green', 'yellow', 'grey');
		}
	}
	keyboard.querySelectorAll('button').forEach((button) => {
		button.classList.remove('green', 'yellow', 'grey');
		delete button.dataset.state;
	});
	document.querySelectorAll('.winner').forEach((el) => el.remove());
	control.replaceChildren();
	game.classList.remove('is-over');
}

function updateModeLabel() {
	const isDaily = state.mode === 'daily';
	const today = todayIndex();
	const dailyDone = loadDailyProgress(today).finished;
	$('#tab-daily-meta').textContent = `#${toKurdishDigits(today + 1)}${dailyDone ? ' ✓' : ''}`;
	$('#tab-free-meta').textContent = `${TEXT.level} ${toKurdishDigits(getSelectedLevel())}`;
	$('#tab-daily').classList.toggle('active', isDaily);
	$('#tab-free').classList.toggle('active', !isDaily);
	$('#tab-daily').setAttribute('aria-selected', String(isDaily));
	$('#tab-free').setAttribute('aria-selected', String(!isDaily));
}

function selectDailyTab() {
	sounds.button();
	if (state.mode !== 'daily' || state.day !== todayIndex()) startDaily();
}

function selectFreeTab() {
	sounds.button();
	if (state.mode === 'free') {
		showLevel(); // already in free play: pick a different level
	} else {
		newGame({ fromLevelChange: true });
	}
}

// Paint an already-submitted guess without animation or sound (restoring a game).
function paintRow(row, guess, word) {
	const colors = scoreGuess(guess, word);
	[...guess].forEach((letter, index) => {
		const tile = getTile(row, index);
		tile.textContent = letterToLabel(letter);
		tile.setAttribute('data', letter);
		tile.classList.add(colors[index]);
		colorKey(letter, colors[index]);
		state.guesses[row][index] = letter;
	});
}

async function startDaily({ showFinished = true } = {}) {
	closeDropdown();
	clearPendingTimers();
	resetBoardState();
	clearBoard();
	state.mode = 'daily';
	state.day = todayIndex();
	updateModeLabel();
	game.classList.remove('disabled-div');

	wordRequestId++; // cancel any pending free-play word
	secretWord = null;
	wordPromise = getDailyWord(state.day);
	const gameId = state.gameId;
	state.isChecking = true; // block typing until progress is restored
	try {
		const word = await wordPromise;
		if (gameId !== state.gameId) return;
		secretWord = word;

		const progress = loadDailyProgress(state.day);
		state.hintUsed = Boolean(progress.hintUsed);
		state.hints = Array.isArray(progress.hints) ? progress.hints : [];
		progress.guesses.slice(0, MAX_ROWS).forEach((guess, row) => {
			paintRow(row, guess, word);
			state.submitted.push(guess);
		});

		if (progress.finished) {
			state.isGameOver = true;
			state.isGameWon = Boolean(progress.won);
			state.row = Math.max(0, state.submitted.length - 1);
			lastResult = { won: state.isGameWon, row: state.row };
			game.classList.add('disabled-div');
			showEndButtons();
			if (showFinished) showStats();
		} else {
			state.row = state.submitted.length;
		}
	} catch (error) {
		console.error(error);
		showMessage(MESSAGES.loadError);
	} finally {
		if (gameId === state.gameId) state.isChecking = false;
	}
}

function newGame({ fromLevelChange = false, silent = false } = {}) {
	clearPendingTimers();
	resetBoardState();
	clearBoard();
	state.mode = 'free';
	updateModeLabel();
	pickNewWord();

	game.classList.remove('disabled-div');
	if (silent) return;

	animateLogo();
	sounds.button();
	sounds.again();
	later(playBackgroundMusic, 1000);

	body.classList.remove('disabled-div');
	inputEnabled = true;
	focusDeviceInput();

	if (fromLevelChange) return;

	const played = getGameCounter();
	if (played === 1 || (played > 0 && played % 10 === 0)) {
		showLevel();
	}
	if (MILESTONES[played]) {
		showMessage(MILESTONES[played]);
	}
}

/* ------------------------------------------------------------------ *
 * Messages
 * ------------------------------------------------------------------ */

let messageTimer = null;

function showMessage(text, duration = 2000) {
	clearTimeout(messageTimer);
	const p = document.createElement('p');
	p.textContent = text;
	messageDisplay.replaceChildren(p);
	messageTimer = setTimeout(() => messageDisplay.replaceChildren(), duration);
}

function shakeRow(row) {
	const rowElement = document.getElementById('guessRow' + row);
	rowElement.classList.remove('vibrate');
	void rowElement.offsetWidth; // restart the animation
	rowElement.classList.add('vibrate');
	setTimeout(() => rowElement.classList.remove('vibrate'), 400);
}

/* ------------------------------------------------------------------ *
 * Dialogs
 * ------------------------------------------------------------------ */

const openModals = new Set();
let pendingInstallPrompt = false;

function lockGame() {
	inputEnabled = false;
	body.classList.add('disabled-div');
	blurDeviceInput();
}

function unlockGame() {
	inputEnabled = true;
	body.classList.remove('disabled-div');
}

function openModal(el) {
	haptic();
	closeDropdown();
	lockGame();
	openModals.add(el);
	backdrop.classList.add('show');
	el.style.display = 'block';
	el.classList.remove('out');
	el.classList.add('in');
	// Move focus into the dialog (keyboard / screen-reader friendly).
	el.setAttribute('tabindex', '-1');
	el.focus({ preventScroll: true });
}

function closeModal(el) {
	if (!openModals.has(el)) return;
	haptic();
	openModals.delete(el);
	el.classList.remove('in');
	el.classList.add('out');
	setTimeout(() => {
		if (!el.classList.contains('in')) {
			el.style.display = 'none';
			el.classList.remove('out');
		}
	}, 300);
	if (openModals.size === 0) {
		backdrop.classList.remove('show');
		unlockGame();
		focusDeviceInput();
		if (pendingInstallPrompt) setTimeout(maybePromptInstall, 700);
	}
}

function closeTopModal() {
	const top = [...openModals].pop();
	if (!top) return;
	if (top === popup) hidePopup();
	else if (top === statsModal) hideStats();
	else if (top === installDialog) dismissInstall();
	else closeModal(top);
}

const showAbout = () => openModal(about);
const hideAbout = () => closeModal(about);
const showLevel = () => openModal(level);
const hideLevel = () => closeModal(level);
const showPopup = () => openModal(popup);

function hidePopup() {
	store.set('firstTimePlayer', 'true');
	animateLogo();
	sounds.again();
	setTimeout(playBackgroundMusic, 1000);
	closeModal(popup);
}

/* Hints
 * - Unlock after HINT_FROM_ROW guesses.
 * - Each hint reveals ONE letter at its position, picked at random from the
 *   positions the player has not solved (green) yet, preferring letters they
 *   have not found at all over letters they already know (yellow).
 * - At least MIN_HIDDEN unsolved positions always stay hidden, so a hint
 *   never gives the word away.
 * - Daily word: one hint. Free play: as many as the rule above allows.
 */
const MIN_HIDDEN = 2;

function knownGreenPositions(word) {
	const greens = new Set();
	state.submitted.forEach((guess) => {
		[...guess].forEach((letter, i) => { if (letter === word[i]) greens.add(i); });
	});
	return greens;
}

function hintCandidates(word) {
	const letters = [...word];
	const greens = knownGreenPositions(word);
	const unsolved = letters.map((_, i) => i).filter((i) => !greens.has(i) && !state.hints.includes(i));
	if (unsolved.length <= MIN_HIDDEN) return [];

	const guessedLetters = new Set(state.submitted.join(''));
	const unknown = unsolved.filter((i) => !guessedLetters.has(letters[i]));
	return unknown.length > 0 ? unknown : unsolved;
}

const canTakeHint = () => !state.isGameOver && !(state.mode === 'daily' && state.hintUsed);

function renderTip() {
	const word = secretWord;
	const unlocked = state.row >= HINT_FROM_ROW && word;
	$('#tip-rule').textContent = state.mode === 'daily' ? MESSAGES.hintRuleDaily : MESSAGES.hintRuleFree;

	let note = '';
	let showReveal = false;
	if (!unlocked) {
		note = MESSAGES.noTipYet;
	} else if (state.mode === 'daily' && state.hintUsed) {
		note = MESSAGES.hintDailyUsed;
	} else if (!state.isGameOver && hintCandidates(word).length === 0) {
		note = MESSAGES.hintNoMore;
	} else if (canTakeHint()) {
		showReveal = true;
		if (state.hints.length === 0) note = MESSAGES.hintHow;
	}

	const parts = [];
	if (unlocked && state.hints.length > 0) {
		const greens = knownGreenPositions(word);
		const tiles = [...word].map((letter, index) => {
			const tile = document.createElement('div');
			tile.className = 'hint-tile';
			if (state.hints.includes(index)) {
				tile.textContent = letterToLabel(letter);
				tile.classList.add('shown');
			} else if (greens.has(index)) {
				tile.textContent = letterToLabel(letter);
				tile.classList.add('known');
			}
			return tile;
		});
		const row = document.createElement('div');
		row.className = 'hint-tiles';
		row.append(...tiles);
		parts.push(row);
	}
	if (note) {
		const p = document.createElement('p');
		p.className = 'tip-note';
		p.textContent = note;
		parts.push(p);
	}
	tipText.replaceChildren(...parts);
	$('#tip-reveal').closest('.modal-actions').hidden = !showReveal;
}

function revealHint() {
	const word = secretWord;
	if (!word || !canTakeHint()) return;
	const candidates = hintCandidates(word);
	if (candidates.length === 0) return;

	const position = candidates[Math.floor(Math.random() * candidates.length)];
	state.hints.push(position);
	state.hintUsed = true;
	saveDailyProgress();
	sounds.tip();
	haptic();
	renderTip();
	const tile = tipText.querySelectorAll('.hint-tile')[position];
	if (tile) tile.classList.add('flip');
}

function showTip() {
	if (state.row >= HINT_FROM_ROW && secretWord) sounds.click();
	else sounds.noTip();
	renderTip();
	openModal(tip);
}

const hideTip = () => closeModal(tip);

/* ------------------------------------------------------------------ *
 * Phone keyboard: a transparent input over the board opens the
 * device's own keyboard (including Kurdish layouts).
 * ------------------------------------------------------------------ */

let deviceKeyboard = false;

function resetDeviceInput() {
	deviceInput.value = DEVICE_SENTINEL;
	try {
		deviceInput.setSelectionRange(DEVICE_SENTINEL.length, DEVICE_SENTINEL.length);
	} catch { /* not focusable yet */ }
}

function focusDeviceInput() {
	if (!deviceKeyboard || state.isGameOver || openModals.size > 0) return;
	resetDeviceInput();
	deviceInput.focus({ preventScroll: true });
}

function blurDeviceInput() {
	if (document.activeElement === deviceInput) deviceInput.blur();
}

function setDeviceKeyboard(on, { focus = true } = {}) {
	deviceKeyboard = on;
	store.set('deviceKeyboard', on);
	body.classList.toggle('device-kb', on);
	kbButton.setAttribute('aria-pressed', String(on));
	if (on) {
		resetDeviceInput();
		if (focus) focusDeviceInput();
	} else {
		blurDeviceInput();
	}
}

function processDeviceInput() {
	const value = deviceInput.value;
	if (inputEnabled) {
		if (value.startsWith(DEVICE_SENTINEL)) {
			[...value.slice(DEVICE_SENTINEL.length)].forEach(addLetter);
		} else {
			deleteLetter(); // the sentinel was deleted: Backspace
			[...value].forEach(addLetter);
		}
	}
	resetDeviceInput();
}

/* ------------------------------------------------------------------ *
 * Install as an app (PWA)
 * ------------------------------------------------------------------ */

let deferredInstall = null;

const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches
	|| window.matchMedia('(display-mode: fullscreen)').matches
	|| navigator.standalone === true;
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent)
	|| (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const canInstall = () => !isStandalone() && (deferredInstall !== null || isIOS());

function installState() {
	try {
		return JSON.parse(store.get('installPrompt')) || {};
	} catch {
		return {};
	}
}

function shouldAutoPromptInstall() {
	const saved = installState();
	if (saved.installed) return false;
	return !saved.dismissedAt || Date.now() - saved.dismissedAt > INSTALL_REMIND_MS;
}

function updateInstallMenu() {
	$('#menu-install').hidden = !canInstall();
}

function maybePromptInstall() {
	if (!canInstall() || !shouldAutoPromptInstall()) return;
	if (openModals.size > 0) {
		pendingInstallPrompt = true; // ask once the current dialog closes
		return;
	}
	pendingInstallPrompt = false;
	showInstallPrompt();
}

function showInstallPrompt(mode = deferredInstall ? 'native' : 'ios') {
	installDialog.dataset.mode = mode;
	openModal(installDialog);
}

function dismissInstall() {
	store.set('installPrompt', JSON.stringify({ dismissedAt: Date.now() }));
	closeModal(installDialog);
}

async function acceptInstall() {
	const promptEvent = deferredInstall;
	closeModal(installDialog);
	if (!promptEvent) return;
	deferredInstall = null;
	promptEvent.prompt();
	try {
		const { outcome } = await promptEvent.userChoice;
		store.set('installPrompt', JSON.stringify(outcome === 'accepted' ? { installed: true } : { dismissedAt: Date.now() }));
	} catch { /* ignore */ }
	updateInstallMenu();
}

/* ------------------------------------------------------------------ *
 * Stats dialog and sharing
 * ------------------------------------------------------------------ */

let countdownTimer = null;

function updateCountdown() {
	const now = new Date();
	const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
	const total = Math.max(0, Math.floor((midnight - now) / 1000));
	const pad = (n) => String(n).padStart(2, '0');
	const text = `${pad(Math.floor(total / 3600))}:${pad(Math.floor(total / 60) % 60)}:${pad(total % 60)}`;
	$('#stats-countdown').textContent = toKurdishDigits(text);
}

function renderStats() {
	const stats = loadStats();
	const today = todayIndex();
	const streak = stats.lastDailyWin !== null && stats.lastDailyWin >= today - 1 ? stats.streak : 0;
	const winPercent = stats.played ? Math.round((stats.wins / stats.played) * 100) : 0;

	$('#stat-played').textContent = toKurdishDigits(stats.played);
	$('#stat-win').textContent = toKurdishDigits(winPercent);
	$('#stat-streak').textContent = toKurdishDigits(streak);
	$('#stat-max').textContent = toKurdishDigits(stats.maxStreak);

	const max = Math.max(1, ...stats.dist);
	const rows = stats.dist.map((count, row) => {
		const line = document.createElement('div');
		line.className = 'dist-row';
		const label = document.createElement('div');
		label.className = 'dist-label';
		label.textContent = toKurdishDigits(row + 1);
		const bar = document.createElement('div');
		bar.className = 'dist-bar';
		if (lastResult && lastResult.won && lastResult.row === row) bar.classList.add('current');
		bar.style.width = `${Math.max(8, (count / max) * 100)}%`;
		bar.textContent = toKurdishDigits(count);
		line.append(label, bar);
		return line;
	});
	$('#stats-dist').replaceChildren(...rows);

	const daily = loadDailyProgress(today);
	$('#stats-daily').hidden = !daily.finished;
	if (daily.finished) {
		updateCountdown();
		prepareShareImage(daily); // draw now so sharing works straight from the tap
	}
}

function showStats() {
	closeDropdown();
	renderStats();
	openModal(statsModal);
	clearInterval(countdownTimer);
	countdownTimer = setInterval(updateCountdown, 1000);
}

function hideStats() {
	clearInterval(countdownTimer);
	closeModal(statsModal);
}

async function buildShareText() {
	const progress = loadDailyProgress(todayIndex());
	if (!progress.finished) return null;
	const word = await getDailyWord(progress.day);
	const emoji = colorblindToggle.checked
		? { green: '🟧', yellow: '🟦', grey: '⬛' }
		: { green: '🟩', yellow: '🟨', grey: '⬛' };
	// U+200F (right-to-left mark) keeps each row in the same order as the board.
	const rows = progress.guesses.map((guess) => '\u200F' + scoreGuess(guess, word).map((c) => emoji[c]).join(''));
	const score = progress.won ? toKurdishDigits(progress.guesses.length) : 'X';
	const hint = progress.hintUsed ? ' 💡' : '';
	const url = shareUrl();
	return `وشەساز #${toKurdishDigits(progress.day + 1)} ${score}/${toKurdishDigits(MAX_ROWS)}${hint}\n\n${rows.join('\n')}\n\n${url}`;
}

function copyText(text) {
	if (navigator.clipboard && window.isSecureContext) {
		return navigator.clipboard.writeText(text);
	}
	const area = document.createElement('textarea');
	area.value = text;
	area.setAttribute('readonly', '');
	area.style.position = 'fixed';
	area.style.opacity = '0';
	document.body.append(area);
	area.select();
	const ok = document.execCommand('copy');
	area.remove();
	return ok ? Promise.resolve() : Promise.reject(new Error('copy failed'));
}

/* ------------------------------------------------------------------ *
 * Share image: the result grid as a picture (colours only, no letters)
 * ------------------------------------------------------------------ */

let shareImagePromise = null;

function loadImage(src) {
	return new Promise((resolve, reject) => {
		const image = new Image();
		image.onload = () => resolve(image);
		image.onerror = reject;
		image.src = src;
	});
}

function roundRect(ctx, x, y, w, h, r) {
	ctx.beginPath();
	ctx.moveTo(x + r, y);
	ctx.arcTo(x + w, y, x + w, y + h, r);
	ctx.arcTo(x + w, y + h, x, y + h, r);
	ctx.arcTo(x, y + h, x, y, r);
	ctx.arcTo(x, y, x + w, y, r);
	ctx.closePath();
}

async function renderShareImage(progress) {
	const word = await getDailyWord(progress.day);
	const css = getComputedStyle(body);
	const palette = {
		green: css.getPropertyValue('--green').trim() || '#538d4e',
		yellow: css.getPropertyValue('--yellow').trim() || '#b59f3a',
		grey: css.getPropertyValue('--grey').trim() || '#3a3a3c',
	};
	await document.fonts.load('60px rudawregular2').catch(() => {});
	const font = (size) => `${size}px rudawregular2, Tahoma, sans-serif`;

	const W = 1080;
	const H = 1350;
	const canvas = document.createElement('canvas');
	canvas.width = W;
	canvas.height = H;
	const ctx = canvas.getContext('2d');
	ctx.direction = 'rtl';
	ctx.textAlign = 'center';
	ctx.textBaseline = 'alphabetic';

	ctx.fillStyle = '#00111e'; // same colour as the logo's background
	ctx.fillRect(0, 0, W, H);

	try {
		const logo = await loadImage('img/logo-share.webp');
		const logoWidth = 560;
		const logoHeight = (logoWidth * logo.height) / logo.width;
		ctx.drawImage(logo, (W - logoWidth) / 2, 70, logoWidth, logoHeight);
	} catch { /* draw the rest without the logo */ }

	ctx.fillStyle = '#8fa3b3';
	ctx.font = font(48);
	ctx.fillText(`${TEXT.dailyTitle} #${toKurdishDigits(progress.day + 1)}`, W / 2, 350);

	const score = progress.won ? toKurdishDigits(progress.guesses.length) : 'X';
	ctx.fillStyle = '#ffffff';
	ctx.font = font(104);
	ctx.fillText(`${score}/${toKurdishDigits(MAX_ROWS)}${progress.hintUsed ? ' 💡' : ''}`, W / 2, 480);

	// Grid card (first letter on the right, like the board)
	const rows = progress.guesses.map((guess) => scoreGuess(guess, word));
	const size = 112;
	const gap = 14;
	const pad = 36;
	const gridW = WORD_LENGTH * size + (WORD_LENGTH - 1) * gap;
	const gridH = rows.length * size + (rows.length - 1) * gap;
	const top = 540 + (H - 150 - 540 - gridH - 2 * pad) / 2;
	const cardX = (W - gridW) / 2 - pad;

	ctx.fillStyle = '#0a2135';
	roundRect(ctx, cardX, top, gridW + 2 * pad, gridH + 2 * pad, 36);
	ctx.fill();

	rows.forEach((colors, r) => {
		colors.forEach((color, i) => {
			const x = cardX + pad + gridW - (i + 1) * size - i * gap;
			const y = top + pad + r * (size + gap);
			ctx.fillStyle = palette[color];
			roundRect(ctx, x, y, size, size, 16);
			ctx.fill();
		});
	});

	ctx.fillStyle = '#8fa3b3';
	ctx.font = font(34);
	ctx.direction = 'ltr';
	ctx.fillText(shareUrl().replace(/^https?:\/\//, '').replace(/\/$/, ''), W / 2, H - 70);

	return new Promise((resolve, reject) => {
		canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('toBlob failed'))), 'image/png');
	});
}

function prepareShareImage(progress) {
	shareImagePromise = renderShareImage(progress);
	shareImagePromise.catch((error) => console.error('Share image:', error));
}

function downloadBlob(blob, name) {
	const url = URL.createObjectURL(blob);
	const link = document.createElement('a');
	link.href = url;
	link.download = name;
	document.body.append(link);
	link.click();
	link.remove();
	setTimeout(() => URL.revokeObjectURL(url), 5000);
}

async function shareImage() {
	sounds.button();
	const progress = loadDailyProgress(todayIndex());
	if (!progress.finished) return;
	if (!shareImagePromise) prepareShareImage(progress);

	let blob;
	try {
		blob = await shareImagePromise;
	} catch {
		return;
	}
	const name = `wishasaz-${progress.day + 1}.png`;
	const file = new File([blob], name, { type: 'image/png' });
	const text = await buildShareText().catch(() => null);

	if (navigator.canShare && navigator.canShare({ files: [file] })) {
		try {
			await navigator.share(text ? { files: [file], text } : { files: [file] });
			return;
		} catch (error) {
			if (error.name === 'AbortError') return;
		}
	}
	try {
		await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
		showMessage(TEXT.imageCopied);
		return;
	} catch { /* fall through to download */ }
	downloadBlob(blob, name);
	showMessage(TEXT.imageSaved);
}

const shareUrl = () => location.origin + location.pathname.replace(/index\.html$/, '');

async function shareResult() {
	sounds.button();
	const text = await buildShareText().catch(() => null);
	if (!text) return;

	const isTouch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
	if (navigator.share && isTouch) {
		try {
			await navigator.share({ text });
			return;
		} catch (error) {
			if (error.name === 'AbortError') return; // user closed the share sheet
		}
	}
	try {
		await copyText(text);
		showMessage(TEXT.copied);
	} catch {
		showMessage(text, 8000); // last resort: show it so it can be copied by hand
	}
}

function closeDropdown() {
	dropdown.classList.remove('show');
	menuToggle.setAttribute('aria-expanded', 'false');
}

/* ------------------------------------------------------------------ *
 * Settings
 * ------------------------------------------------------------------ */

function initializeSettings() {
	[musicToggle, sfxToggle, colorblindToggle].forEach((toggle) => {
		const saved = store.get(toggle.id);
		if (saved !== null) toggle.checked = saved === 'true';
	});

	const savedLevel = store.get('chosenRating');
	ratingInputs.forEach((input) => {
		if (input.value === savedLevel) input.checked = true;
	});

	applySfxSettings();
	body.classList.toggle('colorblind', colorblindToggle.checked);
	setDeviceKeyboard(store.get('deviceKeyboard') === 'true', { focus: false });
}

/* ------------------------------------------------------------------ *
 * Event wiring
 * ------------------------------------------------------------------ */

function bindEvents() {
	document.addEventListener('keydown', handleKeyDown);

	$('#enter-btn').addEventListener('click', checkRow);
	$('#delete-btn').addEventListener('click', deleteLetter);
	$('#tip-btn').addEventListener('click', showTip);
	$('#tip-close').addEventListener('click', hideTip);
	$('#tip-reveal').addEventListener('click', revealHint);
	$('#start-btn').addEventListener('click', hidePopup);
	$('#about-close').addEventListener('click', hideAbout);
	$('#level-close').addEventListener('click', hideLevel);

	$('#menu-about').addEventListener('click', () => { closeDropdown(); showAbout(); });
	$('#menu-help').addEventListener('click', () => { closeDropdown(); showPopup(); });
	$('#menu-level').addEventListener('click', () => { closeDropdown(); showLevel(); });
	$('#tab-daily').addEventListener('click', selectDailyTab);
	$('#tab-free').addEventListener('click', selectFreeTab);
	$('#menu-stats').addEventListener('click', showStats);
	$('#stats-btn').addEventListener('click', showStats);
	$('#menu-install').addEventListener('click', () => showInstallPrompt());
	$('#install-accept').addEventListener('click', acceptInstall);
	$('#install-later').addEventListener('click', dismissInstall);
	$('#install-close').addEventListener('click', dismissInstall);
	$('#install-ok').addEventListener('click', dismissInstall);
	backdrop.addEventListener('click', closeTopModal);

	window.addEventListener('beforeinstallprompt', (event) => {
		event.preventDefault();
		deferredInstall = event;
		updateInstallMenu();
		maybePromptInstall();
	});
	window.addEventListener('appinstalled', () => {
		deferredInstall = null;
		store.set('installPrompt', JSON.stringify({ installed: true }));
		updateInstallMenu();
		closeModal(installDialog);
	});

	kbButton.addEventListener('click', () => {
		sounds.click();
		setDeviceKeyboard(!deviceKeyboard);
	});
	deviceInput.addEventListener('input', (event) => {
		if (!event.isComposing) processDeviceInput();
	});
	deviceInput.addEventListener('compositionend', processDeviceInput);
	deviceInput.addEventListener('focus', () => body.classList.add('typing'));
	deviceInput.addEventListener('blur', () => body.classList.remove('typing'));
	$('#stats-close').addEventListener('click', hideStats);
	$('#share-btn').addEventListener('click', shareResult);
	$('#share-image-btn').addEventListener('click', shareImage);

	colorblindToggle.addEventListener('change', () => {
		sounds.click();
		store.set(colorblindToggle.id, colorblindToggle.checked);
		body.classList.toggle('colorblind', colorblindToggle.checked);
	});

	menuToggle.addEventListener('click', () => {
		const open = dropdown.classList.toggle('show');
		menuToggle.setAttribute('aria-expanded', String(open));
	});
	document.addEventListener('click', (event) => {
		if (!dropdown.contains(event.target)) closeDropdown();
	});

	musicToggle.addEventListener('change', () => {
		sounds.click();
		store.set(musicToggle.id, musicToggle.checked);
		if (musicToggle.checked) {
			playBackgroundMusic();
		} else {
			backgroundMusic.pause();
		}
	});

	sfxToggle.addEventListener('change', () => {
		store.set(sfxToggle.id, sfxToggle.checked);
		applySfxSettings();
		sounds.click();
	});

	ratingInputs.forEach((input) => {
		input.addEventListener('change', () => {
			store.set('chosenRating', input.value);
			setTimeout(hideLevel, 500);
			newGame({ fromLevelChange: true });
		});
	});
}

/* ------------------------------------------------------------------ *
 * Start-up
 * ------------------------------------------------------------------ */

function startMusicOnFirstInteraction() {
	const start = () => {
		document.removeEventListener('pointerdown', start);
		document.removeEventListener('keydown', start);
		playBackgroundMusic();
	};
	document.addEventListener('pointerdown', start);
	document.addEventListener('keydown', start);
}

function init() {
	buildBoard();
	buildKeyboard();
	resetBoardState();
	initializeSettings();
	bindEvents();

	// Start on today's daily word unless it is already done; then free play.
	if (loadDailyProgress(todayIndex()).finished) {
		newGame({ silent: true });
	} else {
		startDaily();
	}
	getDictionary().catch((error) => console.error(error)); // warm the cache

	game.classList.remove('disabled-div');
	if (store.get('firstTimePlayer') === null) {
		showPopup();
	} else {
		unlockGame();
		startMusicOnFirstInteraction();
	}

	updateInstallMenu();
	if (isIOS()) setTimeout(maybePromptInstall, 1500); // iOS has no install event

	if ('serviceWorker' in navigator && location.protocol === 'https:') {
		navigator.serviceWorker.register('sw.js').catch((error) => console.warn('Service worker:', error));
	}
}

init();
