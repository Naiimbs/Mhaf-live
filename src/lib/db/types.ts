export type UserRole = "ADMIN" | "HOST" | "MEMBER";

export interface User {
  id: string;
  name: string | null;
  email: string;
  emailVerified: Date | null;
  passwordHash: string;
  role: UserRole;
  timezone: string; // IANA timezone e.g. "UTC", "Africa/Tunis", "Europe/Paris"
  /** Booking widget plan; missing = free (2 websites). */
  plan?: "free" | "pro";
  createdAt: Date;
  updatedAt: Date;
}

export interface MagicLinkToken {
  id: string;
  tokenHash: string;
  userId: string;
  expires: Date;
  consumedAt: Date | null;
  createdAt: Date;
}

export interface Session {
  id: string;
  sessionToken: string;
  userId: string;
  expires: Date;
  createdAt: Date;
}

export interface EventType {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  durationMinutes: number;
  bufferBeforeMin: number;
  bufferAfterMin: number;
  isActive: boolean;
  hostId: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface Availability {
  id: string;
  userId: string;
  dayOfWeek: number; // 0 = Sunday, 1 = Monday, ..., 6 = Saturday
  startTime: string; // "HH:mm" e.g. "09:00"
  endTime: string;   // "HH:mm" e.g. "17:00"
  timezone: string;
  createdAt: Date;
  updatedAt: Date;
}

export type BookingStatus = "PENDING" | "CONFIRMED" | "CANCELLED" | "COMPLETED";

export interface Booking {
  id: string;
  uid: string;
  eventTypeId: string;
  hostId: string;
  attendeeName: string;
  attendeeEmail: string;
  attendeeNotes: string | null;
  startTime: Date;
  endTime: Date;
  status: BookingStatus;
  lastLeftAt?: Date | null;
  completedAt?: Date | null;
  managementTokenHash?: string | null;
  managementTokenExpiresAt?: Date | null;
  confirmationEmailSentAt?: Date | null;
  confirmationEmailError?: string | null;
  reminder1dSentAt?: Date | null;
  reminder15SentAt?: Date | null;
  reminder5SentAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export type BookingChangeRequestType = "CANCEL" | "RESCHEDULE";
export type BookingChangeRequestStatus = "PENDING" | "APPROVED" | "REJECTED";

export interface BookingChangeRequest {
  id: string;
  bookingId: string;
  hostId: string;
  type: BookingChangeRequestType;
  reason: string;
  requestedStartTime: Date | null;
  status: BookingChangeRequestStatus;
  hostResponse: string | null;
  createdAt: Date;
  updatedAt: Date;
  resolvedAt: Date | null;
}

export type MeetingSource = "BOOKING" | "MANUAL" | "INSTANT";
export type MeetingStatus = "SCHEDULED" | "LIVE" | "CANCELLED" | "COMPLETED";

export interface Meeting {
  id: string;
  uid: string;
  hostId: string;
  title: string;
  source: MeetingSource;
  bookingId: string | null;
  attendeeName: string | null;
  attendeeEmail: string | null;
  startTime: Date;
  endTime: Date;
  status: MeetingStatus;
  lastLeftAt?: Date | null;
  completedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface AuditLog {
  id: string;
  actorId: string | null;
  action: string;
  targetResource: string;
  ipAddress: string | null;
  userAgent: string | null;
  timestamp: Date;
}

/** A website a host allows to show their booking widget. */
export interface WidgetSite {
  id: string;
  hostId: string;
  origin: string; // https://example.com
  label: string | null;
  createdAt: Date;
  updatedAt: Date;
  /** Last time the widget was really shown on this site (null = never seen yet). */
  lastSeenAt: Date | null;
}

/** A website that tried to show a host's widget without being on the list. */
export interface WidgetBlockedOrigin {
  hostId: string;
  origin: string;
  count: number;
  lastSeenAt: Date;
}
