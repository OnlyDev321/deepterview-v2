import type { InterviewerStyle } from "./index";

export interface UploadedFile {
  id: string;
  name: string;
  size: string;
  uploadedAt: string;
}

export interface SessionConfig {
  scenario: string;
  targetCompany: string;
  openPosition: string;
  objective: File | null;
}

// important

export interface InterviewSession {
  id: string;
  company: string;
  role: string;
  date: string;
  duration: string;
  score: number;
  questionCount: number;
  interviewerStyle?: InterviewerStyle;
  qaPairs: QAPair[];
}
export interface QAPair {
  id: string;
  question: string;
  answer: string;
  tags?: string[];
  aiInsight?: string;
  aiInsightType?: "positive" | "negative";
  answerId?: number;
}

// important

export interface InterviewTimelineProps {
  qaPairs: QAPair[];
  onNavigateToAnalysis?: (answerId: number) => void;
}

export interface SessionListProps {
  sessions: InterviewSession[];
  selectedSessionId: string;
  onSelectSession: (id: string) => void;
}

export interface SessionDetailHeaderProps {
  session: InterviewSession;
  shareEnabled?: boolean;
  isConfirmingDelete?: boolean;
  isDeleting?: boolean;
  onViewReport?: () => void;
  onDeleteSession?: () => void;
  onConfirmDelete?: () => void;
  onCancelDelete?: () => void;
  onShare?: () => void;
}

export interface UserProfile {
  name: string;
  email: string;
  loginId?: string;
  profileImageUrl: string;
  bio: string;
  loginProvider?: string;
}

export interface AccountActionsProps {
  onSave: () => void;
  onDelete: () => void;
  isSaving: boolean;
}

export interface AvatarUploadProps {
  avatar: string;
  onAvatarChange: (file: File) => void;
}

export interface ProfileFormProps {
  profile: UserProfile;
  onChange: (field: keyof UserProfile, value: string) => void;
}

export interface AnalyticsHeaderProps {
  company: string;
  role: string;
  date: string;
  duration: string;
  score: number;
}

export interface TranscriptItemProps {
  pair: QAPair;
}
