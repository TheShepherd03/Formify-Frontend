export interface User {
  email: string;
  password?: string;
}

export interface AuthResponse {
  token?: string;
  user?: User;
  message?: string;
}

/** Shape returned by GET/PUT /users/profile. */
export interface UserProfile {
  id: string;
  email: string;
  name?: string;
  created_at: string;
}

export interface UpdateProfileDto {
  name?: string;
  email: string;
}

export interface ChangePasswordDto {
  currentPassword: string;
  newPassword: string;
}
