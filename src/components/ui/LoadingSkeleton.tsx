import React from 'react';

interface LoadingSkeletonProps {
  rows?: number;
  cards?: number;
}

export const LoadingSkeleton: React.FC<LoadingSkeletonProps> = ({ rows = 5, cards = 4 }) => {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading data">
      {cards > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: cards }).map((_, i) => (
            <div
              key={i}
              className="h-24 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 animate-pulse"
            >
              <div className="h-3 w-24 rounded bg-slate-200 dark:bg-slate-800 mb-3" />
              <div className="h-6 w-16 rounded bg-slate-200 dark:bg-slate-800" />
            </div>
          ))}
        </div>
      )}
      {rows > 0 && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 animate-pulse">
          {Array.from({ length: rows }).map((_, i) => (
            <div key={i} className="h-10 rounded-lg bg-slate-100 dark:bg-slate-800/70" />
          ))}
        </div>
      )}
    </div>
  );
};
