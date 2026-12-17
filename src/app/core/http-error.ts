import { HttpErrorResponse } from '@angular/common/http';

export const SERVER_UNREACHABLE_MESSAGE =
  "We can't reach the Formify server right now. Please check your connection and try again.";

export const SERVER_ERROR_MESSAGE =
  'The Formify server ran into a problem. Please try again in a moment.';

/**
 * Turns any error coming out of HttpClient into a short message that can be
 * shown to the user. Network failures (status 0) and 5xx responses get a
 * friendly generic text; 4xx responses surface the API's own message when it
 * has one, otherwise the supplied fallback.
 */
export function toUserMessage(error: unknown, fallback: string): string {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 0) {
      return SERVER_UNREACHABLE_MESSAGE;
    }
    if (error.status >= 500) {
      return SERVER_ERROR_MESSAGE;
    }
    const apiMessage = (error.error as { message?: unknown } | null)?.message;
    if (Array.isArray(apiMessage) && apiMessage.length > 0) {
      return apiMessage.join('. ');
    }
    if (typeof apiMessage === 'string' && apiMessage.trim()) {
      return apiMessage;
    }
    return fallback;
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}
