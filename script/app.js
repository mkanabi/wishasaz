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
	noTipYet: 'لەدوای دوو هەوڵدان، دەتوانی بیرۆکەیەک لەسەر وشەکە وەربگری چەند پیتێکی یەکەمی وشەکە دەبینیت بەپێی ژمارەی هەوڵدانەکانت',
};

const MILESTONES = {
	2: 'سێیەم یاری! بەهیوای بەختێکی باش',
	8: 'هەشتەم یاری! زۆر سوپاس!',
	50: 'پیرۆزە! زیاتر لە پەنجا یاریت تەواو کرد!',
	100: 'پیرۆزە!زیاتر لە سەد یاریت تەواو کرد!',
	500: 'پیرۆزە!زیاتر لە پێنچ سەد یاریت تەواو کرد!',
};

const ORDINALS = ['یەکەم', 'دووەم', 'سێیەم', 'چوارەم', 'پێنجەم', 'شەشەم'];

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
const keyboardToggle = $('#toggleButton');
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
 * Game state
 * ------------------------------------------------------------------ */

const state = {
	gameId: 0,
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
	} else if (inputEnabled && event.key.length === 1) {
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
			return;
		}

		const isWin = guess === word;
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
	} catch (error) {
		console.error(error);
		showMessage(MESSAGES.loadError);
	} finally {
		if (gameId === state.gameId) state.isChecking = false;
	}
}

function finishGame(won, word) {
	incrementGameCounter();
	state.isGameOver = true;
	state.isGameWon = won;
	inputEnabled = false;
	game.classList.add('disabled-div');
	control.style.pointerEvents = 'auto';
	backgroundMusic.pause();

	const resultDiv = createResultDiv(won, word, state.row);
	body.appendChild(resultDiv);
	later(() => resultDiv.remove(), 7000);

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
	again.textContent = 'دووبارە یاری بکە';
	again.addEventListener('click', () => newGame());

	const meaning = document.createElement('button');
	meaning.type = 'button';
	meaning.className = 'seemeaning';
	meaning.textContent = 'مانای وشەکە ببینە';
	meaning.addEventListener('click', seeMeaning);

	control.append(again, meaning);
	control.style.pointerEvents = 'auto';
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
}

function newGame({ fromLevelChange = false } = {}) {
	clearPendingTimers();
	resetBoardState();
	clearBoard();
	pickNewWord();

	animateLogo();
	sounds.button();
	sounds.again();
	later(playBackgroundMusic, 1000);

	game.classList.remove('disabled-div');
	body.classList.remove('disabled-div');
	inputEnabled = true;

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
	p.style.color = 'white';
	messageDisplay.replaceChildren(p);
	messageTimer = setTimeout(() => messageDisplay.replaceChildren(), duration);
}

/* ------------------------------------------------------------------ *
 * Dialogs
 * ------------------------------------------------------------------ */

function lockGame() {
	inputEnabled = false;
	body.classList.add('disabled-div');
}

function unlockGame() {
	inputEnabled = true;
	body.classList.remove('disabled-div');
}

function openModal(el) {
	haptic();
	lockGame();
	el.style.display = 'block';
	el.style.pointerEvents = 'auto';
	el.classList.remove('out');
	el.classList.add('in');
}

function closeModal(el) {
	haptic();
	el.classList.remove('in');
	el.classList.add('out');
	el.style.pointerEvents = 'none';
	setTimeout(() => {
		if (!el.classList.contains('in')) el.style.display = 'none';
	}, 500);
	unlockGame();
}

const showAbout = () => openModal(about);
const hideAbout = () => closeModal(about);
const showLevel = () => openModal(level);
const hideLevel = () => closeModal(level);

function showPopup() {
	haptic();
	lockGame();
	popup.style.display = 'block';
	popup.classList.remove('hide');
	setTimeout(() => popup.classList.add('show'), 100);
}

function hidePopup() {
	store.set('firstTimePlayer', 'true');
	animateLogo();
	sounds.again();
	setTimeout(playBackgroundMusic, 1000);
	haptic();
	popup.classList.add('hide');
	setTimeout(() => {
		popup.style.display = 'none';
		popup.classList.remove('show');
	}, 500);
	unlockGame();
}

function showTip() {
	haptic();
	if (state.row >= HINT_FROM_ROW && secretWord) {
		sounds.tip();
		const revealed = Math.min(state.row - 1, WORD_LENGTH);
		const letters = [...secretWord];
		tipText.textContent = letters.slice(0, revealed).join('') + '*'.repeat(WORD_LENGTH - revealed);
	} else {
		sounds.noTip();
		tipText.textContent = MESSAGES.noTipYet;
	}
	lockGame();
	tip.style.display = 'block';
	tip.style.pointerEvents = 'auto';
}

function hideTip() {
	haptic();
	tip.style.display = 'none';
	unlockGame();
}

function closeDropdown() {
	dropdown.classList.remove('show');
	menuToggle.setAttribute('aria-expanded', 'false');
}

/* ------------------------------------------------------------------ *
 * Settings
 * ------------------------------------------------------------------ */

function initializeSettings() {
	[musicToggle, sfxToggle].forEach((toggle) => {
		const saved = store.get(toggle.id);
		if (saved !== null) toggle.checked = saved === 'true';
	});

	const savedLevel = store.get('chosenRating');
	ratingInputs.forEach((input) => {
		if (input.value === savedLevel) input.checked = true;
	});

	applySfxSettings();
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
	$('#start-btn').addEventListener('click', hidePopup);
	$('#about-close').addEventListener('click', hideAbout);
	$('#level-close').addEventListener('click', hideLevel);

	$('#menu-about').addEventListener('click', () => { closeDropdown(); showAbout(); });
	$('#menu-help').addEventListener('click', () => { closeDropdown(); showPopup(); });
	$('#menu-level').addEventListener('click', () => { closeDropdown(); showLevel(); });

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

	keyboardToggle.addEventListener('change', () => {
		sounds.click();
		haptic();
		const visible = keyboardToggle.checked;
		keyboard.style.display = visible ? 'grid' : 'none';
		keyboard.style.pointerEvents = visible ? 'auto' : 'none';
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

	pickNewWord();
	getDictionary().catch((error) => console.error(error)); // warm the cache

	game.classList.remove('disabled-div');
	if (store.get('firstTimePlayer') === null) {
		showPopup();
	} else {
		unlockGame();
		startMusicOnFirstInteraction();
	}

	if ('serviceWorker' in navigator && location.protocol === 'https:') {
		navigator.serviceWorker.register('sw.js').catch((error) => console.warn('Service worker:', error));
	}
}

init();
