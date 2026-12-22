import Phaser from "phaser";
import "./style.css";
import {
  GAME_DURATION,
  WAVE_INTERVAL,
  WARNING_DURATION,
  TILE_RECOVERY,
  clamp,
  normalizeVector,
  tileIndexAt,
  chooseWaveTiles
} from "./game/rules.js";

const COLORS = {
  ink: 0x101426,
  panel: 0x1a2541,
  safe: 0x354b70,
  safeEdge: 0x6680ae,
  warning: 0xffbd59,
  gone: 0x101426,
  lime: 0xc6ff62,
  white: "#f7f8ff",
  muted: "#9ba8c8",
  coral: 0xff8b59
};

class DontFallScene extends Phaser.Scene {
  constructor() {
    super("DontFall");
    this.columns = 7;
    this.rows = 5;
    this.tiles = [];
    this.elapsed = 0;
    this.nextWaveAt = WAVE_INTERVAL;
    this.remaining = GAME_DURATION;
    this.running = false;
    this.finished = false;
    this.moveInput = { x: 0, y: 0 };
    this.dashReadyAt = 0;
    this.lastDashAt = 0;
    this.bestTime = 0;
  }

  create() {
    this.background = this.add.rectangle(0, 0, 1, 1, COLORS.ink).setOrigin(0);
    this.title = this.add.text(0, 0, "DON'T FALL!", {
      fontFamily: "Arial, sans-serif", fontSize: "28px", fontStyle: "bold",
      color: COLORS.white, letterSpacing: 2
    }).setOrigin(0.5);
    this.subtitle = this.add.text(0, 0, "THE FLOOR WON'T WAIT FOR YOU", {
      fontFamily: "Arial, sans-serif", fontSize: "10px", fontStyle: "bold",
      color: "#9ba8c8", letterSpacing: 2
    }).setOrigin(0.5);
    this.timerText = this.add.text(0, 0, "45", {
      fontFamily: "Arial, sans-serif", fontSize: "24px", fontStyle: "bold",
      color: "#c6ff62"
    }).setOrigin(0.5);
    this.timerLabel = this.add.text(0, 0, "SECONDS LEFT", {
      fontFamily: "Arial, sans-serif", fontSize: "9px", fontStyle: "bold",
      color: COLORS.muted, letterSpacing: 1
    }).setOrigin(0.5);
    this.statusText = this.add.text(0, 0, "READY?", {
      fontFamily: "Arial, sans-serif", fontSize: "13px", fontStyle: "bold",
      color: "#ffcf76", letterSpacing: 2
    }).setOrigin(0.5);
    this.hintText = this.add.text(0, 0, "MOVE TO SAFE TILES WHEN THEY FLASH", {
      fontFamily: "Arial, sans-serif", fontSize: "10px", fontStyle: "bold",
      color: "#aeb9d4", letterSpacing: 1
    }).setOrigin(0.5);

    this.tiles = [];
    for (let i = 0; i < this.columns * this.rows; i += 1) {
      const tile = this.add.rectangle(0, 0, 10, 10, COLORS.safe)
        .setStrokeStyle(2, COLORS.safeEdge)
        .setInteractive();
      tile.id = i;
      tile.state = "safe";
      tile.setDepth(1);
      tile.on("pointerdown", () => {
        if (!this.running) this.startRound();
      });
      this.tiles.push(tile);
    }

    this.player = this.add.circle(0, 0, 15, COLORS.lime)
      .setStrokeStyle(4, 0xffffff, 0.9)
      .setDepth(4);
    this.physics.add.existing(this.player);
    this.player.body.setCircle(15);
    this.player.body.setCollideWorldBounds(false);
    this.player.body.setDamping(true);
    this.player.body.setDrag(950, 950);
    this.player.body.setMaxVelocity(280, 280);

    this.playerGlow = this.add.circle(0, 0, 24, COLORS.lime, 0.12).setDepth(3);
    this.overlay = this.add.rectangle(0, 0, 10, 10, COLORS.ink, 0.82).setDepth(8);
    this.panel = this.add.rectangle(0, 0, 300, 190, COLORS.panel, 1)
      .setStrokeStyle(1, 0x526386).setDepth(9);
    this.panelTitle = this.add.text(0, 0, "READY TO CAUSE CHAOS?", {
      fontFamily: "Arial, sans-serif", fontSize: "20px", fontStyle: "bold",
      color: COLORS.white, align: "center", wordWrap: { width: 270 }
    }).setOrigin(0.5).setDepth(10);
    this.panelBody = this.add.text(0, 0,
      "Keep moving. Flashing tiles are about to vanish. Stay on the floor for 45 seconds.",
      { fontFamily: "Arial, sans-serif", fontSize: "13px", color: COLORS.muted,
        align: "center", wordWrap: { width: 250 }, lineSpacing: 5 }
    ).setOrigin(0.5).setDepth(10);
    this.startButton = this.add.rectangle(0, 0, 190, 48, COLORS.lime)
      .setDepth(10).setInteractive({ useHandCursor: true });
    this.startButtonText = this.add.text(0, 0, "START GAME", {
      fontFamily: "Arial, sans-serif", fontSize: "13px", fontStyle: "bold",
      color: "#18202f", letterSpacing: 1
    }).setOrigin(0.5).setDepth(11);
    this.startButton.on("pointerdown", () => this.startRound());

    this.cursors = this.input.keyboard.createCursorKeys();
    this.keys = this.input.keyboard.addKeys("W,A,S,D,SPACE,ENTER");
    this.input.keyboard.on("keydown-ENTER", () => {
      if (!this.running) this.startRound();
    });
    this.input.keyboard.on("keydown-SPACE", () => this.dash());

    this.scale.on("resize", this.layout, this);
    this.layout({ width: this.scale.width, height: this.scale.height });
    this.showIntro();
    this.bindTouchControls();
    this.events.once("shutdown", () => this.unbindTouchControls());
  }

  bindTouchControls() {
    this.joystick = document.querySelector("#joystick");
    this.knob = document.querySelector("#joystick-knob");
    this.dashButton = document.querySelector("#dash-button");
    if (this.joystick) {
      this.onJoyStart = (event) => {
        event.preventDefault();
        this.joyPointer = event.pointerId;
        this.updateJoystick(event);
        this.joystick.setPointerCapture?.(event.pointerId);
      };
      this.onJoyMove = (event) => {
        if (event.pointerId === this.joyPointer) {
          event.preventDefault();
          this.updateJoystick(event);
        }
      };
      this.onJoyEnd = (event) => {
        if (event.pointerId === this.joyPointer) this.resetJoystick();
      };
      this.joystick.addEventListener("pointerdown", this.onJoyStart);
      window.addEventListener("pointermove", this.onJoyMove, { passive: false });
      window.addEventListener("pointerup", this.onJoyEnd);
      window.addEventListener("pointercancel", this.onJoyEnd);
    }
    if (this.dashButton) {
      this.onDash = (event) => { event.preventDefault(); this.dash(); };
      this.dashButton.addEventListener("pointerdown", this.onDash);
    }
  }

  unbindTouchControls() {
    this.joystick?.removeEventListener("pointerdown", this.onJoyStart);
    window.removeEventListener("pointermove", this.onJoyMove);
    window.removeEventListener("pointerup", this.onJoyEnd);
    window.removeEventListener("pointercancel", this.onJoyEnd);
    this.dashButton?.removeEventListener("pointerdown", this.onDash);
  }

  updateJoystick(event) {
    const rect = this.joystick.getBoundingClientRect();
    const radius = rect.width * 0.34;
    const dx = event.clientX - (rect.left + rect.width / 2);
    const dy = event.clientY - (rect.top + rect.height / 2);
    const length = Math.hypot(dx, dy) || 1;
    const scale = Math.min(1, radius / length);
    const x = dx * scale;
    const y = dy * scale;
    this.moveInput = normalizeVector(x, y);
    this.knob.style.transform = `translate(${x}px, ${y}px)`;
  }

  resetJoystick() {
    this.joyPointer = null;
    this.moveInput = { x: 0, y: 0 };
    if (this.knob) this.knob.style.transform = "translate(0, 0)";
  }

  layout(size) {
    const width = Math.max(320, size.width);
    const height = Math.max(420, size.height);
    this.background.setSize(width, height);
    this.title.setPosition(width / 2, 34);
    this.subtitle.setPosition(width / 2, 60);
    this.timerText.setPosition(width - 54, 34);
    this.timerLabel.setPosition(width - 54, 54);
    this.statusText.setPosition(82, 34);
    this.hintText.setPosition(width / 2, height - (this.isTouchLayout() ? 128 : 34));

    const marginX = width < 560 ? 16 : 42;
    const top = height < 560 ? 82 : 100;
    const bottom = height - (this.isTouchLayout() ? 150 : 62);
    const arenaWidth = Math.max(250, width - marginX * 2);
    const arenaHeight = Math.max(180, bottom - top);
    const tileGap = width < 560 ? 6 : 10;
    const tileWidth = (arenaWidth - tileGap * (this.columns - 1)) / this.columns;
    const tileHeight = (arenaHeight - tileGap * (this.rows - 1)) / this.rows;
    const cellSize = Math.min(tileWidth, tileHeight);
    const gridWidth = cellSize * this.columns + tileGap * (this.columns - 1);
    const gridHeight = cellSize * this.rows + tileGap * (this.rows - 1);
    this.arena = {
      x: (width - gridWidth) / 2,
      y: top + Math.max(0, (arenaHeight - gridHeight) / 2),
      width: gridWidth,
      height: gridHeight
    };
    this.tileSize = cellSize;
    this.tileGap = tileGap;
    this.tiles.forEach((tile, index) => {
      const col = index % this.columns;
      const row = Math.floor(index / this.columns);
      tile.setPosition(this.arena.x + col * (cellSize + tileGap) + cellSize / 2,
        this.arena.y + row * (cellSize + tileGap) + cellSize / 2);
      tile.setSize(cellSize, cellSize);
      tile.setDisplaySize(cellSize, cellSize);
    });
    this.overlay.setPosition(width / 2, height / 2).setSize(width, height);
    this.panel.setPosition(width / 2, height / 2 - 4);
    this.panelTitle.setPosition(width / 2, height / 2 - 55);
    this.panelBody.setPosition(width / 2, height / 2 + 2);
    this.startButton.setPosition(width / 2, height / 2 + 72);
    this.startButtonText.setPosition(width / 2, height / 2 + 72);
    if (!this.running && this.player) this.placePlayerAtStart();
  }

  isTouchLayout() {
    return window.matchMedia("(pointer: coarse), (max-width: 760px)").matches;
  }

  placePlayerAtStart() {
    const centerX = this.arena.x + this.arena.width / 2;
    const centerY = this.arena.y + this.arena.height / 2;
    this.player.setPosition(centerX, centerY);
    this.player.body.reset(centerX, centerY);
    this.playerGlow.setPosition(centerX, centerY);
  }

  showIntro() {
    this.overlay.setVisible(true);
    this.panel.setVisible(true);
    this.panelTitle.setText("READY TO CAUSE CHAOS?");
    this.panelBody.setText("Keep moving. Flashing tiles are about to vanish. Stay on the floor for 45 seconds.");
    this.startButton.setVisible(true);
    this.startButtonText.setVisible(true);
    this.statusText.setText("READY?");
  }

  startRound() {
    if (this.running) return;
    this.elapsed = 0;
    this.remaining = GAME_DURATION;
    this.nextWaveAt = WAVE_INTERVAL;
    this.dashReadyAt = 0;
    this.finished = false;
    this.running = true;
    this.resetJoystick();
    this.tiles.forEach((tile) => this.setTileState(tile, "safe"));
    this.placePlayerAtStart();
    this.overlay.setVisible(false);
    this.panel.setVisible(false);
    this.startButton.setVisible(false);
    this.startButtonText.setVisible(false);
    this.statusText.setText("GO!");
    this.timerText.setText(String(GAME_DURATION));
  }

  setTileState(tile, state) {
    tile.state = state;
    if (state === "safe") {
      tile.setFillStyle(COLORS.safe, 1).setStrokeStyle(2, COLORS.safeEdge, 1).setAlpha(1);
    } else if (state === "warning") {
      tile.setFillStyle(COLORS.warning, 1).setStrokeStyle(3, 0xffe3a3, 1).setAlpha(1);
    } else {
      tile.setFillStyle(COLORS.gone, 1).setStrokeStyle(1, 0x26304b, 0.5).setAlpha(0.22);
    }
  }

  startWave() {
    const count = Phaser.Math.Between(3, 5);
    const ids = chooseWaveTiles(this.tiles, count);
    ids.forEach((id) => {
      const tile = this.tiles[id];
      this.setTileState(tile, "warning");
      this.tweens.add({
        targets: tile, alpha: { from: 1, to: 0.48 },
        duration: 160, yoyo: true, repeat: 2
      });
      this.time.delayedCall(WARNING_DURATION, () => {
        if (!this.running || tile.state !== "warning") return;
        const playerTile = tileIndexAt(this.player.x, this.player.y, this.arena, this.columns, this.rows);
        if (playerTile === tile.id) {
          this.endRound(false);
          return;
        }
        this.setTileState(tile, "gone");
        this.time.delayedCall(TILE_RECOVERY, () => {
          if (tile.state === "gone") this.setTileState(tile, "safe");
        });
      });
    });
    this.statusText.setText("MOVE!");
  }

  dash() {
    if (!this.running || this.time.now < this.dashReadyAt) return;
    const current = this.getMovementInput();
    if (current.x === 0 && current.y === 0) return;
    this.player.body.setVelocity(current.x * 520, current.y * 520);
    this.dashReadyAt = this.time.now + 1250;
    this.lastDashAt = this.time.now;
    this.cameras.main.shake(90, 0.002);
    this.time.delayedCall(180, () => {
      if (this.player?.body) this.player.body.setMaxVelocity(280, 280);
    });
  }

  getMovementInput() {
    const keyboardX = (this.cursors.right.isDown || this.keys.D.isDown ? 1 : 0) -
      (this.cursors.left.isDown || this.keys.A.isDown ? 1 : 0);
    const keyboardY = (this.cursors.down.isDown || this.keys.S.isDown ? 1 : 0) -
      (this.cursors.up.isDown || this.keys.W.isDown ? 1 : 0);
    const touch = this.moveInput || { x: 0, y: 0 };
    return normalizeVector(
      keyboardX || touch.x,
      keyboardY || touch.y
    );
  }

  update(_time, delta) {
    if (!this.running || this.finished) return;
    const dt = Math.min(delta, 40);
    this.elapsed += dt;
    this.remaining = Math.max(0, GAME_DURATION - this.elapsed / 1000);
    this.timerText.setText(String(Math.ceil(this.remaining)));
    const movement = this.getMovementInput();
    const speed = this.time.now < this.lastDashAt + 180 ? 520 : 205;
    this.player.body.setVelocity(movement.x * speed, movement.y * speed);
    const radius = 16;
    this.player.x = clamp(this.player.x, this.arena.x + radius, this.arena.x + this.arena.width - radius);
    this.player.y = clamp(this.player.y, this.arena.y + radius, this.arena.y + this.arena.height - radius);
    this.playerGlow.setPosition(this.player.x, this.player.y);
    this.playerGlow.setAlpha(0.1 + Math.sin(this.time.now / 140) * 0.035);

    if (this.elapsed >= this.nextWaveAt) {
      this.startWave();
      this.nextWaveAt += WAVE_INTERVAL;
    }
    const onTile = tileIndexAt(this.player.x, this.player.y, this.arena, this.columns, this.rows);
    if (onTile >= 0 && this.tiles[onTile].state === "gone") {
      this.endRound(false);
      return;
    }
    if (this.remaining <= 0) this.endRound(true);
  }

  endRound(won) {
    if (this.finished) return;
    this.finished = true;
    this.running = false;
    this.player.body.setVelocity(0, 0);
    const survived = Math.min(GAME_DURATION, Math.floor(this.elapsed / 1000));
    this.bestTime = Math.max(this.bestTime, survived);
    this.overlay.setVisible(true);
    this.panel.setVisible(true);
    this.panelTitle.setText(won ? "YOU SURVIVED!" : "YOU FELL!");
    this.panelBody.setText(won
      ? "45 seconds of pure chaos. You own this arena."
      : `You lasted ${survived} seconds. The floor got you this time. Ready for another round?`);
    this.startButton.setVisible(true);
    this.startButtonText.setText("PLAY AGAIN");
    this.startButtonText.setVisible(true);
    this.statusText.setText(won ? "CHAMPION" : "ELIMINATED");
  }
}

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: "game-container",
  backgroundColor: "#101426",
  scale: {
    mode: Phaser.Scale.RESIZE,
    autoCenter: Phaser.Scale.CENTER_BOTH
  },
  physics: {
    default: "arcade",
    arcade: { gravity: { x: 0, y: 0 }, debug: false }
  },
  input: { activePointers: 3 },
  render: { antialias: true, pixelArt: false, roundPixels: true },
  scene: [DontFallScene]
});

if (import.meta.hot) import.meta.hot.dispose(() => game.destroy(true));
