/** Invalida incluso un cambio A → B → A antes de que React vuelva a renderizar. */
export class OffcutContext {
  private generation = 0;
  invalidate() { this.generation++; }
  capture() { return this.generation; }
  current(snapshot: number) { return snapshot === this.generation; }
}

/** Capturar antes de confirmar y validar antes de transmitir y al recibir respuesta. */
export function captureOffcutAction(context: OffcutContext, session: { sessionSnapshot(): number | null; isSessionSnapshotCurrent(snapshot: number | null): boolean }, allowed: () => boolean) {
  const scope = context.capture();
  const identity = session.sessionSnapshot();
  return () => context.current(scope) && session.isSessionSnapshotCurrent(identity) && allowed();
}

/** La confirmación puede ejecutar código que cambie empresa o sesión. */
export function confirmOffcutAction<T>(current: () => boolean, confirm: () => boolean, send: () => Promise<T>): Promise<T> | null {
  if (!current() || !confirm() || !current()) return null;
  return send();
}
