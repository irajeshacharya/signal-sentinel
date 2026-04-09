export default function DashboardLoading() {
  return (
    <div className="flex min-h-[40vh] flex-col items-center justify-center gap-3">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      <p className="font-mono text-xs uppercase tracking-wider text-muted-foreground">
        Loading dashboard…
      </p>
    </div>
  )
}
