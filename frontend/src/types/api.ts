export interface DatabaseStatus {
  state: string;
  connected: boolean;
  name: string | null;
  host: string | null;
}

export interface HealthResponse {
  success: boolean;
  status: string;
  service: string;
  environment: string;
  uptimeSeconds: number;
  timestamp: string;
  database: DatabaseStatus;
  redis?: { configured: boolean; connected: boolean };
}

export interface ApiErrorResponse {
  success: false;
  message: string;
}

export type Role = "admin" | "customer" | "delivery";
export type VerificationStatus = "pending" | "verified" | "rejected" | "suspended";

export interface Address {
  _id: string;
  label?: string;
  line1: string;
  line2?: string;
  landmark?: string;
  city: string;
  state: string;
  stateCode?: string;
  pincode: string;
  contactName?: string;
  contactPhone?: string;
  lat?: number;
  lng?: number;
  isDefault?: boolean;
}

export interface ApiUser {
  _id: string;
  role: Role;
  name: string;
  email?: string;
  phone?: string;
  isActive: boolean;
  business?: { name?: string; type?: string; gstin?: string; fssai?: string; pan?: string };
  addresses: Address[];
  verification?: { status: VerificationStatus; note?: string; verifiedAt?: string };
  credit?: { limit: number; termsDays: number };
  discountPercent?: number;
  delivery?: { vehicleNumber?: string; zone?: string };
  createdAt: string;
  lastLoginAt?: string;
}

export type OrderStatus =
  | "placed"
  | "confirmed"
  | "processing"
  | "packed"
  | "picked"
  | "dispatched"
  | "out_for_delivery"
  | "delivered"
  | "cancelled";

export type PaymentMode = "cod" | "credit" | "prepaid";
export type PaymentStatus = "unpaid" | "partial" | "paid";

export interface OrderItem {
  _id: string;
  product: string;
  sku: string;
  name: string;
  brand?: string;
  packSize?: string;
  unitLabel?: string;
  image?: string;
  hsn?: string;
  binLocation?: string;
  quantity: number;
  mrp: number;
  unitPrice: number;
  priceSource?: string;
  gstRate: number;
  taxableValue: number;
  cgst: number;
  sgst: number;
  igst: number;
  lineTotal: number;
  returnedQty?: number;
}

export interface PersonRef {
  _id: string;
  name: string;
  phone?: string;
  role?: string;
  delivery?: { vehicleNumber?: string };
}

export interface Order {
  _id: string;
  orderNumber: string;
  customer: string | (ApiUser & { _id: string });
  customerSnapshot: { name?: string; businessName?: string; phone?: string; email?: string; gstin?: string };
  shippingAddress: Omit<Address, "_id">;
  items: OrderItem[];
  subtotal: number;
  taxableTotal: number;
  cgstTotal: number;
  sgstTotal: number;
  igstTotal: number;
  deliveryFee: number;
  roundOff: number;
  grandTotal: number;
  interState: boolean;
  status: OrderStatus;
  statusHistory?: { status: string; at: string; by?: PersonRef | string; note?: string }[];
  notes?: string;
  deliverySlot?: string;
  cancelReason?: string;
  paymentMode: PaymentMode;
  paymentStatus: PaymentStatus;
  amountPaid: number;
  dueDate?: string;
  deliveryPerson?: PersonRef | null;
  assignedAt?: string;
  deliveryOtp?: string;
  proofOfDelivery?: { method?: "otp" | "photo" | "override"; photoUrl?: string; receivedBy?: string; note?: string; at?: string };
  deliveredAt?: string;
  invoice?: { number?: string; date?: string };
  createdAt: string;
  updatedAt: string;
}

export interface Payment {
  _id: string;
  receiptNumber: string;
  customer: string | PersonRef & { business?: { name?: string } };
  amount: number;
  mode: "cash" | "upi" | "bank_transfer" | "cheque" | "card" | "credit_note";
  reference?: string;
  note?: string;
  status: "pending" | "confirmed" | "rejected" | "void";
  voidReason?: string;
  allocations: { order: string; orderNumber?: string; amount: number }[];
  unallocated: number;
  collectedBy?: PersonRef | string | null;
  recordedBy?: PersonRef | string | null;
  createdAt: string;
}

export interface Dues {
  due: number;
  overdue: number;
  openOrders: number;
  advance: number;
  net: number;
}

export interface TicketMessage {
  _id?: string;
  by?: PersonRef | string;
  role: string;
  text: string;
  at: string;
}

export interface Ticket {
  _id: string;
  ticketNumber: string;
  customer: string | PersonRef & { business?: { name?: string } };
  order?: { _id: string; orderNumber: string } | string;
  subject: string;
  category: string;
  priority: "low" | "medium" | "high";
  status: "open" | "in_progress" | "resolved" | "closed";
  messages: TicketMessage[];
  createdAt: string;
  updatedAt: string;
}

export interface ReturnRequest {
  _id: string;
  returnNumber: string;
  customer: string | PersonRef & { business?: { name?: string } };
  order: string;
  orderNumber: string;
  items: { orderItem: string; product: string; name: string; quantity: number; unitPrice: number; reason?: string }[];
  reason: string;
  photoUrl?: string;
  status: "requested" | "approved" | "rejected" | "completed";
  amount: number;
  restock: boolean;
  adminNote?: string;
  createdAt: string;
}

export interface Paged<T> {
  success: boolean;
  items: T[];
  total: number;
  page: number;
  pages: number;
}

export interface SocialLinks {
  linkedin?: string;
  instagram?: string;
  youtube?: string;
  facebook?: string;
  x?: string;
}

export interface StoreSettings {
  businessName: string;
  legalName?: string;
  gstin?: string;
  fssai?: string;
  address?: string;
  phone?: string;
  email?: string;
  socialLinks?: SocialLinks;
  minOrderValue: number;
  deliveryFee: number;
  freeDeliveryThreshold: number;
  codEnabled: boolean;
  creditEnabled: boolean;
  requireVerificationToOrder?: boolean;
  deliverySlots: string[];
  pricesIncludeGst: boolean;
  returnWindowDays: number;
  upiId?: string;
}

export interface Quote {
  items: OrderItem[];
  subtotal: number;
  deliveryFee: number;
  taxableTotal: number;
  cgstTotal: number;
  sgstTotal: number;
  igstTotal: number;
  roundOff: number;
  grandTotal: number;
  interState: boolean;
  problems: string[];
}
