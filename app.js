(function () {
  "use strict";

  const files = "abcdefghi";
  const pieceNames = {
    r: { k: "帅", a: "仕", b: "相", n: "馬", r: "俥", c: "炮", p: "兵" },
    b: { k: "将", a: "士", b: "象", n: "馬", r: "車", c: "砲", p: "卒" }
  };
  const colorNames = { r: "红方", b: "黑方" };
  const values = { k: 12000, r: 920, c: 480, n: 420, b: 210, a: 210, p: 110 };

  const dom = {
    boardWrap: document.getElementById("boardWrap"),
    pieceLayer: document.getElementById("pieceLayer"),
    targetLayer: document.getElementById("targetLayer"),
    turnPill: document.getElementById("turnPill"),
    positionState: document.getElementById("positionState"),
    moveCount: document.getElementById("moveCount"),
    moveList: document.getElementById("moveList"),
    redCaptures: document.getElementById("redCaptures"),
    blackCaptures: document.getElementById("blackCaptures"),
    newGameBtn: document.getElementById("newGameBtn"),
    undoBtn: document.getElementById("undoBtn"),
    flipBtn: document.getElementById("flipBtn"),
    aiToggle: document.getElementById("aiToggle"),
    copyFenBtn: document.getElementById("copyFenBtn"),
    toast: document.getElementById("toast")
  };

  let game = null;
  let selectedSquare = null;
  let selectedMoves = [];
  let flipped = false;
  let aiEnabled = false;
  let aiThinking = false;
  let toastTimer = null;

  function engineReady() {
    return typeof Xiangqi !== "undefined";
  }

  function boot() {
    if (!engineReady()) {
      dom.turnPill.textContent = "规则库未加载";
      dom.positionState.textContent = "离线";
      dom.pieceLayer.innerHTML = "";
      showToast("无法加载 xiangqi.js，请检查网络后刷新。");
      return;
    }

    game = new Xiangqi();
    bindEvents();
    render();
  }

  function bindEvents() {
    dom.newGameBtn.addEventListener("click", resetGame);
    dom.undoBtn.addEventListener("click", undoMove);
    dom.flipBtn.addEventListener("click", function () {
      flipped = !flipped;
      render();
    });
    dom.aiToggle.addEventListener("change", function () {
      aiEnabled = dom.aiToggle.checked;
      clearSelection();
      render();
      maybeQueueAi();
    });
    dom.copyFenBtn.addEventListener("click", copyFen);
  }

  function resetGame() {
    game.reset();
    aiThinking = false;
    clearSelection();
    render();
    maybeQueueAi();
  }

  function undoMove() {
    if (aiThinking) {
      return;
    }

    const first = game.undo();
    if (!first) {
      showToast("没有可悔的棋。");
      return;
    }

    if (aiEnabled && game.turn() === "b") {
      game.undo();
    }

    clearSelection();
    render();
  }

  function copyFen() {
    const fen = game.fen();
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(fen).then(
        function () {
          showToast("FEN 已复制。");
        },
        function () {
          fallbackCopy(fen);
        }
      );
      return;
    }

    fallbackCopy(fen);
  }

  function fallbackCopy(text) {
    const input = document.createElement("textarea");
    input.value = text;
    input.setAttribute("readonly", "");
    input.style.position = "fixed";
    input.style.opacity = "0";
    document.body.appendChild(input);
    input.select();
    document.execCommand("copy");
    input.remove();
    showToast("FEN 已复制。");
  }

  function clearSelection() {
    selectedSquare = null;
    selectedMoves = [];
  }

  function render() {
    renderPieces();
    renderTargets();
    renderStatus();
    renderHistory();
    renderCaptures();
    dom.undoBtn.disabled = aiThinking || game.history().length === 0;
  }

  function renderPieces() {
    const board = game.board();
    const fragment = document.createDocumentFragment();

    board.forEach(function (row, rowIndex) {
      row.forEach(function (piece, colIndex) {
        if (!piece) {
          return;
        }

        const square = files[colIndex] + String(9 - rowIndex);
        const pos = squareToPosition(square);
        const button = document.createElement("button");
        button.type = "button";
        button.className = "piece " + (piece.color === "r" ? "red" : "black");
        if (square === selectedSquare) {
          button.classList.add("selected");
        }
        button.style.setProperty("--x", pos.x + "%");
        button.style.setProperty("--y", pos.y + "%");
        button.textContent = pieceNames[piece.color][piece.type];
        button.disabled = aiThinking;
        button.setAttribute("aria-label", colorNames[piece.color] + pieceNames[piece.color][piece.type] + " " + square);
        button.title = square;
        button.addEventListener("click", function () {
          handleSquareClick(square);
        });
        fragment.appendChild(button);
      });
    });

    dom.pieceLayer.replaceChildren(fragment);
  }

  function renderTargets() {
    const fragment = document.createDocumentFragment();

    selectedMoves.forEach(function (move) {
      const pos = squareToPosition(move.to);
      const button = document.createElement("button");
      button.type = "button";
      button.className = "target" + (move.captured ? " capture" : "");
      button.style.setProperty("--x", pos.x + "%");
      button.style.setProperty("--y", pos.y + "%");
      button.setAttribute("aria-label", "走到 " + move.to);
      button.addEventListener("click", function () {
        attemptMove(move.to);
      });
      fragment.appendChild(button);
    });

    dom.targetLayer.replaceChildren(fragment);
  }

  function renderStatus() {
    const turn = game.turn();
    const isCheck = safeCall("in_check");
    const isCheckmate = safeCall("in_checkmate");
    const isStalemate = safeCall("in_stalemate");
    const isDraw = safeCall("in_draw");

    dom.turnPill.className = "turn-pill";
    dom.turnPill.classList.toggle("black", turn === "b");
    dom.turnPill.classList.toggle("alert", isCheck || isCheckmate);

    if (isCheckmate) {
      dom.turnPill.textContent = colorNames[turn] + "被将死";
      dom.positionState.textContent = colorNames[opposite(turn)] + "胜";
    } else if (isStalemate) {
      dom.turnPill.textContent = colorNames[turn] + "无棋可走";
      dom.positionState.textContent = colorNames[opposite(turn)] + "胜";
    } else if (isDraw || game.game_over()) {
      dom.turnPill.textContent = "对局结束";
      dom.positionState.textContent = "和棋";
    } else if (aiThinking) {
      dom.turnPill.textContent = "黑方思考";
      dom.positionState.textContent = "人机";
    } else {
      dom.turnPill.textContent = colorNames[turn] + (isCheck ? "应将" : "走棋");
      dom.positionState.textContent = isCheck ? "将军" : (aiEnabled ? "人机" : "双人");
    }

    dom.moveCount.textContent = String(Math.ceil(game.history().length / 2));
  }

  function renderHistory() {
    const history = game.history({ verbose: true });
    const fragment = document.createDocumentFragment();

    for (let i = 0; i < history.length; i += 2) {
      const li = document.createElement("li");
      const moveNo = document.createElement("span");
      const red = document.createElement("span");
      const black = document.createElement("span");

      moveNo.className = "move-no";
      red.className = "move-red";
      black.className = "move-black";
      moveNo.textContent = String(i / 2 + 1) + ".";
      red.textContent = formatMove(history[i]);
      black.textContent = history[i + 1] ? formatMove(history[i + 1]) : "";

      li.append(moveNo, red, black);
      fragment.appendChild(li);
    }

    dom.moveList.replaceChildren(fragment);
    dom.moveList.scrollTop = dom.moveList.scrollHeight;
  }

  function renderCaptures() {
    const redCaptured = [];
    const blackCaptured = [];

    game.history({ verbose: true }).forEach(function (move) {
      if (!move.captured) {
        return;
      }
      const capturedColor = opposite(move.color);
      const label = pieceNames[capturedColor][move.captured];
      if (move.color === "r") {
        redCaptured.push(label);
      } else {
        blackCaptured.push(label);
      }
    });

    fillCaptures(dom.redCaptures, redCaptured, "red");
    fillCaptures(dom.blackCaptures, blackCaptured, "black");
  }

  function fillCaptures(container, labels, color) {
    if (!labels.length) {
      const empty = document.createElement("span");
      empty.className = "capture-empty";
      empty.textContent = "无";
      container.replaceChildren(empty);
      return;
    }

    const fragment = document.createDocumentFragment();
    labels.forEach(function (label) {
      const chip = document.createElement("span");
      chip.className = "capture-chip " + color;
      chip.textContent = label;
      fragment.appendChild(chip);
    });
    container.replaceChildren(fragment);
  }

  function handleSquareClick(square) {
    if (aiThinking || game.game_over()) {
      return;
    }

    const piece = game.get(square);
    const turn = game.turn();

    if (aiEnabled && turn === "b") {
      return;
    }

    if (selectedSquare) {
      const legalTarget = selectedMoves.some(function (move) {
        return move.to === square;
      });

      if (legalTarget) {
        attemptMove(square);
        return;
      }
    }

    if (piece && piece.color === turn) {
      selectedSquare = square;
      selectedMoves = game.moves({ square: square, verbose: true });
      render();
      return;
    }

    clearSelection();
    render();
  }

  function attemptMove(targetSquare) {
    const move = selectedMoves.find(function (item) {
      return item.to === targetSquare;
    });

    if (!move) {
      return;
    }

    const result = game.move({ from: move.from, to: move.to });
    if (!result) {
      showToast("这步棋不合法。");
      return;
    }

    clearSelection();
    render();
    maybeQueueAi();
  }

  function maybeQueueAi() {
    if (!aiEnabled || aiThinking || game.game_over() || game.turn() !== "b") {
      return;
    }

    aiThinking = true;
    clearSelection();
    render();

    window.setTimeout(function () {
      const move = chooseAiMove();
      if (move) {
        game.move({ from: move.from, to: move.to });
      }
      aiThinking = false;
      render();
    }, 420);
  }

  function chooseAiMove() {
    const moves = game.moves({ verbose: true });
    if (!moves.length) {
      return null;
    }

    let best = -Infinity;
    let bestMoves = [];

    moves.forEach(function (move) {
      game.move({ from: move.from, to: move.to });
      const score = evaluate("b") + tacticalScore(move);
      game.undo();

      if (score > best + 0.001) {
        best = score;
        bestMoves = [move];
      } else if (Math.abs(score - best) < 0.001) {
        bestMoves.push(move);
      }
    });

    return bestMoves[Math.floor(Math.random() * bestMoves.length)];
  }

  function tacticalScore(move) {
    let score = 0;
    if (move.captured) {
      score += values[move.captured] * 0.82;
    }
    if (safeCall("in_checkmate")) {
      score += 50000;
    } else if (safeCall("in_check")) {
      score += 60;
    }

    return score + Math.random() * 7;
  }

  function evaluate(aiColor) {
    let score = 0;
    const board = game.board();

    board.forEach(function (row, rowIndex) {
      row.forEach(function (piece, colIndex) {
        if (!piece) {
          return;
        }

        const rank = 9 - rowIndex;
        let value = values[piece.type] || 0;
        if (piece.type === "p") {
          const crossed = piece.color === "r" ? rank >= 5 : rank <= 4;
          const advance = piece.color === "r" ? rank : 9 - rank;
          value += crossed ? 85 : 0;
          value += advance * 7;
        }
        if (piece.type === "n" || piece.type === "c") {
          value += 12 - Math.abs(colIndex - 4) * 3;
        }

        score += piece.color === aiColor ? value : -value;
      });
    });

    return score;
  }

  function formatMove(move) {
    const label = pieceNames[move.color][move.piece.toLowerCase()] || move.piece;
    const capture = move.captured ? "x" : "-";
    return label + " " + move.from + capture + move.to;
  }

  function squareToPosition(square) {
    const col = files.indexOf(square[0]);
    const rank = Number(square[1]);
    const row = 9 - rank;
    const screenCol = flipped ? 8 - col : col;
    const screenRow = flipped ? 9 - row : row;

    return {
      x: ((50 + screenCol * 100) / 900) * 100,
      y: ((50 + screenRow * 100) / 1000) * 100
    };
  }

  function opposite(color) {
    return color === "r" ? "b" : "r";
  }

  function safeCall(method) {
    return typeof game[method] === "function" ? Boolean(game[method]()) : false;
  }

  function showToast(message) {
    window.clearTimeout(toastTimer);
    dom.toast.textContent = message;
    dom.toast.classList.add("show");
    toastTimer = window.setTimeout(function () {
      dom.toast.classList.remove("show");
    }, 1800);
  }

  boot();
}());
