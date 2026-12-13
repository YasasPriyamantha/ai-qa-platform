/**
 * The platform folder (audit A16): where `playwright.config.ts`, `.env`, `config/`, `project-data/`
 * and `node_modules/` are read from, whatever the current folder is.
 */

import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

// This file must stay directly under src/ (dist/ when built): the platform folder is the one above it.
export const PLATFORM_ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
