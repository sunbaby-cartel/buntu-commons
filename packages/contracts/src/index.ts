/** Draft contracts: frontend, API and database owners must agree changes. */
export type AccountRole = 'MEMBER' | 'STAFF' | 'ADMIN';
export type ResourceType = 'DESK' | 'MEETING_ROOM' | 'TRAINING_SEAT';
export type ResourceStatus = 'ACTIVE' | 'OUT_OF_SERVICE' | 'ARCHIVED';

export interface LocationDto {
  id: string;
  name: string;
  timezone: string;
  active: boolean;
}

export interface ResourceDto {
  id: string;
  locationId: string;
  name: string;
  type: ResourceType;
  capacity: number;
  amenities: string[];
  status: ResourceStatus;
}

/** Draft live-board snapshot; the database owner must agree the status rules. */
export interface AvailabilityDto {
  resource: ResourceDto;
  status: 'AVAILABLE' | 'RESERVED' | 'CHECKED_IN' | 'OUT_OF_SERVICE';
  nextChangeAt: string | null;
}

export interface PageDto<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export type Page<T> = PageDto<T>;

export interface AccountDto {
  id: string;
  displayName: string;
  email: string;
  role: AccountRole;
  active: boolean;
}

export interface LoginResponseDto { accessToken: string }
export interface RegistrationResponseDto { message: string }
export interface ConnectionTicketDto { ticket: string; expiresAt: string }

/** Non-personal invalidation event sent by the realtime service. */
export interface ResourceEvent {
  eventId: string;
  schemaVersion: 1;
  resourceId: string;
  locationId: string;
  occurredAt: string;
  resourceVersion: number;
}
