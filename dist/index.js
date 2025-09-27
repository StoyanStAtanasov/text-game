"use strict";
process.stdin.setRawMode(true);
process.stdin.resume();
process.stdin.setEncoding('utf8');
const BOARD_SIZE = 20;
const CELL_WIDTH = 3;
const HEAD_TILES = {
    up: ' ^ ',
    down: ' v ',
    left: '  <',
    right: '>  '
};
const TAIL_TILES = {
    up: ' : ',
    down: ' : ',
    left: '- ',
    right: ' -'
};
const BODY_TILE_HORIZONTAL = '---';
const BODY_TILE_VERTICAL = ' | ';
const BODY_TILE_CORNER = ' + ';
const FOOD_TILES = [' 🍎 ', ' 🍇 ', ' 🍉 ', ' 🥝 '];
const ENEMY_TILES = [' 💀 ', ' 👾 ', ' 🤬 ', '  😱 '];
const MIN_FOOD_COUNT = 1;
const MAX_FOOD_COUNT = 3;
const MIN_ENEMY_COUNT = 1;
const MAX_ENEMY_COUNT = 3;
const EMPTY_TILE = '   ';
const BORDER_HORIZONTAL = '🦗🦗🦗';
const BORDER_VERTICAL = ' 🎋 ';
const BORDER_CORNER = ' 🌳 ';
const PAUSE_TILE = ' Z ';
const DIRECTION_DELTAS = {
    up: { x: 0, y: -1 },
    down: { x: 0, y: 1 },
    left: { x: -1, y: 0 },
    right: { x: 1, y: 0 }
};
const OPPOSITE_DIRECTION = {
    up: 'down',
    down: 'up',
    left: 'right',
    right: 'left'
};
let snake = [{ x: 5, y: 5 }];
let direction = 'right';
let requestedDirection = null;
let foods = [];
let enemies = [];
let desiredFoodCount = 0;
let score = 0;
let gameOver = false;
let paused = false;
function renderCell(content) {
    if (content.length === CELL_WIDTH) {
        return content;
    }
    if (content.length > CELL_WIDTH) {
        return content.slice(0, CELL_WIDTH);
    }
    if (content.length === 0) {
        return ' '.repeat(CELL_WIDTH);
    }
    return content.padEnd(CELL_WIDTH, content[content.length - 1]);
}
function positionKey(position) {
    return `${position.x},${position.y}`;
}
function currentHeadTile() {
    return HEAD_TILES[requestedDirection ?? direction];
}
function directionBetween(from, to) {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    for (const [dirKey, delta] of Object.entries(DIRECTION_DELTAS)) {
        if (delta.x === dx && delta.y === dy) {
            return dirKey;
        }
    }
    return null;
}
function randomInt(maxExclusive) {
    return Math.floor(Math.random() * maxExclusive);
}
function pickRandom(items) {
    if (items.length === 0) {
        throw new Error('Cannot pick from an empty collection.');
    }
    return items[randomInt(items.length)];
}
function randomCount(min, max) {
    return min + randomInt(max - min + 1);
}
function randomFoodTile() {
    return pickRandom(FOOD_TILES);
}
function randomEnemyTile() {
    return pickRandom(ENEMY_TILES);
}
function randomAvailablePosition(occupied) {
    if (occupied.size >= BOARD_SIZE * BOARD_SIZE) {
        throw new Error('Board is full, cannot place more entities.');
    }
    let candidate;
    do {
        candidate = { x: randomInt(BOARD_SIZE), y: randomInt(BOARD_SIZE) };
    } while (occupied.has(positionKey(candidate)));
    occupied.add(positionKey(candidate));
    return candidate;
}
function spawnFood(occupied) {
    return {
        position: randomAvailablePosition(occupied),
        tile: randomFoodTile()
    };
}
function spawnEnemy(occupied) {
    return {
        position: randomAvailablePosition(occupied),
        tile: randomEnemyTile()
    };
}
function populateEntities(count, spawn, occupied) {
    const entities = [];
    for (let index = 0; index < count; index++) {
        entities.push(spawn(occupied));
    }
    return entities;
}
function buildOccupiedSet() {
    const occupied = new Set(snake.map(positionKey));
    for (const existingFood of foods) {
        occupied.add(positionKey(existingFood.position));
    }
    for (const enemy of enemies) {
        occupied.add(positionKey(enemy.position));
    }
    return occupied;
}
function initializeEntities() {
    const occupied = new Set(snake.map(positionKey));
    desiredFoodCount = randomCount(MIN_FOOD_COUNT, MAX_FOOD_COUNT);
    foods = populateEntities(desiredFoodCount, spawnFood, occupied);
    const enemyCount = randomCount(MIN_ENEMY_COUNT, MAX_ENEMY_COUNT);
    enemies = populateEntities(enemyCount, spawnEnemy, occupied);
}
function ensureFoodCount() {
    if (foods.length > desiredFoodCount) {
        foods.length = desiredFoodCount;
    }
    const occupied = buildOccupiedSet();
    while (foods.length < desiredFoodCount) {
        foods.push(spawnFood(occupied));
    }
}
initializeEntities();
function tailTile(prev, tail) {
    const tailDirection = directionBetween(tail, prev);
    if (tailDirection) {
        return TAIL_TILES[tailDirection];
    }
    return BODY_TILE_HORIZONTAL;
}
function isHorizontalDirection(value) {
    return value === 'left' || value === 'right';
}
function isVerticalDirection(value) {
    return value === 'up' || value === 'down';
}
function bodyTile(prev, segment, next) {
    const fromPrev = directionBetween(prev, segment);
    const toNext = directionBetween(segment, next);
    if (isHorizontalDirection(fromPrev) && isHorizontalDirection(toNext)) {
        return BODY_TILE_HORIZONTAL;
    }
    if (isVerticalDirection(fromPrev) && isVerticalDirection(toNext)) {
        return BODY_TILE_VERTICAL;
    }
    return BODY_TILE_CORNER;
}
function printBoard(overlayTiles) {
    console.clear();
    console.log('Score:', score);
    const head = snake[0];
    const headKey = positionKey(head);
    const bodySegments = new Map();
    const foodTiles = new Map();
    for (const food of foods) {
        foodTiles.set(positionKey(food.position), food.tile);
    }
    const enemyTiles = new Map();
    for (const enemy of enemies) {
        enemyTiles.set(positionKey(enemy.position), enemy.tile);
    }
    if (snake.length > 1) {
        for (let index = 1; index < snake.length; index++) {
            const segment = snake[index];
            let tile;
            if (index === snake.length - 1) {
                const prev = snake[index - 1];
                tile = tailTile(prev, segment);
            }
            else {
                const prev = snake[index - 1];
                const next = snake[index + 1];
                tile = bodyTile(prev, segment, next);
            }
            bodySegments.set(positionKey(segment), tile);
        }
    }
    const corner = renderCell(BORDER_CORNER);
    const horizontal = renderCell(BORDER_HORIZONTAL);
    const vertical = renderCell(BORDER_VERTICAL);
    const horizontalBorder = corner + horizontal.repeat(BOARD_SIZE) + corner;
    console.log(horizontalBorder);
    for (let y = 0; y < BOARD_SIZE; y++) {
        let row = vertical;
        for (let x = 0; x < BOARD_SIZE; x++) {
            const currentKey = positionKey({ x, y });
            const overlayTile = overlayTiles?.get(currentKey);
            const enemyTile = enemyTiles.get(currentKey);
            const foodTile = foodTiles.get(currentKey);
            if (overlayTile) {
                row += renderCell(overlayTile);
            }
            else if (currentKey === headKey) {
                row += renderCell(currentHeadTile());
            }
            else if (enemyTile) {
                row += renderCell(enemyTile);
            }
            else if (bodySegments.has(currentKey)) {
                const tile = bodySegments.get(currentKey) ?? BODY_TILE_HORIZONTAL;
                row += renderCell(tile);
            }
            else if (foodTile) {
                row += renderCell(foodTile);
            }
            else {
                row += renderCell(EMPTY_TILE);
            }
        }
        row += vertical;
        console.log(row);
    }
    console.log(horizontalBorder);
}
function buildPauseOverlay() {
    const overlay = new Map();
    const centerX = Math.floor(BOARD_SIZE / 2);
    const centerY = Math.floor(BOARD_SIZE / 2);
    const columns = [centerX - 1, centerX + 1];
    for (const column of columns) {
        if (column < 0 || column >= BOARD_SIZE) {
            continue;
        }
        for (let row = centerY - 1; row <= centerY + 1; row++) {
            if (row < 0 || row >= BOARD_SIZE) {
                continue;
            }
            overlay.set(positionKey({ x: column, y: row }), PAUSE_TILE);
        }
    }
    return overlay;
}
function printPauseScreen() {
    const overlay = buildPauseOverlay();
    printBoard(overlay);
    console.log('Paused. Press space to resume.');
}
function setDirection(nextDirection) {
    const referenceDirection = requestedDirection ?? direction;
    if (referenceDirection === nextDirection) {
        return;
    }
    if (OPPOSITE_DIRECTION[referenceDirection] === nextDirection && snake.length > 1) {
        return;
    }
    requestedDirection = nextDirection;
}
function moveSnake() {
    if (requestedDirection) {
        direction = requestedDirection;
        requestedDirection = null;
    }
    const delta = DIRECTION_DELTAS[direction];
    const head = { x: snake[0].x + delta.x, y: snake[0].y + delta.y };
    if (head.x < 0 || head.x >= BOARD_SIZE || head.y < 0 || head.y >= BOARD_SIZE ||
        snake.some(segment => segment.x === head.x && segment.y === head.y) ||
        enemies.some(enemy => enemy.position.x === head.x && enemy.position.y === head.y)) {
        gameOver = true;
        return;
    }
    snake.unshift(head);
    const foodIndex = foods.findIndex(food => food.position.x === head.x && food.position.y === head.y);
    if (foodIndex !== -1) {
        foods.splice(foodIndex, 1);
        score++;
        desiredFoodCount = randomCount(MIN_FOOD_COUNT, MAX_FOOD_COUNT);
        ensureFoodCount();
    }
    else {
        snake.pop();
    }
    printBoard();
}
process.stdin.on('data', (key) => {
    if (key === '\u0003') { // Ctrl+C
        process.exit();
    }
    if (key === '\u001b') {
        console.log('Exiting...');
        process.exit();
    }
    if (key === ' ') {
        paused = !paused;
        if (paused) {
            printPauseScreen();
        }
        else {
            printBoard();
        }
        return;
    }
    switch (key) {
        case 'w':
        case '\u001b[A': // Up arrow
            setDirection('up');
            break;
        case 's':
        case '\u001b[B': // Down arrow
            setDirection('down');
            break;
        case 'a':
        case '\u001b[D': // Left arrow
            setDirection('left');
            break;
        case 'd':
        case '\u001b[C': // Right arrow
            setDirection('right');
            break;
    }
});
printBoard();
const gameInterval = setInterval(() => {
    if (gameOver) {
        clearInterval(gameInterval);
        console.log('Game Over! Final Score:', score);
        process.exit();
    }
    if (paused) {
        return;
    }
    moveSnake();
}, 300);
