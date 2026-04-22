// ─── Radar Types ───

export interface RadarChannel {
  id: string;
  ig_username: string;
  display_name: string;
  profile_pic_url: string;
  follower_count: number;
  category: string;
  avg_views_30d: number;
  platform?: 'instagram' | 'youtube' | 'tiktok';
  last_error?: string;
  last_error_at?: string;
}

export interface RadarReel {
  id: string;
  channel: RadarChannel;
  ig_media_id: string;
  shortcode: string;
  thumbnail_url: string;
  video_url: string;
  caption: string;
  view_count: number;
  like_count: number;
  comment_count: number;
  spike_multiplier: number;
  engagement_rate: number;
  comment_ratio: number;
  platform: 'instagram' | 'youtube' | 'tiktok';
  posted_at: string;
  is_analyzed: boolean;
  job_id?: string;
  source?: 'channel' | 'trending' | 'search';
  category?: string;
  channel_name?: string;
  channel_followers?: number;
  search_query?: string;
}

export interface RadarFilters {
  channel_id?: string;
  platform?: string;
  period?: '24h' | '7d' | '30d' | '90d';
  min_spike?: number;
  min_views?: number;
  min_engagement?: number;
  keyword?: string;
  sort?: 'spike' | 'engagement' | 'views' | 'recent';
  page?: number;
  limit?: number;
}
