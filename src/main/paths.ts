import { app } from 'electron';
import path from 'path';
import fs from 'fs';

export interface AppPaths {
  userData: string;
  dbPath: string;
  assetsDir: string;
  backgroundsDir: string;
  fontsDir: string;
  brandsDir: string;
  exportsDir: string;
  thumbnailsDir: string;
  musicDir: string;
  backupsDir: string;
  tempDir: string;
}

let cachedPaths: AppPaths | null = null;

export function getAppPaths(): AppPaths {
  if (cachedPaths) return cachedPaths;

  const userData = app.getPath('userData');
  const assetsDir = path.join(userData, 'assets');
  const paths: AppPaths = {
    userData,
    dbPath: path.join(userData, 'quoteforge.db'),
    assetsDir,
    backgroundsDir: path.join(assetsDir, 'backgrounds'),
    fontsDir: path.join(assetsDir, 'fonts'),
    brandsDir: path.join(assetsDir, 'brands'),
    exportsDir: path.join(userData, 'exports'),
    thumbnailsDir: path.join(userData, 'thumbnails'),
    musicDir: path.join(assetsDir, 'music'),
    backupsDir: path.join(userData, 'backups'),
    tempDir: path.join(userData, 'temp'),
  };

  for (const dir of Object.values(paths)) {
    if (dir !== paths.dbPath && !fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }

  cachedPaths = paths;
  return paths;
}

/**
 * Converts a stored relative asset path (e.g. "backgrounds/foo.png") or absolute path
 * into an absolute path on disk.
 */
export function resolveAssetPath(relOrAbs: string): string {
  if (!relOrAbs) return '';
  if (relOrAbs.startsWith('builtin://') || relOrAbs.startsWith('data:')) {
    return relOrAbs;
  }
  if (path.isAbsolute(relOrAbs)) {
    return relOrAbs;
  }
  const { userData } = getAppPaths();
  return path.join(userData, relOrAbs);
}

/**
 * Converts an absolute path inside userData to a relative path for portable SQLite storage.
 */
export function toRelativeAssetPath(absPath: string): string {
  const { userData } = getAppPaths();
  const rel = path.relative(userData, absPath);
  if (!rel.startsWith('..') && !path.isAbsolute(rel)) {
    return rel.replace(/\\/g, '/');
  }
  return absPath;
}
