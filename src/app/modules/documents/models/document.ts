export type DocumentFileStatus = 'UPLOADED' | 'QUEUED' | 'PROCESSING' | 'REVIEW' | 'READY' | 'FAILED';
export type MeetingType = 'ORDINARY' | 'EXTRAORDINARY' | 'OTHER';
export type MinuteStatus = 'DRAFT' | 'CONFIRMED';

export interface DocumentFile {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  pageCount: number | null;
  status: DocumentFileStatus;
  createdAt: string;
  minutes: { confirmed: number; draft: number };
}

export interface MinuteFileRef {
  id: string;
  name: string;
  mimeType: string;
  pageCount: number | null;
}

export interface Minute {
  id: string;
  file: MinuteFileRef;
  seq: number;
  title: string;
  meetingDate: string | null;
  meetingType: MeetingType | null;
  minuteNumber: string | null;
  pageFrom: number | null;
  pageTo: number | null;
  summary: string | null;
  topics: string[];
  status: MinuteStatus;
  /** MANUAL = digitado; PDF = lido da camada de texto do PDF; AI = lido pela IA */
  source: 'MANUAL' | 'PDF' | 'AI';
  needsReview: boolean;
  confirmedAt: string | null;
  version: number;
}

export interface MinuteText {
  page: number | null;
  content: string;
}

export interface MinuteDetail extends Minute {
  text: MinuteText[];
}

export interface DocumentFileDetail extends DocumentFile {
  minuteList: Minute[];
}

export interface PageMeta {
  page: number;
  pageSize: number;
  total: number;
}

export interface Paged<T> {
  data: T[];
  meta: PageMeta;
}

export interface MinutesPage extends Paged<Minute> {
  years: number[];
}

export interface SearchHit {
  page: number | null;
  /** Trecho com as palavras encontradas entre [[ e ]] */
  snippet: string;
}

export interface MinuteSearchResult {
  minute: Minute;
  score: number;
  hits: SearchHit[];
}

export interface MinuteSearchPage extends Paged<MinuteSearchResult> {
  terms: string[];
}

export interface MinutesQuery {
  year?: string;
  type?: MeetingType;
  q?: string;
  page?: number;
}

export interface MinuteSearchQuery {
  q: string;
  from?: string;
  to?: string;
  page?: number;
}

export interface MinutePayload {
  title: string;
  meetingDate: string | null;
  meetingType: MeetingType | null;
  minuteNumber: string | null;
  pageFrom: number | null;
  pageTo: number | null;
  summary: string | null;
  topics: string[];
  text: MinuteText[];
  /** Omitido na edição mantém a origem atual */
  textSource?: 'MANUAL' | 'PDF_TEXT';
  confirm?: boolean;
}

export interface PdfPageText {
  page: number;
  content: string;
}

export interface DocumentUploadReservation {
  fileId: string;
  uploadUrl: string;
  uploadToken: string;
  expiresIn: number;
}

export const MEETING_TYPE_LABELS: Record<MeetingType, string> = {
  ORDINARY: 'Ordinária',
  EXTRAORDINARY: 'Extraordinária',
  OTHER: 'Outra',
};

export const FILE_STATUS_LABELS: Record<DocumentFileStatus, string> = {
  UPLOADED: 'Enviado',
  QUEUED: 'Na fila',
  PROCESSING: 'Lendo',
  REVIEW: 'Conferir',
  READY: 'Pronto',
  FAILED: 'Falhou',
};

export const DOCUMENT_TYPES: Record<string, string> = {
  pdf: 'application/pdf',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  heic: 'image/heic',
  webp: 'image/webp',
};

export const DOCUMENT_ACCEPT = '.pdf,.png,.jpg,.jpeg,.heic,.webp,application/pdf,image/png,image/jpeg,image/heic,image/webp';
export const DOCUMENT_MAX_BYTES = 50 * 1024 * 1024;
