import { HttpErrorResponse } from '@angular/common/http';
import { SERVER_ERROR_MESSAGE, SERVER_UNREACHABLE_MESSAGE, toUserMessage } from './http-error';

describe('toUserMessage', () => {
  it('explains that the server is unreachable for network errors', () => {
    expect(toUserMessage(new HttpErrorResponse({ status: 0 }), 'fallback')).toBe(SERVER_UNREACHABLE_MESSAGE);
  });

  it('uses a generic message for server errors', () => {
    expect(toUserMessage(new HttpErrorResponse({ status: 503 }), 'fallback')).toBe(SERVER_ERROR_MESSAGE);
  });

  it('surfaces the API message for client errors', () => {
    const error = new HttpErrorResponse({ status: 400, error: { message: 'Email already exists' } });
    expect(toUserMessage(error, 'fallback')).toBe('Email already exists');
  });

  it('joins validation message arrays', () => {
    const error = new HttpErrorResponse({ status: 400, error: { message: ['a is bad', 'b is bad'] } });
    expect(toUserMessage(error, 'fallback')).toBe('a is bad. b is bad');
  });

  it('falls back when there is nothing useful', () => {
    expect(toUserMessage(new HttpErrorResponse({ status: 404 }), 'fallback')).toBe('fallback');
    expect(toUserMessage('weird', 'fallback')).toBe('fallback');
  });
});
