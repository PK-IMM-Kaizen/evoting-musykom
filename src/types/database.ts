export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type UserRole = 'super_admin' | 'election_admin' | 'auditor' | 'voter';
export type ElectionStatus = 'draft' | 'scheduled' | 'active' | 'closed' | 'archived';
export type ResultVisibility = 'hidden' | 'live' | 'after_close';
export type DocumentType = 'sk' | 'berita_acara' | 'laporan' | 'lainnya';

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          full_name: string;
          role: UserRole;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          full_name: string;
          role?: UserRole;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          full_name?: string;
          role?: UserRole;
          updated_at?: string;
        };
        Relationships: [];
      };
      elections: {
        Row: {
          id: string;
          title: string;
          slug: string;
          description: string | null;
          status: ElectionStatus;
          result_visibility: ResultVisibility;
          is_legacy_archive: boolean;
          legacy_source_id: number | null;
          starts_at: string | null;
          ends_at: string | null;
          created_by: string | null;
          archived_at: string | null;
          deleted_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          title: string;
          slug: string;
          description?: string | null;
          status?: ElectionStatus;
          result_visibility?: ResultVisibility;
          is_legacy_archive?: boolean;
          legacy_source_id?: number | null;
          starts_at?: string | null;
          ends_at?: string | null;
          created_by?: string | null;
          archived_at?: string | null;
          deleted_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          title?: string;
          slug?: string;
          description?: string | null;
          status?: ElectionStatus;
          result_visibility?: ResultVisibility;
          starts_at?: string | null;
          ends_at?: string | null;
          archived_at?: string | null;
          deleted_at?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      positions: {
        Row: {
          id: string;
          election_id: string;
          title: string;
          min_choices: number;
          max_choices: number;
          sort_order: number;
        };
        Insert: {
          id?: string;
          election_id: string;
          title: string;
          min_choices?: number;
          max_choices?: number;
          sort_order?: number;
        };
        Update: {
          title?: string;
          min_choices?: number;
          max_choices?: number;
          sort_order?: number;
        };
        Relationships: [];
      };
      candidates: {
        Row: {
          id: string;
          position_id: string;
          candidate_number: number;
          name: string;
          photo_path: string | null;
          vision: string | null;
          mission: string | null;
          deleted_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          position_id: string;
          candidate_number: number;
          name: string;
          photo_path?: string | null;
          vision?: string | null;
          mission?: string | null;
          deleted_at?: string | null;
          created_at?: string;
        };
        Update: {
          candidate_number?: number;
          name?: string;
          photo_path?: string | null;
          vision?: string | null;
          mission?: string | null;
          deleted_at?: string | null;
        };
        Relationships: [];
      };
      announcements: {
        Row: {
          id: string;
          election_id: string | null;
          title: string;
          content: string;
          is_published: boolean;
          archived_at: string | null;
          deleted_at: string | null;
          created_by: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          election_id?: string | null;
          title: string;
          content: string;
          is_published?: boolean;
          archived_at?: string | null;
          deleted_at?: string | null;
          created_by?: string | null;
          created_at?: string;
        };
        Update: {
          title?: string;
          content?: string;
          is_published?: boolean;
          archived_at?: string | null;
          deleted_at?: string | null;
        };
        Relationships: [];
      };
      audit_logs: {
        Row: {
          id: string;
          actor_id: string | null;
          actor_role: string | null;
          action: string;
          entity_type: string;
          entity_id: string | null;
          metadata: Json | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          actor_id?: string | null;
          actor_role?: string | null;
          action: string;
          entity_type: string;
          entity_id?: string | null;
          metadata?: Json | null;
          created_at?: string;
        };
        Update: never;
        Relationships: [];
      };
      archive_result_snapshots: {
        Row: {
          id: string;
          election_id: string;
          position_id: string;
          candidate_id: string;
          final_vote_count: number;
          total_tokens_issued: number;
          total_tokens_used: number;
          snapshotted_at: string;
        };
        Insert: {
          id?: string;
          election_id: string;
          position_id: string;
          candidate_id: string;
          final_vote_count?: number;
          total_tokens_issued?: number;
          total_tokens_used?: number;
          snapshotted_at?: string;
        };
        Update: never;
        Relationships: [];
      };
      voter_tokens: {
        Row: {
          id: string;
          election_id: string;
          token_hash: string;
          token_hint: string;
          is_used: boolean;
          is_revoked: boolean;
          used_at: string | null;
          anonymized_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          election_id: string;
          token_hash: string;
          token_hint: string;
          is_used?: boolean;
          is_revoked?: boolean;
          used_at?: string | null;
          anonymized_at?: string | null;
          created_at?: string;
        };
        Update: {
          is_used?: boolean;
          is_revoked?: boolean;
          used_at?: string | null;
          anonymized_at?: string | null;
        };
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      cast_vote: {
        Args: {
          p_election_id: string;
          p_token_hash: string;
          p_selections: Json;
        };
        Returns: Json;
      };
      rate_limit_hit: {
        Args: { p_key: string; p_window_seconds: number };
        Returns: number;
      };
      rate_limit_reset: {
        Args: { p_key: string };
        Returns: undefined;
      };
      get_election_results: {
        Args: {
          p_election_id: string;
        };
        Returns: {
          position_id: string;
          candidate_id: string;
          vote_count: number;
          total_tokens_issued: number;
          total_tokens_used: number;
        }[];
      };
    };
    Enums: Record<string, never>;
  };
}
