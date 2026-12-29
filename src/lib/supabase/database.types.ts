export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never;
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      graphql: {
        Args: { extensions?: Json; operationName?: string; query?: string; variables?: Json };
        Returns: Json;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
  public: {
    Tables: {
      capture_calls: {
        Row: {
          at: string;
          id: number;
          kind: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          at?: string;
          id?: never;
          kind: string;
          user_id: string;
        };
        Update: {
          at?: string;
          id?: never;
          kind?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "capture_calls_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      capture_guests: {
        Row: {
          added_at: string;
          who: string;
        };
        ComputedFields: never;
        Insert: {
          added_at?: string;
          who: string;
        };
        Update: {
          added_at?: string;
          who?: string;
        };
        Relationships: [];
      };
      coffees: {
        Row: {
          barcode: string | null;
          country: string;
          created_at: string;
          created_by: string | null;
          id: string;
          name: string;
          photo_path: string | null;
          process: string | null;
          region: string;
          roast: Database["public"]["Enums"]["roast"] | null;
          roaster: string;
          source: Database["public"]["Enums"]["capture_source"];
          updated_at: string;
          weight_g: number | null;
        };
        ComputedFields: never;
        Insert: {
          barcode?: string | null;
          country?: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          name: string;
          photo_path?: string | null;
          process?: string | null;
          region?: string;
          roast?: Database["public"]["Enums"]["roast"] | null;
          roaster?: string;
          source?: Database["public"]["Enums"]["capture_source"];
          updated_at?: string;
          weight_g?: number | null;
        };
        Update: {
          barcode?: string | null;
          country?: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          name?: string;
          photo_path?: string | null;
          process?: string | null;
          region?: string;
          roast?: Database["public"]["Enums"]["roast"] | null;
          roaster?: string;
          source?: Database["public"]["Enums"]["capture_source"];
          updated_at?: string;
          weight_g?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "coffees_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      equipment: {
        Row: {
          brand: string | null;
          created_at: string;
          grind_scale: Json | null;
          id: string;
          model: string;
          shelf_slot: number;
          source: Database["public"]["Enums"]["capture_source"];
          type: Database["public"]["Enums"]["equipment_type"];
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          brand?: string | null;
          created_at?: string;
          grind_scale?: Json | null;
          id?: string;
          model: string;
          shelf_slot: number;
          source?: Database["public"]["Enums"]["capture_source"];
          type: Database["public"]["Enums"]["equipment_type"];
          user_id?: string;
        };
        Update: {
          brand?: string | null;
          created_at?: string;
          grind_scale?: Json | null;
          id?: string;
          model?: string;
          shelf_slot?: number;
          source?: Database["public"]["Enums"]["capture_source"];
          type?: Database["public"]["Enums"]["equipment_type"];
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "equipment_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      kits: {
        Row: {
          basket_g: number | null;
          basket_mm: number | null;
          basket_size: string | null;
          basket_wall: string | null;
          leveler: boolean | null;
          puck_screen: boolean | null;
          user_id: string;
          wdt: boolean | null;
        };
        ComputedFields: never;
        Insert: {
          basket_g?: number | null;
          basket_mm?: number | null;
          basket_size?: string | null;
          basket_wall?: string | null;
          leveler?: boolean | null;
          puck_screen?: boolean | null;
          user_id?: string;
          wdt?: boolean | null;
        };
        Update: {
          basket_g?: number | null;
          basket_mm?: number | null;
          basket_size?: string | null;
          basket_wall?: string | null;
          leveler?: boolean | null;
          puck_screen?: boolean | null;
          user_id?: string;
          wdt?: boolean | null;
        };
        Relationships: [
          {
            foreignKeyName: "kits_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: true;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          active_grinder_id: string | null;
          created_at: string;
          dial_order: string;
          first_name: string | null;
          id: string;
          lang: string;
          units: string;
        };
        ComputedFields: never;
        Insert: {
          active_grinder_id?: string | null;
          created_at?: string;
          dial_order?: string;
          first_name?: string | null;
          id: string;
          lang?: string;
          units?: string;
        };
        Update: {
          active_grinder_id?: string | null;
          created_at?: string;
          dial_order?: string;
          first_name?: string | null;
          id?: string;
          lang?: string;
          units?: string;
        };
        Relationships: [
          {
            foreignKeyName: "profiles_active_grinder_fk";
            columns: ["active_grinder_id"];
            isOneToOne: false;
            referencedRelation: "equipment";
            referencedColumns: ["id"];
          },
        ];
      };
      recipe_brews: {
        Row: {
          brewed_at: string;
          recipe_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          brewed_at?: string;
          recipe_id: string;
          user_id?: string;
        };
        Update: {
          brewed_at?: string;
          recipe_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "recipe_brews_recipe_id_fkey";
            columns: ["recipe_id"];
            isOneToOne: false;
            referencedRelation: "recipes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "recipe_brews_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      recipe_ratings: {
        Row: {
          rated_at: string;
          recipe_id: string;
          stars: number;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          rated_at?: string;
          recipe_id: string;
          stars: number;
          user_id?: string;
        };
        Update: {
          rated_at?: string;
          recipe_id?: string;
          stars?: number;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "recipe_ratings_recipe_id_fkey";
            columns: ["recipe_id"];
            isOneToOne: false;
            referencedRelation: "recipes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "recipe_ratings_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      recipe_steps: {
        Row: {
          at_s: number | null;
          cup: Json | null;
          extra_object: string | null;
          id: string;
          is_extra: boolean;
          kind: string;
          label: string | null;
          meta: string;
          note: string | null;
          position: number;
          recipe_id: string;
        };
        ComputedFields: never;
        Insert: {
          at_s?: number | null;
          cup?: Json | null;
          extra_object?: string | null;
          id?: string;
          is_extra?: boolean;
          kind?: string;
          label?: string | null;
          meta?: string;
          note?: string | null;
          position: number;
          recipe_id: string;
        };
        Update: {
          at_s?: number | null;
          cup?: Json | null;
          extra_object?: string | null;
          id?: string;
          is_extra?: boolean;
          kind?: string;
          label?: string | null;
          meta?: string;
          note?: string | null;
          position?: number;
          recipe_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "recipe_steps_recipe_id_fkey";
            columns: ["recipe_id"];
            isOneToOne: false;
            referencedRelation: "recipes";
            referencedColumns: ["id"];
          },
        ];
      };
      recipes: {
        Row: {
          author_id: string;
          author_name: string;
          coffee_id: string | null;
          created_at: string;
          dose_g: number;
          grind: number | null;
          grinder: string;
          grinder_scale: Json | null;
          id: string;
          machine: string;
          num: number;
          preinfusion_s: number;
          published_at: string | null;
          time_s: number;
          title: string | null;
          with_milk: boolean;
          yield_g: number;
        };
        ComputedFields: never;
        Insert: {
          author_id?: string;
          author_name?: string;
          coffee_id?: string | null;
          created_at?: string;
          dose_g: number;
          grind?: number | null;
          grinder?: string;
          grinder_scale?: Json | null;
          id?: string;
          machine?: string;
          num?: number;
          preinfusion_s?: number;
          published_at?: string | null;
          time_s: number;
          title?: string | null;
          with_milk?: boolean;
          yield_g: number;
        };
        Update: {
          author_id?: string;
          author_name?: string;
          coffee_id?: string | null;
          created_at?: string;
          dose_g?: number;
          grind?: number | null;
          grinder?: string;
          grinder_scale?: Json | null;
          id?: string;
          machine?: string;
          num?: number;
          preinfusion_s?: number;
          published_at?: string | null;
          time_s?: number;
          title?: string | null;
          with_milk?: boolean;
          yield_g?: number;
        };
        Relationships: [
          {
            foreignKeyName: "recipes_author_id_fkey";
            columns: ["author_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "recipes_coffee_id_fkey";
            columns: ["coffee_id"];
            isOneToOne: false;
            referencedRelation: "coffees";
            referencedColumns: ["id"];
          },
        ];
      };
      tastings: {
        Row: {
          brewed_on: string;
          coffee_id: string;
          created_at: string;
          dose_g: number;
          flow: string | null;
          grind: number | null;
          id: string;
          moisture: string | null;
          note: string | null;
          puck: string | null;
          taste: string | null;
          time_s: number | null;
          user_id: string;
          verdict: string;
          yield_g: number | null;
        };
        ComputedFields: never;
        Insert: {
          brewed_on?: string;
          coffee_id: string;
          created_at?: string;
          dose_g: number;
          flow?: string | null;
          grind?: number | null;
          id?: string;
          moisture?: string | null;
          note?: string | null;
          puck?: string | null;
          taste?: string | null;
          time_s?: number | null;
          user_id?: string;
          verdict: string;
          yield_g?: number | null;
        };
        Update: {
          brewed_on?: string;
          coffee_id?: string;
          created_at?: string;
          dose_g?: number;
          flow?: string | null;
          grind?: number | null;
          id?: string;
          moisture?: string | null;
          note?: string | null;
          puck?: string | null;
          taste?: string | null;
          time_s?: number | null;
          user_id?: string;
          verdict?: string;
          yield_g?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "tastings_user_coffee_fkey";
            columns: ["user_id", "coffee_id"];
            isOneToOne: false;
            referencedRelation: "user_coffees";
            referencedColumns: ["user_id", "coffee_id"];
          },
        ];
      };
      user_coffees: {
        Row: {
          added_at: string;
          coffee_id: string;
          grind: number | null;
          num: number;
          roasted_on: string | null;
          short_code: string;
          stars: number | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          added_at?: string;
          coffee_id: string;
          grind?: number | null;
          num: number;
          roasted_on?: string | null;
          short_code: string;
          stars?: number | null;
          user_id?: string;
        };
        Update: {
          added_at?: string;
          coffee_id?: string;
          grind?: number | null;
          num?: number;
          roasted_on?: string | null;
          short_code?: string;
          stars?: number | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "user_coffees_coffee_id_fkey";
            columns: ["coffee_id"];
            isOneToOne: false;
            referencedRelation: "coffees";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "user_coffees_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      add_coffee: {
        Args: {
          p_coffee_id: string;
          p_country: string;
          p_grind: number;
          p_name?: string;
          p_process: string;
          p_region: string;
          p_roast: Database["public"]["Enums"]["roast"];
          p_roaster: string;
          p_short_code: string;
          p_source: Database["public"]["Enums"]["capture_source"];
          p_weight_g: number;
        };
        Returns: string;
      };
      capture_invited: { Args: Record<PropertyKey, never>; Returns: boolean };
      publish_recipe: {
        Args: {
          p_coffee_id?: string;
          p_dose_g: number;
          p_grind?: number;
          p_grinder?: string;
          p_grinder_scale?: Json;
          p_machine: string;
          p_preinfusion_s: number;
          p_publish?: boolean;
          p_recipe_id?: string;
          p_steps: Json;
          p_time_s: number;
          p_title: string;
          p_yield_g: number;
        };
        Returns: string;
      };
      recipe_stats: {
        Args: { p_recipe_ids: string[] };
        Returns: {
          brews: number;
          rating: number;
          ratings: number;
          recipe_id: string;
        }[];
      };
      registry_coffee: {
        Args: {
          p_barcode: string;
          p_country: string;
          p_name?: string;
          p_process: string;
          p_region: string;
          p_roast: Database["public"]["Enums"]["roast"];
          p_roaster: string;
          p_weight_g: number;
        };
        Returns: string;
      };
      remove_coffee: { Args: { p_coffee_id: string }; Returns: undefined };
      take_capture_call: { Args: { p_kind: string }; Returns: boolean };
    };
    Enums: {
      capture_source: "registry" | "photo" | "manual" | "claude";
      equipment_type: "machine" | "grinder" | "scale" | "kettle" | "other";
      roast: "light" | "medium" | "dark";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      capture_source: ["registry", "photo", "manual", "claude"],
      equipment_type: ["machine", "grinder", "scale", "kettle", "other"],
      roast: ["light", "medium", "dark"],
    },
  },
} as const;
