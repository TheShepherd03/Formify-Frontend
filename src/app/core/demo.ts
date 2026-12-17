/** Email of the shared account behind the "Try the demo" button (see POST /auth/demo). */
export const DEMO_EMAIL = 'demo@formify.app';

export function isDemoEmail(email: string | null | undefined): boolean {
  return (email ?? '').trim().toLowerCase() === DEMO_EMAIL;
}
