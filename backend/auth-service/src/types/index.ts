export interface User {
  id: string;
  email: string;
  password_hash?: string;
  first_name?: string;
  last_name?: string;
  is_active: boolean;
  is_verified: boolean;
  email_verified_at?: Date;
  two_factor_enabled: boolean;
  two_factor_secret?: string;
  created_at: Date;
  updated_at: Date;
  last_login_at?: Date;
}

export interface Role {
  id: string;
  name: string;
  description?: string;
  created_at: Date;
}

export interface Permission {
  id: string;
  name: string;
  resource: string;
  action: string;
  description?: string;
  created_at: Date;
}

export interface ApiKey {
  id: string;
  key_hash: string;
  key_prefix: string;
  name: string;
  user_id: string;
  role_id?: string;
  is_active: boolean;
  expires_at?: Date;
  last_used_at?: Date;
  created_at: Date;
}

export interface RefreshToken {
  id: string;
  user_id: string;
  token: string;
  expires_at: Date;
  is_revoked: boolean;
  ip_address?: string;
  user_agent?: string;
  created_at: Date;
}

export interface OAuthProvider {
  id: string;
  user_id: string;
  provider: 'google' | 'github';
  provider_user_id: string;
  access_token?: string;
  refresh_token?: string;
  token_expires_at?: Date;
  profile_data?: any;
  created_at: Date;
  updated_at: Date;
}

export interface AuditLog {
  id: string;
  user_id?: string;
  action: string;
  resource?: string;
  resource_id?: string;
  ip_address?: string;
  user_agent?: string;
  status: 'success' | 'failure';
  metadata?: any;
  created_at: Date;
}

export interface JWTPayload {
  userId: string;
  email: string;
  roles: string[];
  type: 'access' | 'refresh';
  // Note: permissions are NO LONGER in JWT to keep tokens small
  // Use permissionService.getUserPermissions() to fetch permissions with caching
}

export interface RegisterRequest {
  email: string;
  password: string;
  first_name?: string;
  last_name?: string;
}

export interface LoginRequest {
  email: string;
  password: string;
  two_factor_code?: string;
}

export interface TokenResponse {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  token_type: 'Bearer';
}

export interface UserWithRoles extends User {
  roles: Role[];
  permissions: Permission[];
}

export interface CreateApiKeyRequest {
  name: string;
  role_name?: string;
  expires_in_days?: number;
}

export interface ApiKeyResponse {
  id: string;
  key: string; // Only returned once on creation
  key_prefix: string;
  name: string;
  expires_at?: Date;
  created_at: Date;
}
