import { API_BASE_PATH } from '@lovaura/contracts';
import { ApiStatus } from './api-status';

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col items-center justify-center gap-4 px-6 text-center">
      <p className="text-sm font-semibold tracking-[0.3em] text-[var(--color-accent)] uppercase">Lovaura</p>
      <h1 className="text-4xl font-semibold">Digital wedding invitations</h1>
      <p className="text-base opacity-80">Coming soon. This is the foundation placeholder.</p>
      <p className="text-xs opacity-60">
        API base: <code>{API_BASE_PATH}</code>
      </p>
      <ApiStatus />
    </main>
  );
}
