import { constants } from "node:fs";
import { open } from "node:fs/promises";

export async function readSmallFile(name: string) {
  let handle;
  try {
    handle = await open(name, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    const stat = await handle.stat();
    if (!stat.isFile() || stat.size > 512 * 1024) throw new Error("unsupported_file");
    const buffer = Buffer.alloc(512 * 1024 + 1);
    let size = 0;
    while (size < buffer.length) {
      const { bytesRead } = await handle.read(buffer, size, buffer.length - size, null);
      if (!bytesRead) break;
      size += bytesRead;
    }
    if (size === buffer.length) throw new Error("unsupported_file");
    return buffer.toString("utf8", 0, size);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw new Error(`Could not inspect regular file ${name}.`);
  } finally { await handle?.close(); }
}
