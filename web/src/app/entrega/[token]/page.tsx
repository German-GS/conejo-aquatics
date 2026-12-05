import { EntregaAcuario } from "@/components/acuario/EntregaAcuario";

export default async function EntregaPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <EntregaAcuario token={token} />;
}
