const boardElement = document.getElementById('board');
const timerElement = document.getElementById('timer');
const mistakesElement = document.getElementById('mistakes');
const progressElement = document.getElementById('progress');
const messageElement = document.getElementById('message');
const difficultyElement = document.getElementById('difficulty');
const profileScreen = document.getElementById('profile-screen');
const homeScreen = document.getElementById('home-screen');
const gameScreen = document.getElementById('game-screen');
const profileForm = document.getElementById('profile-form');
const usernameInput = document.getElementById('username');
const profileMessage = document.getElementById('profile-message');
const profileSubmit = document.getElementById('profile-submit');
const avatarPicker = document.getElementById('avatar-picker');
const avatarOptions = [...document.querySelectorAll('.avatar-option')];
const mobileNumberInput = document.getElementById('mobile-number-input');
const profileStorageKey = 'sudokuPlayerProfile';
const validCharacterIds = avatarOptions.map(option => option.dataset.characterId);

let profile = null;
let selectedCharacterId = validCharacterIds[0];
let solution = [];
let puzzle = [];
let currentBoard = [];
let selectedCell = null;
let mistakes = 0;
let elapsedSeconds = 0;
let timerInterval = null;
let gameOver = false;
let checkedWrongCells = new Set();
let countedWrongCells = new Set();
let avatarLoopStart = 0;
let avatarLoopWidth = 0;
let avatarWheelTarget = 0;
let avatarWheelAnimationFrame = null;
let avatarWheelScrolling = false;
let avatarWheelScrollBehavior = '';

function setAvatarScrollLeftImmediately(scrollLeft) {
  const scrollBehavior = avatarPicker.style.scrollBehavior;
  avatarPicker.style.scrollBehavior = 'auto';
  avatarPicker.scrollLeft = scrollLeft;
  avatarPicker.style.scrollBehavior = scrollBehavior;
}

function updateAvatarLoopMetrics() {
  const previousOffset = avatarLoopWidth
    ? ((avatarPicker.scrollLeft - avatarLoopStart) % avatarLoopWidth + avatarLoopWidth) % avatarLoopWidth
    : 0;
  const pickerLeft = avatarPicker.getBoundingClientRect().left;
  const originalFirst = avatarOptions[0];
  const afterFirst = avatarPicker.querySelector('[data-loop-copy="after"]');
  const contentX = option => option.getBoundingClientRect().left - pickerLeft + avatarPicker.scrollLeft;

  avatarLoopStart = contentX(originalFirst);
  avatarLoopWidth = contentX(afterFirst) - avatarLoopStart;
  if (avatarLoopWidth > 0) {
    avatarWheelTarget = avatarLoopStart + previousOffset % avatarLoopWidth;
    setAvatarScrollLeftImmediately(avatarWheelTarget);
  }
}

function initializeAvatarLoop() {
  const createCopies = position => {
    const fragment = document.createDocumentFragment();
    avatarOptions.forEach(option => {
      const copy = option.cloneNode(true);
      copy.dataset.loopCopy = position;
      copy.setAttribute('aria-hidden', 'true');
      copy.tabIndex = -1;
      fragment.append(copy);
    });
    return fragment;
  };

  avatarPicker.prepend(createCopies('before'));
  avatarPicker.append(createCopies('after'));
  updateAvatarLoopMetrics();
  window.addEventListener('resize', updateAvatarLoopMetrics);
}

function normalizeAvatarWheelTarget(scrollLeft) {
  const maxScrollLeft = avatarPicker.scrollWidth - avatarPicker.clientWidth;
  if (scrollLeft > maxScrollLeft) {
    scrollLeft -= Math.ceil((scrollLeft - maxScrollLeft) / avatarLoopWidth) * avatarLoopWidth;
  } else if (scrollLeft < 0) {
    scrollLeft += Math.ceil(-scrollLeft / avatarLoopWidth) * avatarLoopWidth;
  }
  return Math.max(0, Math.min(maxScrollLeft, scrollLeft));
}

function animateAvatarWheelScroll() {
  if (avatarWheelAnimationFrame !== null) return;

  avatarWheelScrollBehavior = avatarPicker.style.scrollBehavior;
  avatarWheelScrolling = true;
  avatarPicker.style.scrollBehavior = 'auto';
  let previousFrameTime = null;

  const step = timestamp => {
    const elapsed = previousFrameTime === null ? 16 : timestamp - previousFrameTime;
    previousFrameTime = timestamp;
    const distance = avatarWheelTarget - avatarPicker.scrollLeft;

    if (Math.abs(distance) < 0.5) {
      const offset = ((avatarWheelTarget - avatarLoopStart) % avatarLoopWidth + avatarLoopWidth) % avatarLoopWidth;
      avatarWheelTarget = avatarLoopStart + offset;
      avatarPicker.scrollLeft = avatarWheelTarget;
      avatarPicker.style.scrollBehavior = avatarWheelScrollBehavior;
      avatarWheelAnimationFrame = null;
      avatarWheelScrolling = false;
      return;
    }

    avatarPicker.scrollLeft += distance * (1 - Math.exp(-elapsed / 90));
    avatarWheelAnimationFrame = requestAnimationFrame(step);
  };

  avatarWheelAnimationFrame = requestAnimationFrame(step);
}

avatarPicker.addEventListener('scroll', () => {
  if (!avatarLoopWidth || avatarWheelScrolling) return;
  const offset = ((avatarPicker.scrollLeft - avatarLoopStart) % avatarLoopWidth + avatarLoopWidth) % avatarLoopWidth;
  const scrollLeft = avatarLoopStart + offset;
  avatarWheelTarget = scrollLeft;
  if (scrollLeft !== avatarPicker.scrollLeft) setAvatarScrollLeftImmediately(scrollLeft);
});

avatarPicker.addEventListener('wheel', event => {
  if (avatarPicker.scrollWidth <= avatarPicker.clientWidth) return;
  const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
  if (!delta) return;
  event.preventDefault();
  avatarWheelTarget = normalizeAvatarWheelTarget(avatarWheelTarget + delta);
  animateAvatarWheelScroll();
}, { passive: false });

function readProfile() {
  try {
    const storedProfile = JSON.parse(localStorage.getItem(profileStorageKey));
    if (storedProfile && typeof storedProfile.username === 'string' && storedProfile.username.trim()) {
      const characterId = validCharacterIds.includes(storedProfile.characterId)
        ? storedProfile.characterId
        : storedProfile.avatar
          ? validCharacterIds[0]
          : null;
      if (!characterId) return null;
      return {
        username: storedProfile.username.trim().slice(0, 24),
        characterId
      };
    }
  } catch (error) {
    // Missing, malformed, or unavailable storage should return the player to setup.
  }
  return null;
}

function showScreen(screen) {
  profileScreen.hidden = screen !== profileScreen;
  homeScreen.hidden = screen !== homeScreen;
  gameScreen.hidden = screen !== gameScreen;
}

function updateProfileDisplay() {
  const characterOption = avatarOptions.find(option => option.dataset.characterId === profile.characterId);
  const characterName = characterOption.querySelector('.avatar-name').textContent;
  const characterImage = characterOption.querySelector('img').getAttribute('src');
  const homeAvatar = document.getElementById('home-avatar');
  const gameAvatar = document.getElementById('game-avatar');
  homeAvatar.src = characterImage;
  homeAvatar.alt = `${characterName} portrait`;
  gameAvatar.src = characterImage;
  gameAvatar.alt = `${characterName} portrait`;
  document.getElementById('home-character').textContent = characterName;
  document.getElementById('home-title').textContent = `Ready to focus, ${profile.username}?`;
  document.getElementById('game-username').textContent = profile.username;
}

function setSelectedCharacter(characterId) {
  selectedCharacterId = characterId;
  avatarPicker.querySelectorAll('.avatar-option').forEach(option => {
    const isSelected = option.dataset.characterId === characterId;
    option.classList.toggle('selected', isSelected);
    option.setAttribute('aria-pressed', String(isSelected));
  });
}

function openProfileEditor() {
  usernameInput.value = profile ? profile.username : '';
  profileMessage.textContent = '';
  profileMessage.className = 'form-message';
  profileSubmit.textContent = profile ? 'Save changes' : 'Continue';
  setSelectedCharacter(profile ? profile.characterId : validCharacterIds[0]);
  stopTimer();
  showScreen(profileScreen);
}

profileForm.addEventListener('submit', event => {
  event.preventDefault();
  const username = usernameInput.value.trim();
  if (!username) {
    profileMessage.textContent = 'Please enter your name to continue.';
    profileMessage.classList.add('error');
    usernameInput.focus();
    return;
  }

  const nextProfile = { username: username.slice(0, 24), characterId: selectedCharacterId };
  try {
    localStorage.setItem(profileStorageKey, JSON.stringify(nextProfile));
  } catch (error) {
    profileMessage.textContent = 'Your profile could not be saved in this browser. Please check its storage settings.';
    profileMessage.classList.add('error');
    return;
  }

  profile = nextProfile;
  updateProfileDisplay();
  showScreen(homeScreen);
});

avatarPicker.addEventListener('click', event => {
  const option = event.target.closest('.avatar-option');
  if (option) setSelectedCharacter(option.dataset.characterId);
});

document.getElementById('edit-profile').addEventListener('click', openProfileEditor);
document.getElementById('go-home').addEventListener('click', () => {
  stopTimer();
  showScreen(homeScreen);
});
document.getElementById('brand-home').addEventListener('click', event => {
  event.preventDefault();
  if (profile) {
    stopTimer();
    showScreen(homeScreen);
  } else {
    openProfileEditor();
  }
});

function createEmptyBoard() {
  return Array.from({ length: 9 }, () => Array(9).fill(0));
}

function shuffle(items) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function isSafe(board, row, col, number) {
  for (let i = 0; i < 9; i++) {
    if (board[row][i] === number || board[i][col] === number) return false;
  }

  const startRow = Math.floor(row / 3) * 3;
  const startCol = Math.floor(col / 3) * 3;
  for (let r = startRow; r < startRow + 3; r++) {
    for (let c = startCol; c < startCol + 3; c++) {
      if (board[r][c] === number) return false;
    }
  }
  return true;
}

function fillBoard(board) {
  for (let row = 0; row < 9; row++) {
    for (let col = 0; col < 9; col++) {
      if (board[row][col] === 0) {
        for (const number of shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9])) {
          if (isSafe(board, row, col, number)) {
            board[row][col] = number;
            if (fillBoard(board)) return true;
            board[row][col] = 0;
          }
        }
        return false;
      }
    }
  }
  return true;
}

function countSolutions(board, limit = 2) {
  let bestCell = null;
  let bestCandidates = null;

  for (let row = 0; row < 9; row++) {
    for (let col = 0; col < 9; col++) {
      if (board[row][col] !== 0) continue;
      const candidates = [];
      for (let number = 1; number <= 9; number++) {
        if (isSafe(board, row, col, number)) candidates.push(number);
      }
      if (candidates.length === 0) return 0;
      if (!bestCandidates || candidates.length < bestCandidates.length) {
        bestCell = [row, col];
        bestCandidates = candidates;
        if (candidates.length === 1) break;
      }
    }
    if (bestCandidates && bestCandidates.length === 1) break;
  }

  if (!bestCell) return 1;
  const [row, col] = bestCell;
  let solutions = 0;
  for (const number of bestCandidates) {
    board[row][col] = number;
    solutions += countSolutions(board, limit - solutions);
    board[row][col] = 0;
    if (solutions >= limit) return solutions;
  }
  return solutions;
}

function generatePuzzle() {
  solution = createEmptyBoard();
  fillBoard(solution);

  puzzle = solution.map(row => [...row]);
  const cellsToRemove = difficultyElement.value === 'easy' ? 36 :
    difficultyElement.value === 'medium' ? 46 : 54;
  let removed = 0;
  const cells = shuffle(Array.from({ length: 81 }, (_, index) => index));

  for (const index of cells) {
    if (removed >= cellsToRemove) break;
    const row = Math.floor(index / 9);
    const col = index % 9;
    const value = puzzle[row][col];
    puzzle[row][col] = 0;
    if (countSolutions(puzzle) === 1) {
      removed++;
    } else {
      puzzle[row][col] = value;
    }
  }
  currentBoard = puzzle.map(row => [...row]);
}

function renderBoard() {
  boardElement.innerHTML = '';
  for (let row = 0; row < 9; row++) {
    for (let col = 0; col < 9; col++) {
      const value = currentBoard[row][col];
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = 'cell';
      cell.setAttribute('role', 'gridcell');
      cell.setAttribute('aria-label', `Row ${row + 1}, column ${col + 1}${value ? `, ${value}` : ', empty'}`);
      cell.textContent = value || '';

      if (puzzle[row][col] !== 0) cell.classList.add('given');
      if (row === 2 || row === 5) cell.classList.add('box-bottom');
      if (col === 2 || col === 5) cell.classList.add('box-right');

      if (selectedCell) {
        const [selectedRow, selectedCol] = selectedCell;
        if (row === selectedRow || col === selectedCol ||
            (Math.floor(row / 3) === Math.floor(selectedRow / 3) &&
             Math.floor(col / 3) === Math.floor(selectedCol / 3))) {
          cell.classList.add('related');
        }
        if (row === selectedRow && col === selectedCol) cell.classList.add('selected');
        if (value && value === currentBoard[selectedRow][selectedCol]) cell.classList.add('same-number');
      }
      if (checkedWrongCells.has(`${row}-${col}`)) cell.classList.add('conflict');

      cell.addEventListener('click', () => selectCell(row, col));
      boardElement.appendChild(cell);
    }
  }
  updateStats();
}

function selectCell(row, col) {
  if (gameOver || puzzle[row][col] !== 0) return;
  selectedCell = [row, col];
  renderBoard();
  setMessage(`Selected row ${row + 1}, column ${col + 1}. Use the keyboard to enter a number.`);
  mobileNumberInput.value = '';
  mobileNumberInput.focus({ preventScroll: true });
}

function enterNumber(number) {
  if (!selectedCell || gameOver) {
    setMessage('Select an empty cell first.');
    return;
  }
  const [row, col] = selectedCell;
  if (puzzle[row][col] !== 0) return;
  const cellKey = `${row}-${col}`;
  currentBoard[row][col] = number;
  checkedWrongCells.delete(cellKey);
  if (number === solution[row][col]) countedWrongCells.delete(cellKey);
  renderBoard();
  setMessage('Number entered. Use Check board to verify your progress.');
  if (isBoardComplete()) finishGame();
}

function eraseNumber() {
  if (!selectedCell || gameOver) return;
  const [row, col] = selectedCell;
  if (puzzle[row][col] !== 0) return;
  const cellKey = `${row}-${col}`;
  currentBoard[row][col] = 0;
  checkedWrongCells.delete(cellKey);
  countedWrongCells.delete(cellKey);
  renderBoard();
  setMessage('Cell cleared.');
}

function isBoardComplete() {
  return currentBoard.every((row, r) =>
    row.every((value, c) => value === solution[r][c])
  );
}

function checkBoard() {
  if (gameOver) return;
  let wrongCount = 0;
  let newMistakeCount = 0;
  let emptyCount = 0;
  checkedWrongCells = new Set();

  for (let row = 0; row < 9; row++) {
    for (let col = 0; col < 9; col++) {
      const cellKey = `${row}-${col}`;
      if (currentBoard[row][col] === 0) {
        emptyCount++;
        countedWrongCells.delete(cellKey);
      } else if (currentBoard[row][col] !== solution[row][col]) {
        wrongCount++;
        checkedWrongCells.add(cellKey);
        if (!countedWrongCells.has(cellKey)) {
          countedWrongCells.add(cellKey);
          newMistakeCount++;
        }
      } else {
        countedWrongCells.delete(cellKey);
      }
    }
  }

  if (wrongCount > 0) {
    mistakes = Math.min(3, mistakes + newMistakeCount);
    mistakesElement.textContent = `${mistakes} / 3`;
    renderBoard();
    setMessage(`${wrongCount} incorrect ${wrongCount === 1 ? 'entry' : 'entries'} found. Check the red cells.`, 'error');
    if (mistakes >= 3) {
      gameOver = true;
      stopTimer();
      setMessage('Three mistakes made. Start a new game to try again.', 'error');
    }
  } else if (emptyCount > 0) {
    renderBoard();
    setMessage(`Great so far! ${emptyCount} empty ${emptyCount === 1 ? 'cell' : 'cells'} remaining.`, 'success');
  } else {
    finishGame();
  }
}

function giveHint() {
  if (gameOver) return;
  let target = selectedCell;
  if (!target || currentBoard[target[0]][target[1]] !== 0) {
    const emptyCells = [];
    for (let row = 0; row < 9; row++) {
      for (let col = 0; col < 9; col++) {
        if (currentBoard[row][col] === 0) emptyCells.push([row, col]);
      }
    }
    if (emptyCells.length === 0) return;
    target = emptyCells[Math.floor(Math.random() * emptyCells.length)];
  }

  const [row, col] = target;
  const cellKey = `${row}-${col}`;
  selectedCell = target;
  currentBoard[row][col] = solution[row][col];
  checkedWrongCells.delete(cellKey);
  countedWrongCells.delete(cellKey);
  renderBoard();
  setMessage(`Hint used: row ${row + 1}, column ${col + 1} filled in.`, 'success');
  if (isBoardComplete()) finishGame();
}

function updateStats() {
  const filled = currentBoard.flat().filter(value => value !== 0).length;
  progressElement.textContent = `${filled} / 81`;
}

function setMessage(message, type = '') {
  messageElement.textContent = message;
  messageElement.className = `message ${type}`;
}

function startTimer() {
  stopTimer();
  timerInterval = setInterval(() => {
    elapsedSeconds++;
    const minutes = String(Math.floor(elapsedSeconds / 60)).padStart(2, '0');
    const seconds = String(elapsedSeconds % 60).padStart(2, '0');
    timerElement.textContent = `${minutes}:${seconds}`;
  }, 1000);
}

function stopTimer() {
  if (timerInterval) clearInterval(timerInterval);
  timerInterval = null;
}

function finishGame() {
  gameOver = true;
  stopTimer();
  renderBoard();
  setMessage(`Puzzle solved! You completed it in ${timerElement.textContent}. Well done!`, 'success');
}

function newGame() {
  stopTimer();
  mistakes = 0;
  elapsedSeconds = 0;
  gameOver = false;
  selectedCell = null;
  checkedWrongCells = new Set();
  countedWrongCells = new Set();
  timerElement.textContent = '00:00';
  mistakesElement.textContent = '0 / 3';
  document.getElementById('game-difficulty').textContent = difficultyElement.value.toUpperCase();
  generatePuzzle();
  renderBoard();
  setMessage('Select an empty cell, then use the keyboard.');
  startTimer();
}

document.getElementById('start-game').addEventListener('click', () => {
  showScreen(gameScreen);
  newGame();
});
document.getElementById('new-game').addEventListener('click', newGame);
document.getElementById('check').addEventListener('click', checkBoard);
document.getElementById('hint').addEventListener('click', giveHint);

mobileNumberInput.addEventListener('input', event => {
  const match = event.target.value.match(/[1-9]/);
  if (match) enterNumber(Number(match[0]));
  event.target.value = '';
});

mobileNumberInput.addEventListener('keydown', event => {
  if (event.key === 'Backspace' || event.key === 'Delete' || event.key === '0') {
    event.preventDefault();
    eraseNumber();
  }
});

document.addEventListener('keydown', event => {
  const isMobileNumberInput = event.target === mobileNumberInput;
  if (gameScreen.hidden ||
      (event.target.matches('input, select, textarea') && !isMobileNumberInput)) return;
  if (!isMobileNumberInput && event.key >= '1' && event.key <= '9') enterNumber(Number(event.key));
  if (!isMobileNumberInput &&
      (event.key === 'Backspace' || event.key === 'Delete' || event.key === '0')) eraseNumber();
  if (event.key === 'ArrowUp' || event.key === 'ArrowDown' ||
      event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    event.preventDefault();
    if (!selectedCell) return;
    let [row, col] = selectedCell;
    for (let step = 0; step < 81; step++) {
      if (event.key === 'ArrowUp') row = (row + 8) % 9;
      if (event.key === 'ArrowDown') row = (row + 1) % 9;
      if (event.key === 'ArrowLeft') col = (col + 8) % 9;
      if (event.key === 'ArrowRight') col = (col + 1) % 9;
      if (puzzle[row][col] === 0) {
        selectCell(row, col);
        break;
      }
    }
  }
});

profile = readProfile();
if (profile) {
  updateProfileDisplay();
  showScreen(homeScreen);
} else {
  showScreen(profileScreen);
  setSelectedCharacter(validCharacterIds[0]);
}
initializeAvatarLoop();


// About game popup
const aboutDialog = document.getElementById('about-dialog');
const openAboutButton = document.getElementById('open-about');
const closeAboutButton = document.getElementById('close-about');

openAboutButton.addEventListener('click', () => {
  if (typeof aboutDialog.showModal === 'function') {
    aboutDialog.showModal();
    closeAboutButton.focus();
  }
});

closeAboutButton.addEventListener('click', () => aboutDialog.close());

aboutDialog.addEventListener('click', event => {
  if (event.target === aboutDialog) aboutDialog.close();
});
