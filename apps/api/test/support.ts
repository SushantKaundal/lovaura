import { createLogger, type Logger } from '../src/http/logger.js';

/** A logger that records lines instead of printing them, so tests can assert on log content. */
export function captureLogger(level: Logger['level'] = 'info'): Logger & { lines: string[]; text(): string } {
  const lines: string[] = [];
  const logger = createLogger({ level, sink: (line) => lines.push(line) });
  return Object.assign(logger, { lines, text: () => lines.join('\n') });
}
