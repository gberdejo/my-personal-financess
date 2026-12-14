import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

const METRIC_CARDS = 3;
const LIST_ROWS = 6;

// Esqueleto genérico mientras carga cualquier página del dashboard (el layout sigue visible).
export default function DashboardLoading() {
  return (
    <div role="status" aria-live="polite" className="flex flex-col gap-4">
      <span className="sr-only">Cargando…</span>

      <div className="flex items-center justify-between gap-4">
        <Skeleton className="h-8 w-44 md:h-9" />
        <Skeleton className="h-9 w-28" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: METRIC_CARDS }, (_, i) => (
          <Card key={i}>
            <CardHeader className="gap-2">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-7 w-32" />
            </CardHeader>
          </Card>
        ))}
      </div>

      <Card>
        <CardContent className="flex flex-col gap-3">
          {Array.from({ length: LIST_ROWS }, (_, i) => (
            <div key={i} className="flex items-center justify-between gap-4">
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                <Skeleton className="h-4 w-2/5" />
                <Skeleton className="h-3 w-1/4" />
              </div>
              <Skeleton className="h-4 w-20" />
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
