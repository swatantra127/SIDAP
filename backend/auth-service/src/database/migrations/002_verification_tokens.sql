-- Migration: Add verification_tokens table for email verification and password reset
-- This replaces the email_verification_tokens table with a more flexible approach

-- Drop the old email_verification_tokens table if it exists
DROP TABLE IF EXISTS email_verification_tokens CASCADE;

-- Create new verification_tokens table
CREATE TABLE IF NOT EXISTS verification_tokens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE NOT NULL,
    token VARCHAR(255) UNIQUE NOT NULL,
    type VARCHAR(50) NOT NULL, -- 'email_verification' or 'password_reset'
    expires_at TIMESTAMP NOT NULL,
    used BOOLEAN DEFAULT false,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create partial unique index to ensure one active token per user per type
CREATE UNIQUE INDEX idx_unique_active_token 
    ON verification_tokens(user_id, type, used) 
    WHERE used = false;

-- Indexes for performance
CREATE INDEX idx_verification_tokens_user_id ON verification_tokens(user_id);
CREATE INDEX idx_verification_tokens_token ON verification_tokens(token);
CREATE INDEX idx_verification_tokens_type ON verification_tokens(type);
CREATE INDEX idx_verification_tokens_expires_at ON verification_tokens(expires_at);
CREATE INDEX idx_verification_tokens_used ON verification_tokens(used);

-- Comment
COMMENT ON TABLE verification_tokens IS 'Stores tokens for email verification and password reset';
COMMENT ON COLUMN verification_tokens.type IS 'Type of token: email_verification or password_reset';
COMMENT ON COLUMN verification_tokens.used IS 'Whether the token has been used';
