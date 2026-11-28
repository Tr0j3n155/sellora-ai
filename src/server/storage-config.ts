import path from 'path'

/** Absolute path of the public/ directory (local storage fallback root). Resolved relative to the project root at runtime. */
export const PUBLIC_DIR = path.join(process.cwd(), 'public')
