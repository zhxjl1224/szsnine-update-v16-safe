export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      admin_alerts: {
        Row: {
          channel: string
          created_at: string
          handled_at: string | null
          id: string
          kind: string
          message: string
          resolved_at: string | null
        }
        Insert: {
          channel: string
          created_at?: string
          handled_at?: string | null
          id?: string
          kind: string
          message: string
          resolved_at?: string | null
        }
        Update: {
          channel?: string
          created_at?: string
          handled_at?: string | null
          id?: string
          kind?: string
          message?: string
          resolved_at?: string | null
        }
        Relationships: []
      }
      admin_guard: {
        Row: {
          answer_hash: string
          failed_count: number
          locked_until: string | null
          question: string
          trusted_ip: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          answer_hash: string
          failed_count?: number
          locked_until?: string | null
          question: string
          trusted_ip?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          answer_hash?: string
          failed_count?: number
          locked_until?: string | null
          question?: string
          trusted_ip?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      admin_guard_passes: {
        Row: {
          created_at: string
          ip: string | null
          session_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          ip?: string | null
          session_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          ip?: string | null
          session_id?: string
          user_id?: string
        }
        Relationships: []
      }
      announcement_history: {
        Row: {
          action: string
          content: string
          created_at: string
          id: string
        }
        Insert: {
          action?: string
          content: string
          created_at?: string
          id?: string
        }
        Update: {
          action?: string
          content?: string
          created_at?: string
          id?: string
        }
        Relationships: []
      }
      api_keys: {
        Row: {
          created_at: string
          id: string
          key_hash: string
          key_plain: string | null
          last_used_at: string | null
          name: string
          prefix: string
          revoked_at: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          key_hash: string
          key_plain?: string | null
          last_used_at?: string | null
          name?: string
          prefix: string
          revoked_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          key_hash?: string
          key_plain?: string | null
          last_used_at?: string | null
          name?: string
          prefix?: string
          revoked_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      banned_ips: {
        Row: {
          created_at: string
          ip: string
          user_id: string | null
          username: string | null
        }
        Insert: {
          created_at?: string
          ip: string
          user_id?: string | null
          username?: string | null
        }
        Update: {
          created_at?: string
          ip?: string
          user_id?: string | null
          username?: string | null
        }
        Relationships: []
      }
      channel_b_balance_entries: {
        Row: {
          amount: number
          counted: boolean
          created_at: string
          generation_id: string
          restored: boolean
        }
        Insert: {
          amount: number
          counted: boolean
          created_at?: string
          generation_id: string
          restored?: boolean
        }
        Update: {
          amount?: number
          counted?: boolean
          created_at?: string
          generation_id?: string
          restored?: boolean
        }
        Relationships: []
      }
      channel_b_balances: {
        Row: {
          balance: number | null
          id: number
          revision: number
          updated_at: string
        }
        Insert: {
          balance?: number | null
          id?: number
          revision?: number
          updated_at?: string
        }
        Update: {
          balance?: number | null
          id?: number
          revision?: number
          updated_at?: string
        }
        Relationships: []
      }
      channel_settings: {
        Row: {
          channel: string
          low_balance: number
          updated_at: string
          url: string
        }
        Insert: {
          channel: string
          low_balance?: number
          updated_at?: string
          url?: string
        }
        Update: {
          channel?: string
          low_balance?: number
          updated_at?: string
          url?: string
        }
        Relationships: []
      }
      game_scores: {
        Row: {
          best: number
          updated_at: string
          user_id: string
        }
        Insert: {
          best?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          best?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      generations: {
        Row: {
          api_source: string
          channel_b_upstream_cost: number | null
          cost: number
          created_at: string
          duration: number | null
          error: string | null
          id: string
          model_name: string | null
          progress: number | null
          prompt: string
          qora_id: string | null
          ratio: string | null
          refunded: boolean
          resolution: string | null
          reuse_snapshot: Json | null
          route_id: string
          status: string
          submission_payload: Json | null
          updated_at: string
          user_id: string
          via_api: boolean
          video_url: string | null
        }
        Insert: {
          api_source?: string
          channel_b_upstream_cost?: number | null
          cost?: number
          created_at?: string
          duration?: number | null
          error?: string | null
          id?: string
          model_name?: string | null
          progress?: number | null
          prompt?: string
          qora_id?: string | null
          ratio?: string | null
          refunded?: boolean
          resolution?: string | null
          reuse_snapshot?: Json | null
          route_id: string
          status?: string
          submission_payload?: Json | null
          updated_at?: string
          user_id: string
          via_api?: boolean
          video_url?: string | null
        }
        Update: {
          api_source?: string
          channel_b_upstream_cost?: number | null
          cost?: number
          created_at?: string
          duration?: number | null
          error?: string | null
          id?: string
          model_name?: string | null
          progress?: number | null
          prompt?: string
          qora_id?: string | null
          ratio?: string | null
          refunded?: boolean
          resolution?: string | null
          reuse_snapshot?: Json | null
          route_id?: string
          status?: string
          submission_payload?: Json | null
          updated_at?: string
          user_id?: string
          via_api?: boolean
          video_url?: string | null
        }
        Relationships: []
      }
      image_generations: {
        Row: {
          cost: number
          created_at: string
          error: string | null
          id: string
          images: Json
          model_id: string
          model_name: string | null
          n: number
          prompt: string
          ratio: string | null
          refunded: number
          resolution: string | null
          status: string
          updated_at: string
          user_id: string
          via_api: boolean
        }
        Insert: {
          cost?: number
          created_at?: string
          error?: string | null
          id?: string
          images?: Json
          model_id: string
          model_name?: string | null
          n?: number
          prompt?: string
          ratio?: string | null
          refunded?: number
          resolution?: string | null
          status?: string
          updated_at?: string
          user_id: string
          via_api?: boolean
        }
        Update: {
          cost?: number
          created_at?: string
          error?: string | null
          id?: string
          images?: Json
          model_id?: string
          model_name?: string | null
          n?: number
          prompt?: string
          ratio?: string | null
          refunded?: number
          resolution?: string | null
          status?: string
          updated_at?: string
          user_id?: string
          via_api?: boolean
        }
        Relationships: []
      }
      model_change_history: {
        Row: {
          id: string
          kind: string
          model_id: string
          name: string
          new_billing: string
          new_prices: Json
          occurred_at: string
          old_billing: string | null
          old_prices: Json | null
          source: string
        }
        Insert: {
          id?: string
          kind: string
          model_id: string
          name: string
          new_billing: string
          new_prices: Json
          occurred_at?: string
          old_billing?: string | null
          old_prices?: Json | null
          source: string
        }
        Update: {
          id?: string
          kind?: string
          model_id?: string
          name?: string
          new_billing?: string
          new_prices?: Json
          occurred_at?: string
          old_billing?: string | null
          old_prices?: Json | null
          source?: string
        }
        Relationships: []
      }
      model_reviews: {
        Row: {
          approved_fingerprint: string | null
          billing: string
          change_note: string | null
          created_at: string
          latest_fingerprint: string
          model_id: string
          name: string
          priced_at: string | null
          resolutions: Json
          site_prices: Json | null
          source: string
          status: string
          updated_at: string
          upstream_prices: Json
        }
        Insert: {
          approved_fingerprint?: string | null
          billing?: string
          change_note?: string | null
          created_at?: string
          latest_fingerprint?: string
          model_id: string
          name?: string
          priced_at?: string | null
          resolutions?: Json
          site_prices?: Json | null
          source: string
          status?: string
          updated_at?: string
          upstream_prices?: Json
        }
        Update: {
          approved_fingerprint?: string | null
          billing?: string
          change_note?: string | null
          created_at?: string
          latest_fingerprint?: string
          model_id?: string
          name?: string
          priced_at?: string | null
          resolutions?: Json
          site_prices?: Json | null
          source?: string
          status?: string
          updated_at?: string
          upstream_prices?: Json
        }
        Relationships: []
      }
      profiles: {
        Row: {
          ai_label: boolean
          ai_label_confirmed_at: string | null
          banned_at: string | null
          created_at: string
          credits: number
          email: string | null
          id: string
          username: string | null
          vip: boolean
        }
        Insert: {
          ai_label?: boolean
          ai_label_confirmed_at?: string | null
          banned_at?: string | null
          created_at?: string
          credits?: number
          email?: string | null
          id: string
          username?: string | null
          vip?: boolean
        }
        Update: {
          ai_label?: boolean
          ai_label_confirmed_at?: string | null
          banned_at?: string | null
          created_at?: string
          credits?: number
          email?: string | null
          id?: string
          username?: string | null
          vip?: boolean
        }
        Relationships: []
      }
      redeem_codes: {
        Row: {
          archived_at: string | null
          balance_after: number | null
          balance_before: number | null
          batch_id: string | null
          code: string
          created_at: string
          credited_at: string | null
          credits: number
          id: string
          price_yuan: number | null
          used_at: string | null
          used_by: string | null
        }
        Insert: {
          archived_at?: string | null
          balance_after?: number | null
          balance_before?: number | null
          batch_id?: string | null
          code: string
          created_at?: string
          credited_at?: string | null
          credits: number
          id?: string
          price_yuan?: number | null
          used_at?: string | null
          used_by?: string | null
        }
        Update: {
          archived_at?: string | null
          balance_after?: number | null
          balance_before?: number | null
          batch_id?: string | null
          code?: string
          created_at?: string
          credited_at?: string | null
          credits?: number
          id?: string
          price_yuan?: number | null
          used_at?: string | null
          used_by?: string | null
        }
        Relationships: []
      }
      settings: {
        Row: {
          announcement_enabled: boolean
          announcement_text: string
          id: number
          markup: number
          recharge_url: string
          updated_at: string
        }
        Insert: {
          announcement_enabled?: boolean
          announcement_text?: string
          id?: number
          markup?: number
          recharge_url?: string
          updated_at?: string
        }
        Update: {
          announcement_enabled?: boolean
          announcement_text?: string
          id?: number
          markup?: number
          recharge_url?: string
          updated_at?: string
        }
        Relationships: []
      }
      user_ips: {
        Row: {
          ip: string
          last_seen: string
          user_id: string
        }
        Insert: {
          ip: string
          last_seen?: string
          user_id: string
        }
        Update: {
          ip?: string
          last_seen?: string
          user_id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      add_credits: {
        Args: { _amount: number; _user: string }
        Returns: undefined
      }
      admin_edit_code_batch: {
        Args: {
          _batch: string
          _count: number
          _credits: number
          _delete_ids?: string[]
          _price: number
        }
        Returns: Json
      }
      charge_credits: {
        Args: { _amount: number; _user: string }
        Returns: boolean
      }
      expired_media_objects: {
        Args: { _hours?: number; _limit?: number }
        Returns: {
          bucket_id: string
          name: string
        }[]
      }
      game_leaderboard: { Args: never; Returns: Json }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      redeem_code: { Args: { _code: string }; Returns: Json }
      refund_generation: {
        Args: { _error: string; _id: string }
        Returns: boolean
      }
      set_ai_label: { Args: { _enabled: boolean }; Returns: undefined }
      set_channel_b_balance: {
        Args: { _balance: number; _revision: number }
        Returns: number
      }
      submit_game_score: { Args: { _score: number }; Returns: number }
    }
    Enums: {
      app_role: "admin" | "user"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "user"],
    },
  },
} as const
