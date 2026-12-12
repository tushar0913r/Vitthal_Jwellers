import { pathToFileURL } from 'node:url';
import bcrypt from 'bcrypt';
import { Types } from 'mongoose';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { env } from '../config/env.js';
import { Category } from '../modules/products/category.model.js';
import { Product } from '../modules/products/product.model.js';
import { User } from '../modules/users/user.model.js';

interface SeedCategory {
  name: string;
  slug: string;
}

interface SeedProduct {
  name: string;
  slug: string;
  categorySlug: string;
  description: string;
  isFeatured: boolean;
  averageRating: number;
  numReviews: number;
  images: Array<{ url: string; publicId: string; alt: string }>;
  variants: Array<{
    sku: string;
    attributes: Record<string, string>;
    price: number;
    stock: number;
  }>;
}

const CATEGORIES: SeedCategory[] = [
  { name: 'Bangles', slug: 'bangles' },
  { name: 'Necklace', slug: 'necklace' },
  { name: 'Rings', slug: 'rings' },
  { name: 'Earrings', slug: 'earrings' },
];

const LEGACY_CATEGORY_SLUGS = ['electronics', 'apparel', 'home-living', 'accessories'];

const LEGACY_PRODUCT_SLUGS = [
  'studio-wireless-headphones',
  'mechanical-tactile-keyboard',
  'heavyweight-merino-crewneck',
  'selvedge-tapered-denim',
  'pour-over-glass-carafe-set',
  'stoneware-ceramic-mug-pair',
  'full-grain-leather-tote',
  'minimalist-titanium-watch',
];

const PRODUCTS: SeedProduct[] = [
  {
    name: 'Kundan Gold Heritage Bangles',
    slug: 'kundan-gold-heritage-bangles',
    categorySlug: 'bangles',
    description:
      'Handcrafted 22K gold-plated Kundan bridal bangles set with uncut polki stones and meenakari detailing.',
    isFeatured: true,
    averageRating: 4.9,
    numReviews: 42,
    images: [
      {
        url: 'https://images.unsplash.com/photo-1611591437281-460bfbe1220a?auto=format&fit=crop&w=800&q=80',
        publicId: 'seed/kundan-bangles',
        alt: 'Kundan Gold Heritage Bangles',
      },
    ],
    variants: [
      {
        sku: 'VJ-BNG-KND-24',
        attributes: { size: '2.4', purity: '22K Gold' },
        price: 1499900,
        stock: 25,
      },
      {
        sku: 'VJ-BNG-KND-26',
        attributes: { size: '2.6', purity: '22K Gold' },
        price: 1549900,
        stock: 3,
      },
    ],
  },
  {
    name: 'Diamond Tennis Gold Bangle',
    slug: 'diamond-tennis-gold-bangle',
    categorySlug: 'bangles',
    description:
      '18K rose gold hinged oval bangle set with conflict-free brilliant-cut solitaire diamonds.',
    isFeatured: true,
    averageRating: 4.8,
    numReviews: 31,
    images: [
      {
        url: 'https://images.unsplash.com/photo-1573408301185-9146fe634ad0?auto=format&fit=crop&w=800&q=80',
        publicId: 'seed/diamond-bangle',
        alt: 'Diamond Tennis Gold Bangle',
      },
    ],
    variants: [
      {
        sku: 'VJ-BNG-DMD-24',
        attributes: { size: '2.4', finish: '18K Rose Gold' },
        price: 899900,
        stock: 18,
      },
      {
        sku: 'VJ-BNG-DMD-26',
        attributes: { size: '2.6', finish: '18K Yellow Gold' },
        price: 899900,
        stock: 2,
      },
    ],
  },
  {
    name: 'Royal Temple Gold Necklace',
    slug: 'royal-temple-gold-necklace',
    categorySlug: 'necklace',
    description:
      'Traditional South Indian Lakshmi temple haram necklace crafted in antique 22K gold finish with pearl drops.',
    isFeatured: true,
    averageRating: 4.9,
    numReviews: 53,
    images: [
      {
        url: 'https://images.unsplash.com/photo-1599643478518-a784e5dc4c8f?auto=format&fit=crop&w=800&q=80',
        publicId: 'seed/temple-necklace',
        alt: 'Royal Temple Gold Necklace',
      },
    ],
    variants: [
      {
        sku: 'VJ-NCK-TMP-18',
        attributes: { length: '18 inch', purity: '22K Antique Gold' },
        price: 1899900,
        stock: 15,
      },
      {
        sku: 'VJ-NCK-TMP-22',
        attributes: { length: '22 inch', purity: '22K Antique Gold' },
        price: 2199900,
        stock: 0,
      },
    ],
  },
  {
    name: 'Emerald Polki Choker Necklace',
    slug: 'emerald-polki-choker-necklace',
    categorySlug: 'necklace',
    description:
      'Regal bridal choker set featuring Zambian emerald beads and hand-set polki stones.',
    isFeatured: true,
    averageRating: 4.7,
    numReviews: 24,
    images: [
      {
        url: 'https://images.unsplash.com/photo-1515562141207-7a88fb7ce338?auto=format&fit=crop&w=800&q=80',
        publicId: 'seed/emerald-choker',
        alt: 'Emerald Polki Choker Necklace',
      },
    ],
    variants: [
      {
        sku: 'VJ-NCK-EMR-STD',
        attributes: { stone: 'Emerald & Polki', purity: '22K Gold' },
        price: 1249900,
        stock: 14,
      },
    ],
  },
  {
    name: 'Solitaire Halo Diamond Ring',
    slug: 'solitaire-halo-diamond-ring',
    categorySlug: 'rings',
    description:
      'Classic 18K white gold engagement ring crowned with a certified solitaire diamond halo.',
    isFeatured: true,
    averageRating: 4.9,
    numReviews: 38,
    images: [
      {
        url: 'https://images.unsplash.com/photo-1605100804763-247f67b3557e?auto=format&fit=crop&w=800&q=80',
        publicId: 'seed/solitaire-ring',
        alt: 'Solitaire Halo Diamond Ring',
      },
    ],
    variants: [
      {
        sku: 'VJ-RNG-SOL-12',
        attributes: { size: '12', metal: '18K White Gold' },
        price: 749900,
        stock: 20,
      },
      {
        sku: 'VJ-RNG-SOL-14',
        attributes: { size: '14', metal: '18K White Gold' },
        price: 749900,
        stock: 11,
      },
    ],
  },
  {
    name: 'Navratna Heritage Signet Ring',
    slug: 'navratna-heritage-signet-ring',
    categorySlug: 'rings',
    description:
      'Auspicious nine-gemstone Navratna gold ring crafted in pure 22K hallmark gold.',
    isFeatured: false,
    averageRating: 4.6,
    numReviews: 19,
    images: [
      {
        url: 'https://images.unsplash.com/photo-1603561591411-07134e71a2a9?auto=format&fit=crop&w=800&q=80',
        publicId: 'seed/navratna-ring',
        alt: 'Navratna Heritage Signet Ring',
      },
    ],
    variants: [
      {
        sku: 'VJ-RNG-NAV-16',
        attributes: { size: '16', purity: '22K Gold' },
        price: 499900,
        stock: 4,
      },
    ],
  },
  {
    name: 'Filigree Pearl Jhumka Earrings',
    slug: 'filigree-pearl-jhumka-earrings',
    categorySlug: 'earrings',
    description:
      'Featherlight gold filigree jhumka drops finished with freshwater pearls for festive occasions.',
    isFeatured: false,
    averageRating: 4.8,
    numReviews: 27,
    images: [
      {
        url: 'https://images.unsplash.com/photo-1535632066927-ab7c9ab60908?auto=format&fit=crop&w=800&q=80',
        publicId: 'seed/pearl-jhumka',
        alt: 'Filigree Pearl Jhumka Earrings',
      },
    ],
    variants: [
      {
        sku: 'VJ-ERN-JHM-GLD',
        attributes: { purity: '22K Gold', style: 'Jhumka' },
        price: 349900,
        stock: 16,
      },
    ],
  },
  {
    name: 'Minimalist Diamond Stud Earrings',
    slug: 'minimalist-diamond-stud-earrings',
    categorySlug: 'earrings',
    description:
      'Everyday 18K yellow gold four-prong diamond stud earrings with secure screw backs.',
    isFeatured: false,
    averageRating: 4.7,
    numReviews: 14,
    images: [
      {
        url: 'https://images.unsplash.com/photo-1589128777073-263566ae5e4d?auto=format&fit=crop&w=800&q=80',
        publicId: 'seed/diamond-studs',
        alt: 'Minimalist Diamond Stud Earrings',
      },
    ],
    variants: [
      {
        sku: 'VJ-ERN-STD-18K',
        attributes: { metal: '18K Yellow Gold' },
        price: 299900,
        stock: 12,
      },
    ],
  },
];

export async function seedDatabase(): Promise<{
  customerEmail: string;
  adminEmail: string;
  categoryCount: number;
  productCount: number;
}> {
  const [customerHash, adminHash] = await Promise.all([
    bcrypt.hash('DemoPass123!', env.BCRYPT_ROUNDS),
    bcrypt.hash('AdminPass123!', env.BCRYPT_ROUNDS),
  ]);

  const customerEmail = 'customer@demo.com';
  const adminEmail = 'admin@demo.com';

  await User.findOneAndUpdate(
    { email: customerEmail },
    {
      $setOnInsert: {
        name: 'Demo Customer',
        email: customerEmail,
        passwordHash: customerHash,
        role: 'customer',
        isVerified: true,
        isSuspended: false,
        addresses: [
          {
            _id: new Types.ObjectId(),
            fullName: 'Demo Customer',
            phone: '+919876543210',
            line1: '42 Residency Road',
            city: 'Bengaluru',
            state: 'Karnataka',
            postalCode: '560025',
            country: 'India',
            isDefault: true,
          },
        ],
      },
    },
    { upsert: true, new: true }
  );

  await User.findOneAndUpdate(
    { email: adminEmail },
    {
      $setOnInsert: {
        name: 'Demo Admin',
        email: adminEmail,
        passwordHash: adminHash,
        role: 'admin',
        isVerified: true,
        isSuspended: false,
      },
    },
    { upsert: true, new: true }
  );

  // Deactivate legacy non-jewelry sample categories & products when re-seeding
  await Promise.all([
    Category.updateMany(
      { slug: { $in: LEGACY_CATEGORY_SLUGS } },
      { $set: { isActive: false } }
    ),
    Product.updateMany(
      { slug: { $in: LEGACY_PRODUCT_SLUGS } },
      { $set: { isActive: false } }
    ),
  ]);

  const categoryIdMap = new Map<string, Types.ObjectId>();
  for (const cat of CATEGORIES) {
    const doc = await Category.findOneAndUpdate(
      { slug: cat.slug },
      {
        $set: {
          name: cat.name,
          slug: cat.slug,
          isActive: true,
        },
      },
      { upsert: true, new: true }
    );
    categoryIdMap.set(cat.slug, doc._id);
  }

  for (const item of PRODUCTS) {
    const categoryId = categoryIdMap.get(item.categorySlug);
    if (!categoryId) continue;

    const basePrice = Math.min(...item.variants.map((v) => v.price));
    const existing = await Product.findOne({ slug: item.slug });
    if (!existing) {
      await Product.create({
        name: item.name,
        slug: item.slug,
        description: item.description,
        categoryId,
        basePrice,
        variants: item.variants,
        images: item.images,
        averageRating: item.averageRating,
        numReviews: item.numReviews,
        isFeatured: item.isFeatured,
        isActive: true,
      });
    }
  }

  return {
    customerEmail,
    adminEmail,
    categoryCount: CATEGORIES.length,
    productCount: PRODUCTS.length,
  };
}

const entryArg = process.argv[1];
const isDirectRun =
  typeof entryArg === 'string' && import.meta.url === pathToFileURL(entryArg).href;

if (isDirectRun) {
  connectDatabase(env.MONGODB_URI)
    .then(() => seedDatabase())
    .then((summary) => {
      console.info('Seed completed:', summary);
    })
    .catch((err: unknown) => {
      console.error('Seed failed:', err);
      process.exitCode = 1;
    })
    .finally(() => {
      void disconnectDatabase();
    });
}
