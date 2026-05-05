import clsx from 'clsx';

export function LoadingSpinner({ fullScreen = false }) {
  return (
    <div
      className={clsx(
        'flex items-center justify-center',
        fullScreen ? 'min-h-screen' : 'py-20'
      )}
    >
      <div className="flex flex-col items-center gap-3">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-indigo-500 border-t-transparent" />
        <p className="text-sm text-gray-400">Loading...</p>
      </div>
    </div>
  );
}