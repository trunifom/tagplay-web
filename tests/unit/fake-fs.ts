import type { DirectoryHandleLike, FileHandleLike } from '../../src/adapters/fsa-adapter';

/** Shared in-memory file system for tests (same surface as the File System Access handles). */

/** In-memory file system with the same surface as a FileSystemDirectoryHandle (without resolve()). */
export type Tree = { [name: string]: Tree | string };

export function file(name: string, content: string, failWith?: Error): FileHandleLike {
  return {
    kind: 'file',
    name,
    getFile: async () => {
      if (failWith !== undefined) throw failWith;
      return new File([content], name, { type: 'audio/mpeg', lastModified: 1000 });
    },
  };
}

export function directory(name: string, tree: Tree, calls: string[] = []): DirectoryHandleLike {
  return {
    kind: 'directory',
    name,
    async *values() {
      for (const [childName, child] of Object.entries(tree)) {
        yield typeof child === 'string'
          ? file(childName, child)
          : directory(childName, child, calls);
      }
    },
    getDirectoryHandle: async (childName) => {
      calls.push(`dir:${childName}`);
      const child = tree[childName];
      if (child === undefined) throw new DOMException('missing', 'NotFoundError');
      if (typeof child === 'string') throw new DOMException('not a directory', 'TypeMismatchError');
      return directory(childName, child, calls);
    },
    getFileHandle: async (childName) => {
      calls.push(`file:${childName}`);
      const child = tree[childName];
      if (child === undefined) throw new DOMException('missing', 'NotFoundError');
      if (typeof child !== 'string') throw new DOMException('not a file', 'TypeMismatchError');
      return file(childName, child);
    },
  };
}
