export interface ContributionQuery {
  q?: string;
  memberId?: string;
  typeId?: string;
  methodId?: string;
  from?: string;
  to?: string;
  status?: 'ACTIVE' | 'ALL';
  sort?: 'date' | 'amount' | 'member';
  order?: 'asc' | 'desc';
  page: number;
  pageSize: number;
}
