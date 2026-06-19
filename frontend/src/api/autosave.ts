import type { Command } from '@/editor/commands';
import type { SceneState } from '@/editor/scene';
import { api, ApiError } from './client';

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'offline' | 'conflict';

interface AutosaveHooks {
  getScene: () => SceneState;
  setVersion: (v: number) => void;
  onStatus: (s: SaveStatus) => void;
  onConflict: () => void; // server moved ahead; caller reloads/syncs
}

const DEBOUNCE_MS = 700;
const MAX_BATCH = 25;
const HEARTBEAT_MS = 5000; // guarantee positions persist at least every 5s

/**
 * Batches committed commands and flushes them to POST /commands with optimistic
 * concurrency. The server stores `doc` verbatim and advances the version; on a
 * 409 the local copy is stale, so we surface a conflict for the caller to
 * reload. This is the durable "store your mockup" path.
 */
export class Autosave {
  private pending: Command[] = [];
  private timer: ReturnType<typeof setTimeout> | null = null;
  private inflight = false;
  // Heartbeat: flush at least every 5s so a refresh always restores positions.
  private heartbeat = setInterval(() => void this.flush(), HEARTBEAT_MS);

  constructor(
    private projectId: string,
    private hooks: AutosaveHooks,
  ) {}

  /** Stop timers (call before discarding this instance). */
  stop(): void {
    clearInterval(this.heartbeat);
    if (this.timer) clearTimeout(this.timer);
  }

  /** Queue a committed command for persistence. */
  enqueue(cmd: Command): void {
    this.pending.push(cmd);
    if (this.pending.length >= MAX_BATCH) {
      void this.flush();
    } else {
      this.schedule();
    }
  }

  private schedule(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), DEBOUNCE_MS);
  }

  /** Force a flush (e.g. on blur/unload). */
  async flush(): Promise<void> {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    if (this.inflight || this.pending.length === 0) return;

    const scene = this.hooks.getScene();
    const batch = this.pending;
    this.pending = [];
    this.inflight = true;
    this.hooks.onStatus('saving');

    try {
      const res = await api.appendCommands(this.projectId, {
        expectedVersion: scene.version,
        commands: batch,
        doc: scene,
      });
      this.hooks.setVersion(res.version);
      this.hooks.onStatus('saved');
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        // Stale version — re-queue nothing; let the caller reconcile.
        this.hooks.onStatus('conflict');
        this.hooks.onConflict();
      } else {
        // Transient — requeue at the front and retry shortly.
        this.pending = batch.concat(this.pending);
        this.hooks.onStatus('offline');
        this.schedule();
      }
    } finally {
      this.inflight = false;
    }
  }
}
