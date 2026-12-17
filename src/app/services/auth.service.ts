import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { Observable, catchError, tap, throwError } from 'rxjs';
import { API_URL } from '../core/api-url.token';
import { isDemoEmail } from '../core/demo';
import { toUserMessage } from '../core/http-error';
import { AuthResponse, User } from '../models/user.model';

const TOKEN_KEY = 'token';
const USER_KEY = 'user';

interface Session {
  token: string;
  user: User;
}

function readStoredSession(): Session | null {
  const token = localStorage.getItem(TOKEN_KEY);
  const rawUser = localStorage.getItem(USER_KEY);
  if (!token || !rawUser) {
    return null;
  }
  try {
    return { token, user: JSON.parse(rawUser) as User };
  } catch {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    return null;
  }
}

/**
 * Owns the JWT session. State lives in a signal and is mirrored to
 * localStorage so a refresh keeps the user signed in.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly apiUrl = inject(API_URL);

  private readonly session = signal<Session | null>(readStoredSession());

  readonly currentUser = computed(() => this.session()?.user ?? null);
  readonly isAuthenticated = computed(() => this.session() !== null);
  /** True while signed in to the shared demo account. */
  readonly isDemoUser = computed(() => isDemoEmail(this.session()?.user.email));

  signup(user: User): Observable<AuthResponse> {
    return this.http.post<AuthResponse>(`${this.apiUrl}/auth/signup`, user).pipe(
      tap((response) => this.storeSession(response)),
      catchError((error) => throwError(() => new Error(toUserMessage(error, 'Failed to sign up')))),
    );
  }

  login(email: string, password: string): Observable<AuthResponse> {
    return this.http.post<AuthResponse>(`${this.apiUrl}/auth/login`, { email, password }).pipe(
      tap((response) => this.storeSession(response)),
      catchError((error) => throwError(() => new Error(toUserMessage(error, 'Failed to log in')))),
    );
  }

  /** Signs in to the shared demo account; the session is stored like a normal login. */
  demoLogin(): Observable<AuthResponse> {
    return this.http.post<AuthResponse>(`${this.apiUrl}/auth/demo`, {}).pipe(
      tap((response) => this.storeSession(response)),
      catchError((error) =>
        throwError(() => new Error(toUserMessage(error, 'Could not open the demo. Please try again.'))),
      ),
    );
  }

  /** Clears the session and returns to the launch screen. */
  logout(): void {
    this.clearSession();
    void this.router.navigate(['/']);
  }

  /** Clears the session without navigating (used when the API rejects the token). */
  clearSession(): void {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    this.session.set(null);
  }

  /** Keeps the cached user in sync after a profile update. */
  updateStoredUser(user: User): void {
    const current = this.session();
    if (!current) {
      return;
    }
    localStorage.setItem(USER_KEY, JSON.stringify(user));
    this.session.set({ ...current, user });
  }

  getToken(): string | null {
    return this.session()?.token ?? null;
  }

  private storeSession(response: AuthResponse): void {
    if (!response.token || !response.user) {
      return;
    }
    localStorage.setItem(TOKEN_KEY, response.token);
    localStorage.setItem(USER_KEY, JSON.stringify(response.user));
    this.session.set({ token: response.token, user: response.user });
  }
}
