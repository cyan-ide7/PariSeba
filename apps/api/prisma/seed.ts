import { PrismaClient } from '@prisma/client';
import { loadConfig } from '../src/config.js';
import { hashPassword } from '../src/services/crypto.js';

const DEFAULT_FEATURE_FLAGS = [
  {
    key: 'online_payments',
    enabled: false,
    description: 'Enable Razorpay/UPI online payment flows at checkout',
  },
  {
    key: 'sms_otp_provider',
    enabled: false,
    description: 'Dispatch OTP codes through live SMS provider instead of dev logger',
  },
  {
    key: 'provider_training',
    enabled: false,
    description: 'Require provider training completion before activation',
  },
  {
    key: 'provider_bgv',
    enabled: false,
    description: 'Require third-party background verification during provider onboarding',
  },
  {
    key: 'in_app_chat',
    enabled: false,
    description: 'Enable real-time customer-to-provider chat',
  },
] as const;

async function main() {
  const config = loadConfig();
  const prisma = new PrismaClient();

  try {
    const email = config.SEED_ADMIN_EMAIL.trim().toLowerCase();
    const passwordHash = await hashPassword(config.SEED_ADMIN_PASSWORD);

    const adminUser = await prisma.user.upsert({
      where: { email },
      update: {
        passwordHash,
        primaryRole: 'admin',
        status: 'active',
      },
      create: {
        email,
        passwordHash,
        primaryRole: 'admin',
        status: 'active',
        preferredLanguage: 'en',
      },
    });

    await prisma.adminRole.upsert({
      where: {
        userId_role: {
          userId: adminUser.id,
          role: 'super_admin',
        },
      },
      update: {},
      create: {
        userId: adminUser.id,
        role: 'super_admin',
      },
    });

    for (const flag of DEFAULT_FEATURE_FLAGS) {
      await prisma.featureFlag.upsert({
        where: { key: flag.key },
        update: {
          description: flag.description,
        },
        create: {
          key: flag.key,
          enabled: flag.enabled,
          description: flag.description,
        },
      });
    }

    console.info(
      `Seeded super_admin (${email}) and ${DEFAULT_FEATURE_FLAGS.length} feature flags.`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error('Database seed failed:', error);
  process.exit(1);
});
