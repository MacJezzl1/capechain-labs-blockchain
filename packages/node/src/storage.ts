import fs from 'node:fs';
import path from 'node:path';
import type { Block } from '@capechain/chain';

export class ChainStorage {
  private readonly filePath: string;
  private readonly dataDir: string;

  constructor(dataDir: string) {
    this.dataDir = dataDir;
    this.filePath = path.join(dataDir, 'chain.json');
  }

  exists(): boolean {
    return fs.existsSync(this.filePath);
  }

  loadBlocks(): Block[] | null {
    try {
      if (!fs.existsSync(this.filePath)) return null;
      const raw = fs.readFileSync(this.filePath, 'utf-8');
      const parsed = JSON.parse(raw) as { blocks?: Block[] };
      if (!Array.isArray(parsed.blocks) || parsed.blocks.length === 0) {
        return null;
      }
      return parsed.blocks;
    } catch (err) {
      console.error('[storage] Failed to load chain.json:', err);
      return null;
    }
  }

  saveBlocks(blocks: Block[]): void {
    fs.mkdirSync(this.dataDir, { recursive: true });
    const tmpPath = `${this.filePath}.tmp`;
    fs.writeFileSync(
      tmpPath,
      JSON.stringify({ updatedAt: Date.now(), blocks }, null, 2),
      'utf-8'
    );
    fs.renameSync(tmpPath, this.filePath);
  }
}
