// ─── Library Types ───

export interface LibraryItem {
  id: string;
  platform: string;
  source: string;
  original_url: string;
  video_url: string;
  thumbnail_url: string;
  title: string;
  channel_name: string;
  view_count: number;
  like_count: number;
  comment_count: number;
  spike_multiplier: number;
  job_id?: string;
  tags: string[];
  memo: string;
  is_starred: boolean;
  created_at: string;
}

export interface LibraryFilters {
  source?: string;
  platform?: string;
  tag?: string;
  keyword?: string;
  starred?: boolean;
  sort?: 'recent' | 'starred' | 'views' | 'spike';
  page?: number;
  limit?: number;
}
