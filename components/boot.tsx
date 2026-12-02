export function Boot({ label = "Opening your log" }: { label?: string }) {
  return (
    <div className="grid min-h-dvh place-items-center bg-background px-8 text-center">
      <div>
        <p className="text-[40px] font-bold tracking-tight">Reps</p>
        <p className="mt-2 text-sm text-faint">{label}</p>
      </div>
    </div>
  );
}
