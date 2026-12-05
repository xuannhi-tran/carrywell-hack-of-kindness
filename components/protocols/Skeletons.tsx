export function AnswerSkeleton() {
  return (
    <div data-testid="answer-skeleton" aria-busy="true" className="flex max-w-[620px] flex-col gap-2">
      <span className="sr-only" role="status">Finding the answer…</span>
      <div className="skeleton h-6 w-4/5" />
      <div className="skeleton h-4 w-full" />
      <div className="skeleton h-4 w-3/5" />
    </div>
  );
}
