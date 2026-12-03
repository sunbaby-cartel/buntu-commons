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

export interface PageDto<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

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
