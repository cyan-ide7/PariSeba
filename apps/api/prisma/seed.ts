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

const SEED_IDS = {
  areaKolkata: '10000000-0000-4000-8000-000000000001',
  categoryCleaning: '20000000-0000-4000-8000-000000000001',
  categoryPlumbing: '20000000-0000-4000-8000-000000000002',
  serviceFullHomeCleaning: '30000000-0000-4000-8000-000000000001',
  serviceBathroomCleaning: '30000000-0000-4000-8000-000000000002',
  serviceTapRepair: '30000000-0000-4000-8000-000000000003',
  rateCardPipeJoint: '40000000-0000-4000-8000-000000000001',
  slotRuleCleaningMon: '50000000-0000-4000-8000-000000000001',
  checklistFullHomeCleaning: '60000000-0000-4000-8000-000000000001',
} as const;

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

    // 1 sample service area with 2 pincodes
    const area = await prisma.serviceArea.upsert({
      where: { id: SEED_IDS.areaKolkata },
      update: {
        name: 'Kolkata Central',
        areaType: 'city',
        isActive: true,
      },
      create: {
        id: SEED_IDS.areaKolkata,
        name: 'Kolkata Central',
        areaType: 'city',
        isActive: true,
      },
    });

    for (const pincode of ['700001', '700019']) {
      await prisma.areaPincode.upsert({
        where: { pincode },
        update: {
          areaId: area.id,
          isActive: true,
        },
        create: {
          areaId: area.id,
          pincode,
          isActive: true,
        },
      });
    }

    // 2 categories
    const cleaningCategory = await prisma.category.upsert({
      where: { slug: 'home-cleaning' },
      update: {
        nameEn: 'Home Cleaning',
        nameLocal: 'হোম ক্লিনিং',
        commissionBps: 1500,
        isActive: true,
        sortOrder: 1,
      },
      create: {
        id: SEED_IDS.categoryCleaning,
        slug: 'home-cleaning',
        nameEn: 'Home Cleaning',
        nameLocal: 'হোম ক্লিনিং',
        commissionBps: 1500,
        isActive: true,
        sortOrder: 1,
      },
    });

    const plumbingCategory = await prisma.category.upsert({
      where: { slug: 'plumbing' },
      update: {
        nameEn: 'Plumbing',
        nameLocal: 'প্লাম্বিং',
        commissionBps: 1800,
        isActive: true,
        sortOrder: 2,
      },
      create: {
        id: SEED_IDS.categoryPlumbing,
        slug: 'plumbing',
        nameEn: 'Plumbing',
        nameLocal: 'প্লাম্বিং',
        commissionBps: 1800,
        isActive: true,
        sortOrder: 2,
      },
    });

    // 3 services with area prices
    const seedServices = [
      {
        id: SEED_IDS.serviceFullHomeCleaning,
        categoryId: cleaningCategory.id,
        slug: 'full-home-deep-cleaning',
        nameEn: 'Full Home Deep Cleaning',
        nameLocal: 'সম্পূর্ণ ঘর ডিপ ক্লিনিং',
        description: 'Comprehensive room-by-room deep cleaning using eco-safe disinfectants.',
        inclusions: ['Floor scrubbing & mopping', 'Kitchen degreasing', 'Bathroom sanitization'],
        exclusions: ['Exterior window cleaning above 1st floor', 'Heavy furniture shifting'],
        faqs: [
          {
            question: 'Do partners bring cleaning supplies?',
            answer: 'Yes, all chemicals and machines are brought by our trained team.',
          },
        ],
        durationMinutes: 180,
        gstRateBps: 1800,
        visitingChargePaise: 0,
        basePricePaise: 249900,
      },
      {
        id: SEED_IDS.serviceBathroomCleaning,
        categoryId: cleaningCategory.id,
        slug: 'bathroom-deep-cleaning',
        nameEn: 'Bathroom Deep Cleaning',
        nameLocal: 'বাথরুম ডিপ ক্লিনিং',
        description: 'Descaling of tiles, taps, washbasin, and toilet sanitization.',
        inclusions: ['Tile stain removal', 'Mirror & glass polish', 'Exhaust fan wipe-down'],
        exclusions: ['Structural tile grouting repair'],
        faqs: [
          {
            question: 'How long does one bathroom take?',
            answer: 'Typically 60 minutes per standard bathroom.',
          },
        ],
        durationMinutes: 60,
        gstRateBps: 1800,
        visitingChargePaise: 4900,
        basePricePaise: 49900,
      },
      {
        id: SEED_IDS.serviceTapRepair,
        categoryId: plumbingCategory.id,
        slug: 'tap-leak-repair',
        nameEn: 'Tap & Mixer Leak Repair',
        nameLocal: 'কল মেরামত',
        description: 'Inspection and repair of dripping taps, mixers, and angle valves.',
        inclusions: ['Washer or cartridge replacement labor', 'Post-repair leak test'],
        exclusions: ['Cost of spare hardware parts'],
        faqs: [
          {
            question: 'Are spare parts included?',
            answer: 'Standard spares are billed transparently per the approved rate card.',
          },
        ],
        durationMinutes: 45,
        gstRateBps: 1800,
        visitingChargePaise: 9900,
        basePricePaise: 19900,
      },
    ];

    for (const svc of seedServices) {
      const savedService = await prisma.service.upsert({
        where: { slug: svc.slug },
        update: {
          categoryId: svc.categoryId,
          nameEn: svc.nameEn,
          nameLocal: svc.nameLocal,
          description: svc.description,
          inclusions: svc.inclusions,
          exclusions: svc.exclusions,
          faqs: svc.faqs,
          durationMinutes: svc.durationMinutes,
          gstRateBps: svc.gstRateBps,
          visitingChargePaise: svc.visitingChargePaise,
          isActive: true,
        },
        create: {
          id: svc.id,
          categoryId: svc.categoryId,
          slug: svc.slug,
          nameEn: svc.nameEn,
          nameLocal: svc.nameLocal,
          description: svc.description,
          inclusions: svc.inclusions,
          exclusions: svc.exclusions,
          faqs: svc.faqs,
          durationMinutes: svc.durationMinutes,
          gstRateBps: svc.gstRateBps,
          visitingChargePaise: svc.visitingChargePaise,
          isActive: true,
        },
      });

      await prisma.servicePrice.upsert({
        where: {
          serviceId_areaId: {
            serviceId: savedService.id,
            areaId: area.id,
          },
        },
        update: {
          basePricePaise: svc.basePricePaise,
          isActive: true,
        },
        create: {
          serviceId: savedService.id,
          areaId: area.id,
          basePricePaise: svc.basePricePaise,
          isActive: true,
        },
      });
    }

    // 1 rate card item
    await prisma.rateCardItem.upsert({
      where: { id: SEED_IDS.rateCardPipeJoint },
      update: {
        categoryId: plumbingCategory.id,
        title: 'PVC Pipe Elbow / Joint Replacement',
        unit: 'piece',
        pricePaise: 15000,
        isActive: true,
      },
      create: {
        id: SEED_IDS.rateCardPipeJoint,
        categoryId: plumbingCategory.id,
        title: 'PVC Pipe Elbow / Joint Replacement',
        unit: 'piece',
        pricePaise: 15000,
        isActive: true,
      },
    });

    // 7-day slot rules for both seeded categories (Sunday=0 .. Saturday=6)
    const slotRuleCategories = [
      { categoryId: cleaningCategory.id, prefix: '50000000-0000-4000-8000-00000000000' },
      { categoryId: plumbingCategory.id, prefix: '50000000-0000-4000-8000-00000000001' },
    ];

    for (const catConfig of slotRuleCategories) {
      for (let dayOfWeek = 0; dayOfWeek <= 6; dayOfWeek += 1) {
        const ruleId = `${catConfig.prefix}${dayOfWeek}`;
        await prisma.slotRule.upsert({
          where: { id: ruleId },
          update: {
            areaId: area.id,
            categoryId: catConfig.categoryId,
            dayOfWeek,
            startTime: '09:00',
            endTime: '20:00',
            slotMinutes: 60,
            capacity: 5,
            isActive: true,
          },
          create: {
            id: ruleId,
            areaId: area.id,
            categoryId: catConfig.categoryId,
            dayOfWeek,
            startTime: '09:00',
            endTime: '20:00',
            slotMinutes: 60,
            capacity: 5,
            isActive: true,
          },
        });
      }
    }

    // 1 checklist
    const fullHomeService = await prisma.service.findUniqueOrThrow({
      where: { slug: 'full-home-deep-cleaning' },
    });
    await prisma.checklist.upsert({
      where: { id: SEED_IDS.checklistFullHomeCleaning },
      update: {
        serviceId: fullHomeService.id,
        items: [
          'Inspect electrical switches before wet mopping',
          'Degrease kitchen chimney & countertop',
          'Sanitize bathroom fixtures & drain traps',
          'Capture before and after service photos',
        ],
      },
      create: {
        id: SEED_IDS.checklistFullHomeCleaning,
        serviceId: fullHomeService.id,
        items: [
          'Inspect electrical switches before wet mopping',
          'Degrease kitchen chimney & countertop',
          'Sanitize bathroom fixtures & drain traps',
          'Capture before and after service photos',
        ],
      },
    });

    // 1 coupon
    const startsAt = new Date('2026-01-01T00:00:00.000Z');
    const expiresAt = new Date('2028-12-31T23:59:59.000Z');
    await prisma.coupon.upsert({
      where: { code: 'WELCOME10' },
      update: {
        discountType: 'percent',
        value: 10,
        maxDiscountPaise: 15000,
        minOrderPaise: 30000,
        perUserLimit: 1,
        totalLimit: 1000,
        startsAt,
        expiresAt,
        isActive: true,
      },
      create: {
        code: 'WELCOME10',
        discountType: 'percent',
        value: 10,
        maxDiscountPaise: 15000,
        minOrderPaise: 30000,
        perUserLimit: 1,
        totalLimit: 1000,
        startsAt,
        expiresAt,
        isActive: true,
      },
    });

    console.info(
      `Seeded super_admin (${email}), ${DEFAULT_FEATURE_FLAGS.length} feature flags, and Step 2–10 demo catalog/slot/coupon records.`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error('Database seed failed:', error);
  process.exit(1);
});
