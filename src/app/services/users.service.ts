import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API_URL } from '../core/api-url.token';
import { ChangePasswordDto, UpdateProfileDto, UserProfile } from '../models/user.model';

/** Profile endpoints for the signed-in user. */
@Injectable({ providedIn: 'root' })
export class UsersService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = inject(API_URL);

  getProfile(): Observable<UserProfile> {
    return this.http.get<UserProfile>(`${this.apiUrl}/users/profile`);
  }

  updateProfile(profile: UpdateProfileDto): Observable<UserProfile> {
    return this.http.put<UserProfile>(`${this.apiUrl}/users/profile`, profile);
  }

  changePassword(data: ChangePasswordDto): Observable<{ message?: string }> {
    return this.http.post<{ message?: string }>(`${this.apiUrl}/users/change-password`, data);
  }
}
