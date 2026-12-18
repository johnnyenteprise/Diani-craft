// Undo / Redo snapshot history manager (coalesces each drag stroke into one step)

export class HistoryManager {
  constructor(limit = 80) {
    this.limit = limit;
    this.undoStack = [];
    this.redoStack = [];
  }

  static snapshot(pattern) {
    return {
      width: pattern.width,
      height: pattern.height,
      gaugeRatio: pattern.gaugeRatio,
      palette: pattern.palette.map((c) => ({ ...c })),
      colorGrid: pattern.colorGrid.slice(),
      stitchGrid: pattern.stitchGrid.slice(),
    };
  }

  static apply(pattern, snap) {
    pattern.width = snap.width;
    pattern.height = snap.height;
    pattern.gaugeRatio = snap.gaugeRatio;
    pattern.palette = snap.palette.map((c) => ({ ...c }));
    pattern.colorGrid = snap.colorGrid.slice();
    pattern.stitchGrid = snap.stitchGrid.slice();
  }

  clear() {
    this.undoStack = [];
    this.redoStack = [];
  }

  push(pattern) {
    this.undoStack.push(HistoryManager.snapshot(pattern));
    if (this.undoStack.length > this.limit) {
      this.undoStack.shift();
    }
    this.redoStack = [];
  }

  get canUndo() {
    return this.undoStack.length > 0;
  }

  get canRedo() {
    return this.redoStack.length > 0;
  }

  undo(pattern) {
    if (!this.canUndo) return false;
    this.redoStack.push(HistoryManager.snapshot(pattern));
    const prev = this.undoStack.pop();
    HistoryManager.apply(pattern, prev);
    return true;
  }

  redo(pattern) {
    if (!this.canRedo) return false;
    this.undoStack.push(HistoryManager.snapshot(pattern));
    const next = this.redoStack.pop();
    HistoryManager.apply(pattern, next);
    return true;
  }
}
