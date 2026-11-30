import type { RootInfo } from './media-controller';
import type { TagPlayError } from '../domain/errors';
import { err, ok } from '../domain/result';
import type { Result } from '../domain/result';

export interface MediaAccessDeps {
  controller: {
    listRoots(): Promise<Result<RootInfo[]>>;
    renewAccess(id: string): Promise<Result<void>>;
  };
}

export interface AccessStatus {
  /** Media folders that currently need the user's permission (`prompt` or `denied`). */
  needing: RootInfo[];
  total: number;
}

export type AccessListener = (status: AccessStatus) => void;

/**
 * Watches the permission state of the remembered media folders. Chrome often forgets a folder permission
 * after a restart, and only a tap can renew it. The monitor lets the UI show ONE banner ("2 folders need
 * permission") with ONE button that renews all of them, instead of a failed scan later.
 */
export class MediaAccessMonitor {
  private readonly listeners = new Set<AccessListener>();
  private last: AccessStatus = { needing: [], total: 0 };

  constructor(private readonly deps: MediaAccessDeps) {}

  current(): AccessStatus {
    return this.last;
  }

  subscribe(listener: AccessListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /** Re-reads the permission state (startup, when the app becomes visible again, after a failed scan). */
  async check(): Promise<Result<AccessStatus>> {
    const roots = await this.deps.controller.listRoots();
    if (!roots.ok) return roots;
    this.last = {
      needing: roots.value.filter((root) => root.access === 'prompt' || root.access === 'denied'),
      total: roots.value.length,
    };
    for (const listener of [...this.listeners]) listener(this.last);
    return ok(this.last);
  }

  /**
   * Renews every folder that needs it. Must run inside one click: the browser only shows permission prompts
   * for a fresh tap. Returns the first error (the others are still tried), `ok` when all succeeded.
   */
  async renewAll(): Promise<Result<void>> {
    let firstError: TagPlayError | null = null;
    for (const root of this.last.needing) {
      const renewed = await this.deps.controller.renewAccess(root.id);
      if (!renewed.ok) firstError ??= renewed.error;
    }
    const checked = await this.check();
    if (firstError !== null) return err(firstError);
    return checked.ok ? ok(undefined) : checked;
  }
}
