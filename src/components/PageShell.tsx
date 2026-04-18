interface PageShellProps {
  title: string;
}

export default function PageShell({ title }: PageShellProps) {
  return (
    <div className="flex items-center justify-center w-full min-h-[calc(100vh-4rem-4rem)]">
      <div className="bg-white rounded-xl border border-[#DDD6CC] shadow-sm w-full max-w-2xl flex items-center justify-center py-24">
        <span className="text-[#1A1A1A] text-2xl font-medium tracking-tight">
          {title}
        </span>
      </div>
    </div>
  );
}
