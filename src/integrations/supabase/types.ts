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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      event_eligibility: {
        Row: {
          event_id: string
          guest_id: string
        }
        ComputedFields: never
        Insert: {
          event_id: string
          guest_id: string
        }
        Update: {
          event_id?: string
          guest_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_eligibility_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "wedding_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_eligibility_guest_id_fkey"
            columns: ["guest_id"]
            isOneToOne: false
            referencedRelation: "wedding_guests"
            referencedColumns: ["id"]
          },
        ]
      }
      invitation_groups: {
        Row: {
          created_at: string
          display_name: string
          id: string
          plus_one_slots: number
          preferred_language: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_name: string
          id?: string
          plus_one_slots?: number
          preferred_language?: string
        }
        Update: {
          created_at?: string
          display_name?: string
          id?: string
          plus_one_slots?: number
          preferred_language?: string
        }
        Relationships: []
      }
      invitation_recipients: {
        Row: {
          access_valid_after: string
          created_at: string
          group_id: string
          id: string
          name: string
          preferred_language: string
          recipient_slot: number
          revoked_at: string | null
          sign_in_email: string
          token_hash: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          access_valid_after?: string
          created_at?: string
          group_id: string
          id?: string
          name: string
          preferred_language?: string
          recipient_slot: number
          revoked_at?: string | null
          sign_in_email: string
          token_hash?: string | null
          user_id?: string | null
        }
        Update: {
          access_valid_after?: string
          created_at?: string
          group_id?: string
          id?: string
          name?: string
          preferred_language?: string
          recipient_slot?: number
          revoked_at?: string | null
          sign_in_email?: string
          token_hash?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "invitation_recipients_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "invitation_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          admin_slot: number
          id: string
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          admin_slot: number
          id?: string
          role?: string
          user_id: string
        }
        Update: {
          admin_slot?: number
          id?: string
          role?: string
          user_id?: string
        }
        Relationships: []
      }
      wedding_audit_log: {
        Row: {
          actor_user_id: string | null
          id: string
          new_value: Json | null
          old_value: Json | null
          record_id: string
          record_type: string
          recorded_at: string
        }
        ComputedFields: never
        Insert: {
          actor_user_id?: string | null
          id?: string
          new_value?: Json | null
          old_value?: Json | null
          record_id: string
          record_type: string
          recorded_at?: string
        }
        Update: {
          actor_user_id?: string | null
          id?: string
          new_value?: Json | null
          old_value?: Json | null
          record_id?: string
          record_type?: string
          recorded_at?: string
        }
        Relationships: []
      }
      wedding_events: {
        Row: {
          id: string
          name: NonNullable<Json>
          published: boolean
          starts_at: string | null
          time_zone: string | null
          venue: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          id?: string
          name: NonNullable<Json>
          published?: boolean
          starts_at?: string | null
          time_zone?: string | null
          venue?: NonNullable<Json>
        }
        Update: {
          id?: string
          name?: NonNullable<Json>
          published?: boolean
          starts_at?: string | null
          time_zone?: string | null
          venue?: NonNullable<Json>
        }
        Relationships: []
      }
      wedding_guests: {
        Row: {
          group_id: string
          id: string
          is_plus_one: boolean
          name: string
        }
        ComputedFields: never
        Insert: {
          group_id: string
          id?: string
          is_plus_one?: boolean
          name: string
        }
        Update: {
          group_id?: string
          id?: string
          is_plus_one?: boolean
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "wedding_guests_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "invitation_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      wedding_settings: {
        Row: {
          id: boolean
          values: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          id?: boolean
          values?: NonNullable<Json>
        }
        Update: {
          id?: boolean
          values?: NonNullable<Json>
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      wedding_can_access_group: {
        Args: { target_group: string }
        Returns: boolean
      }
      wedding_is_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
    }
    Enums: {
      [_ in never]: never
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
    Enums: {},
  },
} as const
