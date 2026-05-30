/**
 * Authentication Utilities
 * Manages JWT tokens for user authentication
 * 
 * SECURITY NOTE:
 * - Access token stored IN MEMORY (not localStorage) for XSS protection
 * - Refresh token in localStorage (less ideal, but practical)
 * - For maximum security, use HttpOnly cookies (requires backend changes)
 */

// In-memory storage for access token (cleared on page refresh)
let accessTokenMemory: string | null = null;

export const auth = {
  /**
   * Check if user is authenticated (has valid access token)
   */
  isAuthenticated: (): boolean => {
    // Check memory first (more secure)
    if (accessTokenMemory) return true;
    
    // Fallback: Check if we have refresh token to get new access token
    const refreshToken = localStorage.getItem('refresh_token');
    return !!refreshToken;
  },

  /**
   * Get current access token (from memory - XSS safe!)
   */
  getAccessToken: (): string | null => {
    return accessTokenMemory;
  },

  /**
   * Get refresh token (from localStorage)
   * NOTE: Less secure, but practical. Consider HttpOnly cookies in production.
   */
  getRefreshToken: (): string | null => {
    return localStorage.getItem('refresh_token');
  },

  /**
   * Store tokens after login
   * - Access token: Memory only (cleared on refresh)
   * - Refresh token: localStorage (can get new access token)
   */
  setTokens: (accessToken: string, refreshToken: string): void => {
    accessTokenMemory = accessToken;  // In memory (XSS safe!)
    localStorage.setItem('refresh_token', refreshToken);  // Persistent
  },

  /**
   * Update access token (after refresh)
   */
  setAccessToken: (accessToken: string): void => {
    accessTokenMemory = accessToken;
  },

  /**
   * Clear all auth data (logout)
   */
  clearAuth: (): void => {
    accessTokenMemory = null;  // Clear memory
    localStorage.removeItem('refresh_token');
    localStorage.removeItem('user');
  },

  /**
   * Get stored user info
   */
  getUser: (): any => {
    const userStr = localStorage.getItem('user');
    return userStr ? JSON.parse(userStr) : null;
  },

  /**
   * Store user info
   */
  setUser: (user: any): void => {
    localStorage.setItem('user', JSON.stringify(user));
  },

  /**
   * Logout user (clear tokens and redirect)
   */
  logout: async (): Promise<void> => {
    try {
      // Optional: Call logout API to invalidate refresh token on server
      const refreshToken = auth.getRefreshToken();
      if (refreshToken) {
        await fetch('/api/v1/auth/logout', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refresh_token: refreshToken }),
        });
      }
    } catch (err) {
      console.error('Logout API call failed:', err);
    } finally {
      auth.clearAuth();
      window.location.href = '/login';
    }
  },
};
