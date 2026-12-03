import { z } from 'zod';

export const TaxRegimeSchema = z.enum(['REEL', 'IFU']);
export type TaxRegime = z.infer<typeof TaxRegimeSchema>;

export const PaymentMethodSchema = z.enum([
  'CASH',
  'CIB_EDAHABIA',
  'CHECK',
  'BANK_TRANSFER',
  'CREDIT',
  'INSTALLMENT',
]);
export type PaymentMethod = z.infer<typeof PaymentMethodSchema>;

export const DocumentTypeSchema = z.enum([
  'POS_TICKET',
  'FACTURE',
  'BON_LIVRAISON',
  'DEVIS',
  'AVOIR',
]);
export type DocumentType = z.infer<typeof DocumentTypeSchema>;

export const UserRoleSchema = z.enum([
  'ADMIN',
  'MANAGER',
  'CASHIER',
  'WAREHOUSE',
  'ACCOUNTANT',
]);
export type UserRole = z.infer<typeof UserRoleSchema>;

export const SerialStatusSchema = z.enum([
  'IN_STOCK',
  'SOLD',
  'RETURNED',
  'DEFECTIVE',
]);
export type SerialStatus = z.infer<typeof SerialStatusSchema>;

export const PriceTierSchema = z.enum([
  'RETAIL',
  'SEMI_WHOLESALE',
  'WHOLESALE',
]);
export type PriceTier = z.infer<typeof PriceTierSchema>;

export const TvaRateSchema = z.union([z.literal(0), z.literal(9), z.literal(19)]);
export type TvaRate = z.infer<typeof TvaRateSchema>;

export interface TimbreBracket {
  minAmountDzd: number;
  maxAmountDzd: number | null;
  ratePercent: number;
  minStampDzd: number;
  maxStampDzd: number | null;
}

export interface CompanyProfile {
  id: string;
  businessName: string;
  legalForm: string; // SARL, EURL, SPA, Personne Physique
  capitalSocialDzd?: number;
  address: string;
  wilaya: string;
  phone: string;
  email?: string;
  rc: string;   // Registre de Commerce
  nif: string;  // Numero d'Identification Fiscale
  nis: string;  // Numero d'Identification Statistique
  ai: string;   // Article d'Imposition
  taxRegime: TaxRegime;
  defaultCurrency: 'DZD';
  timbreBrackets: TimbreBracket[];
  logoDataUrl?: string;
}

export interface Product {
  id: string;
  sku: string;
  barcode?: string;
  nameAr: string;
  nameFr: string;
  categoryId?: string;
  unitName: string;
  wacCostDzd: number;
  retailPriceDzd: number;
  semiWholesalePriceDzd: number;
  wholesalePriceDzd: number;
  tvaRate: TvaRate;
  trackSerial: boolean;
  trackExpiry: boolean;
  minStock: number;
  isRestaurantItem: boolean;
  modifiersJson?: string;
  active: boolean;
  totalStock?: number;
}

export interface Customer {
  id: string;
  name: string;
  phone?: string;
  address?: string;
  isBusiness: boolean;
  rc?: string;
  nif?: string;
  nis?: string;
  ai?: string;
  creditLimitDzd: number;
  balanceDzd: number;
}

export interface Supplier {
  id: string;
  name: string;
  phone?: string;
  address?: string;
  rc?: string;
  nif?: string;
  nis?: string;
  ai?: string;
  balanceDzd: number;
}

export interface SalesLineInput {
  productId: string;
  productName: string;
  sku?: string;
  unitName: string;
  quantity: number;
  unitPriceHtDzd: number;
  discountPercent?: number;
  tvaRate: TvaRate;
  wacCostDzd: number;
  serialNumbers?: string[];
  batchId?: string;
  modifiers?: Array<{ name: string; priceDzd: number }>;
}

export interface ComputedSalesLine extends SalesLineInput {
  discountPercent: number;
  grossHtDzd: number;
  discountAmountDzd: number;
  netHtDzd: number;
  appliedTvaRate: number;
  tvaAmountDzd: number;
  totalTtcDzd: number;
  estimatedProfitDzd: number;
}

export interface InvoiceComputationResult {
  taxRegime: TaxRegime;
  paymentMethod: PaymentMethod;
  documentType: DocumentType;
  lines: ComputedSalesLine[];
  totalHtDzd: number;
  totalDiscountDzd: number;
  tvaBreakdown: Array<{ rate: number; baseHtDzd: number; tvaAmountDzd: number }>;
  totalTvaDzd: number;
  subtotalTtcDzd: number;
  timbreFiscalDzd: number;
  netPayableDzd: number;
  estimatedProfitDzd: number;
  amountInWordsAr: string;
  amountInWordsFr: string;
}

export interface InstallmentPlanInput {
  totalAmountDzd: number;
  downPaymentDzd: number;
  installmentCount: number;
  frequency: 'WEEKLY' | 'MONTHLY';
  startDateIso: string;
}

export interface InstallmentScheduleItem {
  sequenceNumber: number;
  dueDateIso: string;
  amountDzd: number;
  paidDzd: number;
  status: 'PENDING' | 'PARTIAL' | 'PAID' | 'OVERDUE';
}

export interface TemplateElement {
  id: string;
  type: 'LOGO' | 'COMPANY_HEADER' | 'LEGAL_IDS' | 'CUSTOMER_INFO' | 'DOC_META' | 'ITEMS_TABLE' | 'TOTALS' | 'TAFQIT' | 'QR_CODE' | 'SIGNATURE' | 'BARCODE' | 'CUSTOM_TEXT';
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
  fontSize: number;
  align: 'left' | 'center' | 'right';
  visible: boolean;
  customText?: string;
}

export interface InvoiceTemplate {
  id: string;
  name: string;
  format: 'A4' | 'THERMAL_80MM' | 'THERMAL_58MM' | 'BARCODE_LABEL';
  language: 'ar' | 'fr' | 'bilingual';
  elements: TemplateElement[];
  isDefault: boolean;
}
