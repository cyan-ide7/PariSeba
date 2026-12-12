import {
  LogoutBodySchema,
  LogoutResponseSchema,
  OtpRequestBodySchema,
  OtpRequestResponseSchema,
  OtpVerifyBodySchema,
  RefreshTokenBodySchema,
} from '@pariseva/shared';
import { Router } from 'express';
import { HttpError } from '../../middleware/errorHandler.js';
import type { AuthStore } from '../../repositories/authStore.js';
import {
  issueSessionTokens,
  REFRESH_TOKEN_TTL_MS,
  toUserSummary,
} from '../../services/authHelpers.js';
import {
  generateOtp,
  generateRefreshToken,
  sha256Hex,
  signAccessToken,
  verifySha256Hex,
} from '../../services/crypto.js';
import type { SmsSender } from '../../services/sms.js';

const OTP_EXPIRY_SECONDS = 300;
const OTP_RESEND_COOLDOWN_SECONDS = 30;
const OTP_RATE_LIMIT_MAX_REQUESTS = 5;
const OTP_RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000;
const OTP_MAX_VERIFY_ATTEMPTS = 5;

export interface AuthRouterDeps {
  authStore: AuthStore;
  smsSender: SmsSender;
  jwtSecret: string;
}

export function createAuthRouter(deps: AuthRouterDeps): Router {
  const router = Router();
  const { authStore, smsSender, jwtSecret } = deps;

  router.post('/otp/request', async (req, res, next) => {
    try {
      const { phone, role } = OtpRequestBodySchema.parse(req.body);
      const now = Date.now();
      const windowStart = new Date(now - OTP_RATE_LIMIT_WINDOW_MS);

      const recentCount = await authStore.countRecentOtpRequests(phone, windowStart);
      if (recentCount >= OTP_RATE_LIMIT_MAX_REQUESTS) {
        throw new HttpError(
          429,
          'OTP_RATE_LIMITED',
          'Too many OTP requests. Please try again later.',
        );
      }

      const otp = generateOtp();
      const codeHash = sha256Hex(otp);
      const expiresAt = new Date(now + OTP_EXPIRY_SECONDS * 1000);

      await authStore.createOtpRequest({
        phone,
        role,
        codeHash,
        expiresAt,
      });

      await smsSender.sendOtp(phone, otp);

      const payload = OtpRequestResponseSchema.parse({
        expiresInSeconds: OTP_EXPIRY_SECONDS,
        resendCooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
      });
      res.status(200).json(payload);
    } catch (error) {
      next(error);
    }
  });

  router.post('/otp/verify', async (req, res, next) => {
    try {
      const { phone, otp, role, preferredLanguage } = OtpVerifyBodySchema.parse(req.body);
      const now = new Date();

      const otpRecord = await authStore.findLatestActiveOtpRequest(phone, role);
      if (!otpRecord) {
        throw new HttpError(401, 'INVALID_OTP', 'Invalid or missing OTP request');
      }

      if (otpRecord.expiresAt.getTime() <= now.getTime()) {
        throw new HttpError(401, 'OTP_EXPIRED', 'OTP has expired. Please request a new code.');
      }

      if (otpRecord.attempts >= OTP_MAX_VERIFY_ATTEMPTS) {
        throw new HttpError(
          429,
          'OTP_MAX_ATTEMPTS',
          'Maximum OTP verification attempts exceeded. Please request a new code.',
        );
      }

      if (!verifySha256Hex(otp, otpRecord.codeHash)) {
        await authStore.incrementOtpAttempts(otpRecord.id);
        throw new HttpError(401, 'INVALID_OTP', 'Invalid OTP code');
      }

      await authStore.consumeOtpRequest(otpRecord.id, now);

      let user = await authStore.findUserByPhone(phone);
      let isNewUser = false;

      if (!user) {
        user = await authStore.createMobileUser({
          phone,
          role,
          preferredLanguage,
        });
        isNewUser = true;
      } else {
        if (user.primaryRole !== role) {
          throw new HttpError(
            403,
            'ROLE_MISMATCH',
            'This mobile number is registered under a different account type.',
          );
        }
        if (user.status !== 'active') {
          throw new HttpError(403, 'USER_SUSPENDED', 'User account is suspended');
        }
        if (preferredLanguage && preferredLanguage !== user.preferredLanguage) {
          user = await authStore.updateUserPreferredLanguage(user.id, preferredLanguage);
        }
      }

      const tokens = await issueSessionTokens({
        authStore,
        jwtSecret,
        user,
        adminRoles: [],
      });

      res.status(200).json({
        ...tokens,
        user: toUserSummary(user),
        isNewUser,
      });
    } catch (error) {
      next(error);
    }
  });

  router.post('/refresh', async (req, res, next) => {
    try {
      const { refreshToken } = RefreshTokenBodySchema.parse(req.body);
      const now = new Date();
      const tokenHash = sha256Hex(refreshToken);

      const tokenRecord = await authStore.findRefreshTokenByHash(tokenHash);
      if (!tokenRecord) {
        throw new HttpError(401, 'INVALID_REFRESH_TOKEN', 'Invalid refresh token');
      }

      if (tokenRecord.revokedAt !== null) {
        await authStore.revokeRefreshTokenFamily(tokenRecord.familyId, now);
        throw new HttpError(
          401,
          'TOKEN_REUSE_DETECTED',
          'Refresh token reuse detected. Session family has been revoked.',
        );
      }

      if (tokenRecord.expiresAt.getTime() <= now.getTime()) {
        throw new HttpError(401, 'INVALID_REFRESH_TOKEN', 'Refresh token has expired');
      }

      const user = await authStore.findUserById(tokenRecord.userId);
      if (!user) {
        throw new HttpError(401, 'INVALID_REFRESH_TOKEN', 'User account no longer exists');
      }

      if (user.status !== 'active') {
        throw new HttpError(403, 'USER_SUSPENDED', 'User account is suspended');
      }

      const adminRoles = user.primaryRole === 'admin' ? await authStore.getAdminRoles(user.id) : [];

      const newRefreshToken = generateRefreshToken();
      const newTokenHash = sha256Hex(newRefreshToken);
      const expiresAt = new Date(now.getTime() + REFRESH_TOKEN_TTL_MS);

      await authStore.rotateRefreshToken({
        oldTokenId: tokenRecord.id,
        userId: user.id,
        newTokenHash,
        familyId: tokenRecord.familyId,
        expiresAt,
        now,
      });

      const accessToken = await signAccessToken(
        {
          sub: user.id,
          role: user.primaryRole,
          adminRoles,
        },
        jwtSecret,
      );

      res.status(200).json({
        accessToken,
        refreshToken: newRefreshToken,
      });
    } catch (error) {
      next(error);
    }
  });

  router.post('/logout', async (req, res, next) => {
    try {
      const { refreshToken } = LogoutBodySchema.parse(req.body);
      const tokenHash = sha256Hex(refreshToken);

      const tokenRecord = await authStore.findRefreshTokenByHash(tokenHash);
      if (!tokenRecord || tokenRecord.revokedAt !== null) {
        throw new HttpError(
          401,
          'INVALID_REFRESH_TOKEN',
          'Invalid or already revoked refresh token',
        );
      }

      await authStore.revokeRefreshToken(tokenRecord.id, new Date());

      const payload = LogoutResponseSchema.parse({ success: true });
      res.status(200).json(payload);
    } catch (error) {
      next(error);
    }
  });

  return router;
}
