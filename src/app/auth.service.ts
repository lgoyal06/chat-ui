import { Injectable, computed, signal } from '@angular/core';

export interface AppUser {
  username: string;
  displayName: string;
  roles: string[];
}

export const ROLE_ADMIN = 'ROLE_ADMIN';
export const ROLE_CRUD_LL_SETTINGS = 'ROLE_CRUD_LL_SETTINGS';

/**
 * DUMMY auth for local development only.
 * Users are hard-coded in the UI; replace with a real backend login (Spring Security + JWT/session) later.
 */
const DUMMY_USERS: Record<string, { password: string; user: AppUser }> = {
  admin: {
    password: 'admin',
    user: { username: 'admin', displayName: 'Admin', roles: ['ROLE_USER', ROLE_ADMIN, ROLE_CRUD_LL_SETTINGS] }
  },
  normal_user: {
    password: 'normal',
    user: { username: 'normal_user', displayName: 'Normal User', roles: ['ROLE_USER'] }
  }
};

@Injectable({ providedIn: 'root' })
export class AuthService {
  /** Kept in memory only: every app start / page refresh begins at the login page. */
  readonly user = signal<AppUser | null>(null);
  readonly isLoggedIn = computed(() => this.user() !== null);

  /** LLM settings require BOTH roles. */
  readonly canManageLlmSettings = computed(() =>
    this.hasAllRoles(ROLE_ADMIN, ROLE_CRUD_LL_SETTINGS));

  /** Intent review (Settings > Intent review): admin role. */
  readonly canReviewIntents = computed(() => this.hasAllRoles(ROLE_ADMIN));

  /** Refund rules (Settings): admin role. */
  readonly canManageReferenceData = computed(() => this.hasAllRoles(ROLE_ADMIN));

  /** Show the Settings menu if the user may open at least one settings page. */
  readonly hasAnySettings = computed(() => this.canManageLlmSettings() || this.canReviewIntents() || this.canManageReferenceData());

  login(username: string, password: string): boolean {
    const entry = DUMMY_USERS[username.trim()];
    if (!entry || entry.password !== password) return false;
    this.user.set(entry.user);
    return true;
  }

  logout(): void {
    this.user.set(null);
  }

  hasAllRoles(...roles: string[]): boolean {
    const mine = this.user()?.roles ?? [];
    return roles.every(r => mine.includes(r));
  }
}
