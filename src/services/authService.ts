// src/services/authService.ts
'use server';

// This is a SENSITIVE service. In a real app, use robust crypto libraries (e.g., bcrypt, argon2)
// and proper JWT libraries (e.g., jsonwebtoken).

/**
 * Simulates hashing a password.
 * In a real app, use bcrypt or argon2.
 */
export async function hashPassword(password: string): Promise<string> {
  // DO NOT USE THIS IN PRODUCTION. This is a highly insecure mock.
  console.warn("[SECURITY_WARN] Using mock password hashing. Replace with bcrypt or argon2 for production.");
  return `${password}_hashed_simulated_${Math.random().toString(36).substring(7)}`;
}

/**
 * Simulates verifying a password against a hash.
 * In a real app, use the corresponding verification function from your hashing library.
 */
export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  // DO NOT USE THIS IN PRODUCTION.
  console.warn("[SECURITY_WARN] Using mock password verification.");
  return hash.startsWith(`${password}_hashed_simulated_`);
}

/**
 * Simulates generating a JWT token.
 * In a real app, use a library like 'jsonwebtoken'.
 */
export async function generateToken(userId: string, email: string, role: string): Promise<string> {
  // DO NOT USE THIS IN PRODUCTION. This is a highly insecure mock.
  console.warn("[SECURITY_WARN] Using mock token generation. Replace with a proper JWT library for production.");
  const payload = { sub: userId, email, role, iat: Date.now() };
  // Simulate Base64 encoding (not a real JWT structure)
  return `simulated_jwt_header.${Buffer.from(JSON.stringify(payload)).toString('base64')}.simulated_signature`;
}

/**
 * Simulates verifying a JWT token.
 * In a real app, use a library like 'jsonwebtoken' and verify the signature with a secret key.
 */
export async function verifyToken(token: string): Promise<{ userId: string; email: string; role: string } | null> {
  // DO NOT USE THIS IN PRODUCTION.
  console.warn("[SECURITY_WARN] Using mock token verification.");
  if (!token.startsWith('simulated_jwt_header.')) {
    return null;
  }
  try {
    const payloadBase64 = token.split('.')[1];
    if (!payloadBase64) return null;
    const payload = JSON.parse(Buffer.from(payloadBase64, 'base64').toString('utf-8'));
    return { userId: payload.sub, email: payload.email, role: payload.role };
  } catch (error) {
    console.error("[AUTH_SERVICE_ERROR] Mock token verification failed:", error);
    return null;
  }
}
