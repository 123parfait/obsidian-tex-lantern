// The tasks whose answer was taken a moment ago, kept so that Ctrl+Z can give them back as they were (ready at their
// request, with the answers they had), and Ctrl+Y can take them again. Only the last few; only in memory.
import type { Task } from "../tasks/types";
import type { TaskBoard } from "../tasks/board";
import type { Talks } from "../discuss/talks";

/** The last answers taken that an undo can still give back (older ones: the request comes back as a line not sent yet). */
const KEEP = 20;

export class TakeStash {
  private gone = new Map<number, Task>();
  constructor(private board: TaskBoard, private talks: Talks, private answerOf: (t: Task) => string) {}

  /** A task left the board: if its answer was ready, it may come back by an undo. */
  remember(t: Task) {
    if (t.state !== "ready") return;
    this.gone.delete(t.id);
    this.gone.set(t.id, t);
    if (this.gone.size > KEEP) this.gone.delete(this.gone.keys().next().value as number);
  }

  /** Ctrl+Z gave back its request: the task is ready there again, its round not taken any more. */
  untake(id: number): boolean {
    const t = this.gone.get(id);
    this.gone.delete(id);
    if (!t || !this.board.putBack(t)) return false;
    this.talks.untaken(t.talk, id);
    return true;
  }

  /** Ctrl+Y: taken again. */
  retake(id: number) {
    const t = this.board.get(id);
    if (!t) return;
    this.talks.taken(t.talk, id, this.answerOf(t));
    this.board.remove(id);
  }
}
