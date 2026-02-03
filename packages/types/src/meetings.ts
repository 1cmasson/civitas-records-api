/**
 * Meeting Types
 */

export type MeetingType = 'regular' | 'special' | 'emergency' | 'workshop';

export type MeetingStatus = 'scheduled' | 'in_progress' | 'completed' | 'cancelled';

export type MeetingItemType =
  | 'consent'
  | 'action'
  | 'discussion'
  | 'presentation'
  | 'public_hearing';

export type MeetingItemOutcome =
  | 'approved'
  | 'denied'
  | 'tabled'
  | 'withdrawn'
  | 'no_action';

export interface VoteTally {
  yes: number;
  no: number;
  abstain: number;
  absent?: number;
}

export interface Meeting {
  id: string;
  regionId: string;
  bodyName: string | null;
  meetingDate: Date;
  meetingTime: string | null;
  meetingType: MeetingType | null;
  agendaUrl: string | null;
  minutesUrl: string | null;
  videoUrl: string | null;
  status: MeetingStatus | null;
  sourceExtractedRecordId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateMeetingInput {
  regionId: string;
  bodyName?: string | null;
  meetingDate: Date;
  meetingTime?: string | null;
  meetingType?: MeetingType | null;
  agendaUrl?: string | null;
  minutesUrl?: string | null;
  videoUrl?: string | null;
  status?: MeetingStatus | null;
  sourceExtractedRecordId?: string | null;
}

export interface MeetingItem {
  id: string;
  meetingId: string;
  itemNumber: string | null;
  title: string | null;
  description: string | null;
  itemType: MeetingItemType | null;
  outcome: MeetingItemOutcome | null;
  voteTally: VoteTally | null;
  relatedContractId: string | null;
  relatedBudgetId: string | null;
  metadata: Record<string, unknown>;
  createdAt: Date;
}

export interface CreateMeetingItemInput {
  meetingId: string;
  itemNumber?: string | null;
  title?: string | null;
  description?: string | null;
  itemType?: MeetingItemType | null;
  outcome?: MeetingItemOutcome | null;
  voteTally?: VoteTally | null;
  relatedContractId?: string | null;
  relatedBudgetId?: string | null;
  metadata?: Record<string, unknown>;
}
