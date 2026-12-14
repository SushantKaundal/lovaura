export type LogLevel = 'debug' | 'info' | 'warn' | 'error';
export type LogFields = Record<string, string | number | boolean | null | undefined>;

export type Logger = {
  level: LogLevel;
  debug(msg: string, fields?: LogFields): void;
  info(msg: string, fields?: LogFields): void;
  warn(msg: string, fields?: LogFields): void;
  error(msg: string, fields?: LogFields): void;
};

const ORDER: Record<LogLevel, number> = { debug: 10, info: 20, warn: 30, error: 40 };

/**
 * Structured JSON-lines logger. Callers pass only safe scalar fields (ids, codes, status, durations):
 * never request bodies, query strings, headers, cookies, tokens or connection strings.
 */
export function createLogger(options: { level?: LogLevel; sink?: (line: string) => void } = {}): Logger {
  const level = options.level ?? 'info';
  const sink = options.sink ?? ((line: string) => process.stdout.write(`${line}\n`));
  const emit = (lvl: LogLevel) => (msg: string, fields: LogFields = {}) => {
    if (ORDER[lvl] < ORDER[level]) return;
    sink(JSON.stringify({ time: new Date().toISOString(), level: lvl, msg, ...fields }));
  };
  return { level, debug: emit('debug'), info: emit('info'), warn: emit('warn'), error: emit('error') };
}

/** Removes credentials from URLs ("scheme://user:pass@host" → "scheme://[redacted]@host") and caps length. */
export function redact(text: string, max = 2000): string {
  const cleaned = text.replace(/\b([a-z][a-z0-9+.-]*:\/\/)[^\s/@]+@/gi, '$1[redacted]@');
  return cleaned.length > max ? `${cleaned.slice(0, max)}…` : cleaned;
}
