export type ThemeMode = 'dark' | 'light';

export type ProjectStatus = 'active' | 'completed' | 'archived';
export type MilestoneStatus = 'not_started' | 'completed';
export type TaskPriority = 'low' | 'medium' | 'high';
export type TaskSize = 'small' | 'medium' | 'large';
export type TaskStatus = 'not_started' | 'in_progress' | 'completed';
export type TaskEventType = 'created' | 'completed' | 'reopened' | 'rescheduled' | 'updated';
export type XpSourceType = 'task' | 'milestone' | 'focus' | 'workout';
export type FocusSessionType = 'focus' | 'break';
export type FocusSessionRecordStatus = 'completed' | 'ended_early';
export type ExerciseType = 'weightlifting' | 'bodyweight';

export type ProfileRow = {
  id: string;
  display_name: string;
  timezone: string;
  created_at: string;
  updated_at: string;
};

export type UserSettingsRow = {
  user_id: string;
  theme: ThemeMode;
  reduced_motion: boolean;
  created_at: string;
  updated_at: string;
};

export type ProjectRow = {
  id: string;
  user_id: string;
  name: string;
  description: string;
  status: ProjectStatus;
  revision: number;
  created_at: string;
  updated_at: string;
};

export type MilestoneCompletionEntry = {
  event: 'completed' | 'reopened';
  at: string;
};

export type MilestoneRow = {
  id: string;
  user_id: string;
  project_id: string;
  title: string;
  description: string;
  status: MilestoneStatus;
  completed_at: string | null;
  completion_history: MilestoneCompletionEntry[];
  revision: number;
  created_at: string;
  updated_at: string;
};

export type TaskRow = {
  id: string;
  user_id: string;
  project_id: string | null;
  milestone_id: string | null;
  parent_task_id: string | null;
  title: string;
  description: string;
  priority: TaskPriority;
  size: TaskSize;
  due_at: string | null;
  status: TaskStatus;
  completed_at: string | null;
  revision: number;
  created_at: string;
  updated_at: string;
};

export type TaskEventRow = {
  id: string;
  task_id: string;
  user_id: string;
  event_type: TaskEventType;
  metadata: Record<string, unknown>;
  created_at: string;
};

export type FocusSessionRow = {
  id: string;
  user_id: string;
  task_id: string | null;
  started_at: string;
  planned_duration_ms: number;
  actual_duration_ms: number;
  session_type: FocusSessionType;
  status: FocusSessionRecordStatus;
  created_at: string;
};

export type ExerciseRow = {
  id: string;
  user_id: string;
  name: string;
  exercise_type: ExerciseType;
  is_archived: boolean;
  created_at: string;
  updated_at: string;
};

export type WorkoutRow = {
  id: string;
  user_id: string;
  title: string;
  notes: string;
  performed_at: string;
  revision: number;
  created_at: string;
  updated_at: string;
};

export type WorkoutSetRow = {
  id: string;
  user_id: string;
  workout_id: string;
  exercise_id: string;
  set_order: number;
  reps: number | null;
  weight_kg: number | null;
  duration_seconds: number | null;
  created_at: string;
};

export type XpEventRow = {
  id: string;
  user_id: string;
  source_type: XpSourceType;
  source_id: string;
  raw_xp: number;
  xp_amount: number;
  local_date: string;
  created_at: string;
};

export type XpDailyTotalRow = {
  user_id: string;
  local_date: string;
  earned_xp: number;
  small_task_awards: number;
  workout_awarded: boolean;
  updated_at: string;
};

export type UserXpTotalRow = {
  user_id: string;
  lifetime_xp: number;
  updated_at: string;
};

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: ProfileRow;
        Insert: {
          id: string;
          display_name?: string;
          timezone?: string;
        };
        Update: {
          display_name?: string;
          timezone?: string;
        };
        Relationships: [];
      };
      user_settings: {
        Row: UserSettingsRow;
        Insert: {
          user_id: string;
          theme?: ThemeMode;
          reduced_motion?: boolean;
        };
        Update: {
          theme?: ThemeMode;
          reduced_motion?: boolean;
        };
        Relationships: [];
      };
      projects: {
        Row: ProjectRow;
        Insert: {
          id?: string;
          user_id: string;
          name: string;
          description?: string;
          status?: ProjectStatus;
        };
        Update: {
          name?: string;
          description?: string;
          status?: ProjectStatus;
        };
        Relationships: [];
      };
      milestones: {
        Row: MilestoneRow;
        Insert: {
          id?: string;
          user_id: string;
          project_id: string;
          title: string;
          description?: string;
          status?: MilestoneStatus;
          completed_at?: string | null;
        };
        Update: {
          title?: string;
          description?: string;
          status?: MilestoneStatus;
          completed_at?: string | null;
        };
        Relationships: [];
      };
      tasks: {
        Row: TaskRow;
        Insert: {
          id?: string;
          user_id: string;
          project_id?: string | null;
          milestone_id?: string | null;
          parent_task_id?: string | null;
          title: string;
          description?: string;
          priority?: TaskPriority;
          size?: TaskSize;
          due_at?: string | null;
          status?: TaskStatus;
          completed_at?: string | null;
        };
        Update: {
          project_id?: string | null;
          milestone_id?: string | null;
          parent_task_id?: string | null;
          title?: string;
          description?: string;
          priority?: TaskPriority;
          size?: TaskSize;
          due_at?: string | null;
          status?: TaskStatus;
          completed_at?: string | null;
        };
        Relationships: [];
      };
      task_events: {
        Row: TaskEventRow;
        Insert: {
          id?: string;
          task_id: string;
          user_id: string;
          event_type: TaskEventType;
          metadata?: Record<string, unknown>;
        };
        Update: never;
        Relationships: [];
      };
      focus_sessions: {
        Row: FocusSessionRow;
        Insert: {
          id?: string;
          user_id: string;
          task_id?: string | null;
          started_at: string;
          planned_duration_ms: number;
          actual_duration_ms: number;
          session_type: FocusSessionType;
          status: FocusSessionRecordStatus;
        };
        Update: never;
        Relationships: [];
      };
      exercises: {
        Row: ExerciseRow;
        Insert: {
          id?: string;
          user_id: string;
          name: string;
          exercise_type: ExerciseType;
          is_archived?: boolean;
        };
        Update: {
          name?: string;
          exercise_type?: ExerciseType;
          is_archived?: boolean;
        };
        Relationships: [];
      };
      workouts: {
        Row: WorkoutRow;
        Insert: {
          id?: string;
          user_id: string;
          title?: string;
          notes?: string;
          performed_at?: string;
        };
        Update: {
          title?: string;
          notes?: string;
          performed_at?: string;
        };
        Relationships: [];
      };
      workout_sets: {
        Row: WorkoutSetRow;
        Insert: {
          id?: string;
          user_id: string;
          workout_id: string;
          exercise_id: string;
          set_order: number;
          reps?: number | null;
          weight_kg?: number | null;
          duration_seconds?: number | null;
        };
        Update: {
          set_order?: number;
          reps?: number | null;
          weight_kg?: number | null;
          duration_seconds?: number | null;
        };
        Relationships: [];
      };
      xp_events: {
        Row: XpEventRow;
        Insert: never;
        Update: never;
        Relationships: [];
      };
      xp_daily_totals: {
        Row: XpDailyTotalRow;
        Insert: never;
        Update: never;
        Relationships: [];
      };
      user_xp_totals: {
        Row: UserXpTotalRow;
        Insert: never;
        Update: never;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      save_workout_with_sets: {
        Args: {
          p_workout_id: string;
          p_expected_revision: number | null;
          p_title: string;
          p_notes: string;
          p_performed_at: string;
          p_sets: Array<{
            exercise_id: string;
            reps: number | null;
            weight_kg: number | null;
            duration_seconds: number | null;
          }>;
        };
        Returns: {
          workout: WorkoutRow;
          sets: WorkoutSetRow[];
        };
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};
