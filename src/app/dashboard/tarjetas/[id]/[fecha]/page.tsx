import { redirect } from "next/navigation";

// La deuda del estado de cuenta se corrige en el modal de pago: esta ruta solo queda para
// los links viejos (calendario del celular, favoritos) y lleva a la tarjeta en ese vencimiento.
export default async function CardDuePage({ params }: { params: Promise<{ id: string; fecha: string }> }) {
  const { id, fecha } = await params;
  redirect(`/dashboard/tarjetas/${id}?pago=${encodeURIComponent(fecha)}`);
}
