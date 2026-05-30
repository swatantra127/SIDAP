import React from 'react';
import { Navigate } from 'react-router-dom';
import { auth } from '../utils/auth';

interface ProtectedRouteProps {
  children: React.ReactNode;
}

/**
 * Protected Route Component
 * Redirects to login if user doesn't have valid JWT token
 */
export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ children }) => {
  if (!auth.isAuthenticated()) {
    // No access token - redirect to login
    return <Navigate to="/login" replace />;
  }

  // Has access token - render the protected page
  return <>{children}</>;
};
