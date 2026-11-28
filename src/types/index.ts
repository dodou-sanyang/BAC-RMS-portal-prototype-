export type UserRole = 'manager' | 'collector';

export interface StaffAccount {
  id: string;
  staffId: string;
  pin: string;
  name: string;
  role: UserRole;
  assignedZone: string; // 'ALL' for manager, specific collection zone name for collector
  passwordHash: string;
  active: boolean;
  createdAt: string;
  lastLoginAt?: string;
}

export type ActivityActionType = 'PAYMENT_RECORDED' | 'PROPERTY_UPDATED' | 'PROPERTY_CREATED';

export interface ActivityLogEntry {
  id: string;
  timestamp: string;
  actionType: ActivityActionType;
  zone: string;
  compoundId: string;
  ownerName: string;
  staffId: string;
  staffName: string;
  amount?: number;
  summary: string;
}

export interface CompoundProperty {
  rowNumber?: number;
  compoundId: string;
  particulars: string;
  careOf: string;
  tel: string;
  vr: number; // Value Property Residential (1-5)
  cr: number; // Value Property Commercial (1-5)
  elPlot: number; // Estate / Lease Plot (1-5)
  plusCode: string;
  invoiceDate: string;
  arrearsDuration: string;
  arrearsAmount: number;
  amount2026: number;
  totalAmount: number;
  amountPaid: number;
  paidDate: string;
  gtrNo: string;
  receiptNo?: string;
  balance: number;
  status: 'Paid' | 'Partial' | 'Pending' | string;
  notes?: string;
}

export interface BankAccount {
  bank: string;
  accountName: string;
  accountNo: string;
}

export interface MobileMoneyProvider {
  provider: string;
  code: string;
  ref: string;
}

export interface CouncilSettings {
  minimumValuation?: number;
  vrRateFactor?: number;
  crRateFactor?: number;
  residentialRate: number;
  commercialRate: number;
  estatePlotRate: number;
  fiscalYear: string;
  councilName: string;
  councilDivision: string;
  councilAddress: string;
  councilPoBox?: string;
  councilPhone: string;
  councilEmail: string;
  gtrSequencePrefix: string;
  currentGtrCounter: number;
  demandNoteDueDate: string;
  paymentPortalUrl?: string;
  bankAccounts: BankAccount[];
  mobileMoney: MobileMoneyProvider[];
}

export interface ZoneLedger {
  [zoneName: string]: CompoundProperty[];
}

export interface PaymentTransaction {
  id: string;
  timestamp: string;
  zone: string;
  compoundId: string;
  owner: string;
  amountPaid: number;
  totalAmount: number;
  balanceRemaining: number;
  gtrNo: string;
  receiptRef: string;
  paymentMethod: string;
  collectorName: string;
  notes?: string;
}

export interface AssistantReferencedRecord {
  zone: string;
  compoundId: string;
  particulars: string;
  suggestedAction: 'invoice' | 'detail';
}

export type AssistantQuickActionType =
  | 'navigate_tab'
  | 'switch_zone'
  | 'filter_ledger'
  | 'open_add_property'
  | 'open_payment'
  | 'open_edit'
  | 'open_invoice'
  | 'open_detail'
  | 'open_receipt';

export interface AssistantQuickAction {
  type: AssistantQuickActionType;
  label: string;
  tab?: 'analytics' | 'ledger' | 'map' | 'settings';
  zone?: string;
  statusFilter?: 'ALL' | 'PENDING' | 'PARTIAL' | 'PAID' | 'ARREARS';
  search?: string;
  compoundId?: string;
}

export interface AssistantChatResponse {
  answer: string;
  referencedRecords: AssistantReferencedRecord[];
  suggestedActions?: AssistantQuickAction[];
  draftMessage?: string;
  followUpSuggestions?: string[];
}

