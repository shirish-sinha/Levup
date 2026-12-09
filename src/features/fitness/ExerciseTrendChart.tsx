import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useTheme } from '@/app/providers/useTheme';
import type { ExerciseType } from '@/infrastructure/supabase/types';
import type { ExerciseTrendPoint } from './fitnessCalculations';

export function ExerciseTrendChart({
  data,
  exerciseType,
}: {
  data: readonly ExerciseTrendPoint[];
  exerciseType: ExerciseType;
}) {
  const { reducedMotion } = useTheme();
  const dataKey = exerciseType === 'weightlifting' ? 'maxWeightKg' : 'totalReps';
  const seriesLabel = exerciseType === 'weightlifting' ? 'Best weight (kg)' : 'Total reps';

  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={[...data]} margin={{ top: 8, right: 12, bottom: 8, left: 0 }}>
          <CartesianGrid stroke="var(--border-subtle)" strokeDasharray="3 3" opacity={0.5} />
          <XAxis
            dataKey="dateLabel"
            stroke="var(--text-secondary)"
            tick={{ fill: 'var(--text-secondary)', fontSize: 12 }}
          />
          <YAxis
            stroke="var(--text-secondary)"
            tick={{ fill: 'var(--text-secondary)', fontSize: 12 }}
            width={40}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: 'var(--bg-card)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-main)',
              borderRadius: '0.5rem',
              fontSize: '0.75rem',
            }}
          />
          <Line
            type="monotone"
            dataKey={dataKey}
            name={seriesLabel}
            stroke="var(--highlight)"
            strokeWidth={2}
            dot={{ r: 4, fill: 'var(--highlight)' }}
            isAnimationActive={!reducedMotion}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
