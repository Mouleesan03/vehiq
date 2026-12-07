// Opacity-only page fade. (A transform here would break position:fixed children.)
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="animate-[page-in_200ms_cubic-bezier(0.2,0.8,0.2,1)]">{children}</div>;
}
