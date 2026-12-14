import 'express-session';

declare module 'express-session' {
  interface SessionData {
    /** Signed-in owner. Absent for anonymous sessions (which exist only to hold a CSRF token). */
    userId?: string;
    /** When the owner signed in (ms since epoch); sessions end 7 days after this, however active. */
    authAt?: number;
    /** Session-bound CSRF token, rotated whenever the session id rotates. */
    csrfToken?: string;
  }
}
